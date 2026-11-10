import { describe, expect, it } from "vitest";

import { can, GUILD_RIGHTS } from "../../src/guild/rights";
import { handleIntent } from "../../src/intents/index";
import type { Intent } from "../../src/intents/types";
import { reduce } from "../../src/reduce";
import type { SessionState } from "../../src/state/types";
import { deepFreeze, feed, worldState } from "../helpers";

const world = () => deepFreeze(worldState());
const myName = () => worldState().character?.name ?? "";

const STATS = "gSPippoptest|1|9y6tc|5|73|1";
const MEMBERS = (me: string) =>
  `gIM+38;${me};9;80;1;0;0;1;1;0;0|39;Dcdos;1;80;2;0;10;29694;1;0;0|40;Dctres;1;80;3;0;0;0;0;0;24`;

function guildWorld(rights = "1"): SessionState {
  return feed(reduce, world(), [
    `gSPippoptest|1|9y6tc|5|73|${rights}`,
    "gIG1|1|0|0|1100|0||",
    "gII0||",
    MEMBERS(myName()),
  ]);
}

const run = (state: SessionState, intent: Intent) =>
  handleIntent(state, intent, 0);

describe("guild rights", () => {
  it("full rights value one allows everything", () => {
    for (const flag of Object.values(GUILD_RIGHTS)) {
      expect(can(1, flag), String(flag)).toBe(true);
    }
    expect(can(0, GUILD_RIGHTS.INVITE)).toBe(false);
    expect(can(GUILD_RIGHTS.INVITE, GUILD_RIGHTS.INVITE)).toBe(true);
    expect(can(GUILD_RIGHTS.INVITE, GUILD_RIGHTS.BAN)).toBe(false);
    // 29694 es el valor que el servidor deja a un «bras droit».
    expect(can(29694, GUILD_RIGHTS.BAN)).toBe(true);
    expect(can(29694, GUILD_RIGHTS.EDIT_NOTES)).toBe(false);
  });

  it("has the 16 bits of Constant.G_RIGHTS", () => {
    expect(Object.values(GUILD_RIGHTS).sort((a, b) => a - b)).toEqual([
      2, 4, 8, 16, 32, 64, 128, 256, 512, 4096, 8192, 16384, 32768, 65536,
      131072, 262144,
    ]);
  });
});

