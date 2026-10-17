/**
 * export-map-fixtures <id>... [--dump <demonis_game.sql>] [--out <carpeta>] (sprint 11 T1).
 *
 * Escribe `fixtures/maps/<id>.json` = `{ id, date, width, height, keyHex, mapDataHex, places,
 * sha1Plain }` con `sha1Plain` calculado con el descifrado de `@dc/game-core/rules`.
 *
 * Fuente por defecto: la BD viva (`docker exec demonis-mariadb sh -c 'mariadb -uroot
 * -p"$MARIADB_ROOT_PASSWORD" demonis_game -N -B -e "select ..."'`; la contraseña la lee el `sh`
 * del contenedor y nunca pasa por aquí). Con `--dump` lee el volcado
 * `../Demonis/00-kit/db-1.43.7/demonis_game.sql` sin arrancar Docker (mismo contenido; la tabla
 * `maps` tiene la columna `heigth`, con la errata).
 *
 * Se ejecuta con tsx (`pnpm exec tsx tools/bot/scripts/export-map-fixtures.ts 10000 6 ...`):
 * Node a secas no resuelve los imports sin extensión de los paquetes del monorepo.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath, pathToFileURL } from "node:url";

import { decryptMapData } from "@dc/game-core/rules";

export interface MapRow {
  id: number;
  date: string;
  width: number;
  height: number;
  keyHex: string;
  mapDataHex: string;
  places: string;
}

export interface MapFixture extends MapRow {
  sha1Plain: string;
}

const SELECT =
  // Va entre comillas simples en el `sh -c` del contenedor: con dobles, `key` se ejecutaría.
  "select id,date,width,heigth,`key`,mapData,places from maps where id=";

/** Argumentos de `docker exec` para leer una fila (`-N -B`: sin cabecera, separado por tabuladores). */
export function buildDockerArgs(id: number): string[] {
  return [
    "exec",
    "demonis-mariadb",
    "sh",
    "-c",
    `mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" demonis_game -N -B -e '${SELECT}${id}'`,
  ];
}

