import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../../src/context";
import { out } from "../../../src/emit/index";
import { parseServer, type ServerPacket } from "../../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

/** Igual que `GladiaProtocol.send`: `URLEncoder.encode(json).replace("+","%20")`. */
const wire = (json: unknown): string =>
  `YGS|${encodeURIComponent(JSON.stringify(json))}`;

const tonic = (over: Record<string, unknown> = {}) => ({
  family: "TENACITAS",
  kind: "STAT",
  grade: "SIMPLE",
  tier: 1,
  spell: 0,
  resale: 0,
  stats: { "210": 15, "211": 15 },
  triggers: [],
  ...over,
});

// Forma real de `fixtures/golden/demonis/gladia-shop.jsonl` (rev 5, SHOP, 2 ofertas recortadas).
const WITH_RUN = {
  schema: 1,
  revision: 5,
  owner: 38,
  gladiatons: 0,
  medals: 0,
  valiant: 0,
  karnage: false,
  entries: 0,
  incarnation: 1,
  run: {
    id: "entry-req-shop-1792877541313",
    incarnation: 1,
    room: 1,
    phase: "SHOP",
    coins: 10,
    unconfirmedGains: 0,
    shop: [
      {
        id: "entry-req-shop-1792877541313-1-0-0",
        tonic: tonic(),
        price: 3,
        bought: false,
        available: true,
        unavailableReason: "",
      },
      {
        id: "entry-req-shop-1792877541313-1-0-3",
        tonic: tonic({
          family: "MUTATIO",
          kind: "SPELL",
          spell: 30030,
          stats: {},
        }),
        price: 4,
        bought: false,
        available: true,
        unavailableReason: "",
      },
    ],
    slots: [null, null, null, null],
    passive: null,
    spells: { "30030": { tier: 1, bestElement: false } },
  },
  server: 2,
  actions: { reroll: 2, resale: [null, null, null, null, null] },
  canStart: false,
  quests: [],
  rewards: [
    {
      key: "final-hat",
      template: 30400,
      name: "Galea Troolex",
      enabled: true,
      price: 40,
      reason: "Cosmétique sans bonus de combat",
    },
  ],
  legacyRewards: [
    {
      key: "old-12838",
      name: "Scutum du Bel Huert",
      template: 12838,
      price: 2,
      currency: "OLD_MEDALS",
      reason: "Tarif historique",
      enabled: true,
    },
  ],
  rewardShop: false,
  bouftea: false,
};

// Forma real de `gladia-view.jsonl`: sin partida no hay `run` y `incarnation` es null.
const { run: _run, ...NO_RUN_BASE } = WITH_RUN;
const NO_RUN = {
  ...NO_RUN_BASE,
  revision: 0,
  incarnation: null,
  actions: { reroll: null, resale: [null, null, null, null, null] },
};

