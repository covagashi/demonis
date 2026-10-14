/**
 * `oracle-proxy lint` (sprint 01 T2.4): recorre .jsonl (recursivo en
 * directorios), imprime `ruta:linea: problema` por cada error C9 y devuelve el
 * total para que el CLI salga con codigo 1 si hay problemas.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { lintRecord, parseRecord } from "@dc/protocol";

export interface LintResult {
  files: number;
  records: number;
  problems: string[];
}

export function collectJsonl(paths: string[]): string[] {
  const out: string[] = [];
  const walk = (p: string) => {
    const st = statSync(p);
    if (st.isDirectory()) {
      for (const name of readdirSync(p).sort()) walk(join(p, name));
    } else if (p.endsWith(".jsonl")) {
      out.push(p);
    }
  };
  for (const p of paths) walk(p);
  return out.sort();
}

export function lintPaths(paths: string[]): LintResult {
  const files = collectJsonl(paths);
  const problems: string[] = [];
  let records = 0;
  for (const file of files) {
    const lines = readFileSync(file, "utf8").split("\n");
    for (let i = 0; i < lines.length; i++) {
      const text = lines[i];
      if (text === undefined || text.trim() === "") continue;
      records += 1;
      try {
        const rec = parseRecord(text);
        for (const p of lintRecord(rec))
          problems.push(`${file}:${i + 1}: ${p}`);
      } catch (err) {
        problems.push(
          `${file}:${i + 1}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }
  return { files: files.length, records, problems };
}
