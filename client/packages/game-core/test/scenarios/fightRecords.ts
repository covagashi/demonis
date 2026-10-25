/**
 * Reproductor de los escenarios de pelea grabados por `tools/bot/e2e/sprint17-fight.e2e.ts`
 * (`fixtures/scenarios/fight-*.jsonl`). A diferencia de la entrada al mundo, aquí hay envíos del
 * cliente que no son respuestas automáticas: `Gp`, `GR`, `GA001`, `GA300`, `GA303`, `Gt`, `GQ`,
 * `YAM`, `GA900` a `GA902`. Un conductor los lanza como intenciones cuando son la siguiente línea
 * `out` grabada de esa sesión; `GKK`, el `Gt` en cola y `GC1` salen solos del programador, con el
 * reloj falso y la puerta de `ReplayTransport`. Lo que la sesión envía se compara después, en
 * orden, con lo grabado.
 */

import { type FixtureRecord, parseRecord } from "@dc/protocol";

import { createFakeClock } from "../../src/clock";
import type { Intent } from "../../src/intents";
import type { LangData } from "../../src/lang/types";
import { codeToCell } from "../../src/rules";
import { createSession } from "../../src/session/createSession";
import type { SessionState } from "../../src/state/types";
import { createReplayTransport } from "../../src/transport/replay";
import { toPlain } from "./enterRecords";

/** Fila `l1` de Pression (141) del lang real: 5 PA, alcance 1 a 2, línea de visión, zona `Pa`. */
export const FIGHT_LANG: LangData = {
  spells: {
    S: {
      "141": {
        l1: [
          [],
          [],
          5,
          1,
          2,
          40,
          100,
          false,
          true,
          false,
          false,
          0,
          0,
          0,
          0,
          "PaPa",
          [],
          [1, 3, 18, 19, 41],
          1,
          false,
        ],
      },
    },
  },
};

export function parseRecords(text: unknown): FixtureRecord[] {
  return String(text)
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map(parseRecord);
}

type Rule = readonly [RegExp, (m: string[]) => Intent];

const num = (v: string | undefined): number => Number(v ?? Number.NaN);

const RULES: readonly Rule[] = [
  [/^Gp(\d+)$/, (m) => ({ type: "fightPlace", cell: num(m[1]) })],
  [/^GR([01])$/, (m) => ({ type: "fightReady", ready: m[1] === "1" })],
  [
    /^GA001(.+)$/,
    (m) => ({ type: "fightMove", cell: codeToCell((m[1] ?? "").slice(-2)) }),
  ],
  [
    /^GA300(\d+);(\d+)$/,
    (m) => ({ type: "castSpell", spellId: num(m[1]), cell: num(m[2]) }),
  ],
  [/^GA303(\d+)$/, (m) => ({ type: "weaponAttack", cell: num(m[1]) })],
  [/^Gt$/, () => ({ type: "passTurn" })],
  [/^GQ$/, () => ({ type: "leaveFight" })],
  [/^GA900(-?\d+)$/, (m) => ({ type: "challengePlayer", playerId: num(m[1]) })],
  [/^GA901(-?\d+)$/, (m) => ({ type: "acceptChallenge", playerId: num(m[1]) })],
  [/^GA902(-?\d+)$/, (m) => ({ type: "refuseChallenge", playerId: num(m[1]) })],
];

/** Intención que produce una línea grabada, o `null` si sale sola (respuesta automática o programador). */
export function intentFor(
  line: string,
  next: string | undefined,
): Intent | null {
  for (const [re, build] of RULES) {
    const m = re.exec(line);
    if (m !== null) return build(m);
  }
  // `attackGroup` envía `YAC` y después `YAM|<grupo>`.
  const group = line === "YAC" ? /^YAM\|(-?\d+)$/.exec(next ?? "") : null;
  return group === null
    ? null
    : { type: "attackGroup", groupId: num(group[1]) };
}

/** Prefijos de lo que el conductor y el programador envían (el resto son respuestas automáticas). */
export const COMPARED_PREFIXES = [
  "Gp",
  "GR",
  "GA001",
  "GKK",
  "GA300",
  "GA303",
  "Gt",
  "GQ",
  "GC1",
  "YAM",
  "GA90",
] as const;

const compared = (line: string): boolean =>
  COMPARED_PREFIXES.some((p) => line.startsWith(p));

export interface FightSnapshots {
  /** `FightState` (sin `events`) la primera vez que está `active` (tras `GS`). */
  afterGS: unknown;
  /** Idem la primera vez que algún luchador tiene `hpMax` (tras el primer `GTM`). */
  afterFirstGTM: unknown;
  /** Idem la primera vez que `result` no es `null` (tras `GE`). */
  afterGE: unknown;
}