/** Interpreta una línea de `mariadb -N -B` (campos por tabulador; tabulador, salto de línea, barra invertida y NUL escapados). */
export function parseBatchRow(line: string): MapRow {
  const f = line.replace(/\r?\n$/, "").split("\t");
  if (f.length !== 7) {
    throw new Error(`se esperaban 7 columnas y llegaron ${f.length}`);
  }
  const unescapeBatch = (s: string) =>
    s.replace(/\\([\\tn0])/g, (_, c: string) =>
      c === "t" ? "\t" : c === "n" ? "\n" : c === "0" ? "\0" : "\\",
    );
  const [id, date, width, height, keyHex, mapDataHex, places] = f as [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  return {
    id: Number(id),
    date,
    width: Number(width),
    height: Number(height),
    keyHex,
    mapDataHex,
    places: unescapeBatch(places),
  };
}

/**
 * Lee los 7 primeros campos de una tupla `(id,'date',w,h,'places','key','mapData',...)` de un
 * `INSERT` de mysqldump (cadenas entre comillas simples con `\'` o `''` como escape).
 */
export function parseSqlTuple(line: string): (string | number)[] {
  const out: (string | number)[] = [];
  let i = 1; // tras el '('
  while (out.length < 7 && i < line.length) {
    if (line[i] === "'") {
      let s = "";
      i++;
      for (;;) {
        const c = line[i];
        if (c === undefined) throw new Error("cadena SQL sin cerrar");
        if (c === "\\") {
          s += line[i + 1] ?? "";
          i += 2;
        } else if (c === "'") {
          if (line[i + 1] === "'") {
            s += "'";
            i += 2;
          } else {
            i++;
            break;
          }
        } else {
          s += c;
          i++;
        }
      }
      out.push(s);
    } else {
      let j = i;
      while (j < line.length && line[j] !== "," && line[j] !== ")") j++;
      out.push(Number(line.slice(i, j)));
      i = j;
    }
    i++; // la coma
  }
  return out;
}

/** Columnas del volcado: id, date, width, heigth, places, key, mapData. */
export function rowFromSqlTuple(line: string): MapRow {
  const t = parseSqlTuple(line);
  if (t.length < 7) throw new Error("tupla incompleta");
  return {
    id: Number(t[0]),
    date: String(t[1]),
    width: Number(t[2]),
    height: Number(t[3]),
    places: String(t[4]),
    keyHex: String(t[5]),
    mapDataHex: String(t[6]),
  };
}

export function toFixture(row: MapRow): MapFixture {
  const plain = decryptMapData(row.mapDataHex, row.keyHex);
  const sha1Plain = createHash("sha1").update(plain, "latin1").digest("hex");
  return { ...row, sha1Plain };
}

/** Recorre la sección `INSERT INTO \`maps\`` del volcado y devuelve las filas pedidas. */
export async function readFromDump(
  dump: string,
  ids: readonly number[],
): Promise<Map<number, MapRow>> {
  const wanted = new Set(ids);
  const rows = new Map<number, MapRow>();
  const rl = createInterface({
    input: createReadStream(dump, { encoding: "latin1" }),
    crlfDelay: Number.POSITIVE_INFINITY,
  });
  let inMaps = false;
  for await (const line of rl) {
    if (line.startsWith("INSERT INTO `maps` VALUES")) inMaps = true;
    else if (line.startsWith("UNLOCK TABLES")) inMaps = false;
    if (!inMaps || line[0] !== "(") continue;
    const m = /^\((\d+),/.exec(line);
    const id = m ? Number(m[1]) : -1;
    if (wanted.has(id)) rows.set(id, rowFromSqlTuple(line));
    if (rows.size === wanted.size) break;
  }
  return rows;
}

function readFromDocker(id: number): MapRow {
  const res = spawnSync("docker", buildDockerArgs(id), { encoding: "latin1" });
  if (res.error) throw new Error(`docker no disponible: ${res.error.message}`);
  if (res.status !== 0) throw new Error(`docker exec falló: ${res.stderr}`);
  if (res.stdout.trim() === "") throw new Error(`el mapa ${id} no existe`);
  return parseBatchRow(res.stdout);
}

export interface Args {
  ids: number[];
  dump: string | null;
  out: string;
}

const REPO_ROOT = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
);

export function parseArgs(argv: readonly string[]): Args {
  const args: Args = {
    ids: [],
    dump: null,
    out: join(REPO_ROOT, "fixtures", "maps"),
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] as string;
    if (a === "--dump" || a === "--out") {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${a} necesita un valor`);
      if (a === "--dump") args.dump = v;
      else args.out = v;
    } else if (/^\d+$/.test(a)) {
      args.ids.push(Number(a));
    } else {
      throw new Error(`argumento desconocido: ${a}`);
    }
  }
  if (args.ids.length === 0) {
    throw new Error(
      "uso: export-map-fixtures <id>... [--dump demonis_game.sql] [--out carpeta]",
    );
  }
  return args;
}

export async function main(argv: readonly string[]): Promise<number> {
  const args = parseArgs(argv);
  const rows =
    args.dump === null
      ? new Map(args.ids.map((id) => [id, readFromDocker(id)] as const))
      : await readFromDump(args.dump, args.ids);
  mkdirSync(args.out, { recursive: true });
  for (const id of args.ids) {
    const row = rows.get(id);
    if (row === undefined)
      throw new Error(`el mapa ${id} no está en la fuente`);
    const fx = toFixture(row);
    writeFileSync(join(args.out, `${id}.json`), `${JSON.stringify(fx)}\n`);
    console.log(`OK ${id} ${fx.width}x${fx.height} sha1=${fx.sha1Plain}`);
  }
  return 0;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e: unknown) => {
      console.error(`error: ${e instanceof Error ? e.message : String(e)}`);
      process.exit(2);
    },
  );
}
