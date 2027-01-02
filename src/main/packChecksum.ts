// packChecksum.ts — one SHA-256 over a sound pack's files, for a pack whose bytes we know in advance
// (`RegistryPack.content_sha256`, set on the shipped default in data/defaultPacks.ts).
//
// Over the FILES and not the download: GitHub builds a source archive on request and does not promise the
// same compressed bytes for ever, while the files of a commit never change. So one number answers both ways
// the pack is fetched: the archive (packRegistry.ts) and file by file (scripts/fetch-packs.mts).

import { createHash } from 'node:crypto'

/** One of the files an install keeps: `openpeon.json` or a sound, by its path under the pack's root. */
export interface PackFile {
  readonly path: string
  readonly data: Uint8Array
}

/** What a mismatch says. `shared/packInstall.ts` knows the sentence as our own refusal: never retried. */
const MISMATCH = 'pack files do not match the expected checksum'

const sha256 = (data: Uint8Array | string): string => createHash('sha256').update(data).digest('hex')

/** The SHA-256 of `<sha256 of the file>  <path>` lines, one per file, in path order (what `sha256sum` prints). */
export function packContentSha256(files: readonly PackFile[]): string {
  const sorted = [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  return sha256(sorted.map((f) => `${sha256(f.data)}  ${f.path}\n`).join(''))
}

/** Throws unless these are the expected files. A pack with no expected checksum passes. */
export function assertPackContent(expected: string | undefined, files: readonly PackFile[]): void {
  if (expected === undefined) return
  const actual = packContentSha256(files)
  if (actual !== expected) throw new Error(`${MISMATCH}; nothing was installed (expected ${expected}, got ${actual})`)
}
