import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

// Líneas reales de fixtures/golden/guild/{house,farm,collector-defense,boosts-points}.jsonl y
// fixtures/golden/mount/pods.jsonl (sprint 49).
describe("sprint 49: gremio, casas y monturas", () => {
  it("parses the collector alert and the typed collector events", () => {
    expect(parse("gAAo,5|.|-1|2")).toEqual({
      kind: "guild.collectorAlert",
      result: "attacked",
      nameIds: [24, 5],
      x: -1,
      y: 2,
    });
    expect(parse("gASo,5|-1|-1|2")).toMatchObject({ result: "survived" });
    expect(parse("gADo,5|-1|-1|2")).toMatchObject({ result: "died" });
    expect(parse("gAXo,5|.|-1|2").kind).not.toBe("guild.collectorAlert");
    expect(parse("gTRo,5|10298|-1|2|Dcuno")).toEqual({
      kind: "guild.collectorEvent",
      type: "R",
      fields: ["o,5", "10298", "-1", "2", "Dcuno"],
      nameIds: [24, 5],
      x: -1,
      y: 2,
      by: "Dcuno",
    });
    expect(parse("gTGo,5|.|-1|2|Dcdos|120;287,3;311,1")).toMatchObject({
      type: "G",
      by: "Dcdos",
      harvest: {
        xp: 120,
        items: [
          { templateId: 287, quantity: 3 },
          { templateId: 311, quantity: 1 },
        ],
      },
    });
  });

  it("parses the guild tab request and the farm herd", () => {
    expect(parse("gUT")).toEqual({ kind: "guild.openTab", tab: "houses" });
    expect(parse("gUF")).toEqual({ kind: "guild.openTab", tab: "farms" });
    expect(parse("gIF1|4216;3;3")).toEqual({
      kind: "guild.farms",
      max: 1,
      farms: [{ mapId: 4216, size: 3, maxObjects: 3, mounts: "", herd: [] }],
    });
    expect(parse("gIH+641;Dctest1;6,-18;0;426")).toEqual({
      kind: "guild.houses",
      houses: [{ id: 641, owner: "Dctest1", x: 6, y: -18, rights: 426 }],
    });
    expect(parse("hG641;Jajajaja;7,8w33x,b,0;426")).toMatchObject({
      kind: "house.guild",
      houseId: 641,
      guild: { name: "Jajajaja", rights: 426 },
    });
  });

  it("parses the defense lists with the leaving player's id", () => {
    expect(parse("gITP+-10000|12;Dcuno;83;200;-1;-1;-1;")).toMatchObject({
      op: "+",
      collectorId: -10000,
      defenders: [{ id: 38, name: "Dcuno", gfx: 83, level: 200 }],
    });
    // El servidor arreglado manda el id de quien deja la defensa (38 = `12` en base 36).
    expect(parse("gITP--10000|12")).toEqual({
      kind: "guild.collectorDefense",
      op: "-",
      collectorId: -10000,
      playerId: 38,
    });
  });

  it("removes a park object with a zero template and reads mount pods", () => {
    expect(parse("GDO+169;0;0")).toEqual({
      kind: "map.groundObjects",
      op: "add",
      objects: [{ cell: 169, templateId: 0, mode: 0 }],
    });
    expect(parse("Ew0;524")).toEqual({
      kind: "exchange.mountPods",
      pods: 0,
      max: 524,
    });
  });

  it("emits the sprint 49 packets as the captures", () => {
    expect(out.guild.teleportFarm(4216)).toBe("gf4216");
    expect(out.guild.teleportHouse(641)).toBe("gh641");
    expect(out.guild.removeCollector(-10000)).toBe("gF-10000");
    expect(out.guild.joinDefense(-10000)).toBe("gTJ-10000");
    expect(out.guild.leaveDefense(-10000)).toBe("gTV-10000");
    expect(out.house.guild("state")).toBe("hG");
    expect(out.house.guild("share")).toBe("hG+");
    expect(out.house.guild("unshare")).toBe("hG-");
    expect(out.house.guildRights(426)).toBe("hG426");
    expect(out.mount.removeParkObject(169)).toBe("Ro169");
  });
});
