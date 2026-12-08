// Run after build; optionally pass an installed package root for packed-consumer testing.
const assert = require("node:assert/strict");
const path = require("node:path");
const root = path.resolve(process.argv[2] || path.join(__dirname, ".."));
const { FFmpegWasm } = require(path.join(root, "dist/nodes/FFmpegWasm/FFmpegWasm.node.js"));
const node = new FFmpegWasm();

// 1/10 second of mono PCM silence at 8 kHz.
const wav = Buffer.alloc(44 + 1600);
wav.write("RIFF");
wav.writeUInt32LE(wav.length - 8, 4);
wav.write("WAVEfmt ", 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24);
wav.writeUInt32LE(16000, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write("data", 36);
wav.writeUInt32LE(1600, 40);

async function execute(params, inputs) {
  const outputs = [];
  const [items] = await node.execute.call({
    getInputData: () => inputs.map(({ fileName }) => ({
      json: {}, binary: { data: { fileName, data: "external-storage" } },
    })),
    getNodeParameter: (name, index, fallback) => ({
      binaryPropertyName: "data", outputBinaryPropertyName: "result",
      additionalOptions: { timeout: 15 }, ...params[index],
    })[name] ?? fallback,
    getCredentials: async () => ({}),
    continueOnFail: () => true,
    helpers: {
      getBinaryDataBuffer: async (index, name) => {
        assert.equal(name, "data");
        return inputs[index].bytes;
      },
      prepareBinaryData: async (bytes, fileName, mimeType) => {
        outputs.push(bytes);
        return { data: "external-storage", fileName, mimeType };
      },
    },
  });
  return { items, outputs };
}

async function main() {
  const input = { fileName: "fixture.wav", bytes: wav };
  const fetch = globalThis.fetch;
  const listeners = process.listenerCount("unhandledRejection");
  const [{ items, outputs }, audio] = await Promise.all([
    execute([
      { operation: "unknown" },
      {
        operation: "custom", outputExtension: "mp4",
        ffmpegArgs: "-i input -f lavfi -i color=s=32x32:r=10 -t 0.1 -c:v libx264 -c:a aac -y output",
      },
    ], [input, input]),
    execute([{ operation: "metadata" }], [input]),
  ]);
  assert.match(items[0].json.error, /Unknown operation/);
  assert.equal(items[1].json.error, undefined);
  assert.equal(items[1].binary.result.data, "external-storage");
  assert.equal(outputs[0].toString("ascii", 4, 8), "ftyp");
  assert.equal(audio.items[0].json.ffmpeg.sampleRate, 8000);
  const clip = { fileName: "fixture.mp4", bytes: outputs[0] };
  const video = await execute([
    {
      operation: "custom", outputExtension: "wav",
      additionalOptions: { timeout: 0.1 },
      ffmpegArgs: "-stream_loop -1 -i input -f null -",
    },
    { operation: "metadata" },
    {
      operation: "imageSequence", sequenceOutputFormat: "png", sequenceFps: 0.1,
      sequenceStartTime: "0", sequenceDuration: "", sequenceWidth: 32, sequenceHeight: 32,
    },
  ], [clip, clip, clip]);
  assert.match(video.items[0].json.error, /timed out/);
  assert.equal(video.items[1].json.ffmpeg.width, 32);
  assert.equal(video.items[1].json.ffmpeg.audioCodec, "aac");
  assert.equal(video.items[2].binary.result.mimeType, "image/png");
  assert.deepEqual(video.items[2].pairedItem, { item: 2 });
  assert.equal(video.outputs[0].toString("ascii", 1, 4), "PNG");
  assert.equal(globalThis.fetch, fetch);
  assert.equal(process.listenerCount("unhandledRejection"), listeners);
  console.log("Offline concurrent audio/video execution passed.");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
