/**
 * java-candidates  (sprint 32, T1, paso 3)
 *
 * Comprobación cruzada con el Java de Demonis: busca en `../Demonis/02-game/src` las cadenas
 * literales de envío (`send(`, `GAME_SEND_*`, `SocketManager.send`, `write(`, `StringBuilder("`) y
 * lista los prefijos de 2 o 3 caracteres que no están en el catálogo (`docs/parity/server-packets.json`)
 * ni en `PACKET_TABLE`. Son candidatos para revisar a mano: no entran solos en la tabla.
 *
 * Uso: `pnpm exec tsx tools/bot/scripts/parity/javaCandidates.ts [carpeta del Java]`.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { PACKET_TABLE } from "@dc/protocol";

const ROOT = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "..",
);

function javaFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...javaFiles(full));
    else if (entry.name.endsWith(".java")) found.push(full);
  }
  return found.sort();
}

const SEND_RE =
  /(?:send|write|StringBuilder|sendPacket|GAME_SEND_\w+)\s*\(\s*(?:\w+\s*,\s*)?"([^"\\]{2,})/g;

function related(a: string, b: string): boolean {
  return a.startsWith(b) || b.startsWith(a);
}

export interface Candidate {
  prefix: string;
  count: number;
  example: string;
}

export function findCandidates(
  javaRoot: string,
  known: readonly string[],
): Candidate[] {
  const byPrefix = new Map<string, Candidate>();
  for (const file of javaFiles(javaRoot)) {
    const lines = readFileSync(file, "utf8").split("\n");
    lines.forEach((text, index) => {
      for (const m of text.matchAll(SEND_RE)) {
        const literal = m[1] ?? "";
        // Mensajes de texto y registros: palabras largas o con espacios al principio.
        const run = /^[A-Za-zÑ]+/.exec(literal)?.[0] ?? "";
        if (run.length < 2 || (run.length >= 4 && /[a-z]{3}/.test(run)))
          continue;
        if (/\s/.test(literal.slice(0, 12))) continue;
        const prefix = literal.slice(0, 3).replace(/[^A-Za-zÑ0-9]+$/, "");
        if (prefix.length < 2) continue;
        if (known.some((k) => related(prefix, k))) continue;
        const prev = byPrefix.get(prefix);
        if (prev) prev.count += 1;
        else {
          byPrefix.set(prefix, {
            prefix,
            count: 1,
            example: `${relative(javaRoot, file)}:${index + 1}`,
          });
        }
      }
    });
  }
  return [...byPrefix.values()].sort((a, b) => (a.prefix < b.prefix ? -1 : 1));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const javaRoot =
    process.argv[2] ?? join(ROOT, "..", "Demonis", "02-game", "src");
  if (!existsSync(javaRoot)) {
    console.error(`no existe ${javaRoot}`);
    process.exit(3);
  }
  const catalog: { prefix: string }[] = JSON.parse(
    readFileSync(join(ROOT, "docs", "parity", "server-packets.json"), "utf8"),
  );
  const known = [
    ...catalog.map((r) => r.prefix),
    ...PACKET_TABLE.map((e) => e.prefix),
  ];
  for (const c of findCandidates(javaRoot, known)) {
    console.log(`${c.prefix}\t${c.count}\t${c.example}`);
  }
}
