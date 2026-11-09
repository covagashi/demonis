import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import { reduce } from "../../src/reduce";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

const lines = (effects: { type: string; line?: string }[]) =>
  effects.filter((e) => e.type === "send").map((e) => e.line);

function opened(): SessionState {
  return feed(reduce, worldState(), [
    "OAKO83a0a~1d4~5~~~100;",
    "OAKO83a0b~121~7~2~~100;",
    "ERK38|40|1",
    "ECK1",
  ]);
}

describe("exchange intents", () => {
  it("sends the request, accept, ready and leave lines", () => {
    const base = worldState();
    expect(
      lines(
        handleIntent(base, { type: "requestTrade", playerId: 40 }, 0).effects,
      ),
    ).toEqual(["ER1|40"]);
    const asked = feed(reduce, base, ["ERK40|38|1"]);
    expect(
      lines(handleIntent(asked, { type: "acceptTrade" }, 0).effects),
    ).toEqual(["EA"]);
    const open = opened();
    expect(
      lines(handleIntent(open, { type: "toggleReady" }, 0).effects),
    ).toEqual(["EK"]);
    expect(
      lines(handleIntent(open, { type: "leaveExchange" }, 0).effects),
    ).toEqual(["EV"]);
  });

  it("clears a pending request locally when leaving it", () => {
    // Con la petición sin aceptar, `EV` solo avisa al otro: quien lo manda no recibe nada
    // (game/GameClient.java:5963-5970), así que el estado se limpia aquí.
    for (const erk of ["ERK40|38|1", "ERK38|40|1"]) {
      const asked = feed(reduce, worldState(), [erk]);
      expect(asked.exchange?.phase).toBe("requested");
      const out = handleIntent(asked, { type: "leaveExchange" }, 0);
      expect(lines(out.effects)).toEqual(["EV"]);
      expect(out.state.exchange).toBeNull();
    }
    // Abierto, el servidor contesta `EV` a los dos: el estado espera a ese paquete.
    const open = opened();
    expect(
      handleIntent(open, { type: "leaveExchange" }, 0).state.exchange,
    ).toBe(open.exchange);
  });

  it("offers a stack with a decimal guid and checks quantity and position", () => {
    const open = opened();
    const offer = (guid: number, quantity: number, s = open) =>
      handleIntent(s, { type: "offerItem", guid, quantity }, 0);
    expect(lines(offer(539146, 5).effects)).toEqual(["EMO+539146|5"]);
    expect(offer(539146, 6).result).toEqual({ ok: false, reason: "invalid" });
    expect(offer(539146, 0).result).toEqual({ ok: false, reason: "invalid" });
    // Equipado (posición 2): no se puede ofrecer.
    expect(offer(539147, 1).result).toEqual({ ok: false, reason: "invalid" });
    expect(offer(1, 1).result).toEqual({ ok: false, reason: "notFound" });
    // Lo ya ofrecido no cuenta como disponible.
    const partly = feed(reduce, open, ["EMKO+539146|3|100"]);
    expect(offer(539146, 3, partly).result).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(offer(539146, 2, partly).result).toEqual({ ok: true });
  });

  it("refuses while fighting and outside the world", () => {
    const fighting = { ...opened(), fight: {} } as unknown as SessionState;
    expect(
      handleIntent(fighting, { type: "requestTrade", playerId: 40 }, 0).result,
    ).toEqual({ ok: false, reason: "fight" });
    expect(handleIntent(fighting, { type: "toggleReady" }, 0).result).toEqual({
      ok: false,
      reason: "fight",
    });
    expect(
      handleIntent(
        { ...worldState(), phase: "login" },
        { type: "requestTrade", playerId: 40 },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "phase" });
    expect(
      handleIntent(worldState(), { type: "requestTrade", playerId: 38 }, 0)
        .result,
    ).toEqual({ ok: false, reason: "invalid" });
  });
});

describe("npc trade (sprint 47, H60)", () => {
  it("npcTrade sends ER2 for an NPC of the map and ECK2 opens the exchange", () => {
    const withNpc = feed(reduce, worldState(), [
      "GM|+277;1;0;-2;876;-4;9059^100;0;bfd284;603425;6ca347;0,0,0,0,0;-1;0",
    ]);
    const sent = handleIntent(withNpc, { type: "npcTrade", actorId: -2 }, 0);
    expect(lines(sent.effects)).toEqual(["ER2|-2"]);
    const missing = handleIntent(withNpc, { type: "npcTrade", actorId: -9 }, 0);
    expect(missing.result).toEqual({ ok: false, reason: "notFound" });
    const open = feed(reduce, withNpc, ["ECK2|-2"]);
    expect(open.exchange).toMatchObject({ type: 2, phase: "open", npcId: -2 });
    expect(
      lines(handleIntent(open, { type: "toggleReady" }, 0).effects),
    ).toEqual(["EK"]);
  });
});

describe("collector loot (sprint 47, H22)", () => {
  it("collectorLoot sends ER8, EL fills the storage and only taking is allowed", () => {
    const withCollector = feed(reduce, worldState(), [
      "GM|+310;1;0;-5;1,1;-6;6000^100;12;Los Tofus;1,a,2,b",
      "OAKO83a0a~1d4~5~~~100;",
    ]);
    const sent = handleIntent(
      withCollector,
      { type: "collectorLoot", actorId: -5 },
      0,
    );
    expect(lines(sent.effects)).toEqual(["ER8|-5"]);
    const open = feed(reduce, withCollector, [
      "ECK8|-5",
      "ELO83a0b~121~7~~~100;G500",
    ]);
    expect(open.exchange?.storage?.kamas).toBe(500);
    const take = handleIntent(
      open,
      { type: "takeItem", guid: 0x83a0b, quantity: 7 },
      0,
    );
    expect(lines(take.effects)).toEqual([`EMO-${0x83a0b}|7`]);
    const put = handleIntent(
      open,
      { type: "storeItem", guid: 0x83a0a, quantity: 1 },
      0,
    );
    expect(put.result).toEqual({ ok: false, reason: "invalid" });
    expect(
      handleIntent(open, { type: "storeKamas", amount: 10 }, 0).result,
    ).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(
      lines(
        handleIntent(open, { type: "storeKamas", amount: -500 }, 0).effects,
      ),
    ).toEqual(["EMG-500"]);
  });
});

describe("mount inventory (sprint 47, H64)", () => {
  it("openMountInventory needs a mount, ECK15 with EL and Ew fill the window", () => {
    const base = worldState();
    const none = handleIntent(base, { type: "openMountInventory" }, 0);
    expect(none.result).toEqual({ ok: false, reason: "notFound" });
    const withMount: SessionState = {
      ...base,
      world: {
        ...base.world,
        mount: { ...base.world.mount, equipped: {} as never },
      },
    };
    expect(
      lines(handleIntent(withMount, { type: "openMountInventory" }, 0).effects),
    ).toEqual(["ER15"]);
    const open = feed(reduce, withMount, [
      "OAKO83a0a~1d4~5~~~100;",
      "ECK15|12",
      "ELO83a0b~121~7~~~100;",
      "Ew70;1000",
    ]);
    expect(open.exchange?.storage?.items.size).toBe(1);
    expect(open.exchange?.mountPods).toEqual({ pods: 70, max: 1000 });
    expect(
      lines(
        handleIntent(open, { type: "storeItem", guid: 0x83a0a, quantity: 2 }, 0)
          .effects,
      ),
    ).toEqual([`EMO+${0x83a0a}|2`]);
  });
});
