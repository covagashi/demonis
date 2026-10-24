/**
 * Sprint 25 T5: estado del mercadillo, correlación por `reqId`, límites de frecuencia e
 * intenciones. Los formatos son los de `fixtures/golden/hdv/` (sprint 25 T1).
 */

import { type FixtureRecord, parseRecord } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../src/clock";
import { buildModelIndex } from "../../src/hdv/models";
import { handleIntent } from "../../src/intents/index";
import type { Intent, IntentOutcome } from "../../src/intents/types";
import { type LocalEvent, reduceLocal } from "../../src/movement/local";
import { createMoveScheduler } from "../../src/movement/scheduler";
import { reduce } from "../../src/reduce";
import { selectHdvSellView } from "../../src/selectors/hdv";
import { HDV_SOUL_TYPES } from "../../src/state/hdv";
import type { SessionState } from "../../src/state/types";
import { makeLang } from "../hdv/helpers";
import { feed, worldState } from "../helpers";

const ECK11 = "ECK11|1,10,100;9,34,85,124;1.0;2000;400;-1;1500";
const ECK10 = "ECK10|1,10,100;9,34;5.0;2000;3;-1;1500";

const LANG = makeLang(
  [
    { id: 289, name: "Blé", level: 1, type: 34 },
    { id: 2018, name: "Orge", level: 1, type: 34 },
    { id: 2475, name: "Anillo de la Aventurera", level: 12, type: 9, set: 5 },
    { id: 768, name: "Anillo sin panoplia", level: 5, type: 9 },
  ],
  { 5: "Panoplia de la Aventurera" },
);

function withKamas(state: SessionState, kamas: number): SessionState {
  return { ...state, inventory: { ...state.inventory, kamas } };
}

function buyState(kamas = 1000): SessionState {
  return withKamas(feed(reduce, worldState(), [ECK11]), kamas);
}

function sellState(kamas = 1000): SessionState {
  return withKamas(feed(reduce, worldState(), [ECK10]), kamas);
}

const sentLines = (o: IntentOutcome): string[] =>
  o.effects.flatMap((e) => (e.type === "send" ? [e.line] : []));

/** Aplica la intención, comprueba que se acepta y devuelve estado y líneas enviadas. */
function run(
  state: SessionState,
  intent: Intent,
  now = 10_000,
): { state: SessionState; lines: string[] } {
  const o = handleIntent(state, intent, now, LANG);
  expect(o.result, JSON.stringify(intent)).toEqual({ ok: true });
  return { state: o.state, lines: sentLines(o) };
}

function refused(state: SessionState, intent: Intent, now = 10_000): string {
  const o = handleIntent(state, intent, now, LANG);
  expect(o.effects).toEqual([]);
  expect(o.state).toBe(state);
  if (o.result.ok) throw new Error("se esperaba un rechazo");
  return o.result.reason;
}

function hdvOf(state: SessionState) {
  const hdv = state.exchange?.hdv;
  if (hdv === undefined) throw new Error("sin mercadillo");
  return hdv;
}

/** Categoría 34 abierta, `EHL` recibida y modelo 289 seleccionado. */
function selected289(kamas = 1000): SessionState {
  let s = buyState(kamas);
  s = run(s, { type: "hdvOpenType", category: 34 }).state;
  s = feed(reduce, s, ["EHL34|289;2018"]);
  return run(s, { type: "hdvSelect", templateId: 289 }).state;
}

