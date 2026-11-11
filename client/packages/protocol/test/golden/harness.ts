import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { type FixtureRecord, parseRecord } from "../../src/fixtures/c9";
import {
  PACKET_TABLE,
  parseServer,
  type ServerPacket,
} from "../../src/registry";
import { matchEmitCases } from "./emit-cases";

/** Lineas `.jsonl` de un golden a registros C9 (ignora lineas en blanco). */
export function parseGoldenFile(raw: string): FixtureRecord[] {
  return raw
    .split("\n")
    .map((l) => l.replace(/\r$/, ""))
    .filter((l) => l.trim() !== "")
    .map((l) => parseRecord(l));
}

/**
 * Registros `in` parseados en orden. El contexto es el por defecto salvo `exchangeType` (`ECK` hasta `EV`, sprint 22 T3) y `fighting`, que se deriva
 * del propio fichero y por sesión (`s`), como hace la sesión (`fight !== null`): pasa a `true` con un `GJK` y a
 * `false` con el `GDM` del mapa al que se vuelve (o con `GV`), no con `GE` (sprint 17).
 */
export function parseInLines(
  records: readonly FixtureRecord[],
): { line: string; packet: ServerPacket }[] {
  // Una captura puede mezclar varias sesiones (`s`: h1, h2, h3...); cada una tiene su propio
  // estado de pelea e intercambio. Con uno global, el `GM` de mapa que recibe un espectador en
  // el mapa se leería como `GM` de pelea porque otra sesión ya entró en ella.
  const fightingBySession = new Map<string, boolean>();
  const exchangeBySession = new Map<string, number>();
  const parsed: { line: string; packet: ServerPacket }[] = [];
  for (const r of records) {
    if (r.dir !== "in") continue;
    const fighting = fightingBySession.get(r.s) ?? false;
    const exchangeType = exchangeBySession.get(r.s);
    const ctx =
      exchangeType === undefined
        ? { ...DEFAULT_PARSE_CONTEXT, fighting }
        : { ...DEFAULT_PARSE_CONTEXT, fighting, exchangeType };
    const packet = parseServer(r.line, ctx);
    parsed.push({ line: r.line, packet });
    if (packet.kind === "exchange.create")
      exchangeBySession.set(r.s, packet.type);
    else if (packet.kind === "exchange.leave") exchangeBySession.delete(r.s);
    if (packet.kind === "fight.join") fightingBySession.set(r.s, true);
    else if (packet.kind === "map.data" || packet.kind === "fight.leave") {
      fightingBySession.set(r.s, false);
    }
  }
  return parsed;
}

/**
 * Excepciones firmadas: lineas `in` que dan `malformed` por su orden en la captura y no por el
 * formato. En una reincorporacion (`GJK` estado 3) Demonis manda un primer `GM` en formato de
 * pelea antes del `GJK3`, cuando la sesion aun no esta en pelea (`docs/backlog.md`, sprint 17 T7);
 * el `GM` que repite despues del `GJK3` si se parsea. Clave = ruta relativa a `fixtures/golden`.
 * (El `EmK+` del modo venta del HDV que T1 del sprint 25 tenia aqui lo implementa su T2.)
 */
export const KNOWN_MALFORMED: Readonly<Record<string, readonly RegExp[]>> = {
  "fight/rejoin.jsonl": [/^"GM\|\+\d+;.*GM\.accessories\[12\]\[0\]/],
  // Sprint 53: el defensor del recaudador recibe el `GM` de mapa (formato fuera de pelea, nivel en
  // `alineación,0,grado,nivel+id`) antes de su `GV`, cuando su sesión aún está en pelea. Es el orden
  // del servidor; la sesión descarta esa línea y el `GM` se repite después del `GDM`.
  "guild/collector-defense.jsonl": [/^"GM\|\+\d+;.*GM\.level\[8\]/],
};

/** Descripcion de cada linea `in` que dio `malformed` (vacio = todo bien). */
export function malformedInLines(
  records: readonly FixtureRecord[],
  allowed: readonly RegExp[] = [],
): string[] {
  const problems: string[] = [];
  for (const { line, packet } of parseInLines(records)) {
    if (packet.kind === "malformed") {
      const text = `${JSON.stringify(line)}: ${packet.error}`;
      if (!allowed.some((re) => re.test(text))) problems.push(text);
    }
  }
  return problems;
}

/** Lineas `in` con prefijo registrado que dieron `unknown` (vacio = todo bien). */
export function registeredButUnknown(
  records: readonly FixtureRecord[],
): string[] {
  return parseInLines(records)
    .filter(
      ({ line, packet }) =>
        packet.kind === "unknown" &&
        PACKET_TABLE.some((entry) => line.startsWith(entry.prefix)),
    )
    .map(({ line }) => JSON.stringify(line));
}

/**
 * Lineas `out` que no se reemiten byte a byte (vacio = todo bien). Se saltan las credenciales
 * redactadas; las que no casan con ningun caso no cuentan; las que casan con dos o mas casos
 * son un error de `EMIT_CASES`.
 */
export function emitMismatches(records: readonly FixtureRecord[]): string[] {
  const problems: string[] = [];
  for (const r of records) {
    if (r.dir !== "out" || r.line.includes("#1<REDACTED>")) continue;
    const found = matchEmitCases(r.line);
    if (found.length > 1) {
      const names = found.map((f) => f.emitCase.name).join(", ");
      problems.push(
        `${JSON.stringify(r.line)}: EMIT_CASES solapados (${names})`,
      );
      continue;
    }
    const [hit] = found;
    if (hit === undefined) continue;
    let rebuilt: string;
    try {
      rebuilt = hit.emitCase.build(hit.match);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      problems.push(
        `${JSON.stringify(r.line)}: ${hit.emitCase.name} lanzo ${msg}`,
      );
      continue;
    }
    if (rebuilt !== r.line) {
      problems.push(
        `${JSON.stringify(r.line)}: ${hit.emitCase.name} dio ${JSON.stringify(rebuilt)}`,
      );
    }
  }
  return problems;
}
