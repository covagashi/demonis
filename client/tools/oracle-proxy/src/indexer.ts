/**
 * `oracle-proxy index <dir>` (sprint 01 T6.2): genera INDEX.md con la tabla
 * fichero -> prefijos de paquete distintos que contiene.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parseRecord } from "@dc/protocol";
import { collectJsonl } from "./lint";

export function packetPrefix(line: string): string {
  const m = /^[#A-Za-z]+/.exec(line);
  return m ? m[0] : line;
}

export function buildIndex(dir: string): string {
  const files = collectJsonl([dir]);
  const rows: string[] = [];
  for (const file of files) {
    const prefixes = new Set<string>();
    for (const text of readFileSync(file, "utf8").split("\n")) {
      if (text.trim() === "") continue;
      try {
        prefixes.add(packetPrefix(parseRecord(text).line));
      } catch {
        prefixes.add("(linea invalida)");
      }
    }
    const rel = relative(dir, file).split("\\").join("/");
    rows.push(
      `| \`${rel}\` | ${[...prefixes]
        .sort()
        .map((p) => `\`${p}\``)
        .join(" ")} |`,
    );
  }
  const body = rows.length === 0 ? "| (sin ficheros) | |" : rows.join("\n");
  return `# Indice de goldens\n\nGenerado por \`oracle-proxy index\`. Origen de cada captura: T5 del sprint 01.\n\n| Fichero | Prefijos |\n|---|---|\n${body}\n`;
}

export function writeIndex(dir: string): string {
  const md = buildIndex(dir);
  const out = join(dir, "INDEX.md");
  writeFileSync(out, md, "utf8");
  return out;
}
