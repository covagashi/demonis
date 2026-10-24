/**
 * E2E del sprint 26 (T8): taller moderno de forjamagia contra Demonis REAL en docker, con
 * `dctest1`/Dcuno (MJ: prepara con la consola admin y hace de jugador). Todo con las intenciones de
 * `@dc/game-core` (`talkTo`, `answer`, `useObject`, `fmRead`, `fmSelectObject`, `fmSelectRune`,
 * `fmAttempt`, `fmSeriesStart`, `fmClose`, `leaveExchange`) y el conductor real
 * `attachFmSeriesDriver`. Solo van a mano los comandos admin (`LJOB`, `XPJOB`, `ITEM`, `TP`).
 * Proyecto Vitest `e2e` (`pnpm test:e2e sprint26`); `pnpm check` no lo ejecuta.
 *
 * `sprint26 modern fm`:
 *  1. Preparación: oficio 62 nivel 10, cinturón 8124, una Rune Cha al banco y tres en la bolsa.
 *  2. `useObject{313, skill 164}` en el mapa 10881 -> `ECK3` -> `fmRead` -> `ready` con el cinturón.
 *  3. `fmAttempt` -> `confirmed` con `outcome` válido y `source:"inventory"`.
 *  4. `fmSeriesStart` -> consume las dos de la bolsa y la del banco (`source:"bank"`) y para con
 *     `stopReason:"exhausted"`. Los `seq` de todos los `C` enviados son consecutivos.
 *  5. `fmClose` -> `YFM|X` y `EV`.
 *  6. `restoreWorld` y `worldChanged` = false.
 *
 * `sprint26 fm native round trip` (revisión final): un intento, `fmToNative` (solo `YFM|X`), la
 * mesa nativa con el objeto que el servidor deja en ella, `fmToModern` rechazado hasta retirarlo,
 * `fmToModern` -> `ready` con token nuevo y un intento con su `seq + 1`.
 *
 * Mapa, celdas, skill y oficio: `sprints/reports/sprint-26-t1.md`, `tools/bot/scripts/record-sprint26.ts`.
 */

import {
  attachFmSeriesDriver,
  createBatchRunner,
  planTransfer,
} from "@dc/game-core";
import { describe, expect, it } from "vitest";
import {
  closeTeam,
  openTeam,
  sleep,
  type Team,
  tp,
} from "../scripts/sprint20-lib";
import { admin } from "../src/flows/admin";
import {
  restoreWorld,
  snapshotWorld,
  type WorldSnapshot,
  worldChanged,
} from "../src/flows/worldSnapshot";
import type { BotSession } from "../src/session";
import { waitForLine } from "../src/waitFor";

const T = { timeoutMs: 8000 } as const;

const WS = { map: 10881, obj: 313, stand: 298, skill: 164, job: 62 } as const;
const BANK = { map: 1674, npc: 100, answer: 259 } as const;
const BELT = 8124;
const RUNE_CHA = 1525;
const XP_LVL10 = 1911;

/** `waitForState` que nombra la línea del test que falló. */
async function until(
  bs: BotSession,
  pred: Parameters<BotSession["waitForState"]>[0],
  opts: Parameters<BotSession["waitForState"]>[1] = T,
): Promise<void> {
  const where = new Error().stack?.split("\n")[2]?.trim() ?? "?";
  try {
    await bs.waitForState(pred, opts);
  } catch (err) {
    throw new Error(`espera fallida en ${where}: ${(err as Error).message}`);
  }
}

function must(bs: BotSession, intent: Parameters<BotSession["do"]>[0]): void {
  const r = bs.do(intent);
  if (!r.ok) {
    throw new Error(
      `${intent.type} rechazada en ${bs.id}: ${JSON.stringify(r)}`,
    );
  }
}

async function give(
  t: Team,
  target: BotSession,
  template: number,
  quantity: number,
): Promise<number> {
  const before = new Set(target.state.inventory.items.keys());
  const name = target.state.character?.name ?? "";
  await admin(t.a, `ITEM ${template} ${quantity} ${name}`, { quietMs: 300 });
  await until(
    target,
    (s) =>
      [...s.inventory.items.values()].some(
        (i) => i.templateId === template && !before.has(i.guid),
      ),
    { timeoutMs: 5000 },
  );
  const item = [...target.state.inventory.items.values()].find(
    (i) => i.templateId === template && !before.has(i.guid),
  );
  if (item === undefined) throw new Error(`ITEM ${template}: sin pila nueva`);
  return item.guid;
}