describe("hdv state", () => {
  it("opens with ECK11 and ECK10 and replaces the state each time", () => {
    const buy = buyState();
    expect(hdvOf(buy).info).toMatchObject({ mode: "buy", tax: 1 });
    expect(hdvOf(buy)).toMatchObject({
      type: null,
      templates: [],
      selected: null,
      pendingBuy: null,
    });
    const sell = sellState();
    expect(hdvOf(sell).info).toMatchObject({
      mode: "sell",
      maxAccountItems: 3,
    });
    expect(hdvOf(sell).sell).toEqual({
      offers: [],
      listed: false,
      session: [],
    });
    // Una apertura nueva descarta lo anterior.
    const again = feed(
      reduce,
      run(selected289(), { type: "hdvOpenType", category: 9 }).state,
      [ECK11],
    );
    expect(hdvOf(again).type).toBeNull();
  });

  it("applies EHL, EHl, EHP and EHm to the selected template", () => {
    let s = selected289();
    expect(hdvOf(s)).toMatchObject({
      type: 34,
      templates: [289, 2018],
      selected: 289,
    });
    s = feed(reduce, s, ["EHl289|3;;5;;3902;289|4;;;100;;289", "EHP289|42"]);
    expect([...hdvOf(s).lines.keys()]).toEqual([3, 4]);
    expect(hdvOf(s).average).toBe(42);
    // Compra de la línea 3: sale y vuelve con otros precios.
    s = feed(reduce, s, ["EHm-3", "EHm+3|289|||||289"]);
    expect(hdvOf(s).lines.get(3)?.prices).toEqual([null, null, null]);
    s = feed(reduce, s, ["EHm+3|289||7||3000|289"]);
    expect(hdvOf(s).lines.get(3)?.prices).toEqual([7, null, 3000]);
    // Una línea de otro modelo no entra.
    s = feed(reduce, s, ["EHm+9|2018||7||3000|2018"]);
    expect(hdvOf(s).lines.has(9)).toBe(false);
  });

  it("ignores EHL of another category", () => {
    let s = run(buyState(), { type: "hdvOpenType", category: 34 }).state;
    s = feed(reduce, s, ["EHL9|768;2475"]);
    expect(hdvOf(s).templates).toEqual([]);
    s = feed(reduce, s, ["EHL34|289"]);
    expect(hdvOf(s).templates).toEqual([289]);
  });

  it("ignores EHl of another template", () => {
    let s = selected289();
    s = feed(reduce, s, ["EHl2018|0;;9;;;2018", "EHP2018|99"]);
    expect(hdvOf(s).lines.size).toBe(0);
    expect(hdvOf(s).average).toBeNull();
    s = feed(reduce, s, ["EHl289|0;;5;;;289"]);
    expect(hdvOf(s).lines.size).toBe(1);
    // Otra respuesta vieja después de la buena no la pisa.
    s = feed(reduce, s, ["EHl2018|0;;9;;;2018", "EHl"]);
    expect([...hdvOf(s).lines.values()].map((l) => l.templateId)).toEqual([
      289,
    ]);
  });

  it("EHM minus removes selected template", () => {
    let s = selected289();
    s = feed(reduce, s, ["EHl289|0;;5;;;289", "EHP289|42"]);
    s = feed(reduce, s, ["EHM-289"]);
    expect(hdvOf(s)).toMatchObject({
      templates: [2018],
      selected: null,
      average: null,
    });
    expect(hdvOf(s).lines.size).toBe(0);
    // `EHM-` de otro modelo solo lo quita de la lista.
    let t = selected289();
    t = feed(reduce, t, ["EHl289|0;;5;;;289", "EHM-2018"]);
    expect(hdvOf(t)).toMatchObject({ templates: [289], selected: 289 });
    expect(hdvOf(t).lines.size).toBe(1);
  });

  it("tracks the search result and selects the model", () => {
    let s = buyState();
    const r = run(s, { type: "hdvSearch", category: 34, templateId: 289 });
    expect(r.lines).toEqual(["EHS34|289"]);
    s = feed(reduce, r.state, [
      "EHSK",
      "EHL34|289",
      "EHP289|42",
      "EHl289|0;;5;;3902;289",
    ]);
    expect(hdvOf(s)).toMatchObject({
      type: 34,
      templates: [289],
      selected: 289,
      average: 42,
      searchFound: true,
    });
    expect(hdvOf(s).lines.size).toBe(1);
    s = feed(
      reduce,
      run(s, { type: "hdvSearch", category: 34, templateId: 5 }).state,
      ["EHS"],
    );
    expect(hdvOf(s).searchFound).toBe(false);
    expect(hdvOf(s).selected).toBe(5);
  });

  it("handles soul categories with monster ids and stone templates", () => {
    expect(HDV_SOUL_TYPES).toEqual([85, 124, 125]);
    let s = run(buyState(), { type: "hdvOpenType", category: 124 }).state;
    s = feed(reduce, s, ["EHL124|121"]);
    expect(hdvOf(s)).toMatchObject({ soulType: true, templates: [121] });
    const sel = run(s, { type: "hdvSelect", templateId: 121 });
    // Sin YIS aunque el id 121 existiera como objeto con panoplia.
    expect(sel.lines).toEqual(["EHl121", "EHP121"]);
    s = feed(reduce, sel.state, [
      "EHl121|0;274#5#0#79;894385;;;10417",
      "EHP121|0",
      "EHm+1|10417|274#5#0#79|900||1000|10417",
    ]);
    // Las líneas llevan la piedra (10417) y entran aunque no coincida con `selected` (121).
    expect([...hdvOf(s).lines.values()].map((l) => l.templateId)).toEqual([
      10417, 10417,
    ]);
    expect(hdvOf(s).selected).toBe(121);
    const view = hdvOf(s);
    expect(view.soulType).toBe(true);
  });

  it("closes the pending buy with EHm minus, Im068 and Im172", () => {
    const base = feed(reduce, selected289(100), ["EHl289|3;;5;;3902;289"]);
    const bought = run(
      base,
      { type: "hdvBuy", lineId: 3, lot: 1, price: 5 },
      20_000,
    );
    expect(bought.lines).toEqual(["EHB3|1|5"]);
    expect(hdvOf(bought.state).pendingBuy).toMatchObject({
      lineId: 3,
      lot: 1,
      price: 5,
      templateId: 289,
    });
    expect(hdvOf(feed(reduce, bought.state, ["EHm-3"])).pendingBuy).toBeNull();
    const ok = feed(reduce, bought.state, ["Im068"]);
    expect(hdvOf(ok)).toMatchObject({
      pendingBuy: null,
      lastMessage: "bought",
    });
    const bad = feed(reduce, bought.state, ["Im172"]);
    expect(hdvOf(bad)).toMatchObject({
      pendingBuy: null,
      lastMessage: "buyError",
    });
  });
});

