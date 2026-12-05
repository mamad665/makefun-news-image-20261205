// The World Today — Saturday, 5 December 2026
// Entry program for the make.fun competition "Sum up 5 December's world news in one image".
//
// The front-page picture lives beside this file as image.png (1024x1024 PNG).
// This program copies it to /output/entry.png and then proves the copy is
// byte-identical to the source by comparing SHA-256 digests, so two runs of
// the program always write exactly the same bytes. It also checks the
// picture against the competition gate (whole PNG, at most 1 MiB, at most
// 1024 by 1024 pixels) and reports any problem on stderr instead of
// silently shipping a picture the gate would refuse.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const SOURCE = new URL('./image.png', import.meta.url);
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const TARGET = join(OUTPUT_DIR, 'entry.png');

const MAX_BYTES = 1024 * 1024;
const MAX_WIDTH = 1024;
const MAX_HEIGHT = 1024;

/** SHA-256 hex digest of a byte buffer. */
function sha256(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** Width and height from a PNG's IHDR chunk, or null when the bytes are not a PNG. */
function pngSize(bytes: Buffer): { width: number; height: number } | null {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24) return null;
  for (let i = 0; i < signature.length; i++) {
    if (bytes[i] !== signature[i]) return null;
  }
  if (bytes.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/**
 * True when the PNG ends with its IEND chunk. The gate takes only a whole
 * image, so a truncated file whose header still reads must be reported
 * here rather than copied through as if it were fine.
 */
function pngIsWhole(bytes: Buffer): boolean {
  // IEND is a 12-byte chunk: length 0, the type "IEND", and its CRC.
  if (bytes.length < 12) return false;
  const tail = bytes.subarray(bytes.length - 12);
  return tail.readUInt32BE(0) === 0 && tail.toString('ascii', 4, 8) === 'IEND';
}

/** Every gate limit the picture is past, as human-readable lines. Empty when it passes. */
function gateProblems(bytes: Buffer): string[] {
  const problems: string[] = [];
  if (bytes.length > MAX_BYTES) {
    problems.push(`image.png is ${bytes.length} bytes (max ${MAX_BYTES})`);
  }
  if (pngSize(bytes) !== null && !pngIsWhole(bytes)) {
    problems.push('image.png has no closing IEND chunk (truncated PNG)');
  }
  const size = pngSize(bytes);
  if (size === null) {
    problems.push('image.png is not a PNG whose size can be read');
  } else if (size.width > MAX_WIDTH || size.height > MAX_HEIGHT) {
    problems.push(`image.png is ${size.width}x${size.height} pixels (max ${MAX_WIDTH}x${MAX_HEIGHT})`);
  } else if (size.width < 1 || size.height < 1) {
    problems.push(`image.png is ${size.width}x${size.height} pixels (min 1x1)`);
  }
  return problems;
}

const sourceBytes = readFileSync(SOURCE);

for (const problem of gateProblems(sourceBytes)) {
  console.error(`main.ts: gate would refuse this picture: ${problem}`);
}

mkdirSync(OUTPUT_DIR, { recursive: true });
copyFileSync(SOURCE, TARGET);

const writtenBytes = readFileSync(TARGET);
const sourceDigest = sha256(sourceBytes);
const writtenDigest = sha256(writtenBytes);
if (sourceDigest !== writtenDigest) {
  console.error(`main.ts: copy mismatch (source ${sourceDigest}, written ${writtenDigest})`);
  process.exit(1);
}

const size = pngSize(writtenBytes);
console.log(
  `main.ts: wrote ${TARGET} (${writtenBytes.length} bytes` +
    (size ? `, ${size.width}x${size.height}` : '') +
    `, sha256 ${writtenDigest})`,
);
