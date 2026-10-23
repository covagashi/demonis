import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../src/clock";
import { handleIntent } from "../../src/intents/index";
import type { LangData } from "../../src/lang/types";
import { type LocalEvent, reduceLocal } from "../../src/movement/local";
import { createMoveScheduler } from "../../src/movement/scheduler";
import { reduce } from "../../src/reduce";
import { selectZaapView } from "../../src/selectors/zaap";
import type { SessionState } from "../../src/state/types";
import {
  ZAAP_SILENCE_TIMEOUT_MS,
  ZAAP_TIMEOUT_ERROR,
  ZAAP_UNAVAILABLE_ERROR,
} from "../../src/state/zaap";
import { feed, packet, worldState } from "../helpers";

// Mapa 10298 (GDM de `worldState`), guardado en 7411.
const WC = "WC7411|7411;0|4263;90|7438;30";
const WC_FROM_HERE = "WC7411|10298;0|4263;90|7438;30";

const sends = (effects: { type: string; line?: string }[]) =>
  effects.filter((e) => e.type === "send").map((e) => e.line);

function withKamas(state: SessionState, kamas: number): SessionState {
  return { ...state, inventory: { ...state.inventory, kamas } };
}

function opened(line: string, kamas: number): SessionState {
  return withKamas(feed(reduce, worldState(), [line]), kamas);
}

const LANG: LangData = {
  maps: {
    MA: {
      m: {
        "10298": { x: 4, y: -19, sa: 95 },
        "4263": { x: 4, y: 19, sa: 37 },
        "7438": { x: 1, y: 1, sa: 38 },
        "7411": { x: 5, y: 7, sa: 37 },
      },
      sa: {
        "95": { n: "Ciudad de Astrub", a: 18 },
        "37": { n: "Campos de Astrub", a: 18 },
        "38": { n: "Bosque", a: 3 },
      },
      a: { "18": { n: "Astrub" }, "3": { n: "Amakna" } },
    },
  },
};

