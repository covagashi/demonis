/**
 * Ayudas del escenario de entrada al mundo: una sesión C9 sintética con la forma que graba el
 * bot (`pnpm bot enter --account dctest1 --record ...`), el reproductor común a la versión
 * sintética y a la real, y el aplanado del estado final para el snapshot.
 *
 * Mientras no exista `fixtures/scenarios/bot-enter-dctest1.jsonl` (PENDIENTE-SERVIDOR), el test
 * `bot-enter.test.ts` cubre la misma lógica con estos datos y `bot-enter.golden.test.ts` se
 * activa solo con el fichero real.
 */

import type { FixtureRecord } from "@dc/protocol";

import { createFakeClock } from "../../src/clock";
import { EMPTY_LANG } from "../../src/lang/types";
import { createSession } from "../../src/session/createSession";
import type { SessionState } from "../../src/state/types";
import { createReplayTransport } from "../../src/transport/replay";
import { KEY } from "../helpers";

const POLICY =
  '<?xml version="1.0"?><cross-domain-policy><allow-access-from domain="*" to-ports="*" /></cross-domain-policy>';

/** Sesión `h1` de `dctest1` (servidor 2, personaje 38 `Dcuno`), como la grabaría el bot. */
export function syntheticEnterRecords(): FixtureRecord[] {
  const records: FixtureRecord[] = [];
  let t = 0;
  const add = (
    dir: "in" | "out",
    ch: "login" | "game",
    line: string,
    dt = 12,
  ): void => {
    t += dt;
    records.push({ t, dir, s: "h1", ch, line });
  };
  add("in", "login", POLICY, 0);
  add("in", "login", `HC${KEY}`);
  add("out", "login", "1.43.7e|es");
  add("out", "login", "dctest1");
  add("out", "login", "#1<REDACTED>");
  add("out", "login", "Af");
  add("in", "login", "Af0|0|0|1|-1");
  add("in", "login", "AdDcuno");
  add("in", "login", "Ac0");
  add("in", "login", "AH1;0;110;1|2;1;110;1");
  add("in", "login", "AlK1");
  add("in", "login", "AQDOFUS?");
  add("out", "login", "Ax");
  add("in", "login", "AxK86400000|2,1");
  add("out", "login", "AX2");
  add("in", "login", "AYK127.0.0.1:15555;17");
  add("in", "game", POLICY, 0);
  add("in", "game", "HG");
  add("out", "game", "AT17");
  add("in", "game", "ATK0");
  add("out", "game", "AV");
  add("out", "game", "Ages");
  add("out", "game", "AL");
  add("in", "game", "AV0");
  add("in", "game", "ALK86400000|1|38;Dcuno;1;80;-1;-1;-1;,,,,;0;2;0");
  add("out", "game", "AS38");
  add("in", "game", "ASK|38|Dcuno|1|8|0|80|-1|-1|-1|");
  add("out", "game", "YSS1");
  add("out", "game", "GC1");
  add("in", "game", "GCK|1|Dcuno");
  add("in", "game", "GDM|10298|0802221745|3a045c1f");
  add("out", "game", "GD");
  add("out", "game", "GI");
  add("in", "game", "fC0");
  add("in", "game", "GDK");
  return records;
}

/** Las 14 primeras líneas que envía el cliente, en orden (prefijos). */
export const ENTER_SENT_PREFIXES = [
  "1.43.7e|es",
  "dctest1",
  "#1",
  "Af",
  "Ax",
  "AX2",
  "AT",
  "AV",
  "Ages",
  "AL",
  "AS",
  "YSS1",
  "GC1",
  "GD",
  "GI",
  "YEQ",
] as const;

/** Pasa el estado a datos planos: `Map` y `Set` se convierten en listas de pares. */
export function toPlain(value: unknown): unknown {
  if (value instanceof Map) {
    return [...value.entries()].map(([k, v]) => [toPlain(k), toPlain(v)]);
  }
  if (value instanceof Set) return [...value].map(toPlain);
  if (Array.isArray(value)) return value.map(toPlain);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, toPlain(v)]),
    );
  }
  return value;
}

export interface EnterScenarioResult {
  state: SessionState;
  sent: string[];
  phases: string[];
  finished: boolean;
}

/** Reproduce el escenario con `ReplayTransport` (sin esperas, con puerta) y reloj falso. */
export async function runEnterScenario(
  records: readonly FixtureRecord[],
  opts: { sessionId: string; characterId: number },
): Promise<EnterScenarioResult> {
  const clock = createFakeClock();
  const replay = createReplayTransport(records, {
    clock,
    speed: 0,
    gate: true,
  });
  const session = createSession({
    id: opts.sessionId,
    transport: replay,
    lang: EMPTY_LANG,
    clock,
  });
  const phases: string[] = [];
  session.subscribe((s) => {
    if (phases.at(-1) !== s.phase) phases.push(s.phase);
  });
  const result = session.do({
    type: "login",
    account: "dctest1",
    // La réplica no compara credenciales; solo debe cumplir la regla local (3 a 32).
    password: "xxx",
    serverId: 2,
    characterId: opts.characterId,
  });
  if (!result.ok) throw new Error(`login rechazado: ${result.reason}`);
  await clock.runUntilIdle();
  const state = session.getState();
  const sent = replay.sent.flatMap((s) => s.line.split("\n"));
  const finished = replay.finished(opts.sessionId);
  session.dispose();
  return { state, sent, phases, finished };
}
