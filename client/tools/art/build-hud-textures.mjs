// Genera packages/ui/src/hud/hudTextures.generated.ts desde hud-textures.tx.js con loom (skill de
// Claude Code, fuera del repo) e ImageMagick: hornea la luz (albedo x sombreado del relieve x AO) y
// guarda WebP como data: URI. Uso: node tools/art/build-hud-textures.mjs
// La ruta de loom sale de LOOM (por defecto ~/.claude/skills/loom/bin/loom.js).
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const loom =
  process.env.LOOM ?? join(homedir(), ".claude/skills/loom/bin/loom.js");
// Material, lado final en px y luz: el pergamino casi sin sombra para que el texto se lea igual.
const MATERIALS = [
  { key: "wood", name: "hud_wood", size: 256, shade: ["-level", "25%,100%"] },
  {
    key: "parchment",
    name: "hud_parchment",
    size: 384,
    shade: ["+level", "88%,100%"],
    modulate: "104,90",
  },
];
const work = mkdtempSync(join(tmpdir(), "hud-textures-"));
try {
  const source = join(work, "hud-textures.tx.js");
  writeFileSync(source, readFileSync(join(here, "hud-textures.tx.js")));
  execFileSync("node", [loom, "build", source], {
    cwd: work,
    stdio: "inherit",
  });
  const lines = MATERIALS.map(({ key, name, size, shade, modulate }) => {
    const dir = join(work, "out", name);
    const shadeFile = join(work, `${name}-shade.png`);
    const out = join(work, `${name}.webp`);
    execFileSync("magick", [
      join(dir, `${name}_height.png`),
      "-shade",
      "135x55",
      "-auto-level",
      ...shade,
      shadeFile,
    ]);
    execFileSync("magick", [
      join(dir, `${name}_albedo.png`),
      shadeFile,
      "-compose",
      "multiply",
      "-composite",
      join(dir, `${name}_ao.png`),
      "-compose",
      "multiply",
      "-composite",
      ...(modulate === undefined ? [] : ["-modulate", modulate]),
      "-resize",
      `${size}x${size}`,
      "-quality",
      "85",
      out,
    ]);
    return `  ${key}: { src: "data:image/webp;base64,${readFileSync(out).toString("base64")}", size: ${size} },`;
  });
  const target = resolve(
    here,
    "../../packages/ui/src/hud/hudTextures.generated.ts",
  );
  writeFileSync(
    target,
    `// Generado por tools/art/build-hud-textures.mjs desde tools/art/hud-textures.tx.js. No editar a mano.\n` +
      `export const HUD_TEXTURES = {\n${lines.join("\n")}\n} as const;\n`,
  );
  console.log(`hud-textures: ${MATERIALS.length} texturas en ${target}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
