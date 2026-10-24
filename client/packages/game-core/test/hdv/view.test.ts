/**
 * Sprint 25 T5: selectores de vista del mercadillo (`selectors/hdv.ts`).
 */

import { describe, expect, it } from "vitest";
import { buildModelIndex } from "../../src/hdv/models";
import { handleIntent } from "../../src/intents/index";
import type { Intent } from "../../src/intents/types";
import { reduce } from "../../src/reduce";
import {
  hdvTaxPreview,
  isHdvBuyPending,
  selectHdvBuyView,
  selectHdvHistory,
  selectHdvSellView,
  selectHdvStats,
} from "../../src/selectors/hdv";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";
import { fx, makeLang } from "./helpers";

const LANG = makeLang(
  [
    {
      id: 2475,
      name: "Anillo de la Aventurera",
      level: 12,
      type: 9,
      set: 5,
      stats: [fx(118, 5, 10)],
    },
    { id: 768, name: "Anillo Débil", level: 5, type: 9, stats: [fx(123, 3)] },
    {
      id: 8448,
      name: "Anillo Fuerte",
      level: 40,
      type: 9,
      stats: [fx(118, 30, 50)],
    },
  ],
  { 5: "Panoplia de la Aventurera" },
);
const INDEX = buildModelIndex(LANG, [9]);
const NO_FILTER = { text: "", effects: [] } as const;

function run(state: SessionState, intent: Intent, now = 10_000): SessionState {
  const o = handleIntent(state, intent, now, LANG);
  expect(o.result.ok).toBe(true);
  return o.state;
}

function opened(): SessionState {
  let s = feed(reduce, worldState(), ["ECK11|1,10,100;9;1.0;2000;400;-1;1500"]);
  s = { ...s, inventory: { ...s.inventory, kamas: 600 } };
  s = run(s, { type: "hdvOpenType", category: 9 });
  s = feed(reduce, s, ["EHL9|8448;2475;768;99999"]);
  s = run(s, { type: "hdvSelect", templateId: 2475 });
  return feed(reduce, s, [
    "EHl2475|7;76#1#0#0#0d0+1,f186#64#0#0#0d0+0;500;5000;;2475|8;;300;;90000;2475|9;;;;;2475",
    "EHP2475|450",
  ]);
}

describe("selectHdvBuyView", () => {
  it("filters models with filterModels and keeps unknown ids out", () => {
    const view = selectHdvBuyView(opened(), INDEX, NO_FILTER, 10_000);
    expect(view?.models.map((m) => [m.id, m.selected])).toEqual([
      [768, false],
      [2475, true],
      [8448, false],
    ]);
    expect(view?.totalModels).toBe(4);
    const strong = selectHdvBuyView(
      opened(),
      INDEX,
      { text: "", effects: [{ effectId: 118, min: 20 }] },
      10_000,
    );
    expect(strong?.models.map((m) => m.id)).toEqual([8448]);
    expect(selectHdvBuyView(worldState(), INDEX, NO_FILTER, 0)).toBeNull();
  });

  it("groups the selected model offers by lot and marks the best", () => {
    const view = selectHdvBuyView(opened(), INDEX, NO_FILTER, 10_000);
    const sel = view?.selected;
    expect(sel?.model?.name).toBe("Anillo de la Aventurera");
    expect(sel?.average).toBe(450);
    expect(
      sel?.groups.map((g) => [g.lot, g.rows.map((r) => [r.lineId, r.price])]),
    ).toEqual([
      [
        1,
        [
          [8, 300],
          [7, 500],
        ],
      ],
      [10, [[7, 5000]]],
      [100, [[8, 90000]]],
    ]);
    const x1 = sel?.groups[0]?.rows ?? [];
    expect(x1.map((r) => [r.lineId, r.best, r.affordable])).toEqual([
      [8, true, true],
      [7, false, true],
    ]);
    // Con 600 kamas el x10 y el x100 no llegan.
    expect(sel?.groups[1]?.rows[0]?.affordable).toBe(false);
    expect(sel?.groups[0]?.rows[1]?.effects).toEqual([
      { id: 0x76, p1: 1, p2: 0, p3: 0, dice: "0d0+1" },
    ]);
    expect(sel?.groups[2]?.rows[0]?.unitPrice).toBe(900);
  });

  it("reports loading models and lines until EHL and EHl arrive", () => {
    let s = feed(reduce, worldState(), [
      "ECK11|1,10,100;9;1.0;2000;400;-1;1500",
    ]);
    s = run(s, { type: "hdvOpenType", category: 9 });
    expect(selectHdvBuyView(s, INDEX, NO_FILTER, 0)?.loadingModels).toBe(true);
    s = feed(reduce, s, ["EHL9|2475;768"]);
    expect(selectHdvBuyView(s, INDEX, NO_FILTER, 0)?.loadingModels).toBe(false);
    s = run(s, { type: "hdvSelect", templateId: 768 });
    expect(
      selectHdvBuyView(s, INDEX, NO_FILTER, 0)?.selected?.loadingLines,
    ).toBe(true);
    // Un `EHl` de otro modelo no cierra la carga; el del seleccionado, sí (aunque venga vacío).
    s = feed(reduce, s, ["EHl2475|1;;10;;;2475", "EHl768|"]);
    const sel = selectHdvBuyView(s, INDEX, NO_FILTER, 0)?.selected;
    expect(sel?.loadingLines).toBe(false);
    expect(sel?.groups.every((g) => g.rows.length === 0)).toBe(true);
    // `EHS` sin resultado no trae `EHL` ni `EHl`: deja de cargar.
    s = run(s, { type: "hdvSearch", category: 9, templateId: 999 });
    expect(selectHdvBuyView(s, INDEX, NO_FILTER, 0)?.loadingModels).toBe(true);
    s = feed(reduce, s, ["EHS"]);
    const after = selectHdvBuyView(s, INDEX, NO_FILTER, 0);
    expect(after?.loadingModels).toBe(false);
    expect(after?.selected?.loadingLines).toBe(false);
  });

  it("reports pending buys until they expire", () => {
    let s = opened();
    s = run(s, { type: "hdvBuy", lineId: 8, lot: 1 }, 20_000);
    expect(isHdvBuyPending(s, 21_000)).toBe(true);
    expect(isHdvBuyPending(s, 25_000)).toBe(false);
    const view = selectHdvBuyView(s, INDEX, NO_FILTER, 21_000);
    expect(view?.buyPending).toBe(true);
    expect(view?.selected?.groups[0]?.rows[0]).toMatchObject({
      lineId: 8,
      pending: true,
    });
    expect(selectHdvBuyView(s, INDEX, NO_FILTER, 26_000)?.buyPending).toBe(
      false,
    );
  });

  it("does not filter soul categories", () => {
    let s = feed(reduce, worldState(), [
      "ECK11|1,10,100;9,124;1.0;2000;400;-1;1500",
    ]);
    s = run(s, { type: "hdvOpenType", category: 124 });
    s = feed(reduce, s, ["EHL124|121;300"]);
    const view = selectHdvBuyView(s, INDEX, { text: "zzz", effects: [] }, 0);
    expect(view?.soulType).toBe(true);
    expect(view?.models.map((m) => [m.id, m.name])).toEqual([
      [121, null],
      [300, null],
    ]);
  });

  it("exposes the panoplia answer for the selected model", () => {
    let s = opened();
    expect(
      selectHdvBuyView(s, INDEX, NO_FILTER, 10_000)?.selected?.itemSet,
    ).toEqual({ status: "loading", data: null });
    s = feed(reduce, s, ["YIS|1|38|2475|ok|5|5|1|0|2~76#a#0#0|"]);
    const set = selectHdvBuyView(s, INDEX, NO_FILTER, 10_000)?.selected
      ?.itemSet;
    expect(set?.status).toBe("ok");
    expect(set?.data?.tiers).toEqual([
      { pieces: 2, effects: [{ id: 0x76, p1: 10, p2: 0, p3: 0 }] },
    ]);
  });
});

