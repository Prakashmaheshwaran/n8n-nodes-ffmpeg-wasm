import { parseMetadataFromLogs } from "../helpers";
import { withTimeout } from "../runtime";
import type { HandlerParams, MetadataOutput } from "../types";

export async function handleMetadata(
  p: HandlerParams,
): Promise<MetadataOutput> {
  p.resetLog();
  await withTimeout(p.ffmpeg.run("-hide_banner", "-i", p.inputFilename, "-t", "0", "-f", "null", "-"), 10);
  const metadata = parseMetadataFromLogs(p.getLog());

  return { metadata, tempFiles: [] };
}