function npcOnMap(bs: BotSession, template: number): number {
  for (const a of bs.state.actors.values()) {
    if (
      a.kind === "npc" &&
      (a.wire as { templateId?: number }).templateId === template
    ) {
      return a.id;
    }
  }
  throw new Error(`el PNJ ${template} no está en el mapa de ${bs.id}`);
}

/** Lleva una Rune Cha al banco del banquero 100 (intenciones del sprint 22). */
async function bankOneRune(t: Team): Promise<void> {
  const { a } = t;
  const guid = await give(t, a, RUNE_CHA, 1);
  await tp(t, a, BANK.map, -1);
  await sleep(t.h, 600);
  const mark = a.mark();
  must(a, { type: "talkTo", actorId: npcOnMap(a, BANK.npc) });
  await until(a, (s) => s.dialog?.questionId != null);
  must(a, { type: "answer", answerId: BANK.answer });
  await waitForLine(t.h.log, a.id, /^ECK5/, { since: mark, timeoutMs: 6000 });
  await until(a, (s) => s.exchange?.storage !== undefined);
  const item = a.state.inventory.items.get(guid);
  if (item === undefined) throw new Error("la Rune Cha no está en la bolsa");
  const runner = createBatchRunner({
    session: a.session,
    clock: a.clock,
    plan: planTransfer("bag", [item]),
  });
  runner.start();
  const res = await runner.finished;
  expect(res).toMatchObject({ done: 1, skipped: 0, state: "finished" });
  expect(a.state.inventory.items.has(guid)).toBe(false);
  must(a, { type: "leaveExchange" });
  await until(a, (s) => s.exchange === null || s.exchange.phase === "closing");
  await sleep(t.h, 600);
}

const yfmJson = (line: string): Record<string, unknown> =>
  JSON.parse(decodeURIComponent(line.slice(4))) as Record<string, unknown>;

async function flow(t: Team): Promise<void> {
  const { a } = t;
  const name = a.state.character?.name ?? "";

  // 1. Preparación.
  await admin(a, `LJOB ${WS.job} ${name}`, { quietMs: 400 });
  await admin(a, `XPJOB ${WS.job} ${XP_LVL10} ${name}`, { quietMs: 400 });
  const beltGuid = await give(t, a, BELT, 1);
  await bankOneRune(t);
  await give(t, a, RUNE_CHA, 3);

  // 2. Taller: useObject -> ECK3 -> fmRead -> ready.
  await tp(t, a, WS.map, WS.stand);
  await sleep(t.h, 700);
  const driver = attachFmSeriesDriver(a.session, a.clock);
  const first = a.mark();
  must(a, { type: "useObject", cell: WS.obj, skillId: WS.skill });
  await waitForLine(t.h.log, a.id, /^ECK3/, { since: first, timeoutMs: 6000 });
  await until(a, (s) => s.demonis.fm !== null);
  expect(a.state.demonis.fm?.skillId).toBe(WS.skill);
  must(a, { type: "fmRead" });
  await until(a, (s) => s.demonis.fm?.phase === "ready");
  const ready = a.state.demonis.fm;
  expect(ready?.session).toEqual(expect.any(String));
  expect(ready?.equipment.map((e) => e.guid)).toContain(beltGuid);
  const readySeq = ready?.seq ?? -1;
  expect(ready?.runes.find((r) => r.template === RUNE_CHA)).toMatchObject({
    inventory: 3,
    bank: 1,
  });

  must(a, { type: "fmSelectObject", guid: beltGuid });
  must(a, { type: "fmSelectRune", template: RUNE_CHA });

  // 3. Un intento con la runa de la bolsa.
  must(a, { type: "fmAttempt" });
  await until(
    a,
    (s) => s.demonis.fm?.phase === "ready" && s.demonis.fm.history.length === 1,
  );
  expect(a.state.demonis.fm?.seq).toBe(readySeq + 1);
  expect(
    a.state.demonis.fm?.runes.find((r) => r.template === RUNE_CHA),
  ).toMatchObject({ inventory: 2, bank: 1 });

  // 4. Serie con el conductor real hasta agotar bolsa y banco.
  must(a, { type: "fmSeriesStart" });
  await until(
    a,
    (s) =>
      s.demonis.fm?.series.active === false && s.demonis.fm.phase === "ready",
    { timeoutMs: 40_000 },
  );
  const fm = a.state.demonis.fm;
  expect(fm?.series.stopReason).toBe("exhausted");
  expect(fm?.series.done).toBe(3);
  // El servidor deja de listar la runa cuando se agota en bolsa y banco.
  expect(fm?.runes.find((r) => r.template === RUNE_CHA)).toBeUndefined();
  driver.detach();

  // 5. Comprobaciones sobre el registro de paquetes.
  const lines = a.log.entries.flatMap((e) =>
    e.kind === "line" && e.seq >= first && e.sessionId === a.id ? [e] : [],
  );
  const sent = lines
    .filter((e) => e.dir === "out" && e.line.startsWith("YFM|C|"))
    .map((e) => ({ t: e.t, seq: Number(e.line.split("|")[3]) }));
  expect(sent.map((s) => s.seq)).toEqual([
    readySeq + 1,
    readySeq + 2,
    readySeq + 3,
    readySeq + 4,
  ]);
  const replies = lines
    .filter((e) => e.dir === "in" && e.line.startsWith("YFM|"))
    .map((e) => ({ t: e.t, json: yfmJson(e.line) }));
  const confirmed = replies.filter((r) => r.json.status === "confirmed");
  expect(confirmed).toHaveLength(4);
  expect(replies.filter((r) => r.json.status === "refused")).toHaveLength(0);
  for (const c of confirmed) {
    expect(["SC", "SN", "EC"]).toContain(c.json.outcome);
  }
  expect(confirmed.map((c) => c.json.source)).toEqual([
    "inventory",
    "inventory",
    "inventory",
    "bank",
  ]);
  const latencies = confirmed.map((c, i) => c.t - (sent[i]?.t ?? c.t));
  console.log(
    `sprint26: latencia confirmed (ms) ${JSON.stringify(latencies)}; outcomes ${confirmed.map((c) => String(c.json.outcome)).join(",")}`,
  );
  // Ni reenvío ni plazo agotado: ninguna respuesta se acercó a los 5 s.
  expect(Math.max(...latencies)).toBeLessThan(5000);

  // 6. Cierre: `YFM|X` y `EV`.
  const closeMark = a.mark();
  must(a, { type: "fmClose" });
  await waitForLine(t.h.log, a.id, /^EV/, {
    since: closeMark,
    timeoutMs: 5000,
  });
  await until(a, (s) => s.demonis.fm === null && s.exchange === null);
  const outs = a.log.entries.flatMap((e) =>
    e.kind === "line" &&
    e.dir === "out" &&
    e.seq >= closeMark &&
    e.sessionId === a.id
      ? [e.line]
      : [],
  );
  const x = outs.findIndex((l) => l.startsWith("YFM|X|"));
  expect(x).toBeGreaterThanOrEqual(0);
  expect(x).toBeLessThan(outs.indexOf("EV"));
}