export interface SessionOutcome {
  id: string;
  state: SessionState;
  /** Líneas comparadas enviadas por la sesión, en orden. */
  sent: string[];
  /** Las mismas, tal como se grabaron. */
  recorded: string[];
  snapshots: FightSnapshots;
  /** Fases de pelea vistas, en orden. */
  fightPhases: string[];
}

const flush = async (): Promise<void> => {
  for (let i = 0; i < 3; i++) await Promise.resolve();
};

const STEP_MS = 5;
const MAX_STEPS = 400_000;

/** Reproduce el escenario completo con una sesión por `s` del fichero. */
export async function runFightScenario(
  records: readonly FixtureRecord[],
  observe?: (sessionId: string, state: SessionState) => void,
): Promise<SessionOutcome[]> {
  const clock = createFakeClock();
  const replay = createReplayTransport(records, {
    clock,
    speed: 1,
    gate: true,
  });
  const ids = [...new Set(records.map((r) => r.s))];
  const sessions = ids.map((id) => {
    const outs = records
      .filter((r) => r.s === id && r.dir === "out")
      .map((r) => r.line);
    const ins = records
      .filter((r) => r.s === id && r.dir === "in")
      .map((r) => r.line);
    const account = outs.find((l) => /^dctest\d$/.test(l));
    const server = outs.map((l) => /^AX(\d+)$/.exec(l)).find((m) => m)?.[1];
    // Una reincorporación no pasa por `AS`: el game entra directo y manda `ASK|<id>|...`.
    const char = [...outs, ...ins]
      .map((l) => /^AS(?:K\|)?(\d+)/.exec(l))
      .find((m) => m)?.[1];
    if (account === undefined || server === undefined || char === undefined) {
      throw new Error(
        `${id}: el escenario no trae login, servidor y personaje`,
      );
    }
    const session = createSession({
      id,
      transport: replay,
      lang: FIGHT_LANG,
      clock,
    });
    const snapshots: Partial<FightSnapshots> = {};
    const fightPhases: string[] = [];
    session.subscribe((s) => {
      observe?.(id, s);
      const f = s.fight;
      if (f === null) return;
      if (fightPhases.at(-1) !== f.phase) fightPhases.push(f.phase);
      const plain = (): unknown => toPlain({ ...f, events: undefined });
      if (f.phase === "active" && snapshots.afterGS === undefined) {
        snapshots.afterGS = plain();
      }
      if (
        snapshots.afterFirstGTM === undefined &&
        [...f.fighters.values()].some((x) => x.hpMax !== null)
      ) {
        snapshots.afterFirstGTM = plain();
      }
      if (f.result !== null && snapshots.afterGE === undefined) {
        snapshots.afterGE = plain();
      }
    });
    const r = session.do({
      type: "login",
      account,
      password: "xxx",
      serverId: +server,
      characterId: +char,
    });
    if (!r.ok) throw new Error(`${id}: login rechazado (${r.reason})`);
    return {
      id,
      session,
      expected: outs.filter(compared),
      allOuts: outs,
      snapshots,
      fightPhases,
      driven: new Set<number>(),
    };
  });

  const sentBy = (id: string): string[] =>
    replay.sent
      .filter((s) => s.sessionId === id)
      .flatMap((s) => s.line.split("\n"))
      // Sprint 29: el `YEQ` automático tras cada carga de mapa no está en las grabaciones.
      .filter((line) => line !== "YEQ");

  for (let step = 0; step < MAX_STEPS; step++) {
    clock.advance(STEP_MS);
    await flush();
    for (const s of sessions) {
      const sent = sentBy(s.id);
      const at = sent.length;
      const line = s.allOuts[at];
      if (line === undefined || s.driven.has(at)) continue;
      const intent = intentFor(line, s.allOuts[at + 1]);
      if (intent === null) continue;
      const result = s.session.do(intent);
      // `passTurn` en cola cuenta como aceptado: lo envía el programador cuando se cumple.
      if (result.ok && intent.type === "passTurn") s.driven.add(at);
    }
    if (ids.every((id) => replay.finished(id))) {
      // Deja que el programador termine lo pendiente (`GC1`, `Gt` en cola).
      for (let i = 0; i < 400; i++) {
        clock.advance(STEP_MS);
        await flush();
      }
      break;
    }
  }
  const outcomes = sessions.map((s) => {
    const sent = sentBy(s.id).filter(compared);
    const state = s.session.getState();
    s.session.dispose();
    return {
      id: s.id,
      state,
      sent,
      recorded: s.expected,
      snapshots: s.snapshots as FightSnapshots,
      fightPhases: s.fightPhases,
    };
  });
  return outcomes;
}
