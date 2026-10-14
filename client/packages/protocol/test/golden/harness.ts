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

/** Registros `in` parseados con el contexto por defecto, en orden. */
export function parseInLines(
  records: readonly FixtureRecord[],
): { line: string; packet: ServerPacket }[] {
  return records
    .filter((r) => r.dir === "in")
    .map((r) => ({
      line: r.line,
      packet: parseServer(r.line, DEFAULT_PARSE_CONTEXT),
    }));
}

/** Descripcion de cada linea `in` que dio `malformed` (vacio = todo bien). */
export function malformedInLines(records: readonly FixtureRecord[]): string[] {
  const problems: string[] = [];
  for (const { line, packet } of parseInLines(records)) {
    if (packet.kind === "malformed") {
      problems.push(`${JSON.stringify(line)}: ${packet.error}`);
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
