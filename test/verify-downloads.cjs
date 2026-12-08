const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { FFmpegRuntime } = require("../dist/nodes/FFmpegWasm/runtime");

async function verify() {
  const runtime = new FFmpegRuntime({ log: false });
  const directory = process.argv[2];
  try {
    await runtime.load();
    for (const file of ["thumbnail.jpg", "audio.mp3", "clip.mp4"]) {
      const bytes = fs.readFileSync(path.join(directory, file));
      await runtime.FS("writeFile", file, bytes);
      if (file === "clip.mp4") {
        assert(bytes.length < fs.statSync("examples/sample.mp4").size);
      }
      const audio = file === "audio.mp3";
      const output = audio ? "tone.raw" : "frames.raw";
      const args = audio
        ? ["-ac", "1", "-ar", "8000", "-f", "s16le"]
        : ["-an", "-pix_fmt", "gray", "-f", "rawvideo"];
      await runtime.run("-i", file, ...args, "-y", output);
      const raw = await runtime.FS("readFile", output);
      assert(raw.some(byte => byte !== 0));
      if (audio) assert(raw.length >= 3 * 8000 * 2);
      else assert.equal(raw.length, 160 * 90 * (file === "clip.mp4" ? 24 : 1));
      console.log(`${file}: ${bytes.length} bytes; decoded ${raw.length} bytes`);
    }
  } finally {
    await runtime.exit();
  }
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
