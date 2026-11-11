import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import { reduce } from "../../src/reduce";
import type { SessionState } from "../../src/state/types";
import { charPickState, packet, worldState } from "../helpers";

const cmd = (command: string) => ({ type: "adminCommand" as const, command });

describe("adminCommand intent", () => {
  it("adminCommand: requires gm and world", () => {
    const world = worldState();
    expect(world.account?.isGm).toBe(true);
    const ok = handleIntent(world, cmd("WHO"), 0);
    expect(ok.result).toEqual({ ok: true });
    expect(ok.effects).toEqual([{ type: "send", line: "BAWHO" }]);
    expect(ok.state).toBe(world);

    const player: SessionState = {
      ...world,
      account: world.account && { ...world.account, isGm: false },
    };
    const refused = handleIntent(player, cmd("WHO"), 0);
    expect(refused.result).toEqual({ ok: false, reason: "notGm" });
    expect(refused.effects).toEqual([]);

    const notWorld = handleIntent(charPickState(), cmd("WHO"), 0);
    expect(notWorld.result).toEqual({ ok: false, reason: "phase" });
    expect(notWorld.effects).toEqual([]);
  });

  it("adminCommand: validates the command text", () => {
    const world = worldState();
    for (const command of ["", "x".repeat(201), "TP 1\n2", "TP 1\r", "A\0B"]) {
      const out = handleIntent(world, cmd(command), 0);
      expect(out.result, JSON.stringify(command)).toEqual({
        ok: false,
        reason: "invalid",
      });
      expect(out.effects).toEqual([]);
    }
    expect(handleIntent(world, cmd("x".repeat(200)), 0).result).toEqual({
      ok: true,
    });
  });
});

describe("requestMap intent", () => {
  const withMap = (map: SessionState["map"]): SessionState => ({
    ...worldState(),
    map,
  });
  const header = {
    id: 7411,
    date: "0711291819",
    keyHex: "3a045c1f",
    loaded: true,
    objectFrames: new Map<number, number>(),
    objectInteractive: new Map<number, boolean>(),
  };

  it("requestMap: resends GD and clears the map error", () => {
    const failed = withMap({ ...header, error: "mapData inválido" });
    const out = handleIntent(failed, { type: "requestMap" }, 0);
    expect(out.result).toEqual({ ok: true });
    expect(out.effects).toEqual([{ type: "send", line: "GD" }]);
    expect(out.state.map).toEqual(header);
    expect(out.state.map).not.toHaveProperty("error");
  });

  it("requestMap: keeps the state when there is no error", () => {
    const loaded = withMap(header);
    const out = handleIntent(loaded, { type: "requestMap" }, 0);
    expect(out.result).toEqual({ ok: true });
    expect(out.effects).toEqual([{ type: "send", line: "GD" }]);
    expect(out.state).toBe(loaded);
  });

  it("requestMap: needs a map in the world", () => {
    const none = handleIntent(withMap(null), { type: "requestMap" }, 0);
    expect(none.result).toEqual({ ok: false, reason: "phase" });
    expect(none.effects).toEqual([]);
    const pick = handleIntent(charPickState(), { type: "requestMap" }, 0);
    expect(pick.result).toEqual({ ok: false, reason: "phase" });
  });
});

describe("useEmote intent", () => {
  const withEmotes = (emotes: number[]): SessionState => {
    const world = worldState();
    return { ...world, worldEntry: { ...world.worldEntry, emotes } };
  };

  it("useEmote: sends eU only for a known emote out of fight", () => {
    const ok = handleIntent(
      withEmotes([1, 3]),
      { type: "useEmote", emote: 1 },
      0,
    );
    expect(ok.result).toEqual({ ok: true });
    expect(ok.effects).toEqual([{ type: "send", line: "eU1" }]);
    const unknown = handleIntent(
      withEmotes([1]),
      { type: "useEmote", emote: 3 },
      0,
    );
    expect(unknown.result).toEqual({ ok: false, reason: "invalid" });
    expect(unknown.effects).toEqual([]);
    const notWorld = handleIntent(
      charPickState(),
      { type: "useEmote", emote: 1 },
      0,
    );
    expect(notWorld.result).toEqual({ ok: false, reason: "phase" });
  });
});

describe("forgetSpell intent", () => {
  it("forgetSpell: only with the Dopeul window, level 2 or more, -1 closes", () => {
    const world = worldState();
    const spells = (forgetOpen: boolean): SessionState => ({
      ...world,
      spells: {
        ...world.spells,
        byId: new Map([
          [141, { id: 141, level: 3 }],
          [142, { id: 142, level: 1 }],
        ]),
        forgetOpen,
      },
    });
    const closed = handleIntent(
      spells(false),
      { type: "forgetSpell", spellId: 141 },
      0,
    );
    expect(closed.result).toEqual({ ok: false, reason: "phase" });
    const ok = handleIntent(
      spells(true),
      { type: "forgetSpell", spellId: 141 },
      0,
    );
    expect(ok.effects).toEqual([{ type: "send", line: "SF141" }]);
    const level1 = handleIntent(
      spells(true),
      { type: "forgetSpell", spellId: 142 },
      0,
    );
    expect(level1.result).toEqual({ ok: false, reason: "invalid" });
    const cancel = handleIntent(
      spells(true),
      { type: "forgetSpell", spellId: -1 },
      0,
    );
    expect(cancel.effects).toEqual([{ type: "send", line: "SF-1" }]);
    expect(cancel.state.spells.forgetOpen).toBe(false);
  });
});