describe("selectHdvSellView", () => {
  it("lists own offers and previews the tax", () => {
    let s = feed(reduce, worldState(), ["ECK10|1,10,100;9;5.0;2000;2;-1;1500"]);
    expect(selectHdvBuyView(s, INDEX, NO_FILTER, 0)).toBeNull();
    s = feed(reduce, s, ["EL5;10;2475;;5000;350|6;1;768;;900;350"]);
    const view = selectHdvSellView(s, INDEX);
    expect(view).toMatchObject({
      mode: "sell",
      tax: 5,
      maxOffers: 2,
      source: "server",
      full: true,
    });
    expect(view?.offers.map((o) => [o.lineId, o.name, o.price])).toEqual([
      [5, "Anillo de la Aventurera", 5000],
      [6, "Anillo Débil", 900],
    ]);
    expect(hdvTaxPreview(s, 1000)).toBe(50);
    expect(hdvTaxPreview(worldState(), 1000)).toBe(0);
  });

  it("falls back to the offers placed in this session until an EL arrives", () => {
    let s = feed(reduce, worldState(), [
      "ECK10|1,10,100;9;5.0;2000;400;-1;1500",
    ]);
    s = feed(reduce, s, ["EmK+7|1|768||900|350"]);
    expect(selectHdvSellView(s, INDEX)).toMatchObject({
      source: "session",
      full: false,
      offers: [{ lineId: 7, templateId: 768, price: 900 }],
    });
    // Con el `EL` del servidor manda el servidor, aunque venga vacío (oferta vendida o retirada).
    s = feed(reduce, s, ["EL"]);
    expect(selectHdvSellView(s, INDEX)).toMatchObject({
      source: "server",
      offers: [],
    });
  });
});

describe("Demonis read views", () => {
  it("shows loading and the last ok data", () => {
    let s = worldState();
    expect(selectHdvHistory(s)).toEqual({
      status: "idle",
      loading: false,
      data: null,
    });
    s = run(s, { type: "hdvHistoryPage", page: 0 }, 1000);
    expect(selectHdvHistory(s)).toMatchObject({
      status: "loading",
      loading: true,
    });
    s = feed(reduce, s, ["YHV|1|38|0|ok|1790495794103|0|"]);
    expect(selectHdvHistory(s)).toEqual({
      status: "ok",
      loading: false,
      data: { page: 0, since: 1790495794103, more: false, rows: [] },
    });
    s = run(s, { type: "hdvHistoryPage", page: 1 }, 2000);
    // Mientras carga la siguiente, se conserva la anterior.
    expect(selectHdvHistory(s)).toMatchObject({
      loading: true,
      data: { page: 0 },
    });
    expect(selectHdvStats(s).sales.status).toBe("idle");
  });
});