describe("hdv intents", () => {
  it("buy refused locally without kamas", () => {
    const base = feed(reduce, selected289(4), ["EHl289|3;;5;;3902;289"]);
    expect(refused(base, { type: "hdvBuy", lineId: 3, lot: 1, price: 5 })).toBe(
      "kamas",
    );
    expect(
      refused(base, { type: "hdvBuy", lineId: 3, lot: 100, price: 3902 }),
    ).toBe("kamas");
    // Sin ese lote.
    expect(
      refused(base, { type: "hdvBuy", lineId: 3, lot: 10, price: 10_000 }),
    ).toBe("invalid");
    expect(
      refused(base, { type: "hdvBuy", lineId: 77, lot: 1, price: 5 }),
    ).toBe("notFound");
    const rich = withKamas(base, 5);
    const r = run(
      rich,
      { type: "hdvBuy", lineId: 3, lot: 1, price: 5 },
      50_000,
    );
    expect(r.lines).toEqual(["EHB3|1|5"]);
    // Con una compra pendiente, otra se rechaza hasta que caduque (5 s).
    expect(
      refused(r.state, { type: "hdvBuy", lineId: 3, lot: 1, price: 5 }, 52_000),
    ).toBe("busy");
    expect(
      run(r.state, { type: "hdvBuy", lineId: 3, lot: 1, price: 5 }, 55_000)
        .lines,
    ).toEqual(["EHB3|1|5"]);
  });

  it("buy refuses a price that changed after EHm+", () => {
    const base = withKamas(
      feed(reduce, selected289(100), ["EHl289|3;;5;;3902;289"]),
      1_000_000,
    );
    // El jugador confirmó 5 y llega un EHm+ con 50 para la misma línea.
    const moved = feed(reduce, base, ["EHm+3|289||50||3902|289"]);
    expect(hdvOf(moved).lines.get(3)?.prices[0]).toBe(50);
    const stale = { type: "hdvBuy", lineId: 3, lot: 1, price: 5 } as const;
    expect(refused(moved, stale)).toBe("changed");
    expect(run(moved, { ...stale, price: 50 }, 9_000).lines).toEqual([
      "EHB3|1|50",
    ]);
  });

  it("requires the right mode and an open exchange", () => {
    const world = worldState();
    expect(refused(world, { type: "hdvOpenType", category: 34 })).toBe(
      "invalid",
    );
    expect(refused(sellState(), { type: "hdvOpenType", category: 34 })).toBe(
      "invalid",
    );
    expect(refused(buyState(), { type: "hdvWithdraw", offerId: 0 })).toBe(
      "invalid",
    );
    // Categoría que el HDV no tiene, modelo que no está en la lista.
    expect(refused(buyState(), { type: "hdvOpenType", category: 3 })).toBe(
      "invalid",
    );
    expect(refused(buyState(), { type: "hdvSelect", templateId: 289 })).toBe(
      "notFound",
    );
  });

  it("YIS sent only for models with set", () => {
    let s = run(buyState(), { type: "hdvOpenType", category: 9 }).state;
    s = feed(reduce, s, ["EHL9|2475;768"]);
    const noSet = run(s, { type: "hdvSelect", templateId: 768 }, 10_000);
    expect(noSet.lines).toEqual(["EHl768", "EHP768"]);
    expect(noSet.state.demonis.hdv.itemSet.reqId).toBeNull();
    const withSet = run(
      noSet.state,
      { type: "hdvSelect", templateId: 2475 },
      10_100,
    );
    expect(withSet.lines).toEqual(["EHl2475", "EHP2475", "YIS|1|2475"]);
    expect(withSet.state.demonis.hdv.itemSet).toMatchObject({
      reqId: 1,
      status: "loading",
      query: { templateId: 2475 },
    });
    // La misma consulta en vuelo no se repite.
    const again = run(
      withSet.state,
      { type: "hdvSelect", templateId: 2475 },
      10_200,
    );
    expect(again.lines).toEqual(["EHl2475", "EHP2475"]);
  });

  it("YIS inside the 200 ms window is deferred, not lost", () => {
    const clock = createFakeClock(10_000);
    let s = run(buyState(), { type: "hdvOpenType", category: 9 }).state;
    s = feed(reduce, s, ["EHL9|2475;768"]);
    const sent: string[] = [];
    const apply = (ev: LocalEvent): void => {
      s = reduceLocal(s, ev, clock.now());
      scheduler.sync(s);
    };
    const scheduler = createMoveScheduler({
      clock,
      send: (line) => sent.push(line),
      apply,
    });
    const first = run(s, { type: "hdvSelect", templateId: 2475 }, clock.now());
    s = first.state;
    scheduler.sync(s);
    clock.advance(50);
    // 50 ms después: dentro de la ventana del servidor.
    const second = run(s, { type: "hdvSelect", templateId: 2475 }, clock.now());
    expect(second.lines).toEqual(["EHl2475", "EHP2475"]);
    s = second.state;
    scheduler.sync(s);
    // Con otro modelo con panoplia dentro de la ventana sí se difiere.
    const other = makeLang([
      { id: 2475, name: "A", level: 1, type: 9, set: 5 },
      { id: 2476, name: "B", level: 1, type: 9, set: 6 },
    ]);
    s = feed(reduce, s, ["EHL9|2475;2476"]);
    const o = handleIntent(
      s,
      { type: "hdvSelect", templateId: 2476 },
      clock.now(),
      other,
    );
    expect(sentLines(o)).toEqual(["EHl2476", "EHP2476"]);
    s = o.state;
    scheduler.sync(s);
    expect(s.demonis.hdv.itemSet).toMatchObject({
      status: "loading",
      reqId: null,
    });
    clock.advance(149);
    expect(sent).toEqual([]);
    clock.advance(1);
    expect(sent).toEqual(["YIS|2|2476"]);
    expect(s.demonis.hdv.itemSet).toMatchObject({ reqId: 2, resend: false });
    scheduler.dispose();
  });

  it("sell rules: lot, price, tax and offer limit", () => {
    let s = sellState(1000);
    const guid = 563729;
    const inv = new Map(s.inventory.items);
    inv.set(guid, {
      guid,
      templateId: 289,
      quantity: 12,
      position: -1,
      effects: [],
      rarity: { raw: 0, tier: 0 },
      raw: "",
    });
    s = { ...s, inventory: { ...s.inventory, items: inv } };
    expect(
      run(s, { type: "hdvSell", guid, lot: 10, price: 1000 }).lines,
    ).toEqual(["EMO+563729|2|1000"]);
    // Lote mayor que la pila (el servidor cobraría la tasa y callaría).
    expect(refused(s, { type: "hdvSell", guid, lot: 100, price: 1000 })).toBe(
      "invalid",
    );
    expect(refused(s, { type: "hdvSell", guid, lot: 1, price: 0 })).toBe(
      "invalid",
    );
    expect(
      refused(s, { type: "hdvSell", guid, lot: 1, price: 2_000_000_001 }),
    ).toBe("invalid");
    expect(refused(s, { type: "hdvSell", guid: 1, lot: 1, price: 10 })).toBe(
      "notFound",
    );
    // Tasa 5 %: 1000 de precio cuestan 50; con 49 kamas no llega.
    expect(
      refused(withKamas(s, 49), { type: "hdvSell", guid, lot: 1, price: 1000 }),
    ).toBe("kamas");
    expect(
      run(withKamas(s, 50), { type: "hdvSell", guid, lot: 1, price: 1000 })
        .lines,
    ).toEqual(["EMO+563729|1|1000"]);
    // `maxAccountItems` = 3.
    const full = feed(reduce, s, [
      "EL0;1;289;;10;350|1;1;289;;10;350|2;1;289;;10;350",
    ]);
    expect(refused(full, { type: "hdvSell", guid, lot: 1, price: 10 })).toBe(
      "limit",
    );
  });

  it("tracks own offers with EL, EmK plus and EmK minus", () => {
    let s = sellState();
    s = feed(reduce, s, ["EL"]);
    expect(hdvOf(s).sell).toMatchObject({ offers: [], listed: true });
    expect(refused(s, { type: "hdvWithdraw", offerId: 0 })).toBe("notFound");
    // `EmK+` se anota en la sesión y el `EL` que lo sigue manda.
    s = feed(reduce, s, ["EmK+0|1|289||1000|350"]);
    expect(hdvOf(s).sell.session).toHaveLength(1);
    expect(run(s, { type: "hdvWithdraw", offerId: 0 }).lines).toEqual([
      "EMO-0|1",
    ]);
    // Con el Java correcto, `EL` trae la lista completa.
    s = feed(reduce, s, ["EL5;10;289;;5000;350|6;1;2475;;900;350"]);
    expect(hdvOf(s).sell.offers.map((o) => [o.lineId, o.lot, o.price])).toEqual(
      [
        [5, 10, 5000],
        [6, 1, 900],
      ],
    );
    s = feed(reduce, s, ["EmK-5"]);
    expect(hdvOf(s).sell.offers.map((o) => o.lineId)).toEqual([6]);
    s = feed(reduce, s, ["Im058"]);
    expect(hdvOf(s).lastMessage).toBe("maxOffers");
  });
});

