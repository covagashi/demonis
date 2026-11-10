import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

describe("guild packets", () => {
  it("parses gS base36 emblem and rights", () => {
    expect(parse("gSPippoptest|1|9y6tc|5|73|1")).toEqual({
      kind: "guild.stats",
      name: "Pippoptest",
      emblem: {
        background: 1,
        backgroundColor: 16711680,
        symbol: 5,
        symbolColor: 255,
      },
      rights: 1,
    });
    // Tras `gP` 29694 el servidor manda los derechos en base 36.
    expect(parse("gSPippoptest|1|9y6tc|5|73|mwu")).toMatchObject({
      kind: "guild.stats",
      rights: 29694,
    });
    expect(parse("gSPippoptest|1|9y6tc|5|73|0")).toMatchObject({ rights: 0 });
    expect(parse("gSPippoptest|1|9y6tc|5|73").kind).toBe("malformed");
    expect(parse("gSPippoptest|1|9y6tc|5|7!|1").kind).toBe("malformed");
  });

  it("parses gIM member list", () => {
    expect(
      parse(
        "gIM+38;Dcuno;9;80;1;0;0;1;1;0;0|39;Dcdos;1;80;2;0;10;29694;0;1;48",
      ),
    ).toEqual({
      kind: "guild.members",
      members: [
        {
          id: 38,
          name: "Dcuno",
          level: 9,
          gfx: 80,
          rank: 1,
          xpGave: 0,
          xpPercent: 0,
          rights: 1,
          online: true,
          alignment: 0,
          hoursSinceLastLogin: 0,
        },
        {
          id: 39,
          name: "Dcdos",
          level: 1,
          gfx: 80,
          rank: 2,
          xpGave: 0,
          xpPercent: 10,
          rights: 29694,
          online: false,
          alignment: 1,
          hoursSinceLastLogin: 48,
        },
      ],
    });
    expect(parse("gIM+")).toEqual({ kind: "guild.members", members: [] });
    expect(parse("gIM+38;Dcuno;9").kind).toBe("malformed");
  });

  it("parses gIG and gII notes", () => {
    expect(parse("gIG1|1|0|0|1100|1792745863201|Dcuno|nota de prueba")).toEqual(
      {
        kind: "guild.info",
        haveTenMembers: true,
        level: 1,
        xp: { min: 0, cur: 0, max: 1100 },
        note: { date: 1792745863201, author: "Dcuno", text: "nota de prueba" },
      },
    );
    expect(parse("gIG0|200|9|9|-1|0||")).toMatchObject({
      xp: { min: 9, cur: 9, max: null },
      note: { date: 0, author: "", text: "" },
    });
    expect(parse("gII1792745863564|Dcuno|anuncio de prueba")).toEqual({
      kind: "guild.announce",
      date: 1792745863564,
      author: "Dcuno",
      text: "anuncio de prueba",
    });
    expect(parse("gII0||")).toMatchObject({ date: 0, author: "", text: "" });
  });

  it("parses boosts, farms, houses and collectors", () => {
    expect(parse("gIB100|1|1000|100|100|0|0|451;0|452;3")).toEqual({
      kind: "guild.boosts",
      base: 100,
      level: 1,
      pods: 1000,
      prospecting: 100,
      wisdom: 100,
      collectorsMax: 0,
      capital: 0,
      spells: [
        { id: 451, level: 0 },
        { id: 452, level: 3 },
      ],
    });
    expect(parse("gIF0")).toEqual({ kind: "guild.farms", max: 0, farms: [] });
    expect(parse("gIF2|7411;5;10|7412;6;20;1,Pony,Dcuno")).toEqual({
      kind: "guild.farms",
      max: 2,
      farms: [
        { mapId: 7411, size: 5, maxObjects: 10, mounts: "", herd: [] },
        {
          mapId: 7412,
          size: 6,
          maxObjects: 20,
          mounts: "1,Pony,Dcuno",
          herd: [{ model: 1, name: "Pony", owner: "Dcuno" }],
        },
      ],
    });
    expect(parse("gIH+")).toEqual({ kind: "guild.houses", houses: [] });
    expect(parse("gIH+12;Dueño;-3,5;0;1|13;Otro;4,6;0;7")).toEqual({
      kind: "guild.houses",
      houses: [
        { id: 12, owner: "Dueño", x: -3, y: 5, rights: 1 },
        { id: 13, owner: "Otro", x: 4, y: 6, rights: 7 },
      ],
    });
    expect(parse("gITM+0;0;1010")).toEqual({
      kind: "guild.collectors",
      current: 0,
      max: 0,
      cost: 1010,
      collectors: [],
    });
    expect(
      parse(
        "gITM+1;1;1010|-10000;e,q,Dcuno,1792745863201,,-1,1792746463201;5q6,-3,5;0;0;45000;7;",
      ),
    ).toMatchObject({
      kind: "guild.collectors",
      collectors: [
        {
          id: -10000,
          nameId1: 14,
          nameId2: 26,
          placedBy: "Dcuno",
          mapId: 7422,
          x: -3,
          y: 5,
          state: 0,
          timer: 0,
          timerInit: 45000,
          seats: 7,
        },
      ],
    });
  });

  it("parses collector fights", () => {
    expect(parse("gITp+-10000|11;Dcuno;9;0;")).toEqual({
      kind: "guild.collectorAttack",
      collectorId: -10000,
      attackers: [{ id: 37, name: "Dcuno", level: 9 }],
    });
    expect(parse("gITP+-10000|11;Dcuno;80;9;a;b;-1;")).toMatchObject({
      kind: "guild.collectorDefense",
      op: "+",
      defenders: [{ id: 37, gfx: 80, level: 9, colors: [10, 11, -1] }],
    });
    expect(parse("gITP--10000|11")).toEqual({
      kind: "guild.collectorDefense",
      op: "-",
      collectorId: -10000,
      playerId: 37,
    });
    expect(parse("gTSe,q|10298|-1|2|Dcuno")).toEqual({
      kind: "guild.collectorEvent",
      type: "S",
      fields: ["e,q", "10298", "-1", "2", "Dcuno"],
      nameIds: [14, 26],
      x: -1,
      y: 2,
      by: "Dcuno",
    });
  });

  it("parses invitations, kicks and creation", () => {
    expect(parse("gJr38|Dcuno|Pippoptest")).toEqual({
      kind: "guild.invited",
      fromId: 38,
      fromName: "Dcuno",
      guildName: "Pippoptest",
    });
    expect(parse("gJRDctres")).toEqual({
      kind: "guild.inviteResult",
      result: "sent",
      name: "Dctres",
    });
    expect(parse("gJKaDcdos")).toEqual({
      kind: "guild.inviteResult",
      result: "accepted",
      name: "Dcdos",
    });
    expect(parse("gJKj")).toEqual({ kind: "guild.joined" });
    for (const [line, result] of [
      ["gJEu", "notFound"],
      ["gJEo", "busy"],
      ["gJEa", "hasGuild"],
      ["gJEd", "noRight"],
      ["gJEc", "refused"],
    ] as const) {
      expect(parse(line), line).toEqual({ kind: "guild.inviteResult", result });
    }
    expect(parse("gJEx").kind).toBe("malformed");
    expect(parse("gKKDcuno|Dcdos")).toEqual({
      kind: "guild.kick",
      result: "kicked",
      by: "Dcuno",
      target: "Dcdos",
    });
    expect(parse("gKKDcuno")).toEqual({
      kind: "guild.kick",
      result: "kicked",
      by: "Dcuno",
      target: null,
    });
    expect(parse("gKEd")).toEqual({ kind: "guild.kick", result: "noRight" });
    expect(parse("gKEa")).toEqual({ kind: "guild.kick", result: "notMember" });
    expect(parse("gn")).toEqual({ kind: "guild.createOpen" });
    expect(parse("gV")).toEqual({ kind: "guild.createClose" });
    expect(parse("gCK")).toEqual({ kind: "guild.createResult", result: "ok" });
    expect(parse("gCEan")).toMatchObject({ result: "nameTaken" });
    expect(parse("gCEa")).toMatchObject({ result: "hasGuild" });
    expect(parse("gCEae")).toMatchObject({ result: "emblemTaken" });
  });

  it("emits guild lines", () => {
    expect(
      out.guild.create({
        background: 1,
        backgroundColor: 16711680,
        symbol: 5,
        symbolColor: 255,
        name: "Pippoptest",
      }),
    ).toBe("gC1|16711680|5|255|Pippoptest");
    expect(out.guild.closeCreate()).toBe("gV");
    expect(out.guild.info("M")).toBe("gIM");
    expect(out.guild.invite("Dcdos")).toBe("gJRDcdos");
    expect(out.guild.accept(38)).toBe("gJK38");
    expect(out.guild.refuse(38)).toBe("gJE38");
    expect(out.guild.kick("Dcdos")).toBe("gKDcdos");
    expect(out.guild.profile(39, 2, 10, 29694)).toBe("gP39|2|10|29694");
    expect(out.guild.editNote("hola")).toBe("gENhola");
    expect(out.guild.editAnnounce("hola")).toBe("gEIhola");
    expect(out.guild.boost("p")).toBe("gBp");
    expect(out.guild.boostSpell(451)).toBe("gb451");
    expect(out.guild.placeCollector()).toBe("gH");
    expect(() => out.guild.accept(1.5)).toThrow(RangeError);
  });
});
