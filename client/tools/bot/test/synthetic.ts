/**
 * Sesiones C9 sintéticas para los tests del bot, mientras `fixtures/golden/` esté vacío
 * (sprint 01 PARCIAL). Siguen la secuencia de docs/research/01-protocolo.md §2.1 y §3.1 con
 * las líneas de ejemplo del sprint 03.
 */

import type { FixtureRecord } from "@dc/protocol";

export const KEY = "abcdefghijklmnopqrstuvwxyzabcdef";

export interface SyntheticOptions {
  /** Entrada `AH` (sin el prefijo). Por defecto un servidor offline (1) y uno en línea (2). */
  servers?: string;
  /** Línea que sigue a las credenciales en lugar de `AlK1` (por ejemplo `AlEf`). */
  verdict?: string;
  /** Respuesta a `AX<id>`. */
  selected?: string;
  /** Respuesta a `AT<ticket>`. */
  ticketReply?: string;
  /** Líneas finales del game tras `AV0`. */
  tail?: string[];
  session?: string;
}

export function syntheticLogin(opts: SyntheticOptions = {}): FixtureRecord[] {
  const s = opts.session ?? "h1";
  const verdict = opts.verdict ?? "AlK1";
  const failed = verdict.startsWith("AlE");
  let t = 0;
  const recs: FixtureRecord[] = [];
  const add = (
    dir: "in" | "out",
    ch: "login" | "game",
    line: string,
    dt = 10,
  ): void => {
    t += dt;
    recs.push({ t, dir, s, ch, line });
  };

  add(
    "in",
    "login",
    '<?xml version="1.0"?><cross-domain-policy></cross-domain-policy>',
    0,
  );
  add("in", "login", `HC${KEY}`);
  add("out", "login", "1.43.7e|es");
  add("out", "login", "dctest1");
  add("out", "login", "#1<REDACTED>");
  add("out", "login", "Af");
  if (failed) {
    add("in", "login", verdict);
    return recs;
  }
  add("in", "login", "Af0|0|0|1|-1");
  add("in", "login", "AdDcuno");
  add("in", "login", "Ac0");
  add("in", "login", `AH${opts.servers ?? "1;0;110;1|2;1;110;1"}`);
  add("in", "login", verdict);
  add("in", "login", "AQDOFUS?");
  add("out", "login", "Ax");
  add("in", "login", "AxK86400000|2,1");
  add("out", "login", "AX2");
  add("in", "login", opts.selected ?? "AYK127.0.0.1:15555;17");
  if (!(opts.selected ?? "AYK").startsWith("AYK")) return recs;

  add("in", "game", "HG");
  add("out", "game", "AT17");
  add("in", "game", opts.ticketReply ?? "ATK0");
  if ((opts.ticketReply ?? "ATK0") !== "ATK0") return recs;
  add("out", "game", "AV");
  add("out", "game", "Ages");
  add("out", "game", "AL");
  add("in", "game", "AV0");
  for (const line of opts.tail ?? [
    "ALK86400000|1|38;Dcuno;1;80;-1;-1;-1;,,,,;0;2;0",
  ]) {
    add("in", "game", line);
  }
  return recs;
}
