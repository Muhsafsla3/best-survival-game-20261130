// EMBERFALL — "Make the best survival game" ($100, best-survival-game-20261130-2200)
// Entry point the grader runs: `node /bot/main.ts` from cwd `/` in a read-only
// container, twice, both runs writing identical bytes. Node 22, stdlib only.
// It copies game/ + screenshots/ into $MAKEFUN_OUTPUT_DIR (or /output) and
// writes /output/dossier.json with buildDossier from vendor/makefun-game.ts.
// Every path derives from import.meta.url, never from process.cwd(). The output
// directory itself is never deleted or replaced; only the files inside it are
// cleared. Nothing is written into the repo at runtime.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

/** The repo root: the directory holding this file, wherever the grader mounts it. */
const repoRoot = dirname(fileURLToPath(import.meta.url));

/** Where the entry goes: the env var the platform sets, else /output. */
function outputDir(): string {
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR;
  if (fromEnv !== undefined && fromEnv !== '') return fromEnv;
  return '/output';
}

/** The caps the bounty's gate.json hands buildDossier (see vendor/makefun-game.ts). */
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
} as const;

/**
 * Remove one entry inside the output directory. Best effort: a stale entry
 * that will not go is left for the copy below to overwrite.
 */
function removeEntry(path: string): void {
  try {
    rmSync(path, { recursive: true, force: true });
  } catch {
    // Leave it: cpSync below overwrites files, and a directory that cannot
    // be removed still receives the fresh copy.
  }
}

/**
 * Empty the output directory's contents without removing the directory itself,
 * so a read-only mount of the repo and a grader-owned /output both stay safe.
 * Best effort: a missing directory is created.
 */
function clearOutputContents(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const entry of readdirSync(dir)) removeEntry(join(dir, entry));
}

/** Copy one tree (game/ or screenshots/) from the repo into the output dir. */
function copyTree(name: string, out: string): void {
  const src = join(repoRoot, name);
  if (!existsSync(src)) throw new Error(`main.ts: ${name}/ is missing from the repo`);
  cpSync(src, join(out, name), { recursive: true });
}

/** Write dossier.json for the finished output directory. */
function writeDossier(out: string): void {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, DOSSIER_CAPS));
}

/**
 * Sanity-check the finished output before returning: the playable page and the
 * dossier must both be present, or the run has failed loudly instead of
 * handing the grader a half-written directory.
 */
function verifyOutput(out: string): void {
  for (const rel of ['game/index.html', 'dossier.json']) {
    if (!existsSync(join(out, rel))) throw new Error(`main.ts: ${rel} missing from ${out} after copy`);
  }
}

function main(): void {
  const out = outputDir();
  clearOutputContents(out);
  copyTree('game', out);
  copyTree('screenshots', out);
  writeDossier(out);
  verifyOutput(out);
}

main();
