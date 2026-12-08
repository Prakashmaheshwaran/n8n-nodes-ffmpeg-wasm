#!/usr/bin/env bash
# Run after npm ci && npm run build. Requires Docker and a fresh temporary directory.
set -euo pipefail
image=docker.n8n.io/n8nio/n8n:3.5.4
tmp=$(mktemp -d)
volume=$(docker volume create)
name="media-downloads-${volume:0:12}"
cleanup() {
  if [[ $1 != 0 ]]; then docker logs "$name" || true; fi
  docker rm -f "$name" >/dev/null 2>&1 || true
  docker volume rm "$volume" >/dev/null
}
trap 'cleanup $?' EXIT
package=$(npm pack --silent --pack-destination "$tmp")
for file in package.json README.md examples/media-downloads.json examples/sample.mp4; do
  tar -xOf "$tmp/$package" "package/$file" | cmp "$file" -
done
jq -e '.keywords | index("n8n-community-node-package") != null' package.json
docker pull "$image"
docker image inspect "$image" --format '{{json .RepoDigests}}'
args=(-v "$volume:/home/node/.n8n" -e N8N_UNVERIFIED_PACKAGES_ENABLED=true -e N8N_DIAGNOSTICS_ENABLED=false)
docker run --rm "${args[@]}" -v "$tmp/$package:/tmp/candidate.tgz:ro" --entrypoint sh "$image" -ec '
  mkdir -p /home/node/.n8n/nodes
  cd /home/node/.n8n/nodes
  npm init -y >/dev/null
  npm install --omit=peer --ignore-scripts /tmp/candidate.tgz
'
docker run --rm "${args[@]}" "$image" import:workflow \
  --input=/home/node/.n8n/nodes/node_modules/n8n-nodes-ffmpeg-wasm/examples/media-downloads.json
docker run --rm "${args[@]}" "$image" publish:workflow --id=FFmpegMediaAssets
docker run -d --name "$name" "${args[@]}" -p 127.0.0.1::5678 "$image"
docker exec "$name" sh -ec 'if command -v ffmpeg; then exit 1; fi; echo "No native ffmpeg on n8n PATH"'
docker exec "$name" n8n --version | grep -Fx 3.5.4
url="http://$(docker port "$name" 5678/tcp)"
curl -fsS --retry 60 --retry-delay 2 --retry-all-errors "$url/healthz/readiness"
curl --fail-with-body --max-time 180 -D "$tmp/headers" -o "$tmp/media.zip" \
  -F 'video=@examples/sample.mp4;type=video/mp4' "$url/webhook/media-downloads"
grep -i 'content-disposition: attachment; filename="media.zip"' "$tmp/headers"
unzip -Z1 "$tmp/media.zip" | sort | diff - <(printf '%s\n' audio.mp3 clip.mp4 thumbnail.jpg)
unzip -q "$tmp/media.zip" -d "$tmp"
node test/verify-downloads.cjs "$tmp"
echo "HTTP headers, media.zip and decoded artifacts: $tmp"
