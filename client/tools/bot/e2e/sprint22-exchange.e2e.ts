/**
 * E2E del sprint 22 (T10): PNJ, intercambio y banco contra Demonis REAL en docker, con `dctest1`/Dcuno
 * (MJ, prepara con la consola admin) y `dctest2`/Dcdos, usando solo las intenciones reales de
 * `@dc/game-core` (`requestTrade`, `acceptTrade`, `offerItem`, `offerKamas`, `toggleReady`, `talkTo`,
 * `answer`, `storeItem`/`takeItem` con `createBatchRunner`, `openNpcShop`, `buy`, `sell`).
 * Proyecto Vitest `e2e` (`pnpm exec vitest run --project e2e sprint22`); `pnpm check` no lo ejecuta.
 *
 * `sprint22 exchange flow`:
 *  1. Intercambio de 1 objeto y 10 kamas de Dcuno a Dcdos en el mismo mapa (`EVa` en ambos).
 *  2. Diálogo con el banquero (mapa 1674, plantilla 100) hasta `ECK5`.
 *  3. `planTransfer` + `BatchRunner` de 3 objetos al banco y de vuelta.
 *  4. Compra y venta de 1 objeto en el tendero del mapa 464.
 *
 * Datos reales de los PNJ: `sprints/reports/sprint-22-t1.md`. Al terminar `resetCharacter` en los dos
 * y `restoreWorld` (foto por SQL, incluye el banco).
 */

import {
  createBatchRunner,
  type ItemInstance,
  planTransfer,
} from "@dc/game-core";
import { describe, expect, it } from "vitest";
import {
  closeTeam,
  openTeam,
  ownId,
  sleep,
  type Team,
  tp,
} from "../scripts/sprint20-lib";
import { admin } from "../src/flows/admin";
import {
  restoreWorld,
  snapshotWorld,
  type WorldSnapshot,
} from "../src/flows/worldSnapshot";
import type { BotSession } from "../src/session";
import { waitForLine } from "../src/waitFor";

const HOME_MAP = 10298;
const BANK_MAP = 1674;
const BANKER = 100;
const BANK_OPEN_ANSWER = 259;
const SHOP_MAP = 464;
const SHOP_NPC = 464;
/** Vendido por el tendero (prix 1). */
const SHOP_ITEM = 311;
/** Recursos que ninguno de los dos personajes tiene. */
const TRADE_ITEM = 371;
const BANK_ITEMS = [372, 377, 378] as const;

/** Id de actor (negativo) del primer PNJ de la plantilla en el mapa de `bs`. */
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

