// Stream a JSONL file and keep only the lines that contain one of the needles.
// Transcripts can be tens of MB, so we never JSON.parse a line we don't need.

import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'

const READ_CHUNK_BYTES = 1024 * 1024

export async function readMatchingLines(path: string, needles: string[]): Promise<string[]> {
  const stream = createReadStream(path, { encoding: 'utf8', highWaterMark: READ_CHUNK_BYTES })
  const rl = createInterface({ input: stream, crlfDelay: Infinity })
  const kept: string[] = []
  try {
    for await (const line of rl) {
      if (needles.some((n) => line.includes(n))) kept.push(line)
    }
  } finally {
    rl.close()
    stream.destroy()
  }
  return kept
}
