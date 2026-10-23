/** Sprint 22 T3: intenciones de tienda de PNJ, banco y kamas de intercambio. */

import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import type { Intent } from "../../src/intents/types";
import { reduce } from "../../src/reduce";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

const NPC =
  "GM|+277;1;0;-2;876;-4;9059^100;0;bfd284;603425;6ca347;0,0,0,0,0;-1;0";

const sent = (s: SessionState, intent: Intent) => {
  const out = handleIntent(s, intent, 0);
  return out.result.ok
    ? out.effects.filter((e) => e.type === "send").map((e) => e.line)
    : out.result;
};
const refused = (reason: string) => ({ ok: false, reason });
const withKamas = (s: SessionState, kamas: number): SessionState => ({
  ...s,
  inventory: { ...s.inventory, kamas },
});

const BAG = ["OAKO83a0a~1d4~5~~~100;", "OAKO83a0b~121~7~2~~100;"];

function shop(): SessionState {
  return feed(reduce, worldState(), [...BAG, "ECK0|-2", "EL6857;|311;"]);
}

function bank(): SessionState {
  return feed(reduce, worldState(), [
    ...BAG,
    "ECK5",
    "ELO855e0~173~7~~~100;;G3000",
  ]);
}

function trade(): SessionState {
  return feed(reduce, worldState(), [
    ...BAG,
    "ERK38|40|1",
    "ECK1",
    "EMKO+539146|3|100",
  ]);
}

describe("npc shop intents", () => {
  it("opens the shop of an NPC on the map", () => {
    const world = feed(reduce, worldState(), [NPC]);
    expect(sent(world, { type: "openNpcShop", actorId: -2 })).toEqual([
      "ER0|-2",
    ]);
    expect(sent(world, { type: "openNpcShop", actorId: -9 })).toEqual(
      refused("notFound"),
    );
    expect(sent(shop(), { type: "openNpcShop", actorId: -2 })).toEqual(
      refused("busy"),
    );
  });

  it("buys only what the catalog offers", () => {
    expect(sent(shop(), { type: "buy", templateId: 311, quantity: 5 })).toEqual(
      ["EB311|5"],
    );
    expect(sent(shop(), { type: "buy", templateId: 999, quantity: 1 })).toEqual(
      refused("notFound"),
    );
    expect(sent(shop(), { type: "buy", templateId: 311, quantity: 0 })).toEqual(
      refused("invalid"),
    );
    expect(
      sent(worldState(), { type: "buy", templateId: 311, quantity: 1 }),
    ).toEqual(refused("invalid"));
  });

  it("sells unequipped stacks within their quantity", () => {
    const s = shop();
    expect(sent(s, { type: "sell", guid: 539146, quantity: 3 })).toEqual([
      "ES539146|3",
    ]);
    expect(sent(s, { type: "sell", guid: 539146, quantity: 6 })).toEqual(
      refused("invalid"),
    );
    expect(sent(s, { type: "sell", guid: 539147, quantity: 1 })).toEqual(
      refused("invalid"),
    );
    expect(sent(s, { type: "sell", guid: 1, quantity: 1 })).toEqual(
      refused("notFound"),
    );
  });

  it("refuses while fighting", () => {
    const fighting = { ...shop(), fight: {} } as unknown as SessionState;
    expect(
      sent(fighting, { type: "buy", templateId: 311, quantity: 1 }),
    ).toEqual(refused("fight"));
  });
});

describe("trade offers", () => {
  it("withdraws part of an offer", () => {
    expect(
      sent(trade(), { type: "withdrawOffer", guid: 539146, quantity: 2 }),
    ).toEqual(["EMO-539146|2"]);
    expect(
      sent(trade(), { type: "withdrawOffer", guid: 539146, quantity: 4 }),
    ).toEqual(refused("invalid"));
    expect(
      sent(trade(), { type: "withdrawOffer", guid: 539147, quantity: 1 }),
    ).toEqual(refused("notFound"));
  });

  it("offers kamas up to the ones in the bag", () => {
    const rich = withKamas(trade(), 500);
    expect(sent(rich, { type: "offerKamas", amount: 500 })).toEqual(["EMG500"]);
    expect(sent(rich, { type: "offerKamas", amount: 0 })).toEqual(["EMG0"]);
    expect(sent(rich, { type: "offerKamas", amount: 501 })).toEqual(
      refused("invalid"),
    );
    expect(sent(rich, { type: "offerKamas", amount: -1 })).toEqual(
      refused("invalid"),
    );
  });
});

describe("bank intents", () => {
  it("stores and takes stacks", () => {
    const s = bank();
    expect(sent(s, { type: "storeItem", guid: 539146, quantity: 5 })).toEqual([
      "EMO+539146|5",
    ]);
    expect(sent(s, { type: "storeItem", guid: 539146, quantity: 6 })).toEqual(
      refused("invalid"),
    );
    expect(sent(s, { type: "storeItem", guid: 539147, quantity: 1 })).toEqual(
      refused("invalid"),
    );
    // El guid del banco es el de `EL` (hex 855e0 = 546272).
    expect(sent(s, { type: "takeItem", guid: 546272, quantity: 7 })).toEqual([
      "EMO-546272|7",
    ]);
    expect(sent(s, { type: "takeItem", guid: 546272, quantity: 8 })).toEqual(
      refused("invalid"),
    );
    expect(sent(s, { type: "takeItem", guid: 539146, quantity: 1 })).toEqual(
      refused("notFound"),
    );
    // Sin banco abierto no hay nada que hacer.
    expect(
      sent(shop(), { type: "storeItem", guid: 539146, quantity: 1 }),
    ).toEqual(refused("invalid"));
  });

  it("stores and takes kamas with sign", () => {
    const rich = withKamas(bank(), 1000);
    expect(sent(rich, { type: "storeKamas", amount: 1000 })).toEqual([
      "EMG1000",
    ]);
    expect(sent(rich, { type: "storeKamas", amount: 1001 })).toEqual(
      refused("invalid"),
    );
    expect(sent(rich, { type: "storeKamas", amount: -3000 })).toEqual([
      "EMG-3000",
    ]);
    expect(sent(rich, { type: "storeKamas", amount: -3001 })).toEqual(
      refused("invalid"),
    );
    expect(sent(rich, { type: "storeKamas", amount: 0 })).toEqual(
      refused("invalid"),
    );
  });
});