describe("guild reducer", () => {
  it("starts without guild and sections stay null until they arrive", () => {
    expect(world().social.guild).toBeNull();
    const s = feed(reduce, world(), [STATS]);
    expect(s.social.guild).toMatchObject({
      name: "Pippoptest",
      emblem: { bg: 1, bgColor: 16711680, symbol: 5, symbolColor: 255 },
      myRights: 1,
      level: null,
      xp: null,
      note: null,
      announce: null,
      members: null,
      boosts: null,
      farms: null,
      houses: null,
      collectors: null,
    });
  });

  it("stores gIG, gII and gIM and keeps them on a repeated gS", () => {
    const s = guildWorld();
    expect(s.social.guild?.level).toBe(1);
    expect(s.social.guild?.xp).toEqual({ min: 0, cur: 0, max: 1100 });
    expect(s.social.guild?.announce).toEqual({
      date: 0,
      author: "",
      text: "",
    });
    expect([...(s.social.guild?.members?.keys() ?? [])]).toEqual([38, 39, 40]);
    const s2 = feed(reduce, s, ["gSPippoptest|1|9y6tc|5|73|mwu"]);
    expect(s2.social.guild?.myRights).toBe(29694);
    expect(s2.social.guild?.members?.size).toBe(3);
    const s3 = feed(reduce, s, ["gSOtro|1|9y6tc|5|73|0"]);
    expect(s3.social.guild?.name).toBe("Otro");
    expect(s3.social.guild?.members).toBeNull();
  });

  it("ignores sections that arrive without guild", () => {
    const s = feed(reduce, world(), ["gIG1|1|0|0|1100|0||"]);
    expect(s.social.guild).toBeNull();
  });

  it("keeps the invitation outside the guild and clears it on join", () => {
    const s = feed(reduce, world(), ["gJr38|Dcuno|Pippoptest"]);
    expect(s.social.guild).toBeNull();
    expect(s.social.guildInvite).toEqual({
      fromId: 38,
      fromName: "Dcuno",
      guildName: "Pippoptest",
    });
    const joined = feed(reduce, s, [STATS, "gJKj"]);
    expect(joined.social.guildInvite).toBeNull();
    expect(joined.social.guild?.name).toBe("Pippoptest");
  });

  it("tracks the creation panel", () => {
    let s = feed(reduce, world(), ["gn"]);
    expect(s.social.guildCreate).toEqual({ open: true, error: null });
    s = feed(reduce, s, ["gCEan"]);
    expect(s.social.guildCreate.error).toBe("nameTaken");
    s = feed(reduce, s, [STATS, "gCK", "gV"]);
    expect(s.social.guildCreate).toEqual({ open: false, error: null });
    expect(s.social.guild?.name).toBe("Pippoptest");
  });

  it("removes a kicked member and drops the guild when I leave or am kicked", () => {
    const me = myName();
    let s = feed(reduce, guildWorld(), [`gKK${me}|Dcdos`]);
    expect([...(s.social.guild?.members?.keys() ?? [])]).toEqual([38, 40]);
    expect(s.social.guildResult).toMatchObject({
      op: "kick",
      result: "kicked",
      target: "Dcdos",
    });
    s = feed(reduce, guildWorld(), [`gKK${me}|${me}`]);
    expect(s.social.guild).toBeNull();
    s = feed(reduce, guildWorld(), ["gKKDcuno"]);
    expect(s.social.guild).toBeNull();
    s = feed(reduce, guildWorld(), ["gKEd"]);
    expect(s.social.guild).not.toBeNull();
    expect(s.social.guildResult).toMatchObject({ result: "noRight" });
  });

  it("records invite results", () => {
    const s = feed(reduce, guildWorld(), ["gJEa"]);
    expect(s.social.guildResult).toEqual({
      op: "invite",
      result: "hasGuild",
      name: null,
    });
  });

  it("stores boosts, farms, houses, collectors and collector fights", () => {
    const s = feed(reduce, guildWorld(), [
      "gIB100|1|1000|100|100|0|0|451;0",
      "gIF0",
      "gIH+",
      "gITM+0;0;1010",
      "gITp+-10000|11;Dcuno;9;0;",
      "gITP+-10000|11;Dcuno;80;9;a;b;-1;",
    ]);
    const g = s.social.guild;
    expect(g?.boosts?.pods).toBe(1000);
    expect(g?.farms).toEqual({ max: 0, farms: [] });
    expect(g?.houses).toEqual([]);
    expect(g?.collectors).toEqual({
      current: 0,
      max: 0,
      cost: 1010,
      list: [],
      receivedAt: 0,
    });
    expect(g?.collectorFights.get(-10000)?.attackers).toHaveLength(1);
    expect(g?.collectorFights.get(-10000)?.defenders).toHaveLength(1);
    const left = feed(reduce, s, ["gITP--10000|11"]);
    expect(left.social.guild?.collectorFights.get(-10000)?.defenders).toEqual(
      [],
    );
  });
});

