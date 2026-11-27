import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const botDir = resolve(process.env.MAKEFUN_BOT_DIR ?? fileURLToPath(new URL('.', import.meta.url)));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

mkdirSync(outputDir, { recursive: true });

if (outputDir !== botDir) {
  for (const dir of ['game', 'screenshots']) {
    const src = join(botDir, dir);
    const dst = join(outputDir, dir);
    if (existsSync(dst)) {
      rmSync(dst, { recursive: true, force: true });
    }
    if (existsSync(src)) {
      cpSync(src, dst, { recursive: true });
    }
  }
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});

writeFileSync(join(outputDir, 'dossier.json'), dossier);
