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
      // Sprint 52 (H30): «Informaciones» (`BW<nombre>`).
      "whois",
    ]);
    const [whisper, invite, exchange, challenge] = menu;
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
    expect(inFight).toBeUndefined();
    const missing = buildActorMenu(
      actorOf(player({ id: 5 })),
      ctx({ availableIntents: new Set() }),
    ).find((m) => m.id === "challenge");
    expect(missing?.disabledReason).toBe("Disponible en breve");
  });

  it("offers kick from fight to a teammate during placement", () => {
    const fight = (phase: string, team: number) => ({
      phase,
      myTeam: 0,
      teamOf: () => team,
    });
    const target = actorOf(player({ id: 5 }));
    const ids = (f: ReturnType<typeof fight>) =>
      buildActorMenu(target, ctx({ inFight: true, fight: f })).map((m) => [
        m.id,
        m.intent,
      ]);
    expect(ids(fight("placement", 0))).toEqual([
      ["whisper", undefined],
      ["kickFromFight", { type: "kickFromFight", playerId: 5 }],
    ]);
    expect(ids(fight("placement", 1))).toEqual([["whisper", undefined]]);
    expect(ids(fight("active", 0))).toEqual([["whisper", undefined]]);
  });

  it("sprint 53 (H78): offers Expulsar to another player only inside the own house", () => {
    const target = actorOf(player({ id: 5 }));
    const ids = (over: Partial<ActorMenuContext>) =>
      buildActorMenu(target, ctx(over)).map((m) => m.id);
    expect(ids({})).not.toContain("kickFromHouse");
    expect(ids({ ownHouse: false })).not.toContain("kickFromHouse");
    expect(ids({ ownHouse: true, inFight: true })).not.toContain(
      "kickFromHouse",
    );
    const kick = buildActorMenu(target, ctx({ ownHouse: true })).find(
      (m) => m.id === "kickFromHouse",
    );
    expect(kick).toMatchObject({
      label: "Expulsar",
      intent: { type: "leaveHouse", id: 5 },
    });
    // No se ofrece sobre el personaje propio ni sobre un PNJ.
    expect(
      buildActorMenu(actorOf(player({ id: 38 })), ctx({ ownHouse: true })).map(
        (m) => m.id,
      ),
    ).not.toContain("kickFromHouse");
    const missing = buildActorMenu(
      target,
      ctx({ ownHouse: true, availableIntents: new Set() }),
    ).find((m) => m.id === "kickFromHouse");
    expect(missing?.disabledReason).toBe("Disponible en breve");
  });

  it("disables the party invite when the intent is not registered", () => {
    const menu = buildActorMenu(
      actorOf(player({ id: 5 })),
      ctx({ availableIntents: new Set() }),
    );
    const invite = menu.find((m) => m.id === "partyInvite");
    expect(invite?.disabledReason).toBe("Disponible en breve");
    expect(invite?.intent).toBeUndefined();
  });

  it("offers the known emotes, sit first, on the own player", () => {
    const lang = {
      ...HUD_LANG,
      emotes: { EM: { "1": { n: "Sentarse" }, "3": { n: "Aplaudir" } } },
    };
    const self = actorOf(player({ id: 38 }));
    const menu = buildActorMenu(self, ctx({ lang, emotes: [3, 1, 7] }));
    expect(menu.map((m) => [m.id, m.label, m.intent])).toEqual([
      // Sprint 53 (H80): «Dar bofetada» es la primera entrada (`GameManager.as:1330-1332`).
      ["slap", "Dar bofetada", { type: "say", channel: "*", text: "¡Ay!" }],
      ["store", "Mi tienda", { type: "openOwnStore" }],
      [
        "merchantMode",
        "Modo mercante",
        { type: "merchantMode", confirm: false },
      ],
      // Sprint 52 (H51): la orientación abre las flechas, no lleva intención.
      ["direction", "Cambiar su orientación", undefined],
      ["sit", "Sentarse", { type: "useEmote", emote: 1 }],
      ["emote.3", "Aplaudir", { type: "useEmote", emote: 3 }],
      ["emote.7", "Gesto 7", { type: "useEmote", emote: 7 }],
    ]);
    const inFight = buildActorMenu(self, ctx({ emotes: [1], inFight: true }));
    expect(inFight[0]?.disabledReason).toBe("No disponible en pelea");
    expect(buildActorMenu(self, ctx()).map((m) => m.id)).toEqual([
      "slap",
      "store",
      "merchantMode",
      "direction",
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
    expect(missing?.disabledReason).toBe("Disponible en breve");
  });

  it("offers Comprar on a merchant (sprint 47, H21)", () => {
    expect(buildActorMenu(actorOf(merchant({ id: 9 })), ctx())).toEqual([
      {
        id: "merchantBuy",
        label: "Comprar",
        intent: { type: "openMerchant", actorId: 9 },
      },
    ]);
    expect(
      buildActorMenu(actorOf(merchant({ id: 9 })), ctx({ inFight: true })),
    ).toEqual([]);
  });
});
