/**
 * export-modern-spell-ids [--out <fichero>] (sprint 28, T4).
 *
 * Lee de la BD local (`docker exec demonis-mariadb`, como `db-apply.ts`) los 154 hechizos de las
 * clases modernas (`demonis_login.demonis_modern_spell_definition`: `demonis_spell_id`,
 * `demonis_class_id`, `spell_name`, `source_position`) con su id de cliente
 * (`demonis_modern_spell_legacy_bridge.legacy_spell_id`, el que viaja en `SL`) y escribe la
 * fixture versionada `tools/pipeline/test/fixtures/modern-spell-ids.json`. La lee solo el test
 * `demonis-modern-spells.rc.test.ts`; el runtime nunca consulta la BD.
 */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_OUT = path.resolve(
  here,
  "../../pipeline/test/fixtures/modern-spell-ids.json",
);

export const QUERY = [
  "SELECT d.demonis_spell_id, d.demonis_class_id, d.spell_name,",
  "b.legacy_spell_id, d.source_position",
  "FROM demonis_modern_spell_definition d",
  "LEFT JOIN demonis_modern_spell_legacy_bridge b ON b.source_spell_id = d.source_spell_id",
  "ORDER BY d.demonis_class_id, d.source_position, d.demonis_spell_id",
].join(" ");

export interface ModernSpellIdRow {
  /** `demonis_spell_id` de la BD (13386...) */
  demonisSpellId: number;
  classId: number;
  name: string;
  /** id del cliente (21001...): `legacy_spell_id` del puente; `null` si no tiene */
  legacySpellId: number | null;
  /** `source_position` (1 a 22) */
  position: number | null;
}

export interface ModernSpellIdsFixture {
  schema: 1;
  source: string;
  spells: ModernSpellIdRow[];
}

const int = (v: string | undefined): number | null =>
  v === undefined || v === "" || v === "NULL" ? null : Number(v);

/** Filas de `mariadb -N -B -r` (separadas por tabulador) a la fixture. */
export function parseRows(tsv: string): ModernSpellIdRow[] {
  const rows: ModernSpellIdRow[] = [];
  for (const line of tsv.split("\n")) {
    if (line.trim() === "") continue;
    const [id, cls, name, legacy, position] = line.split("\t");
    const demonisSpellId = int(id);
    const classId = int(cls);
    if (demonisSpellId === null || classId === null) {
      throw new Error(`fila sin id o sin clase: ${line}`);
    }
    rows.push({
      demonisSpellId,
      classId,
      name: name ?? "",
      legacySpellId: int(legacy),
      position: int(position),
    });
  }
  return rows;
}

/** JSON con dos espacios, una fila por hechizo y final de línea LF. */
export function formatFixture(rows: ModernSpellIdRow[]): string {
  const fixture: ModernSpellIdsFixture = {
    schema: 1,
    source:
      "demonis_login.demonis_modern_spell_definition + demonis_modern_spell_legacy_bridge",
    spells: rows,
  };
  return `${JSON.stringify(fixture, null, 2)}\n`;
}

export function main(argv: string[]): number {
  let out = DEFAULT_OUT;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--out") {
      const v = argv[++i];
      if (v === undefined) throw new Error("--out necesita un valor");
      out = path.resolve(v);
    } else {
      throw new Error(`argumento desconocido: ${a}`);
    }
  }
  const res = spawnSync(
    "docker",
    [
      "exec",
      "-i",
      "demonis-mariadb",
      "sh",
      "-c",
      `mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" --default-character-set=utf8mb4 -N -B -r demonis_login`,
    ],
    { input: QUERY, encoding: "utf8" },
  );
  if (res.error) {
    console.error(
      `export-modern-spell-ids: no se pudo ejecutar docker: ${res.error.message}`,
    );
    return 1;
  }
  if (res.status !== 0) {
    console.error(res.stderr);
    return res.status ?? 1;
  }
  const rows = parseRows(res.stdout);
  writeFileSync(out, formatFixture(rows));
  console.log(`export-modern-spell-ids: ${rows.length} hechizos en ${out}`);
  return 0;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.exit(main(process.argv.slice(2)));
}