/**
 * `sprint26 fm native round trip` (revisión final): «Componentes especiales» y «Taller moderno»
 * contra el servidor real. Tras un intento moderno el servidor vuelve a poner el objeto en la mesa
 * nativa (`EMKO+`, `modifIngredient2` en `JobAction.java:1807`); el cliente tiene que verlo al pasar
 * al nativo y vaciar la mesa antes de volver. `fmToNative` manda solo `YFM|X|<token>`; `fmToModern`
 * manda `YFM|S` y el `ready` trae token nuevo; el intento siguiente usa su `seq + 1`.
 */
async function roundTrip(t: Team): Promise<void> {
  const { a } = t;
  const name = a.state.character?.name ?? "";
  await admin(a, `LJOB ${WS.job} ${name}`, { quietMs: 400 });
  await admin(a, `XPJOB ${WS.job} ${XP_LVL10} ${name}`, { quietMs: 400 });
  const beltGuid = await give(t, a, BELT, 1);
  await give(t, a, RUNE_CHA, 2);

  await tp(t, a, WS.map, WS.stand);
  await sleep(t.h, 700);
  const driver = attachFmSeriesDriver(a.session, a.clock);
  const first = a.mark();
  must(a, { type: "useObject", cell: WS.obj, skillId: WS.skill });
  await waitForLine(t.h.log, a.id, /^ECK3/, { since: first, timeoutMs: 6000 });
  await until(a, (s) => s.demonis.fm !== null);
  must(a, { type: "fmRead" });
  await until(a, (s) => s.demonis.fm?.phase === "ready");
  const token1 = a.state.demonis.fm?.session ?? "";
  must(a, { type: "fmSelectObject", guid: beltGuid });
  must(a, { type: "fmSelectRune", template: RUNE_CHA });
  must(a, { type: "fmAttempt" });
  await until(
    a,
    (s) => s.demonis.fm?.phase === "ready" && s.demonis.fm.history.length === 1,
  );
  const objectGuid = a.state.demonis.fm?.selected.objectGuid ?? -1;
  expect(objectGuid).toBeGreaterThan(0);

  // «Componentes especiales»: `YFM|X|<token>` sin `EV`; el taller nativo ve la mesa real.
  const nativeMark = a.mark();
  must(a, { type: "fmToNative" });
  expect(a.state.demonis.fm?.phase).toBe("native");
  await sleep(t.h, 500);
  expect(a.state.exchange?.type).toBe(3);
  const outsNative = a.log.entries.flatMap((e) =>
    e.kind === "line" &&
    e.dir === "out" &&
    e.seq >= nativeMark &&
    e.sessionId === a.id
      ? [e.line]
      : [],
  );
  expect(outsNative).toEqual([`YFM|X|${token1}`]);
  expect([...(a.state.world.craft?.ingredients.keys() ?? [])]).toEqual([
    objectGuid,
  ]);

  // «Taller moderno»: rechazado con la mesa ocupada; se retira el objeto y se vuelve.
  expect(a.do({ type: "fmToModern" })).toEqual({
    ok: false,
    reason: "nativeBusy",
  });
  must(a, { type: "removeIngredient", guid: objectGuid, quantity: 1 });
  await until(a, (s) => s.world.craft?.ingredients.size === 0);
  const modernMark = a.mark();
  must(a, { type: "fmToModern" });
  expect(a.state.demonis.fm?.phase).toBe("opening");
  await until(a, (s) => s.demonis.fm?.phase === "ready");
  const back = a.state.demonis.fm;
  expect(back?.session).toEqual(expect.any(String));
  expect(back?.session).not.toBe(token1);
  const seq2 = back?.seq ?? -1;
  expect(back?.selected.objectGuid).toBe(objectGuid);

  // Intento tras la vuelta: `seq` del `ready` nuevo + 1 y `confirmed`.
  must(a, { type: "fmAttempt" });
  await until(
    a,
    (s) => s.demonis.fm?.phase === "ready" && s.demonis.fm.history.length === 2,
  );
  expect(a.state.demonis.fm?.seq).toBe(seq2 + 1);
  driver.detach();
  const tail = a.log.entries.flatMap((e) =>
    e.kind === "line" && e.seq >= modernMark && e.sessionId === a.id ? [e] : [],
  );
  const outs = tail.filter((e) => e.dir === "out").map((e) => e.line);
  expect(outs[0]).toBe("YFM|S");
  const c = outs.find((l) => l.startsWith("YFM|C|"));
  expect(c?.split("|").slice(2, 4)).toEqual([back?.session, String(seq2 + 1)]);
  const statuses = tail
    .filter((e) => e.dir === "in" && e.line.startsWith("YFM|"))
    .map((e) => yfmJson(e.line).status);
  expect(statuses).toEqual(["ready", "confirmed"]);
  console.log(
    `sprint26: vuelta al moderno con token nuevo; seq ${seq2} -> ${seq2 + 1}`,
  );

  const closeMark = a.mark();
  must(a, { type: "fmClose" });
  await waitForLine(t.h.log, a.id, /^EV/, {
    since: closeMark,
    timeoutMs: 5000,
  });
  await until(a, (s) => s.demonis.fm === null && s.exchange === null);
}

async function withWorld(
  label: string,
  body: (t: Team) => Promise<void>,
): Promise<void> {
  const snap: WorldSnapshot = await snapshotWorld(["Dcuno"]);
  const t = await openTeam({ accounts: 1, heroes: false });
  const t0 = Date.now();
  try {
    await body(t);
  } catch (err) {
    console.error(
      `${label}: fallo; fm=${JSON.stringify(t.a.state.demonis.fm)} craft=${JSON.stringify(
        [...(t.a.state.world.craft?.ingredients ?? new Map()).entries()],
      )}`,
    );
    throw err;
  } finally {
    await closeTeam(t);
    await new Promise((r) => setTimeout(r, 4000));
    const r = await restoreWorld(snap);
    console.log(
      `${label}: restauración cambió=${r.changed} ${r.ms} ms; total ${Date.now() - t0} ms`,
    );
  }
  expect(await worldChanged(snap)).toBe(false);
}

describe("sprint26", () => {
  it("sprint26 modern fm", () => withWorld("sprint26", flow), 300_000);
  it(
    "sprint26 fm native round trip",
    () => withWorld("sprint26 vuelta", roundTrip),
    300_000,
  );
});