describe("YGS parser", () => {
  it("parses YGS with run and shop", () => {
    const p = parse(wire(WITH_RUN));
    expect(p.kind).toBe("demonis.gladiaState");
    if (p.kind !== "demonis.gladiaState") return;
    expect(p.state.revision).toBe(5);
    expect(p.state.run?.phase).toBe("SHOP");
    expect(p.state.run?.coins).toBe(10);
    expect(p.state.run?.shop).toHaveLength(2);
    expect(p.state.run?.shop[0]?.id).toBe("entry-req-shop-1792877541313-1-0-0");
    expect(p.state.run?.shop[1]?.tonic.spell).toBe(30030);
    expect(p.state.run?.shop[0]?.tonic.stats).toEqual({ "210": 15, "211": 15 });
    expect(p.state.run?.slots).toEqual([null, null, null, null]);
    expect(p.state.actions).toEqual({
      reroll: 2,
      resale: [null, null, null, null, null],
    });
    expect(p.state.rewards[0]?.key).toBe("final-hat");
    expect(p.state.legacyRewards[0]?.currency).toBe("OLD_MEDALS");
  });

  it("parses YGS without run", () => {
    const p = parse(wire(NO_RUN));
    expect(p.kind).toBe("demonis.gladiaState");
    if (p.kind !== "demonis.gladiaState") return;
    expect(p.state.run).toBeUndefined();
    expect("run" in p.state).toBe(false);
    expect(p.state.incarnation).toBeNull();
    expect(p.state.actions.reroll).toBeNull();
  });

  it("decodes plus as space and %20 alike", () => {
    const json = JSON.stringify({ ...NO_RUN, name: "a b" });
    const plus = `YGS|${encodeURIComponent(json).replace(/%20/g, "+")}`;
    const p = parse(plus);
    expect(p.kind).toBe("demonis.gladiaState");
    if (p.kind === "demonis.gladiaState") expect(p.state.name).toBe("a b");
  });

  it("keeps unknown fields", () => {
    const p = parse(
      wire({
        ...WITH_RUN,
        futuro: { x: 1 },
        run: { ...WITH_RUN.run, fightKey: "k" },
      }),
    );
    expect(p.kind).toBe("demonis.gladiaState");
    if (p.kind !== "demonis.gladiaState") return;
    expect(p.state.futuro).toEqual({ x: 1 });
    expect(p.state.run?.fightKey).toBe("k");
  });

  it("is malformed when a required field is missing", () => {
    for (const key of [
      "revision",
      "actions",
      "canStart",
      "rewards",
      "legacyRewards",
      "quests",
      "incarnation",
    ]) {
      const { [key]: _drop, ...rest } = WITH_RUN as Record<string, unknown>;
      expect(parse(wire(rest)).kind, key).toBe("malformed");
    }
    const noPhase = {
      ...WITH_RUN,
      run: { ...WITH_RUN.run, phase: undefined },
    };
    expect(parse(wire(noPhase)).kind).toBe("malformed");
    const badKind = {
      ...WITH_RUN,
      run: {
        ...WITH_RUN.run,
        passive: tonic({ kind: "OTHER" }),
      },
    };
    expect(parse(wire(badKind)).kind).toBe("malformed");
  });

  it("is malformed on bad JSON, bad schema or non-object", () => {
    expect(parse("YGS|%7Bno").kind).toBe("malformed");
    expect(parse("YGS|").kind).toBe("malformed");
    expect(parse(wire([1, 2])).kind).toBe("malformed");
    expect(parse(wire({ ...NO_RUN, schema: 2 })).kind).toBe("malformed");
  });
});

describe("YGA emitters", () => {
  it("emits view and exit", () => {
    expect(out.demonis.gladiaView()).toBe("YGA|view");
    expect(out.demonis.gladiaExit()).toBe("YGA|exit");
  });

  it("emits six-field actions", () => {
    expect(out.demonis.gladiaAction("start", "greq12345678", 0, "", 0)).toBe(
      "YGA|start|greq12345678|0||0",
    );
    expect(
      out.demonis.gladiaAction(
        "buy",
        "greq12345678",
        5,
        "entry-req-shop-1-1-0-0",
        -1,
      ),
    ).toBe("YGA|buy|greq12345678|5|entry-req-shop-1-1-0-0|-1");
    expect(out.demonis.gladiaAction("sell", "greq12345678", 7, "", 3)).toBe(
      "YGA|sell|greq12345678|7||3",
    );
  });

  it("rejects invalid fields", () => {
    const g = out.demonis.gladiaAction;
    expect(() => g("buy", "short", 1, "", 0)).toThrow(RangeError);
    expect(() => g("buy", "bad id with space", 1, "", 0)).toThrow(RangeError);
    expect(() => g("buy", "greq12345678", -1, "", 0)).toThrow(RangeError);
    expect(() => g("buy", "greq12345678", 1.5, "", 0)).toThrow(RangeError);
    expect(() => g("buy", "greq12345678", 1, "a|b", 0)).toThrow(RangeError);
    expect(() => g("buy", "greq12345678", 1, "x".repeat(121), 0)).toThrow(
      RangeError,
    );
    expect(() => g("buy", "greq12345678", 1, "", 4)).toThrow(RangeError);
    expect(() => g("buy", "greq12345678", 1, "", -3)).toThrow(RangeError);
    expect(() => g("BUY|x", "greq12345678", 1, "", 0)).toThrow(RangeError);
  });
});
