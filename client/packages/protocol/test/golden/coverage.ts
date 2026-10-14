import { isPolicyLine } from "../../src/framing";
import { PACKET_TABLE } from "../../src/registry";
import { parseGoldenFile } from "./harness";

/**
 * Prefijos que tienen que aparecer en las lineas `in` de los goldens (sprint 02, T7). Si falta
 * alguno, el problema es de captura del sprint 01.
 */
export const REQUIRED_PREFIXES: readonly string[] = [
  "HC",
  "AlK",
  "AlE",
  "Af",
  "Ad",
  "Ac",
  "AH",
  "AQ",
  "AxK",
  "AYK",
  "HG",
  "ATK",
  "AV",
  "ALK",
  "AAK",
  "ASK",
  "GCK",
  "GDM",
  "GDK",
  "As",
  "BN",
  "BAT",
];

export interface CoverageRow {
  /** Los 3 primeros caracteres de la linea (o la linea entera si es mas corta). */
  key: string;
  count: number;
  /** Algun prefijo de `PACKET_TABLE` es prefijo de la linea. */
  registered: boolean;
}

export interface Coverage {
  rows: CoverageRow[];
  /** Prefijos obligatorios sin ninguna linea `in` que empiece por ellos. */
  missing: string[];
  /** Tabla en texto: `prefijo | apariciones | registrado`. */
  table: string;
}

/**
 * Informe de cobertura de los goldens. `files` es ruta -> contenido `.jsonl` (la salida de
 * `import.meta.glob`). Cuenta solo las lineas `in`, sin la politica XML. Funcion pura.
 */
export function coverageTable(
  files: Readonly<Record<string, string>>,
): Coverage {
  const counts = new Map<string, { count: number; registered: boolean }>();
  const lines: string[] = [];
  for (const raw of Object.values(files)) {
    for (const record of parseGoldenFile(raw)) {
      if (record.dir !== "in" || isPolicyLine(record.line)) continue;
      lines.push(record.line);
      const key = record.line.slice(0, 3);
      const registered = PACKET_TABLE.some((e) =>
        record.line.startsWith(e.prefix),
      );
      const row = counts.get(key) ?? { count: 0, registered: false };
      row.count += 1;
      row.registered = row.registered || registered;
      counts.set(key, row);
    }
  }
  const rows = [...counts.entries()]
    .map(([key, v]): CoverageRow => ({ key, ...v }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  const missing = REQUIRED_PREFIXES.filter(
    (prefix) => !lines.some((line) => line.startsWith(prefix)),
  );
  const header = "prefijo | apariciones | registrado";
  const body = rows.map(
    (r) =>
      `${JSON.stringify(r.key)} | ${r.count} | ${r.registered ? "si" : "no"}`,
  );
  return { rows, missing, table: [header, ...body].join("\n") };
}