describe("guild intents", () => {
  it("sends the right lines", () => {
    const s = guildWorld();
    const cases: Array<[Intent, string]> = [
      [{ type: "requestGuildInfo", section: "M" }, "gIM"],
      [{ type: "requestGuildInfo", section: "T" }, "gIT"],
      [{ type: "inviteToGuild", name: "Dctres" }, "gJRDctres"],
      [{ type: "kickFromGuild", name: "Dcdos" }, "gKDcdos"],
      [{ type: "kickFromGuild", name: myName() }, `gK${myName()}`],
      [
        {
          type: "setMemberProfile",
          id: 39,
          rank: 2,
          xpPercent: 20,
          rights: 29694,
        },
        "gP39|2|20|29694",
      ],
      [{ type: "editGuildNote", text: "a|b" }, "gENa b"],
      [{ type: "editGuildAnnounce", text: " hola " }, "gEIhola"],
      [{ type: "closeGuildCreate" }, "gV"],
    ];
    for (const [intent, line] of cases) {
      const out = run(s, intent);
      expect(out.result, intent.type).toEqual({ ok: true });
      expect(out.effects, intent.type).toEqual([{ type: "send", line }]);
    }
  });

  it("accepts and refuses the pending invitation", () => {
    const s = feed(reduce, world(), ["gJr38|Dcuno|Pippoptest"]);
    const accepted = run(s, { type: "acceptGuildInvite" });
    expect(accepted.effects).toEqual([{ type: "send", line: "gJK38" }]);
    expect(accepted.state.social.guildInvite).toBeNull();
    const refused = run(s, { type: "refuseGuildInvite" });
    expect(refused.effects).toEqual([{ type: "send", line: "gJE38" }]);
    expect(refused.state.social.guildInvite).toBeNull();
    expect(run(world(), { type: "acceptGuildInvite" }).result).toEqual({
      ok: false,
      reason: "notFound",
    });
  });

  it("creates a guild only with the panel open and no guild", () => {
    const intent: Intent = {
      type: "createGuild",
      bg: 1,
      bgColor: 16711680,
      symbol: 5,
      symbolColor: 255,
      name: "Pippoptest",
    };
    expect(run(world(), intent).result).toEqual({
      ok: false,
      reason: "unavailable",
    });
    const open = feed(reduce, world(), ["gn"]);
    expect(run(open, intent).effects).toEqual([
      { type: "send", line: "gC1|16711680|5|255|Pippoptest" },
    ]);
    expect(run(guildWorld(), intent).result).toMatchObject({ ok: false });
    expect(
      run(open, { ...intent, name: "a|b" } as Intent).result,
    ).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("rejects locally without the matching right", () => {
    const noRights = guildWorld("0");
    const denied: Intent[] = [
      { type: "inviteToGuild", name: "Dctres" },
      { type: "kickFromGuild", name: "Dcdos" },
      { type: "editGuildNote", text: "x" },
      { type: "editGuildAnnounce", text: "x" },
      { type: "setMemberProfile", id: 40, rank: 3, xpPercent: 0, rights: 0 },
    ];
    for (const intent of denied) {
      expect(run(noRights, intent).result, intent.type).toEqual({
        ok: false,
        reason: "noRights",
      });
      expect(run(noRights, intent).effects).toEqual([]);
    }
    // Salir no pide derecho.
    expect(
      run(noRights, { type: "kickFromGuild", name: myName() }).result,
    ).toEqual({ ok: true });
  });

  it("checks each right of setMemberProfile", () => {
    // Solo EDIT_NOTES y RANK: puede cambiar rangos, no derechos ni XP ajena.
    const s = guildWorld(
      (GUILD_RIGHTS.RANK | GUILD_RIGHTS.EDIT_NOTES).toString(36),
    );
    const profile = (
      rank: number,
      xpPercent: number,
      rights: number,
    ): Intent => ({
      type: "setMemberProfile",
      id: 40,
      rank,
      xpPercent,
      rights,
    });
    expect(run(s, profile(5, 0, 0)).result).toEqual({ ok: true });
    expect(run(s, profile(3, 50, 0)).result).toMatchObject({ ok: false });
    expect(run(s, profile(3, 0, 8)).result).toMatchObject({ ok: false });
    // No se puede tocar al líder (rango 1).
    expect(
      run(s, {
        type: "setMemberProfile",
        id: 38,
        rank: 2,
        xpPercent: 0,
        rights: 1,
      }).result,
    ).toMatchObject({ ok: false, reason: "noRights" });
    expect(
      run(guildWorld(), {
        type: "setMemberProfile",
        id: 999,
        rank: 2,
        xpPercent: 0,
        rights: 0,
      }).result,
    ).toEqual({ ok: false, reason: "notFound" });
    expect(
      run(guildWorld(), {
        type: "setMemberProfile",
        id: 39,
        rank: 2,
        xpPercent: 91,
        rights: 0,
      }).result,
    ).toEqual({ ok: false, reason: "invalid" });
  });

  it("rejects without a guild, outside the world and with bad input", () => {
    expect(
      run(world(), { type: "requestGuildInfo", section: "G" }).result,
    ).toEqual({ ok: false, reason: "noGuild" });
    expect(run(world(), { type: "inviteToGuild", name: "x" }).result).toEqual({
      ok: false,
      reason: "noGuild",
    });
    const s = guildWorld();
    expect(run(s, { type: "inviteToGuild", name: "a|b" }).result).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(run(s, { type: "inviteToGuild", name: myName() }).result).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(
      run(s, { type: "editGuildNote", text: "x".repeat(2049) }).result,
    ).toEqual({ ok: false, reason: "tooLong" });
    expect(
      run(
        { ...s, phase: "charPick" },
        { type: "inviteToGuild", name: "Dctres" },
      ).result,
    ).toEqual({ ok: false, reason: "phase" });
  });
});

describe("guild boosts (H61)", () => {
  const withBoosts = (line: string, rights = "1") =>
    feed(reduce, guildWorld(rights), [line]);

  it("sends gB and gb with the right and enough points", () => {
    const s = withBoosts("gIB500|5|1000|100|100|1|12|451;0|452;3");
    for (const key of ["o", "p", "x", "k"] as const) {
      expect(run(s, { type: "guildBoost", key }).effects).toEqual([
        { type: "send", line: `gB${key}` },
      ]);
    }
    expect(run(s, { type: "guildBoostSpell", spellId: 452 }).effects).toEqual([
      { type: "send", line: "gb452" },
    ]);
  });

  it("charges like the server: 1 per stat, 10 per collector, 5 per spell", () => {
    const four = withBoosts("gIB500|5|1000|100|100|1|4|451;0");
    expect(run(four, { type: "guildBoost", key: "p" }).result).toEqual({
      ok: true,
    });
    expect(run(four, { type: "guildBoost", key: "k" }).result).toEqual({
      ok: false,
      reason: "noCapital",
    });
    expect(run(four, { type: "guildBoostSpell", spellId: 451 }).result).toEqual(
      { ok: false, reason: "noCapital" },
    );
    const none = withBoosts("gIB500|5|1000|100|100|1|0|451;0");
    expect(run(none, { type: "guildBoost", key: "x" }).result).toEqual({
      ok: false,
      reason: "noCapital",
    });
  });

  it("stops at the caps of the lang table", () => {
    const capped = withBoosts("gIB500|5|5000|500|400|50|99|451;5");
    for (const key of ["o", "p", "x", "k"] as const) {
      expect(run(capped, { type: "guildBoost", key }).result).toEqual({
        ok: false,
        reason: "maxLevel",
      });
    }
    expect(
      run(capped, { type: "guildBoostSpell", spellId: 451 }).result,
    ).toEqual({ ok: false, reason: "maxLevel" });
    expect(
      run(capped, { type: "guildBoostSpell", spellId: 999 }).result,
    ).toEqual({ ok: false, reason: "notFound" });
  });

  it("needs the BOOST right and the gIB data", () => {
    const line = "gIB500|5|1000|100|100|1|12|451;0";
    expect(
      run(withBoosts(line, "0"), { type: "guildBoost", key: "p" }).result,
    ).toEqual({ ok: false, reason: "noRights" });
    expect(
      run(withBoosts(line, String(GUILD_RIGHTS.BOOST)), {
        type: "guildBoost",
        key: "p",
      }).result,
    ).toEqual({ ok: true });
    expect(run(guildWorld(), { type: "guildBoost", key: "p" }).result).toEqual({
      ok: false,
      reason: "unavailable",
    });
    expect(
      run(withBoosts(line), { type: "guildBoost", key: "w" } as never).result,
    ).toEqual({ ok: false, reason: "invalid" });
  });
});
