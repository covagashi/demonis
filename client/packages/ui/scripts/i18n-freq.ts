/**
 * Frecuencia de los mensajes `Im<tipo><id>` recibidos en los goldens y escenarios (sprint 30,
 * T5). Lista las 60 claves `lang` más frecuentes (`INFOS_<id>`, `ERROR_<id>`, `PVP_<id>`,
 * `GUILD_<id>`) con su texto en `assets-out/lang/es/lang.json`: entrada de T9 (traducciones de
 * `lang-overrides/es.json`).
 *
 * Uso: tsx packages/ui/scripts/i18n-freq.ts [--out <fichero.md>]
 * Sin `--out` escribe en client/sprints/reports/sprint-30-t5-freq.md.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PREFIX = ["INFOS_", "ERROR_", "PVP_", "GUILD_"] as const;

/** Ficheros .jsonl de una carpeta, recursivamente. */
function jsonlFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...jsonlFiles(path));
    else if (entry.name.endsWith(".jsonl")) out.push(path);
  }
  return out.sort();
}

/** Claves `lang` de las líneas `Im…` recibidas (`dir: "in"`, canal game). */
export function countInfoKeys(lines: Iterable<string>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const raw of lines) {
    if (raw.trim() === "") continue;
    let entry: { dir?: string; line?: string };
    try {
      entry = JSON.parse(raw) as { dir?: string; line?: string };
    } catch {
      continue;
    }
    if (entry.dir !== "in" || !entry.line?.startsWith("Im")) continue;
    for (const part of entry.line.slice(2).split("|")) {
      const m = /^([0-3])(\d+)/.exec(part);
      if (m === null) continue;
      const key = `${PREFIX[Number(m[1])]}${m[2]}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return counts;
}

function main(args: string[]): void {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
  const outIndex = args.indexOf("--out");
  const out =
    outIndex === -1
      ? join(root, "sprints/reports/sprint-30-t5-freq.md")
      : resolve(args[outIndex + 1] ?? "");
  const files = [
    ...jsonlFiles(join(root, "fixtures/golden")),
    ...jsonlFiles(join(root, "fixtures/scenarios")),
  ];
  const lines: string[] = [];
  for (const file of files)
    lines.push(...readFileSync(file, "utf8").split("\n"));
  const counts = countInfoKeys(lines);
  const lang = JSON.parse(
    readFileSync(join(root, "assets-out/lang/es/lang.json"), "utf8"),
  ) as Record<string, string>;
  const top = [...counts]
    .sort(
      (a, b) =>
        b[1] - a[1] || a[0].localeCompare(b[0], "en", { numeric: true }),
    )
    .slice(0, 60);
  const rows = top.map(
    ([key, n], i) =>
      `| ${i + 1} | \`${key}\` | ${n} | ${(lang[key] ?? "(sin texto)").replace(/\s+/g, " ").replace(/\|/g, "\\|")} |`,
  );
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  writeFileSync(
    out,
    [
      "# Sprint 30, T5: frecuencia de mensajes `Im` en los goldens",
      "",
      `Generado por \`pnpm --filter @dc/ui i18n:freq\` sobre ${files.length} ficheros de \`fixtures/golden\` y \`fixtures/scenarios\`.`,
      `Mensajes \`Im\` recibidos: ${total}; claves distintas: ${counts.size}. Texto de \`assets-out/lang/es/lang.json\` (sin overrides).`,
      `Entrada de T9: traducir estas ${top.length} claves (hasta 60; los goldens solo traen ${counts.size} distintas) en \`packages/ui/src/i18n/lang-overrides/es.json\`.`,
      "",
      "| # | Clave | Veces | Texto en `lang/es` |",
      "| --- | --- | --- | --- |",
      ...rows,
      "",
    ].join("\n"),
  );
  console.log(`i18n:freq: ${counts.size} claves, informe en ${out}`);
}

if (
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main(process.argv.slice(2));
}
