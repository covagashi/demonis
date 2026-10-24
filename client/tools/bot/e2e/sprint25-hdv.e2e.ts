/**
 * E2E del sprint 25 (T8): flujo del HDV moderno contra Demonis REAL en docker con dos cuentas.
 * `dctest1`/Dcuno (MJ) prepara con la consola admin y vende; `dctest2`/Dcdos filtra, selecciona y
 * compra. Todo con las intenciones de `@dc/game-core` (`hdvSell`, `hdvOpenType`, `hdvSelect`,
 * `hdvBuy`, `hdvHistoryPage`, `hdvSalesQuery`, `hdvMarketQuery`, `leaveExchange`) y los selectores
 * del estado; solo van a mano `ER10` y `ER11` (no hay intención que abra el HDV) y los comandos
 * admin (`ITEM`, `KAMAS`). El servidor corre con `mode.hdvGlobal = true`, así que el HDV se abre
 * desde cualquier mapa. Proyecto Vitest `e2e` (`pnpm test:e2e sprint25`); `pnpm check` no lo ejecuta.
 *
 * `sprint25 hdv flow`:
 *  1. Dcuno pone a la venta un Anillo del Aventurero (modelo 2475, panoplia 5) x1 a un precio único.
 *  2. Dcdos abre el HDV, entra en la categoría 9, filtra con `filterModels` por su efecto principal
 *     (mínimo 1) y comprueba que el modelo aparece; lo selecciona (línea con el precio, `EHP`, `YIS`).
 *  3. Dcdos compra la línea: `EHm-`, kamas y objeto.
 *  4. Dcuno lee `YHV` página 0 (fila con la plantilla y las kamas), `YHM … H` (totales >= 1) y
 *     `YHM … M` del modelo con origen 0 (al menos una cubeta).
 *  5. `restoreWorld` y `worldChanged` = false.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { LangData } from "@dc/game-core";
import {
  buildModelIndex,
  filterModels,
  HDV_GROUPS,
  type ItemInstance,
} from "@dc/game-core";
import { describe, expect, it } from "vitest";
import {
  CLIENT_ROOT,
  closeTeam,
  openTeam,
  send,
  sleep,
  type Team,
} from "../scripts/sprint20-lib";
import { admin } from "../src/flows/admin";
import {
  restoreWorld,
  snapshotWorld,
  type WorldSnapshot,
  worldChanged,
} from "../src/flows/worldSnapshot";
import type { BotSession } from "../src/session";

const T = { timeoutMs: 8000 } as const;

/** Anillo del Aventurero: tipo 9, panoplia 5, efectos 123, 124, 118, 119 y 126 (`ISTA`). */
const RING = { template: 2475, type: 9, set: 5 } as const;
/** Precio alto y único: ninguna otra oferta del HDV vale esto. */
const PRICE = 7_777_777;

function loadLang(): LangData {
  const dir = resolve(CLIENT_ROOT, "assets-out/lang/es");
  const read = (f: string): unknown =>
    JSON.parse(readFileSync(resolve(dir, `${f}.json`), "utf8"));
  return {
    items: read("items"),
    itemstats: read("itemstats"),
    itemsets: read("itemsets"),
  };
}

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
): Promise<ItemInstance> {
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
  return item;
}

async function setKamas(
  t: Team,
  target: BotSession,
  amount: number,
): Promise<void> {
  const diff = amount - target.state.inventory.kamas;
  if (diff === 0) return;
  const name = target.state.character?.name ?? "";
  await admin(t.a, `KAMAS ${diff} ${name}`, { quietMs: 300 });
  await until(target, (s) => s.inventory.kamas === amount, T);
}

/** Espera a que pase la ventana de 400 ms del servidor entre lecturas `YHV`/`YHM`. */
const window400 = (t: Team): Promise<void> => sleep(t.h, 450);

async function closeHdv(bs: BotSession): Promise<void> {
  must(bs, { type: "leaveExchange" });
  await until(
    bs,
    (s) => s.exchange === null || s.exchange.phase === "closing",
    T,
  );
}

