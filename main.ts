import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const REPO_ROOT = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

const CAPS = {
  text_max_bytes: 163840,
  screenshots: {
    max: 4,
    max_bytes: 262144,
  },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyDirectory(srcDir: string, destDir: string): void {
  rmSync(destDir, { recursive: true, force: true });
  cpSync(srcDir, destDir, { recursive: true });
}

function main(): void {
  mkdirSync(OUTPUT_DIR, { recursive: true });

  copyDirectory(join(REPO_ROOT, 'game'), join(OUTPUT_DIR, 'game'));
  copyDirectory(join(REPO_ROOT, 'screenshots'), join(OUTPUT_DIR, 'screenshots'));

  try {
    const dossierBytes = buildDossier(OUTPUT_DIR, CAPS);
    writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossierBytes);
  } catch (err: unknown) {
    if (err instanceof DossierError) {
      const limitNote = err.limit ? ` [limit: ${err.limit}]` : '';
      console.error(`Dossier build failed${limitNote}: ${err.message}`);
    } else if (err instanceof Error) {
      console.error(`Unexpected error building dossier: ${err.message}`);
    } else {
      console.error(`Unexpected error building dossier: ${String(err)}`);
    }
    process.exit(1);
  }
}

main();
