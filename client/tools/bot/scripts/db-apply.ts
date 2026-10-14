/**
 * db-apply <fichero.sql> [--db demonis_login] (sprint 01 T3.2).
 * Ejecuta `docker exec -i demonis-mariadb sh -c 'mariadb -uroot
 * -p"$MARIADB_ROOT_PASSWORD" <db>'` pasando el fichero por stdin; muestra la
 * salida y devuelve el codigo del hijo. La contrasena de root la lee el sh del
 * contenedor: nunca aparece en pantalla ni en logs.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function buildDockerExecArgs(db: string): string[] {
  return [
    "exec",
    "-i",
    "demonis-mariadb",
    "sh",
    "-c",
    `mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" ${db}`,
  ];
}

export function parseArgs(argv: string[]): { file: string; db: string } {
  let file: string | null = null;
  let db = "demonis_login";
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--db") {
      const v = argv[++i];
      if (v === undefined) throw new Error("--db necesita un valor");
      db = v;
    } else if (a !== undefined && !a.startsWith("--")) {
      file = a;
    } else {
      throw new Error(`argumento desconocido: ${a}`);
    }
  }
  if (file === null)
    throw new Error("uso: db-apply <fichero.sql> [--db demonis_login]");
  return { file, db };
}

export function main(argv: string[]): number {
  const { file, db } = parseArgs(argv);
  const sql = readFileSync(file);
  const res = spawnSync("docker", buildDockerExecArgs(db), {
    input: sql,
    stdio: ["pipe", "inherit", "inherit"],
  });
  if (res.error) {
    console.error(`db-apply: no se pudo ejecutar docker: ${res.error.message}`);
    return 1;
  }
  return res.status ?? 1;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.exit(main(process.argv.slice(2)));
}
