// main.ts — copy game/ and screenshots/ into the output dir, write dossier.json.
import { cpSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const root = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  mkdirSync(outDir, { recursive: true });
  cpSync(join(root, "game"), join(outDir, "game"), { recursive: true });
  cpSync(join(root, "screenshots"), join(outDir, "screenshots"), { recursive: true });
  const bytes = buildDossier(outDir, caps);
  writeFileSync(join(outDir, "dossier.json"), bytes);
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}
