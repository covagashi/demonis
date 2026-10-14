/**
 * maps-dump <id,id,...> [--out <fichero.json>] (sprint 01 T7).
 * Ejecuta el SELECT documentado en el sprint contra demonis-mariadb y emite un
 * array JSON de filas (misma forma que test/data/map-10000.json) para
 * `probe-gd --db`. Requiere docker; no se usa en tests.
 */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function buildQuery(ids: number[]): string {
  return (
    'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" -N -B -e "SELECT ' +
    "id,date,width,heigth,bgID,musicID,ambianceID,outDoor,capabilities,\\`key\\`,mapData " +
    `FROM demonis_game.maps WHERE id IN (${ids.join(",")})"`
  );
}

export interface DumpRow {
  mapId: number;
  date: string;
  width: number;
  heigth: number;
  bgID: number;
  musicID: number;
  ambianceID: number;
  outDoor: number;
  capabilities: number;
  key: string;
  mapData: string;
}

export function parseTsv(out: string): DumpRow[] {
  const rows: DumpRow[] = [];
  for (const line of out.split("\n")) {
    if (line.trim() === "") continue;
    const f = line.split("\t");
    const g = (i: number): string => f[i] ?? "";
    rows.push({
      mapId: Number(g(0)),
      date: g(1),
      width: Number(g(2)),
      heigth: Number(g(3)),
      bgID: Number(g(4)),
      musicID: Number(g(5)),
      ambianceID: Number(g(6)),
      outDoor: Number(g(7)),
      capabilities: Number(g(8)),
      key: g(9),
      mapData: g(10),
    });
  }
  return rows;
}

export function main(argv: string[]): number {
  const pos: string[] = [];
  let out: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--out") {
      const v = argv[++i];
      if (v === undefined) {
        console.error("--out necesita un valor");
        return 1;
      }
      out = v;
    } else if (a !== undefined) {
      pos.push(a);
    }
  }
  const ids = (pos[0] ?? "")
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n));
  if (ids.length === 0) {
    console.error("uso: maps-dump <id,id,...> [--out <fichero.json>]");
    return 1;
  }
  const res = spawnSync(
    "docker",
    ["exec", "demonis-mariadb", "sh", "-c", buildQuery(ids)],
    {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  if (res.error) {
    console.error(
      `maps-dump: no se pudo ejecutar docker: ${res.error.message}`,
    );
    return 1;
  }
  if (res.status !== 0) {
    console.error(res.stderr);
    return res.status ?? 1;
  }
  const json = `${JSON.stringify(parseTsv(res.stdout), null, 2)}\n`;
  if (out) {
    writeFileSync(out, json, "utf8");
    console.log(`OK ${out}`);
  } else {
    process.stdout.write(json);
  }
  return 0;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.exit(main(process.argv.slice(2)));
}
