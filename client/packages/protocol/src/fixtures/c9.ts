/**
 * Formato de fixture C9 (docs/CONTRACTS.md C9 + ampliacion del sprint 01).
 * Una linea JSON por paquete: {"t":ms,"dir":"in"|"out","s":"h1","ch":"login"|"game","line":"..."}
 * Puro: sin node:* ni DOM; lo usan el oraculo, el bot, ReplayTransport y los tests golden.
 */

export type FixtureDir = "in" | "out";
export type FixtureChannel = "login" | "game";

export interface FixtureRecord {
  t: number;
  dir: FixtureDir;
  s: string;
  ch?: FixtureChannel;
  line: string;
}

const C9_KEYS = new Set(["t", "dir", "s", "ch", "line"]);
const IPV4 = /\b\d{1,3}(?:\.\d{1,3}){3}\b/g;
const ALLOWED_IPS = new Set(["127.0.0.1", "0.0.0.0"]);
const REDACTED = "<REDACTED>";

/** Parsea una linea .jsonl. Lanza Error con la posicion si el JSON no es valido. */
export function parseRecord(jsonLine: string): FixtureRecord {
  let value: unknown;
  try {
    value = JSON.parse(jsonLine);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const pos = /position (\d+)/.exec(msg);
    throw new Error(
      `C9: JSON invalido${pos ? ` en la columna ${pos[1]}` : ""}: ${msg}`,
    );
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("C9: el registro no es un objeto");
  }
  const r = value as Record<string, unknown>;
  for (const key of Object.keys(r)) {
    if (!C9_KEYS.has(key)) throw new Error(`C9: clave desconocida "${key}"`);
  }
  if (typeof r.t !== "number" || !Number.isInteger(r.t) || r.t < 0) {
    throw new Error('C9: campo "t" debe ser un entero >= 0');
  }
  if (r.dir !== "in" && r.dir !== "out") {
    throw new Error('C9: campo "dir" debe ser "in" o "out"');
  }
  if (typeof r.s !== "string" || r.s === "") {
    throw new Error('C9: campo "s" debe ser una cadena no vacia');
  }
  if (r.ch !== undefined && r.ch !== "login" && r.ch !== "game") {
    throw new Error('C9: campo "ch" debe ser "login" o "game"');
  }
  if (typeof r.line !== "string") {
    throw new Error('C9: campo "line" debe ser una cadena');
  }
  const rec: FixtureRecord = { t: r.t, dir: r.dir, s: r.s, line: r.line };
  if (r.ch !== undefined) rec.ch = r.ch;
  return rec;
}

/** Serializa con las claves en orden t,dir,s,ch,line y sin espacios. */
export function serializeRecord(r: FixtureRecord): string {
  const o =
    r.ch === undefined
      ? { t: r.t, dir: r.dir, s: r.s, line: r.line }
      : { t: r.t, dir: r.dir, s: r.s, ch: r.ch, line: r.line };
  return JSON.stringify(o);
}

/**
 * Anonimiza antes de escribir a disco. Reglas exactas del sprint 01 (T2), en orden:
 * 1. out `#1...` -> `#1<REDACTED>` (contrasena cifrada, Password.java:8-19).
 * 2. out `AD<id>|...` -> `AD<id>|<REDACTED>` (respuesta secreta de borrado).
 * 3. in `Im...`: toda IPv4 -> `0.0.0.0` (Im0152/Im0153, Player.java:2437-2439).
 * 4. Cada extraSecrets de longitud >= 3 -> `<REDACTED>` en cualquier line, solo como token
 *    completo (sin letra ni cifra pegada a los lados): la contrasena `dctest` no debe
 *    borrar el nombre de la cuenta `dctest1`.
 */
export function anonymizeRecord(
  r: FixtureRecord,
  extraSecrets: readonly string[] = [],
): FixtureRecord {
  let line = r.line;
  if (r.dir === "out" && line.startsWith("#1")) {
    line = `#1${REDACTED}`;
  } else if (r.dir === "out") {
    const ad = /^AD(\d+)\|/.exec(line);
    if (ad) line = `AD${ad[1]}|${REDACTED}`;
  }
  if (r.dir === "in" && line.startsWith("Im")) {
    line = line.replace(IPV4, "0.0.0.0");
  }
  for (const secret of extraSecrets) {
    if (secret.length < 3) continue;
    const escaped = secret.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    line = line.replace(
      new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "gu"),
      REDACTED,
    );
  }
  return line === r.line ? r : { ...r, line };
}

/**
 * Lista de problemas del registro (vacia si esta bien). Comprueba las claves,
 * que no queden secretos sin anonimizar y que no haya IPv4 externas.
 */
export function lintRecord(r: FixtureRecord): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(r.t) || r.t < 0)
    problems.push('campo "t" debe ser un entero >= 0');
  if (r.dir !== "in" && r.dir !== "out")
    problems.push('campo "dir" debe ser "in" o "out"');
  if (typeof r.s !== "string" || r.s === "") problems.push('campo "s" vacio');
  if (r.ch !== undefined && r.ch !== "login" && r.ch !== "game") {
    problems.push('campo "ch" debe ser "login" o "game"');
  }
  if (typeof r.line !== "string") {
    problems.push('campo "line" debe ser una cadena');
    return problems;
  }
  if (r.line.includes("\0")) problems.push('campo "line" contiene \\0');
  if (r.line.includes("\n")) problems.push('campo "line" contiene \\n');
  // La contraseña solo la envía el cliente (regla 1 de anonymizeRecord): en las líneas `in`, `#1`
  // es dato normal (efectos de objeto como `f186#64#0#0#0d0+0` en `ASK`, `OAK`...).
  let i = r.dir === "out" ? r.line.indexOf("#1") : -1;
  while (i !== -1) {
    if (!r.line.startsWith(REDACTED, i + 2)) {
      problems.push("contrasena #1 sin anonimizar");
      break;
    }
    i = r.line.indexOf("#1", i + 2 + REDACTED.length);
  }
  for (const m of r.line.matchAll(IPV4)) {
    const ip = m[0];
    if (!ALLOWED_IPS.has(ip))
      problems.push(`IPv4 externa sin anonimizar: ${ip}`);
  }
  return problems;
}