describe("hdv Demonis reads", () => {
  it("only latest reqId is applied", () => {
    const base = worldState();
    const first = run(base, { type: "hdvHistoryPage", page: 0 }, 10_000);
    expect(first.lines).toEqual(["YHV|1|0"]);
    // Segunda lectura dentro de los 400 ms: rechazada.
    expect(
      refused(first.state, { type: "hdvHistoryPage", page: 1 }, 10_399),
    ).toBe("busy");
    const second = run(
      first.state,
      { type: "hdvHistoryPage", page: 1 },
      10_400,
    );
    expect(second.lines).toEqual(["YHV|2|1"]);
    // La respuesta al `reqId` 1 ya no cuenta; la del 2 sí.
    let s = feed(reduce, second.state, [
      "YHV|1|38|0|ok|1790495794103|0|289~Bl%C3%A9%20~1~5~1792819456798",
    ]);
    expect(s.demonis.hdv.history).toMatchObject({
      status: "loading",
      data: null,
    });
    s = feed(reduce, s, [
      "YHV|2|38|1|ok|1790495794103|1|2475~Anillo~2~900~1792819456999",
    ]);
    expect(s.demonis.hdv.history).toMatchObject({
      status: "ok",
      reqId: 2,
      data: {
        page: 1,
        more: true,
        rows: [{ templateId: 2475, name: "Anillo", quantity: 2, kamas: 900 }],
      },
    });
    // Una respuesta repetida del 1 después tampoco pisa.
    s = feed(reduce, s, ["YHV|1|38|0|unavailable"]);
    expect(s.demonis.hdv.history.status).toBe("ok");
  });

  it("keeps one reqId counter for all classes and one latest per class", () => {
    let s = worldState();
    s = run(s, { type: "hdvHistoryPage", page: 0 }, 1000).state;
    s = run(
      s,
      { type: "hdvSalesQuery", page: 0, days: 7, itemType: 34, search: "Blé" },
      1000,
    ).state;
    s = run(
      s,
      { type: "hdvMarketQuery", templateId: 289, days: 1, source: 2 },
      1500,
    ).state;
    expect([
      s.demonis.hdv.history.reqId,
      s.demonis.hdv.sales.reqId,
      s.demonis.hdv.market.reqId,
    ]).toEqual([1, 2, 3]);
    // YHM comparte ventana entre `H` y `M`: pedir otra a los 399 ms de la última (1500) se rechaza.
    expect(
      refused(
        s,
        { type: "hdvSalesQuery", page: 1, days: 7, itemType: 0, search: "" },
        1899,
      ),
    ).toBe("busy");
    s = feed(reduce, s, [
      "YHM|2|38|H|ok|1790495794103|0|289~Bl%C3%A9%20~1~5~1792819456798|1|1|5",
      "YHM|3|38|M|ok|1792733081227|1792819481227|1792818000000~1~5~1792819456798",
    ]);
    expect(s.demonis.hdv.sales).toMatchObject({
      status: "ok",
      data: { sales: 1, units: 1, kamas: 5 },
    });
    expect(s.demonis.hdv.market.data?.buckets).toEqual([
      { start: 1792818000000, units: 1, kamas: 5, last: 1792819456798 },
    ]);
    // La respuesta de `M` con el `reqId` de `H` no vale.
    const stale = feed(reduce, s, ["YHM|2|38|M|invalid"]);
    expect(stale.demonis.hdv.market.status).toBe("ok");
  });

  it("rejects out of range reads locally", () => {
    const w = worldState();
    expect(refused(w, { type: "hdvHistoryPage", page: 10_001 })).toBe(
      "invalid",
    );
    expect(
      refused(w, {
        type: "hdvSalesQuery",
        page: 84,
        days: 7,
        itemType: 0,
        search: "",
      }),
    ).toBe("invalid");
    expect(
      refused(w, {
        type: "hdvMarketQuery",
        templateId: 289,
        days: 5 as 7,
        source: 2,
      }),
    ).toBe("invalid");
    expect(
      refused(w, {
        type: "hdvMarketQuery",
        templateId: 289,
        days: 7,
        source: 3 as 2,
      }),
    ).toBe("invalid");
  });

  it("busy retries once after window", () => {
    const clock = createFakeClock(10_000);
    let state = worldState();
    const sent: string[] = [];
    const apply = (ev: LocalEvent): void => {
      state = reduceLocal(state, ev, clock.now());
      scheduler.sync(state);
    };
    const scheduler = createMoveScheduler({
      clock,
      send: (line) => sent.push(line),
      apply,
    });
    state = run(state, { type: "hdvHistoryPage", page: 3 }, clock.now()).state;
    scheduler.sync(state);
    // Respuesta `busy` a los 50 ms.
    clock.advance(50);
    state = feed(reduce, state, ["YHV|1|38|3|busy"], clock.now());
    scheduler.sync(state);
    expect(state.demonis.hdv.history).toMatchObject({
      status: "busy",
      dueAt: 10_450,
    });
    clock.advance(399);
    expect(sent).toEqual([]);
    clock.advance(1);
    // Un único reintento, con `reqId` nuevo.
    expect(sent).toEqual(["YHV|2|3"]);
    expect(state.demonis.hdv.history).toMatchObject({
      reqId: 2,
      status: "loading",
      retried: true,
      resend: false,
    });
    // La respuesta vieja `busy` del 1 ya no cuenta; la nueva `busy` del 2 no se reintenta más.
    state = feed(reduce, state, ["YHV|1|38|3|busy"], clock.now());
    expect(state.demonis.hdv.history.dueAt).toBeNull();
    state = feed(reduce, state, ["YHV|2|38|3|busy"], clock.now());
    scheduler.sync(state);
    expect(state.demonis.hdv.history).toMatchObject({
      status: "busy",
      dueAt: null,
    });
    clock.advance(5000);
    expect(sent).toEqual(["YHV|2|3"]);
    expect(clock.pending()).toBe(0);
    scheduler.dispose();
  });

  it("applies YIS answers and caches them by model", () => {
    let s = run(buyState(), { type: "hdvOpenType", category: 9 }).state;
    s = feed(reduce, s, ["EHL9|2475"]);
    s = run(s, { type: "hdvSelect", templateId: 2475 }, 10_000).state;
    s = feed(reduce, s, ["YIS|1|38|2475|ok|5|5|1|0|2~76#a#0#0!3~76#f#0#0|"]);
    const cached = s.demonis.hdv.itemSets.get(2475);
    expect(cached).toMatchObject({ requestedSet: 5, active: 1 });
    expect(s.demonis.hdv.itemSet.status).toBe("ok");
    // Un modelo sin panoplia queda como `none`.
    const none = run(
      feed(reduce, s, ["EHL9|2475;768"]),
      { type: "hdvSelect", templateId: 768 },
      20_000,
    ).state;
    expect(none.demonis.hdv.itemSet.reqId).toBe(1);
    expect(
      feed(reduce, s, ["YIS|2|38|768|none"]).demonis.hdv.itemSets.has(768),
    ).toBe(false);
  });
});

