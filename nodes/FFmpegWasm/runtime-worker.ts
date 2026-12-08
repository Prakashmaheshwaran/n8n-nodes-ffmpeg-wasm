import { parentPort, workerData } from "node:worker_threads";
import { createFFmpeg } from "@ffmpeg/ffmpeg";
import type { FFmpegInstance } from "./types";

// The pinned Emscripten loader needs filesystem loading on Node 18+.
// Only this disposable worker's globals and process listeners are affected.
delete (globalThis as Record<string, unknown>).fetch;
let log: string[] = [];
let logLength = 0;
const ffmpeg = createFFmpeg(workerData);
// The Node 0.11.6 wrapper only installs the callback via setLogger().
ffmpeg.setLogger(({ type, message }) => {
  // Metadata is in the stream headers. Long encodes must not retain every progress line.
  if (type !== "fferr" || logLength >= 256 * 1024) return;
  const line = message.slice(0, 256 * 1024 - logLength);
  log.push(line);
  logLength += line.length + 1;
});
const core: FFmpegInstance = ffmpeg;
const port = parentPort!;
port.on("message", async ({ method, args }) => {
  log = [];
  logLength = 0;
  try {
    let value: unknown;
    switch (method) {
      case "load": await core.load(); break;
      case "run": await core.run(...args as string[]); break;
      case "FS": value = core.FS(args[0], ...args.slice(1)); break;
      default: throw new Error(`Unknown worker method: ${method}`);
    }
    port.postMessage({ value, log: method === "run" ? log : [] });
  } catch (error) {
    port.postMessage({ error: error instanceof Error ? error.message : String(error), log });
  }
});
