import type { ICredentialType, INodeProperties } from "n8n-workflow";

export class FFmpegWasmApi implements ICredentialType {
  name = "ffmpegWasmApi";
  displayName = "FFmpeg.wasm Configuration";
  documentationUrl = "https://github.com/ffmpegwasm/ffmpeg.wasm";
  properties: INodeProperties[] = [
    {
      displayName: "Core Path",
      name: "corePath",
      type: "string",
      default: "",
      placeholder:
        "/opt/ffmpeg/ffmpeg-core.js",
      description:
        "Local path to a trusted ffmpeg-core.js module (optional - leave empty to use the installed core)",
    },
  ];
}
