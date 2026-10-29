// Genera packages/ui/src/hud/MenuButtons/artIcons.generated.ts desde hud-icons.vx.js con vex
// (skill de Claude Code, fuera del repo). Uso: node tools/art/build-hud-icons.mjs
// La ruta de vex sale de VEX (por defecto ~/.claude/skills/vex/bin/vex.js).
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const vex = process.env.VEX ?? join(homedir(), ".claude/skills/vex/bin/vex.js");
const NAMES = [
  "heroes",
  "character",
  "spells",
  "inventory",
  "jobs",
  "quests",
  "worldMap",
  "friends",
  "guild",
  "options",
];
const work = mkdtempSync(join(tmpdir(), "hud-icons-"));
try {
  const source = join(work, "hud-icons.vx.js");
  writeFileSync(source, readFileSync(join(here, "hud-icons.vx.js")));
  execFileSync("node", [vex, "build", source, "--only", NAMES.join(",")], {
    cwd: work,
    stdio: "inherit",
  });
  const lines = NAMES.map((name) => {
    const svg = readFileSync(
      join(work, "out/sprites", `${name}.svg`),
      "utf8",
    ).trim();
    return `  ${name}: "data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}",`;
  });
  const out = resolve(
    here,
    "../../packages/ui/src/hud/MenuButtons/artIcons.generated.ts",
  );
  writeFileSync(
    out,
    `// Generado por tools/art/build-hud-icons.mjs desde tools/art/hud-icons.vx.js. No editar a mano.\n` +
      `export const MENU_ART = {\n${lines.join("\n")}\n} as const;\n`,
  );
  console.log(`hud-icons: ${NAMES.length} iconos en ${out}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
