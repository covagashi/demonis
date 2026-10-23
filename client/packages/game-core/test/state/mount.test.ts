import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import type { LangData } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import { selectMountView, selectParkView } from "../../src/selectors/mount";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

const body = (id: number, over: { color?: number; mountable?: 0 | 1 } = {}) =>
  `${id}:${over.color ?? 10}:?,?,?,?,?,?,?,?,?,?,?,?,?,?:,,1,2:SansNom:1:4000,4000,5500:5:${over.mountable ?? 1}:524:0:10000,10000:1000,1000:1109,1109:2500,-10000,10000:10000,10000:-1:10:7d#5#0#0:0,240:0,20:`;
const M1 = body(-6476);
const M2 = body(-6477);
const M3 = body(-6478);
const sends = (effects: { type: string; line?: string }[]) =>
  effects.filter((e) => e.type === "send").map((e) => e.line);

const LANG: LangData = {
  rides: {
    RI: {
      "10": {
        n: "Dragopavo pelirrojo",
        c1: "16747520",
        c2: "-1",
        c3: "16747520",
        g: "7002",
      },
    },
    RIA: { "1": { n: "Infatigable", d: "Mucha energía." } },
  },
};

const inPark = (lines: readonly string[]): SessionState =>
  feed(reduce, worldState(), [
    "Rp10298|0;785000;3;3;;;0",
    `ECK16|${M1};${M2}~${M3}`,
    ...lines,
  ]);

describe("mount state", () => {
  it("tracks Re, Rr, Rx and Rn", () => {
    let s = feed(reduce, worldState(), [`Re+${M1}`, "Rr+", "Rx50"]);
    expect(s.world.mount).toMatchObject({
      riding: true,
      xpShare: 50,
      equipped: { id: -6476 },
    });
    s = feed(reduce, s, ["RnPippoplo"]);
    expect(s.world.mount.equipped?.name).toBe("Pippoplo");
    s = feed(reduce, s, [`Rd${M2}`]);
    expect(s.world.mount.lastDescription?.id).toBe(-6477);
    s = feed(reduce, s, ["Re-"]);
    expect(s.world.mount).toMatchObject({ equipped: null, riding: false });
  });

  it("reduces ECK16 stable and paddock", () => {
    const s = inPark([]);
    expect(s.world.park).toMatchObject({
      mapId: 10298,
      owner: 0,
      price: 785000,
      size: 3,
      maxObjects: 3,
      guild: null,
      saleDialog: null,
    });
    expect(s.world.park?.stable.map((m) => m.id)).toEqual([-6476, -6477]);
    expect(s.world.park?.paddock.map((m) => m.id)).toEqual([-6478]);
    expect(s.exchange?.type).toBe(16);
    // El cambio de mapa vacía el cercado.
    expect(
      feed(reduce, s, ["GDM|10298|0802221745|3a045c1f"]).world.park,
    ).toBeNull();
  });

  it("applies Ee and Ef moves", () => {
    let s = inPark([]);
    s = feed(reduce, s, ["Ee--6476", `Ef+${M1}`]);
    expect(s.world.park?.stable.map((m) => m.id)).toEqual([-6477]);
    expect(s.world.park?.paddock.map((m) => m.id)).toEqual([-6478, -6476]);
    s = feed(reduce, s, ["Ef--6478", `Ee+${M3}`, `Ee~${M2}`]);
    expect(s.world.park?.stable.map((m) => m.id)).toEqual([-6477, -6478]);
    expect(s.world.park?.paddock.map((m) => m.id)).toEqual([-6476]);
  });

  it("tracks the RD sale dialog", () => {
    let s = feed(reduce, worldState(), ["Rp10298|0;785000;3;3;;;0"]);
    s = feed(reduce, s, ["RD10298|785000|0"]);
    expect(s.world.park?.saleDialog).toEqual({ mapId: 10298, price: 785000 });
    expect(feed(reduce, s, ["Rv"]).world.park?.saleDialog).toBeNull();
  });
});

