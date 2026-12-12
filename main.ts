// Token Launch Radar — entry point.
//
// The competition hands us one sealed DefiLlama snapshot and asks for a
// ranking of protocols that still record no token, each with an implied
// launch valuation and a concrete plan for farming a future airdrop.
// All of the scoring lives in lib/model.ts; this file is only the shell:
// find the snapshot, score it, refuse a board that breaks the rules,
// then lay out every artefact the judges and the dashboard expect.
//
// Artefacts written under $MAKEFUN_OUTPUT_DIR (default: ./out):
//   board.json    the ranked rows, watchlist fully covered
//   data.js       the same dataset as one script for the dashboard
//   dashboard/    the static page (copied verbatim, no network calls)
//   screenshots/  the three captures the dossier embeds
//   dossier.json  the packed submission bundle from the vendored kit

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

// ------------------------------------------------------------------ paths

const HERE = dirname(fileURLToPath(import.meta.url));

/** Where the run drops its output; the harness overrides this per attempt. */
function outputRoot(): string {
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR;
  return resolve(fromEnv && fromEnv.trim() !== '' ? fromEnv : join(HERE, 'out'));
}

/**
 * The snapshot to score. An explicit --input wins; otherwise fall back to
 * the sealed competition path, then to a snapshot sitting next to the code
 * so a plain `node main.ts` still works during local development.
 */
function snapshotPath(argv: string[]): string {
  const flagAt = argv.indexOf('--input');
  if (flagAt !== -1) {
    const named = argv[flagAt + 1];
    if (!named) throw new Error('--input needs a path to a snapshot file');
    return resolve(named);
  }
  for (const guess of ['/input/snapshot.json', join(HERE, 'snapshot.json')]) {
    if (existsSync(guess)) return guess;
  }
  throw new Error('no snapshot found: pass --input <snapshot.json>');
}

// ------------------------------------------------------------------ io

/** Write one artefact, creating its parent directories on the way. */
function emit(root: string, relative: string, contents: string | Uint8Array): void {
  const target = join(root, relative);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, contents);
}

/** Copy a shipped asset (dashboard file or screenshot) into the output. */
function ship(root: string, relative: string): void {
  const target = join(root, relative);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(HERE, relative), target);
}

const DASHBOARD_FILES = ['dashboard/index.html', 'dashboard/app.css', 'dashboard/app.js'];
const SCREENSHOTS = ['screenshots/1-board.png', 'screenshots/2-detail.png', 'screenshots/3-filtered.png'];

// ------------------------------------------------------------------ run

function main(argv: string[]): void {
  const startedAt = Date.now();
  const root = outputRoot();

  // 1. Load and validate the snapshot; parseSnapshot rejects anything the
  //    model cannot score, so downstream code trusts the shape blindly.
  const snapshot = parseSnapshot(readFileSync(snapshotPath(argv), 'utf8'));

  // 2. Score it. buildRadar returns the full board (every watchlist slug
  //    plus the strongest early candidates) and the dashboard dataset.
  const { board, radar } = buildRadar(snapshot);

  // 3. Self-check before writing anything: full watchlist coverage,
  //    contiguous ranks, descending implied values, sane farm steps.
  //    A board that fails here would fail the judges' gate anyway, so
  //    stop loudly instead of shipping a quietly broken ranking.
  const problem = boardIssue(board, snapshot);
  if (problem !== null) throw new Error(`board rejected: ${problem}`);
  if (board.length < 100) throw new Error(`board has only ${board.length} rows, expected at least 100`);

  // 4. The two data artefacts: machine-readable board for the gate, and
  //    the script form the offline dashboard reads without a fetch.
  emit(root, 'board.json', `${JSON.stringify({ rows: board }, null, 2)}\n`);
  emit(root, 'data.js', dataScript(radar));

  // 5. Static assets, copied byte for byte so what we screenshot locally
  //    is exactly what the dossier shows.
  for (const asset of [...DASHBOARD_FILES, ...SCREENSHOTS]) ship(root, asset);

  // 6. Pack the dossier last: it embeds the dashboard and screenshots
  //    from the output tree, so they must already be in place. Caps keep
  //    the text block and each image inside the competition limits.
  const dossier = buildDossier(root, {
    text_max_bytes: 256 * 1024,
    screenshots: { max: 8, max_bytes: 512 * 1024 },
    dashboard: { max_files: 16, max_bytes: 1024 * 1024 },
  });
  emit(root, 'dossier.json', dossier);

  // 7. One summary line for the run log: coverage first, then the head
  //    of the ranking so a human can sanity-check the model at a glance.
  const watched = board.filter((row) => row.watchlist).length;
  const leader = board[0];
  console.log(
    [
      `radar: ${board.length} rows (${watched}/${snapshot.watchlist.length} watchlist,`,
      `${board.length - watched} early) as of ${snapshot.as_of};`,
      leader ? `top ${leader.name} at $${leader.implied_value_usd.toLocaleString('en-US')};` : '',
      `dossier ${(dossier.length / 1024).toFixed(0)} KiB;`,
      `wrote ${root} in ${Date.now() - startedAt} ms`,
    ]
      .filter(Boolean)
      .join(' '),
  );
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(`radar failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