async function give(
  t: Team,
  target: BotSession,
  template: number,
  quantity: number,
): Promise<ItemInstance> {
  const before = new Set(target.state.inventory.items.keys());
  const name = target.state.character?.name ?? "";
  await admin(t.a, `ITEM ${template} ${quantity} ${name}`, { quietMs: 300 });
  await target.waitForState(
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
  return item;
}

function must(bs: BotSession, intent: Parameters<BotSession["do"]>[0]): void {
  const r = bs.do(intent);
  if (!r.ok) {
    throw new Error(
      `${intent.type} rechazada en ${bs.id}: ${JSON.stringify(r)}`,
    );
  }
}

const dump = (bs: BotSession): string =>
  JSON.stringify(
    bs.state.exchange === null
      ? null
      : { ...bs.state.exchange, shop: undefined },
    (_k, v) => (v instanceof Map ? [...v] : v),
  );

describe("sprint22", () => {
  it("sprint22 exchange flow", async () => {
    const snap: WorldSnapshot = await snapshotWorld(["Dcuno", "Dcdos"]);
    const t = await openTeam({ accounts: 2, heroes: false });
    const { a, b } = t;
    try {
      await admin(a, "KAMAS 2000", { quietMs: 300 });
      await admin(a, `KAMAS 500 ${b.state.character?.name}`, { quietMs: 300 });
      await a.waitForState((s) => s.inventory.kamas >= 2000, {
        timeoutMs: 5000,
      });
      await tp(t, a, HOME_MAP, -1);
      await tp(t, b, HOME_MAP, -1);
      await sleep(t.h, 500);

      // 1. Intercambio entre jugadores: 1 objeto y 10 kamas de Dcuno a Dcdos.
      {
        const stack = await give(t, a, TRADE_ITEM, 5);
        const kamasA = a.state.inventory.kamas;
        const kamasB = b.state.inventory.kamas;
        const markA = a.mark();
        const markB = b.mark();
        must(a, { type: "requestTrade", playerId: ownId(b) });
        await b.waitForState((s) => s.exchange?.phase === "requested", {
          timeoutMs: 5000,
        });
        must(b, { type: "acceptTrade" });
        await a.waitForState((s) => s.exchange?.phase === "open", {
          timeoutMs: 5000,
        });
        await b.waitForState((s) => s.exchange?.phase === "open", {
          timeoutMs: 5000,
        });
        must(a, { type: "offerItem", guid: stack.guid, quantity: 1 });
        await b.waitForState(
          (s) => (s.exchange?.distant.items.size ?? 0) === 1,
          {
            timeoutMs: 5000,
          },
        );
        must(a, { type: "offerKamas", amount: 10 });
        await b.waitForState((s) => s.exchange?.distant.kamas === 10, {
          timeoutMs: 5000,
        });
        expect(a.state.exchange?.local.items.get(stack.guid)?.qty).toBe(1);
        must(a, { type: "toggleReady" });
        await b.waitForState((s) => s.exchange?.ready.distant === true, {
          timeoutMs: 5000,
        });
        must(b, { type: "toggleReady" });
        await waitForLine(t.h.log, a.id, /^EVa/, {
          since: markA,
          timeoutMs: 8000,
        });
        await waitForLine(t.h.log, b.id, /^EVa/, {
          since: markB,
          timeoutMs: 8000,
        });
        await a.waitForState((s) => s.exchange?.result === "done", {
          timeoutMs: 5000,
        });
        await b.waitForState((s) => s.exchange?.result === "done", {
          timeoutMs: 5000,
        });
        await a.waitForState(
          (s) => s.inventory.items.get(stack.guid)?.quantity === 4,
          { timeoutMs: 5000 },
        );
        await b.waitForState(
          (s) =>
            [...s.inventory.items.values()].some(
              (i) => i.templateId === TRADE_ITEM && i.quantity === 1,
            ),
          { timeoutMs: 5000 },
        );
        await a.waitForState((s) => s.inventory.kamas === kamasA - 10, {
          timeoutMs: 5000,
        });
        await b.waitForState((s) => s.inventory.kamas === kamasB + 10, {
          timeoutMs: 5000,
        });
        console.log(`sprint22: intercambio ok (EVa en ambos)`);
      }

      // 2. Banquero: diálogo hasta ECK5.
      await tp(t, a, BANK_MAP, -1);
      await sleep(t.h, 500);
      const bagGuids: number[] = [];
      for (const tpl of BANK_ITEMS)
        bagGuids.push((await give(t, a, tpl, 2)).guid);
      {
        const banker = npcOnMap(a, BANKER);
        const mark = a.mark();
        must(a, { type: "talkTo", actorId: banker });
        await a.waitForState((s) => s.dialog?.questionId != null, {
          timeoutMs: 5000,
        });
        expect(a.state.dialog?.answers).toContain(BANK_OPEN_ANSWER);
        must(a, { type: "answer", answerId: BANK_OPEN_ANSWER });
        await waitForLine(t.h.log, a.id, /^ECK5/, {
          since: mark,
          timeoutMs: 6000,
        });
        await a.waitForState(
          (s) => s.exchange?.type === 5 && s.exchange.phase === "open",
          { timeoutMs: 5000 },
        );
        await a.waitForState((s) => s.exchange?.storage !== undefined, {
          timeoutMs: 5000,
        });
        expect(a.state.exchange?.storage?.items.size).toBe(0);
      }

      // 3. Lote de 3 objetos al banco y de vuelta.
      {
        const mine = bagGuids.flatMap((g) => {
          const i = a.state.inventory.items.get(g);
          return i === undefined ? [] : [i];
        });
        const plan = planTransfer("bag", mine);
        expect(plan).toHaveLength(3);
        const runner = createBatchRunner({
          session: a.session,
          clock: a.clock,
          plan,
        });
        runner.start();
        const res = await runner.finished;
        expect(res).toMatchObject({ done: 3, skipped: 0, state: "finished" });
        expect(a.state.exchange?.storage?.items.size).toBe(3);
        for (const g of bagGuids) {
          expect(a.state.inventory.items.has(g)).toBe(false);
        }

        const back = planTransfer(
          "storage",
          a.state.exchange?.storage?.items.values() ?? [],
        );
        expect(back).toHaveLength(3);
        const runner2 = createBatchRunner({
          session: a.session,
          clock: a.clock,
          plan: back,
        });
        runner2.start();
        const res2 = await runner2.finished;
        expect(res2).toMatchObject({ done: 3, skipped: 0, state: "finished" });
        expect(a.state.exchange?.storage?.items.size).toBe(0);
        for (const tpl of BANK_ITEMS) {
          expect(
            [...a.state.inventory.items.values()].some(
              (i) => i.templateId === tpl && i.quantity === 2,
            ),
          ).toBe(true);
        }
        must(a, { type: "leaveExchange" });
        await a.waitForState((s) => s.exchange?.result !== undefined, {
          timeoutMs: 5000,
        });
        console.log("sprint22: banco ok (3 al banco y de vuelta)");
      }

      // 4. Tienda de PNJ: compra y venta de 1 objeto.
      {
        await tp(t, a, SHOP_MAP, -1);
        await sleep(t.h, 500);
        const npc = npcOnMap(a, SHOP_NPC);
        must(a, { type: "openNpcShop", actorId: npc });
        await a.waitForState(
          (s) =>
            s.exchange?.type === 0 &&
            s.exchange.phase === "open" &&
            (s.exchange.shop?.length ?? 0) > 0,
          { timeoutMs: 5000 },
        );
        const qtyOf = (): number =>
          [...a.state.inventory.items.values()]
            .filter((i) => i.templateId === SHOP_ITEM && i.position === -1)
            .reduce((n, i) => n + i.quantity, 0);
        const kamas0 = a.state.inventory.kamas;
        const qty0 = qtyOf();
        must(a, { type: "buy", templateId: SHOP_ITEM, quantity: 1 });
        await a.waitForState(() => qtyOf() === qty0 + 1, { timeoutMs: 5000 });
        await a.waitForState((s) => s.inventory.kamas < kamas0, {
          timeoutMs: 5000,
        });
        const stack = [...a.state.inventory.items.values()].find(
          (i) => i.templateId === SHOP_ITEM && i.position === -1,
        );
        if (stack === undefined) throw new Error("sin pila comprada");
        must(a, { type: "sell", guid: stack.guid, quantity: 1 });
        await a.waitForState(() => qtyOf() === qty0, { timeoutMs: 5000 });
        must(a, { type: "leaveExchange" });
        await a.waitForState((s) => s.exchange?.result !== undefined, {
          timeoutMs: 5000,
        });
        console.log("sprint22: tienda ok (compra y venta)");
      }
    } catch (err) {
      console.error(`sprint22: fallo; a=${dump(a)} b=${dump(b)}`);
      throw err;
    } finally {
      await closeTeam(t);
      // El game guarda al personaje al cerrar la sesión: espera antes de tocar el SQL.
      await new Promise((r) => setTimeout(r, 4000));
      const r = await restoreWorld(snap);
      console.log(`sprint22: restauración cambió=${r.changed} ${r.ms} ms`);
    }
  }, 180_000);
});