describe("zaap state", () => {
  it("opens with WC and closes with WV", () => {
    const open = opened(WC_FROM_HERE, 100);
    expect(open.world.zaap).toEqual({
      kind: "zaap",
      saveMapId: 7411,
      currentMapId: 10298,
      entries: [
        { mapId: 10298, cost: 0 },
        { mapId: 4263, cost: 90 },
        { mapId: 7438, cost: 30 },
      ],
      pending: null,
      pendingAt: null,
      error: null,
    });
    expect(feed(reduce, open, ["WV"]).world.zaap).toBeNull();
    // `Wv` no cierra un zaap.
    expect(feed(reduce, open, ["Wv"]).world.zaap).not.toBeNull();
  });

  it("opens with Wc and closes with Wv", () => {
    const open = opened("Wc10298|4263;20|7438;20|", 100);
    expect(open.world.zaap).toMatchObject({
      kind: "zaapi",
      currentMapId: 10298,
      entries: [
        { mapId: 4263, cost: 20 },
        { mapId: 7438, cost: 20 },
      ],
    });
    expect(feed(reduce, open, ["Wv"]).world.zaap).toBeNull();
  });

  it("rejects zaap without kamas locally", () => {
    const state = opened(WC_FROM_HERE, 50);
    const out = handleIntent(state, { type: "useZaap", mapId: 4263 }, 1000);
    expect(out.result).toEqual({ ok: false, reason: "kamas" });
    expect(out.effects).toEqual([]);
    expect(out.state).toBe(state);
    const here = handleIntent(state, { type: "useZaap", mapId: 10298 }, 1000);
    expect(here.result).toEqual({ ok: false, reason: "current" });
    const unknown = handleIntent(state, { type: "useZaap", mapId: 1 }, 1000);
    expect(unknown.result).toEqual({ ok: false, reason: "notFound" });
  });

  it("rejects zaapi without kamas locally", () => {
    const state = opened("Wc10298|4263;20|", 19);
    const out = handleIntent(state, { type: "useZaapi", mapId: 4263 }, 1000);
    expect(out.result).toEqual({ ok: false, reason: "kamas" });
  });

  it("sends WU and keeps the destination pending", () => {
    const state = opened(WC_FROM_HERE, 100);
    const out = handleIntent(state, { type: "useZaap", mapId: 7438 }, 1000);
    expect(out.result).toEqual({ ok: true });
    expect(sends(out.effects)).toEqual(["WU7438"]);
    expect(out.state.world.zaap).toMatchObject({
      pending: 7438,
      pendingAt: 1000,
      error: null,
    });
    const again = handleIntent(
      out.state,
      { type: "useZaap", mapId: 4263 },
      1001,
    );
    expect(again.result).toEqual({ ok: false, reason: "busy" });
  });

  it("sends Wu for zaapi and closes with the matching packet", () => {
    const state = opened("Wc10298|4263;20|", 100);
    const out = handleIntent(state, { type: "useZaapi", mapId: 4263 }, 5);
    expect(sends(out.effects)).toEqual(["Wu4263"]);
    expect(
      sends(handleIntent(state, { type: "closeZaap" }, 5).effects),
    ).toEqual(["Wv"]);
    const zaap = opened(WC, 100);
    expect(sends(handleIntent(zaap, { type: "closeZaap" }, 5).effects)).toEqual(
      ["WV"],
    );
    const none = handleIntent(worldState(), { type: "closeZaap" }, 5);
    expect(none.result).toEqual({ ok: false, reason: "notFound" });
  });

  it("clears pending on GDM", () => {
    const state = opened(WC_FROM_HERE, 100);
    const sent = handleIntent(state, { type: "useZaap", mapId: 7438 }, 1000);
    const moved = feed(reduce, sent.state, ["GDM|7438|0802221745|3a045c1f"]);
    expect(moved.world.zaap).toBeNull();
    // Sin viaje pendiente, un `GDM` no toca la ventana.
    const idle = feed(reduce, state, ["GDM|7438|0802221745|3a045c1f"]);
    expect(idle.world.zaap).not.toBeNull();
  });

  it("sets an error on WUE and unblocks the list", () => {
    const state = opened(WC_FROM_HERE, 100);
    const sent = handleIntent(state, { type: "useZaap", mapId: 7438 }, 1000);
    const failed = feed(reduce, sent.state, ["WUE"]);
    expect(failed.world.zaap).toMatchObject({
      pending: null,
      pendingAt: null,
      error: ZAAP_UNAVAILABLE_ERROR,
    });
    expect(feed(reduce, worldState(), ["WUE"]).world.zaap).toBeNull();
  });

  it("times out silent WU", () => {
    const clock = createFakeClock(1000);
    let state = opened(WC_FROM_HERE, 100);
    const apply = (ev: LocalEvent): void => {
      state = reduceLocal(state, ev, clock.now());
      scheduler.sync(state);
    };
    const scheduler = createMoveScheduler({ clock, send: () => {}, apply });
    scheduler.sync(state);

    const out = handleIntent(
      state,
      { type: "useZaap", mapId: 7438 },
      clock.now(),
    );
    state = out.state;
    scheduler.sync(state);
    expect(state.world.zaap?.pending).toBe(7438);

    clock.advance(ZAAP_SILENCE_TIMEOUT_MS - 1);
    expect(state.world.zaap?.pending).toBe(7438);
    clock.advance(1);
    expect(state.world.zaap).toMatchObject({
      pending: null,
      pendingAt: null,
      error: ZAAP_TIMEOUT_ERROR,
    });
    expect(ZAAP_TIMEOUT_ERROR).toBe("El servidor no respondió");
    scheduler.dispose();
  });

  it("does not time out after an answer", () => {
    const clock = createFakeClock(1000);
    let state = opened(WC_FROM_HERE, 100);
    const apply = (ev: LocalEvent): void => {
      state = reduceLocal(state, ev, clock.now());
      scheduler.sync(state);
    };
    const scheduler = createMoveScheduler({ clock, send: () => {}, apply });
    state = handleIntent(
      state,
      { type: "useZaap", mapId: 7438 },
      clock.now(),
    ).state;
    scheduler.sync(state);
    state = reduce(state, packet("WUE"), clock.now());
    scheduler.sync(state);
    expect(clock.pending()).toBe(0);
    clock.advance(ZAAP_SILENCE_TIMEOUT_MS * 2);
    expect(state.world.zaap?.error).toBe(ZAAP_UNAVAILABLE_ERROR);
    scheduler.dispose();
  });
});

describe("selectZaapView", () => {
  it("returns null without a window", () => {
    expect(selectZaapView(worldState(), LANG)).toBeNull();
  });

  it("names, orders and flags the rows", () => {
    const state = opened(WC_FROM_HERE, 40);
    const view = selectZaapView(state, LANG);
    expect(view?.kind).toBe("zaap");
    expect(view?.kamas).toBe(40);
    expect(view?.rows).toEqual([
      {
        mapId: 7438,
        name: "Amakna (Bosque)",
        coords: "[1, 1]",
        cost: 30,
        affordable: true,
        current: false,
        isSave: false,
      },
      {
        mapId: 4263,
        name: "Astrub (Campos de Astrub)",
        coords: "[4, 19]",
        cost: 90,
        affordable: false,
        current: false,
        isSave: false,
      },
      {
        mapId: 10298,
        name: "Astrub (Ciudad de Astrub)",
        coords: "[4, -19]",
        cost: 0,
        affordable: true,
        current: true,
        isSave: false,
      },
    ]);
  });

  it("marks the save map and works without lang", () => {
    const state = opened(WC, 1000);
    const view = selectZaapView(state, {});
    expect(view?.rows.find((r) => r.mapId === 7411)).toMatchObject({
      isSave: true,
      name: "Mapa 7411",
      coords: "",
    });
  });
});
