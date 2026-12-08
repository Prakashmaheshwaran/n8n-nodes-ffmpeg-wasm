import { Worker } from "node:worker_threads";

export class FFmpegRuntime {
  private readonly worker: Worker;
  private failure?: Error;
  private rejectPending?: (error: Error) => void;
  private log: string[] = [];

  constructor(options: { log: boolean; corePath?: string }) {
    this.worker = new Worker(require.resolve("./runtime-worker"), { workerData: options });
    const fail = (error: Error) => {
      this.failure = error;
      this.rejectPending?.(error);
    };
    this.worker.on("error", fail);
    this.worker.on("exit", code => fail(new Error(`FFmpeg worker exited (${code})`)));
  }

  // The execution loop awaits each operation before starting the next one.
  private async request(method: string, args: unknown[]): Promise<unknown> {
    if (this.failure) throw this.failure;
    return new Promise((resolve, reject) => {
      this.rejectPending = reject;
      this.worker.once("message", ({ value, error, log }) => {
        this.rejectPending = undefined;
        if (method === "run") this.log = log;
        if (error !== undefined) reject(new Error(error));
        else resolve(value);
      });
      this.worker.postMessage({ method, args });
    });
  }

  getLog = () => this.log.join("\n");
  resetLog = () => { this.log = []; };
  async load() { await this.request("load", []); }
  async run(...args: string[]) { await this.request("run", args); }
  FS(method: string, ...args: unknown[]) { return this.request("FS", [method, ...args]); }
  async exit() { await this.worker.terminate(); }
}

export async function withTimeout<T>(operation: Promise<T>, seconds: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`FFmpeg timed out after ${seconds}s`)), seconds * 1000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