describe("documents (dCK, dV)", () => {
  it("documents: dCK opens, closeDocument sends dV and closes", () => {
    const world = worldState();
    const opened = reduce(world, packet("dCK139_0612131303"), 0);
    expect(opened.world.document).toBe("139_0612131303");
    const closed = handleIntent(opened, { type: "closeDocument" }, 0);
    expect(closed.effects).toEqual([{ type: "send", line: "dV" }]);
    expect(closed.state.world.document).toBeNull();
    expect(reduce(closed.state, packet("dV"), 0).world.document).toBeNull();
  });
});

describe("resetStats intent (sprint 47, H47)", () => {
  it("resetStats sends Apk keeping scrolls and Apc resetting them", () => {
    const world = worldState();
    expect(
      handleIntent(world, { type: "resetStats", keepScrolls: true }, 0).effects,
    ).toEqual([{ type: "send", line: "Apk" }]);
    expect(
      handleIntent(world, { type: "resetStats", keepScrolls: false }, 0)
        .effects,
    ).toEqual([{ type: "send", line: "Apc" }]);
    expect(
      handleIntent(
        charPickState(),
        { type: "resetStats", keepScrolls: true },
        0,
      ).result,
    ).toEqual({
      ok: false,
      reason: "phase",
    });
  });
});

describe("ignorePlayer (sprint 47, H36)", () => {
  it("ignored players get their requests refused and their chat hidden", async () => {
    const { autoReplies } = await import("../../src/session/autoReplies");
    const world = worldState();
    const ignored = handleIntent(
      world,
      { type: "ignorePlayer", name: "Malo" },
      0,
    ).state;
    expect(ignored.social.ignored).toEqual(["malo"]);
    const me = ignored.character?.name ?? "";
    const invite = packet(`PIKMalo|${me}`);
    const after = reduce(ignored, invite, 0);
    expect(autoReplies(ignored, after, invite)).toEqual([
      { type: "send", line: "PR" },
    ]);
    const chat = packet("cMK|-5|Malo|hola");
    expect(reduce(ignored, chat, 0).chat).toBe(ignored.chat);
    // El mismo mensaje de otro jugador sí entra: la línea se lee bien.
    expect(reduce(ignored, packet("cMK|-6|Bueno|hola"), 0).chat).not.toBe(
      ignored.chat,
    );
  });
});

describe("mount certificate (sprint 47, H67)", () => {
  it("describeMount accepts the mount of a certificate in the bag", () => {
    const base = worldState();
    const cert = {
      guid: 900,
      templateId: 7807,
      quantity: 1,
      position: -1,
      effects: [{ id: 995, p1: 12 }],
      rarity: { tier: 0 },
    } as never;
    const withCert: SessionState = {
      ...base,
      inventory: { ...base.inventory, items: new Map([[900, cert]]) },
    };
    expect(
      handleIntent(withCert, { type: "describeMount", id: -12, time: 0 }, 0)
        .effects,
    ).toEqual([{ type: "send", line: "Rd12|0" }]);
    expect(
      handleIntent(base, { type: "describeMount", id: -12, time: 0 }, 0).result,
    ).toEqual({
      ok: false,
      reason: "notFound",
    });
  });
});

describe("living items (sprint 47, H38)", () => {
  it("obvi sends Ox, Of and Os only for items with effect 970", () => {
    const base = worldState();
    const item = (guid: number, position: number, effects: { id: number }[]) =>
      ({
        guid,
        templateId: 9233,
        quantity: 1,
        position,
        effects,
        rarity: { tier: 0 },
      }) as never;
    const s: SessionState = {
      ...base,
      inventory: {
        ...base.inventory,
        items: new Map([
          [1, item(1, 6, [{ id: 970 }])],
          [2, item(2, -1, [])],
        ]),
      },
    };
    const lines = (i: Parameters<typeof handleIntent>[1]) =>
      handleIntent(s, i, 0).effects;
    expect(lines({ type: "obvi", action: "dissociate", guid: 1 })).toEqual([
      { type: "send", line: "Ox1|6" },
    ]);
    expect(
      lines({ type: "obvi", action: "feed", guid: 1, victimGuid: 2 }),
    ).toEqual([{ type: "send", line: "Of1|6|2" }]);
    expect(lines({ type: "obvi", action: "skin", guid: 1, skin: 3 })).toEqual([
      { type: "send", line: "Os1|6|3" },
    ]);
    // `Ol` (sprint 53): vale para cualquier objeto, vivo o no, y manda solo el guid.
    expect(lines({ type: "obvi", action: "link", guid: 2 })).toEqual([
      { type: "send", line: "Ol2" },
    ]);
    expect(
      handleIntent(s, { type: "obvi", action: "link", guid: 9 }, 0).result,
    ).toEqual({ ok: false, reason: "notFound" });
    expect(
      handleIntent(s, { type: "obvi", action: "dissociate", guid: 2 }, 0)
        .result,
    ).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
});
