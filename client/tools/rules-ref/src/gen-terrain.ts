/**
 * gen-terrain (sprint 17 T3b): escribe `packages/game-core/src/rules/modernTerrainData.ts` desde
 * `ModernTerrainData.java` del servidor 1.8.102. Con `--check` no escribe y falla si el fichero
 * versionado no coincide con lo que se generaría.
 *
 *   pnpm exec tsx tools/rules-ref/src/gen-terrain.ts [--check] [--demonis <carpeta Demonis>]
 *
 * Por defecto lee `../Demonis` (relativo a `client/`).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { CLIENT_ROOT, demonisDir } from "./paths";
import { encodeEntry, readModernTerrain } from "./terrain";

const OUT = join(
  CLIENT_ROOT,
  "packages",
  "game-core",
  "src",
  "rules",
  "modernTerrainData.ts",
);

function render(javaPath: string): string {
  const entries = readModernTerrain(javaPath);
  const revisions = [...new Set(entries.map((e) => e.revision))].sort();
  const lines = entries.map(
    (e) => `  "${encodeEntry(e, revisions.indexOf(e.revision))}",`,
  );
  return `/**
 * GENERADO por \`tools/rules-ref/src/gen-terrain.ts\` desde
 * \`Demonis/02-game/src/area/map/ModernTerrainData.java\` (servidor 1.8.102). No editar a mano.
 * Formato: \`tools/rules-ref/src/terrain.ts\` (\`encodeEntry\`); lo lee \`modernTerrain.ts\`.
 * ${entries.length} mapas.
 */

export const MODERN_TERRAIN_REVISIONS: readonly string[] = [
${revisions.map((r) => `  "${r}",`).join("\n")}
];

export const MODERN_TERRAIN_MAPS: readonly string[] = [
${lines.join("\n")}
];
`;
}

function main(): void {
  const args = process.argv.slice(2);
  const javaPath = join(
    demonisDir(args),
    "02-game",
    "src",
    "area",
    "map",
    "ModernTerrainData.java",
  );
  const text = render(javaPath);
  if (args.includes("--check")) {
    const current = readFileSync(OUT, "utf8");
    if (current !== text) {
      process.stderr.write(
        "modernTerrainData.ts no coincide con ModernTerrainData.java\n",
      );
      process.exit(1);
    }
    process.stdout.write("modernTerrainData.ts al día\n");
    return;
  }
  writeFileSync(OUT, text);
  process.stdout.write(`${OUT} (${text.length} bytes)\n`);
}

main();