async function flow(t: Team, lang: LangData): Promise<void> {
  const { a, b } = t;
  const rowsOf = (bs: BotSession) => bs.state.demonis.hdv;

  // 1. Dcuno vende.
  await setKamas(t, a, 200_000);
  await setKamas(t, b, PRICE + 1000);
  const ring = await give(t, a, RING.template, 1);
  send(t, a, "ER10");
  await until(a, (s) => s.exchange?.hdv?.info.mode === "sell", T);
  expect(a.state.exchange?.hdv?.info.sellHours).toBeGreaterThan(0);
  must(a, { type: "hdvSell", guid: ring.guid, lot: 1, price: PRICE });
  await until(
    a,
    (s) =>
      s.exchange?.hdv?.sell.offers.some(
        (o) => o.templateId === RING.template && o.price === PRICE,
      ) === true,
    T,
  );
  expect(a.state.inventory.items.has(ring.guid)).toBe(false);
  await closeHdv(a);

  // 2. Dcdos filtra, selecciona y ve la oferta.
  send(t, b, "ER11");
  await until(b, (s) => s.exchange?.hdv?.info.mode === "buy", T);
  const info = b.state.exchange?.hdv?.info;
  expect(info?.types).toContain(RING.type);
  const index = buildModelIndex(lang, info?.types ?? []);
  must(b, { type: "hdvOpenType", category: RING.type });
  await until(
    b,
    (s) => s.exchange?.hdv?.templates.includes(RING.template) === true,
    T,
  );
  const model = index.get(RING.template);
  expect(model?.setId).toBe(RING.set);
  const main = HDV_GROUPS.find((g) => g.id === "main")?.effectIds.find((id) =>
    model?.refs.has(id),
  );
  if (main === undefined)
    throw new Error("el modelo no tiene efecto principal");
  const templates = b.state.exchange?.hdv?.templates ?? [];
  const found = filterModels(index, templates, {
    text: "",
    effects: [{ effectId: main }],
  });
  expect(found.map((m) => m.id)).toContain(RING.template);
  const byName = filterModels(index, templates, {
    text: "aventurero",
    effects: [],
  });
  expect(byName.map((m) => m.id)).toContain(RING.template);

  must(b, { type: "hdvSelect", templateId: RING.template });
  await until(
    b,
    (s) =>
      [...(s.exchange?.hdv?.lines.values() ?? [])].some(
        (l) => l.templateId === RING.template && l.prices[0] === PRICE,
      ) && s.exchange?.hdv?.average !== null,
    T,
  );
  const line = [...(b.state.exchange?.hdv?.lines.values() ?? [])].find(
    (l) => l.templateId === RING.template && l.prices[0] === PRICE,
  );
  if (line === undefined) throw new Error("sin línea con el precio de Dcuno");
  // Panoplia: `hdvSelect` pide `YIS` y el servidor contesta `ok`.
  await until(b, (s) => s.demonis.hdv.itemSet.status !== "loading", T);
  expect(rowsOf(b).itemSet.status).toBe("ok");
  expect(rowsOf(b).itemSets.get(RING.template)).not.toBe("missing");

  // 3. Dcdos compra.
  const kamasBefore = b.state.inventory.kamas;
  must(b, { type: "hdvBuy", lineId: line.lineId, lot: 1, price: PRICE });
  await until(b, (s) => s.exchange?.hdv?.pendingBuy === null, T);
  await until(b, (s) => s.inventory.kamas === kamasBefore - PRICE, T);
  await until(
    b,
    (s) =>
      [...s.inventory.items.values()].some(
        (i) => i.templateId === RING.template,
      ),
    T,
  );
  expect(b.state.exchange?.hdv?.lastMessage).toBe("bought");
  await closeHdv(b);

  // 4. Dcuno lee su historial y las estadísticas.
  must(a, { type: "hdvHistoryPage", page: 0 });
  await until(a, (s) => s.demonis.hdv.history.status === "ok", T);
  const row = rowsOf(a).history.data?.rows.find(
    (r) => r.templateId === RING.template && r.kamas === PRICE,
  );
  expect(row).toBeDefined();
  expect(row?.quantity).toBe(1);

  await window400(t);
  must(a, {
    type: "hdvSalesQuery",
    page: 0,
    days: 30,
    itemType: 0,
    search: "",
  });
  await until(a, (s) => s.demonis.hdv.sales.status === "ok", T);
  const sales = rowsOf(a).sales.data;
  expect(sales?.sales).toBeGreaterThanOrEqual(1);
  expect(sales?.units).toBeGreaterThanOrEqual(1);
  expect(sales?.kamas).toBeGreaterThanOrEqual(PRICE);

  await window400(t);
  must(a, {
    type: "hdvMarketQuery",
    templateId: RING.template,
    days: 30,
    source: 0,
  });
  await until(a, (s) => s.demonis.hdv.market.status === "ok", T);
  expect(rowsOf(a).market.data?.buckets.length ?? 0).toBeGreaterThanOrEqual(1);
}

describe("sprint25", () => {
  it("sprint25 hdv flow", async () => {
    const lang = loadLang();
    const snap: WorldSnapshot = await snapshotWorld(
      ["Dcuno", "Dcdos"],
      [RING.template],
    );
    const t = await openTeam({ accounts: 2, heroes: false, lang });
    const t0 = Date.now();
    try {
      await flow(t, lang);
    } catch (err) {
      console.error(
        `sprint25: fallo; hdv a=${JSON.stringify(t.a.state.exchange?.hdv?.info)} b=${t.b.state.exchange?.hdv?.lastMessage}`,
      );
      throw err;
    } finally {
      await closeTeam(t);
      await new Promise((r) => setTimeout(r, 4000));
      const r = await restoreWorld(snap);
      console.log(
        `sprint25: restauración cambió=${r.changed} ${r.ms} ms; total ${Date.now() - t0} ms`,
      );
    }
    expect(await worldChanged(snap)).toBe(false);
  }, 240_000);
});