describe("mount intents", () => {
  it("rejects ride without mount", () => {
    const s = worldState();
    const out = handleIntent(s, { type: "toggleRide" }, 0);
    expect(out.result).toEqual({ ok: false, reason: "noMount" });
    expect(out.effects).toEqual([]);
    const fixed = feed(reduce, s, [`Re+${body(-6476, { mountable: 0 })}`]);
    expect(handleIntent(fixed, { type: "toggleRide" }, 0).result).toEqual({
      ok: false,
      reason: "notMountable",
    });
  });

  it("sends Rr, Rx, Rn, Rc and Rf with local validation", () => {
    const s = feed(reduce, worldState(), [`Re+${M1}`]);
    const send = (intent: Parameters<typeof handleIntent>[1]) =>
      sends(handleIntent(s, intent, 0).effects);
    expect(send({ type: "toggleRide" })).toEqual(["Rr"]);
    expect(send({ type: "setMountXpShare", percent: 90 })).toEqual(["Rx90"]);
    expect(send({ type: "renameMount", name: "Pippoplo" })).toEqual([
      "RnPippoplo",
    ]);
    expect(send({ type: "castrateMount" })).toEqual(["Rc"]);
    expect(send({ type: "freeMount" })).toEqual(["Rf"]);
    for (const intent of [
      { type: "setMountXpShare", percent: 91 },
      { type: "setMountXpShare", percent: -1 },
      { type: "setMountXpShare", percent: 1.5 },
      { type: "renameMount", name: "" },
      { type: "renameMount", name: "a|b" },
      { type: "renameMount", name: "x".repeat(21) },
    ] as const) {
      expect(handleIntent(s, intent, 0).result).toEqual({
        ok: false,
        reason: "invalid",
      });
    }
    expect(
      handleIntent(s, { type: "renameMount", name: "x".repeat(20) }, 0).result,
    ).toEqual({ ok: true });
  });

  it("describes own and paddock mounts with the right prefix", () => {
    const s = inPark([`Re+${body(-6480)}`]);
    const send = (id: number) =>
      sends(handleIntent(s, { type: "describeMount", id }, 0).effects);
    expect(send(-6476)).toEqual(["Rd6476|0"]);
    expect(send(-6480)).toEqual(["Rd6480|0"]);
    expect(send(-6478)).toEqual(["Rp-6478"]);
    expect(
      handleIntent(s, { type: "describeMount", id: -1 }, 0).result,
    ).toEqual({ ok: false, reason: "notFound" });
  });

  it("sends park movements only with the paddock open", () => {
    const closed = feed(reduce, worldState(), [`Re+${M1}`]);
    expect(
      handleIntent(closed, { type: "moveParkMount", move: "toPark", id: 1 }, 0)
        .result,
    ).toEqual({ ok: false, reason: "unavailable" });
    const s = inPark([]);
    const run = (intent: Parameters<typeof handleIntent>[1]) =>
      sends(handleIntent(s, intent, 0).effects);
    expect(run({ type: "moveStableMount", move: "equip", id: -6476 })).toEqual([
      "Erg-6476",
    ]);
    expect(
      run({ type: "moveStableMount", move: "toCertificate", id: -6477 }),
    ).toEqual(["Erc-6477"]);
    expect(
      run({ type: "moveStableMount", move: "fromCertificate", id: 558474 }),
    ).toEqual(["ErC558474"]);
    expect(run({ type: "moveParkMount", move: "toPark", id: -6476 })).toEqual([
      "Efp-6476",
    ]);
    expect(run({ type: "moveParkMount", move: "toStable", id: -6478 })).toEqual(
      ["Efg-6478"],
    );
    expect(
      handleIntent(s, { type: "moveParkMount", move: "toStable", id: -6476 }, 0)
        .result,
    ).toEqual({ ok: false, reason: "notFound" });
    // Equipar con otra montura equipada se rechaza; desequipar necesita la equipada.
    const equipped = feed(reduce, s, [`Re+${body(-6480)}`]);
    expect(
      handleIntent(
        equipped,
        { type: "moveStableMount", move: "equip", id: -6476 },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "occupied" });
    expect(
      sends(
        handleIntent(
          equipped,
          { type: "moveStableMount", move: "unequip", id: -6480 },
          0,
        ).effects,
      ),
    ).toEqual(["Erp-6480"]);
  });

  it("handles park sale intents", () => {
    const base = feed(reduce, worldState(), ["Rp10298|0;785000;3;3;;;0"]);
    expect(handleIntent(base, { type: "buyPark" }, 0).result).toEqual({
      ok: false,
      reason: "unavailable",
    });
    const s = feed(reduce, base, ["RD10298|785000|0"]);
    expect(sends(handleIntent(s, { type: "buyPark" }, 0).effects)).toEqual([
      "Rb",
    ]);
    expect(
      sends(handleIntent(s, { type: "sellPark", price: 500000 }, 0).effects),
    ).toEqual(["Rs500000"]);
    expect(handleIntent(s, { type: "sellPark", price: 0 }, 0).result).toEqual({
      ok: false,
      reason: "invalid",
    });
    const closed = handleIntent(s, { type: "closeParkDialog" }, 0);
    expect(sends(closed.effects)).toEqual(["Rv"]);
    expect(closed.state.world.park?.saleDialog).toBeNull();
  });
});

describe("mount selectors", () => {
  it("selectMountView: riding bonuses from effects lang", () => {
    const s = feed(reduce, worldState(), [`Re+${M1}`]);
    const lang: LangData = {
      ...LANG,
      effects: { E: { "125": { d: "+#1{~1~2 a }#2 a la vitalidad" } } },
    };
    expect(selectMountView(s, lang).mount?.bonuses).toEqual([
      { effect: 125, value: 5, text: "+5 a la vitalidad" },
    ]);
    expect(selectMountView(s, LANG).mount?.bonuses).toEqual([]);
  });

  it("selectMountView: race name from rides", () => {
    const s = feed(reduce, worldState(), [`Re+${M1}`, "Rx30"]);
    const view = selectMountView(s, LANG);
    expect(view.canRide).toBe(true);
    expect(view.xpShare).toBe(30);
    expect(view.mount).toMatchObject({
      raceName: "Dragopavo pelirrojo",
      raceColors: [16747520, -1, 16747520],
      raceGfx: 7002,
      sex: "female",
      level: 5,
      energy: { cur: 1109, max: 1109, percent: 100 },
      serenity: { value: 2500, min: -10000, max: 10000, zone: "serene" },
      capacities: [
        { id: 1, name: "Infatigable", description: "Mucha energía." },
        { id: 2, name: null, description: null },
      ],
      reproductions: { castrated: false, max: 20 },
      fecundHours: null,
    });
    expect(selectMountView(s, {}).mount?.raceName).toBeNull();
    expect(selectMountView(worldState(), LANG)).toMatchObject({
      mount: null,
      canRide: false,
    });
  });

  it("selectParkView: lists and ownership", () => {
    const s = inPark([`Re+${body(-6480)}`]);
    const view = selectParkView(s, LANG);
    expect(view).toMatchObject({
      ownership: "forSale",
      occupancy: { used: 1, capacity: 3 },
      open: true,
    });
    expect(view?.stable.map((r) => r.name)).toEqual(["SansNom", "SansNom"]);
    expect(view?.stable[0]?.raceName).toBe("Dragopavo pelirrojo");
    expect(view?.equipped?.id).toBe(-6480);
    expect(selectParkView(worldState(), LANG)).toBeNull();
  });
});
