import { describe, expect, it } from "vitest";

import type { Actor } from "../../src/actors/types";
import { AVAILABLE_INTENTS } from "../../src/intents/index";
import {
  type ActorMenuContext,
  buildActorMenu,
} from "../../src/selectors/actorMenu";
import { group, merchant, npc, player } from "../actors/wires";
import { HUD_LANG } from "./hudLang";

function actorOf(wire: Actor["wire"]): Actor {
  return {
    id: wire.id,
    cell: wire.cell,
    dir: wire.dir,
    kind: wire.type,
    wire,
    addedSeq: 1,
    movement: null,
    anim: null,
  };
}

const ctx = (over: Partial<ActorMenuContext> = {}): ActorMenuContext => ({
  selfId: 38,
  lang: HUD_LANG,
  availableIntents: AVAILABLE_INTENTS,
  inFight: false,
  ...over,
});

describe("buildActorMenu", () => {
  it("buildActorMenu: player entries with disabled reasons", () => {
    const menu = buildActorMenu(actorOf(player({ id: 5 })), ctx());
    expect(menu.map((m) => m.id)).toEqual([
      "whisper",
      "partyInvite",
      "exchange",
      "challenge",
      "sheet",
    ]);
    const [whisper, invite, exchange, challenge, sheet] = menu;
    expect(whisper).toMatchObject({
      label: "Mensaje privado",
      ui: { type: "whisperTo", name: "Pj5" },
    });
    expect(whisper?.disabledReason).toBeUndefined();
    expect(invite).toMatchObject({
      label: "Invitar al grupo",
      intent: { type: "partyInvite", name: "Pj5" },
    });
    expect(invite?.disabledReason).toBeUndefined();
    expect(exchange).toMatchObject({
      label: "Intercambiar",
      intent: { type: "requestTrade", playerId: 5 },
    });
    expect(exchange?.disabledReason).toBeUndefined();
    expect(challenge?.disabledReason).toBeUndefined();
    expect(sheet?.disabledReason).toBe("Disponible en el sprint 23");
    expect(sheet?.intent).toBeUndefined();
  });

  it("sprint 40: no player entry or intent aggresses", () => {
    // Pippop sin agresiones (`docs/decisions.md`, sprint 40): el PvP queda en el Kolizeum.
    for (const inFight of [false, true]) {
      const menu = buildActorMenu(actorOf(player({ id: 5 })), ctx({ inFight }));
      for (const item of menu) {
        expect(item.id).not.toMatch(/aggress|attack/i);
        expect(item.intent?.type ?? "").not.toMatch(/aggress|attackPlayer/i);
      }
    }
    expect([...AVAILABLE_INTENTS].filter((i) => /aggress/i.test(i))).toEqual(
      [],
    );
  });

  it("ActorMenu: challenge enabled", () => {
    const menu = buildActorMenu(actorOf(player({ id: 5 })), ctx());
    const challenge = menu.find((m) => m.id === "challenge");
    expect(challenge?.disabledReason).toBeUndefined();
    expect(challenge?.intent).toEqual({ type: "challengePlayer", playerId: 5 });
    const inFight = buildActorMenu(
      actorOf(player({ id: 5 })),
      ctx({ inFight: true }),
    ).find((m) => m.id === "challenge");
    expect(inFight?.intent).toBeUndefined();
    expect(inFight?.disabledReason).toBe("No disponible en pelea");
    const missing = buildActorMenu(
      actorOf(player({ id: 5 })),
      ctx({ availableIntents: new Set() }),
    ).find((m) => m.id === "challenge");
    expect(missing?.disabledReason).toBe("Disponible en el sprint 18");
  });

  it("disables the party invite when the intent is not registered", () => {
    const menu = buildActorMenu(
      actorOf(player({ id: 5 })),
      ctx({ availableIntents: new Set() }),
    );
    const invite = menu.find((m) => m.id === "partyInvite");
    expect(invite?.disabledReason).toBe("Disponible en el sprint 20");
    expect(invite?.intent).toBeUndefined();
  });

  it("offers sit and emotes, disabled, on the own player", () => {
    const menu = buildActorMenu(actorOf(player({ id: 38 })), ctx());
    expect(menu.map((m) => [m.id, m.disabledReason])).toEqual([
      ["sit", "Disponible en el sprint 23"],
      ["emotes", "Disponible en el sprint 23"],
    ]);
  });

  it("buildActorMenu: npc actions from lang", () => {
    const menu = buildActorMenu(
      actorOf(npc({ id: -5, templateId: 23 })),
      ctx({ availableIntents: new Set() }),
    );
    expect(menu.map((m) => [m.id, m.label])).toEqual([
      ["npc.action.1", "Comprar/Vender"],
      ["npc.action.2", "Intercambiar"],
      ["talk", "Hablar"],
    ]);
    // Sin las intenciones de PNJ en `availableIntents`, todas salen deshabilitadas.
    for (const m of menu) {
      expect(m.disabledReason).toBe("Disponible en breve");
      expect(m.intent).toBeUndefined();
    }
  });

  it("enables npc entries whose intent exists", () => {
    const menu = buildActorMenu(
      actorOf(npc({ id: -5, templateId: 23 })),
      ctx({ availableIntents: new Set(["talkTo", "openNpcShop"]) }),
    );
    expect(menu.map((m) => [m.id, m.intent ?? m.disabledReason])).toEqual([
      ["npc.action.1", { type: "openNpcShop", actorId: -5 }],
      ["npc.action.2", "Disponible en breve"],
      ["talk", { type: "talkTo", actorId: -5 }],
    ]);
  });

  it("an npc without lang actions only talks", () => {
    const menu = buildActorMenu(
      actorOf(npc({ id: -6, templateId: 192 })),
      ctx(),
    );
    expect(menu.map((m) => m.id)).toEqual(["talk"]);
    const unknown = buildActorMenu(
      actorOf(npc({ id: -7, templateId: 99999 })),
      ctx(),
    );
    expect(unknown.map((m) => m.id)).toEqual(["talk"]);
  });

  it("a monster group offers attackGroup, unless fighting", () => {
    const actor = actorOf(group({ id: -20 }));
    const [attack] = buildActorMenu(actor, ctx());
    expect(attack).toMatchObject({
      id: "attack",
      label: "Atacar",
      intent: { type: "attackGroup", groupId: -20 },
    });
    expect(attack?.disabledReason).toBeUndefined();
    const [inFight] = buildActorMenu(actor, ctx({ inFight: true }));
    expect(inFight?.disabledReason).toBe("No disponible en pelea");
    expect(inFight?.intent).toBeUndefined();
    const [missing] = buildActorMenu(
      actor,
      ctx({ availableIntents: new Set() }),
    );
    expect(missing?.disabledReason).toBe("Disponible en el sprint 14");
  });

  it("gives no entries for other kinds of actor", () => {
    expect(buildActorMenu(actorOf(merchant({ id: 9 })), ctx())).toEqual([]);
  });
});
