import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const resolvedOutput = resolve(outputDir);
const resolvedCwd = resolve('.');

mkdirSync(resolvedOutput, { recursive: true });

if (resolvedOutput !== resolvedCwd) {
  for (const dir of ['game', 'screenshots']) {
    const src = join(resolvedCwd, dir);
    const dst = join(resolvedOutput, dir);
    if (existsSync(dst)) {
      rmSync(dst, { recursive: true, force: true });
    }
    if (existsSync(src)) {
      cpSync(src, dst, { recursive: true });
    }
  }
}

const dossier = buildDossier(resolvedOutput, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});

writeFileSync(join(resolvedOutput, 'dossier.json'), dossier);