// --- Capturas reales -------------------------------------------------------------------------

const raw = import.meta.glob("../../../../fixtures/golden/hdv/*.jsonl", {
  query: "?raw",
  import: "default",
  eager: true,
});

function inLines(file: string, session?: string): string[] {
  const entry = Object.entries(raw).find(([path]) => path.endsWith(file));
  expect(entry, `falta hdv/${file}`).toBeDefined();
  return String((entry as [string, unknown])[1])
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l): FixtureRecord => parseRecord(l))
    .filter(
      (r) =>
        r.dir === "in" &&
        r.ch === "game" &&
        (session === undefined || r.s === session),
    )
    .map((r) => r.line);
}

describe("hdv goldens", () => {
  it("sell.jsonl leaves the offers placed in the session", () => {
    const s = feed(reduce, worldState(), inLines("sell.jsonl"));
    // El golden acaba con `EV`; el intercambio sigue hasta el paquete siguiente.
    expect(s.exchange?.result).toBe("cancelled");
  });

  it("buy-browse.jsonl builds categories, lines and averages", () => {
    const lines = inLines("buy-browse.jsonl");
    let s = feed(reduce, worldState(), lines.slice(0, 1));
    s = run(s, { type: "hdvOpenType", category: 34 }).state;
    s = feed(reduce, s, [lines[1] ?? ""]);
    expect(hdvOf(s).templates).toContain(289);
    s = run(s, { type: "hdvSelect", templateId: 289 }).state;
    s = feed(reduce, s, ["EHl289|0;;5;;3902;289", "EHP289|42"]);
    expect(hdvOf(s).lines.get(0)?.prices).toEqual([5, null, 3902]);
    expect(hdvOf(s).average).toBe(42);
  });

  it("sell.jsonl: EL lists the offers, EmK- removes the first of the line", () => {
    const lines = inLines("sell.jsonl");
    // ECK10 y el EL vacío de la apertura.
    let s = feed(reduce, worldState(), lines.slice(0, 2));
    expect(hdvOf(s).sell).toMatchObject({ offers: [], listed: true });
    // Tras tres `EMO+` de Blé (lotes 1, 10 y 100) y el anillo: las cuatro ofertas, tres con el mismo lineId.
    s = feed(reduce, s, lines.filter((l) => /^(EmK\+|EL)/.test(l)).slice(1, 9));
    const offers = hdvOf(s).sell.offers;
    expect(offers.map((o) => [o.templateId, o.lot, o.price])).toEqual([
      [289, 1, 1000],
      [289, 10, 10_000],
      [289, 100, 100_000],
      [2475, 1, 50_000],
    ]);
    const wheat = offers[0]?.lineId ?? -1;
    expect(offers.slice(0, 3).every((o) => o.lineId === wheat)).toBe(true);
    expect(offers[3]?.lineId).not.toBe(wheat);
    // Retiro: EmK- quita solo la primera oferta de la línea (el lote 1); el EL que lo sigue manda.
    const withdrawn = feed(reduce, s, [`EmK-${String(wheat)}`]);
    expect(hdvOf(withdrawn).sell.offers.map((o) => o.lot)).toEqual([
      10, 100, 1,
    ]);
  });

  it("sell.jsonl: the whole capture ends with no offers and the view trusts the EL", () => {
    const s = feed(reduce, worldState(), inLines("sell.jsonl"));
    expect(s.exchange?.result).toBe("cancelled");
    expect(hdvOf(s).sell.offers).toEqual([]);
    expect(hdvOf(s).sell.listed).toBe(true);
    expect(selectHdvSellView(s, buildModelIndex(LANG, [34]))?.source).toBe(
      "server",
    );
  });

  it("buy.jsonl: the real purchase closes pendingBuy with EHm- and refreshes the line", () => {
    const lines = inLines("buy.jsonl", "h2");
    const at = lines.findIndex((l) => l.startsWith("Ow"));
    // ECK11, EHL34 y EHl289 antes de comprar.
    let s = feed(reduce, worldState(), lines.slice(0, 1));
    s = run(s, { type: "hdvOpenType", category: 34 }).state;
    s = feed(reduce, s, lines.slice(1, 2));
    s = run(s, { type: "hdvSelect", templateId: 289 }).state;
    s = feed(reduce, s, lines.slice(2, 3));
    s = withKamas(s, 100_000);
    expect(hdvOf(s).lines.get(38209)?.prices).toEqual([5, 10_000, 3902]);
    const bought = run(
      s,
      { type: "hdvBuy", lineId: 38209, lot: 1, price: 5 },
      1_000,
    );
    expect(bought.lines).toEqual(["EHB38209|1|5"]);
    expect(hdvOf(bought.state).pendingBuy).toMatchObject({ lineId: 38209 });
    // Ow, As, OAKO, Ow: aún pendiente. EHm-: se cierra. EHm+: la línea sigue con otros precios.
    const upToMinus = lines.findIndex((l) => l.startsWith("EHm-"));
    expect(at).toBeGreaterThan(2);
    const mid = feed(reduce, bought.state, lines.slice(3, upToMinus));
    expect(hdvOf(mid).pendingBuy).not.toBeNull();
    const after = feed(reduce, mid, lines.slice(upToMinus));
    expect(hdvOf(after).pendingBuy).toBeNull();
    expect(hdvOf(after).lastMessage).toBe("bought");
    expect(hdvOf(after).lines.get(38209)?.prices).toEqual([5, 10_000, 3902]);
  });

  it("buy.jsonl: the seller receives Im065 as a sold message", () => {
    const s = feed(reduce, sellState(), inLines("buy.jsonl", "h1"));
    expect(hdvOf(s).lastMessage).toBe("sold");
  });
});
