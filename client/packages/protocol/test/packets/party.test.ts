import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

describe("party packets", () => {
  it("parses PM colors as decimal", () => {
    const p = parse(
      "PM+101;Aeren;10;16711680;0;255;,,,,;245,245;12;300;100;0|102;Vevolan;20;-1;-1;-1;,,,,;180,180;10;250;100;0",
    );
    expect(p).toEqual({
      kind: "party.members",
      op: "+",
      members: [
        {
          id: 101,
          name: "Aeren",
          gfx: 10,
          colors: [16711680, 0, 255],
          accessories: ",,,,",
          hp: { cur: 245, max: 245 },
          level: 12,
          initiative: 300,
          prospection: 100,
        },
        {
          id: 102,
          name: "Vevolan",
          gfx: 20,
          colors: [-1, -1, -1],
          accessories: ",,,,",
          hp: { cur: 180, max: 180 },
          level: 10,
          initiative: 250,
          prospection: 100,
        },
      ],
    });
  });

  it("parses PM change and removal", () => {
    expect(parse("PM~38;Dcuno;80;-1;-1;-1;,,,,;90,90;9;8;100;0")).toMatchObject(
      { kind: "party.members", op: "~" },
    );
    expect(parse("PM-38")).toEqual({
      kind: "party.members",
      op: "-",
      ids: [38],
    });
    expect(parse("PM+38;Dcuno").kind).toBe("malformed");
  });

  it("parses invitations, leader, refusal and leave", () => {
    expect(parse("PIKDcuno|Dcdos")).toEqual({
      kind: "party.invite",
      from: "Dcuno",
      to: "Dcdos",
    });
    expect(parse("PIEaDcdos")).toEqual({
      kind: "party.inviteError",
      code: "a",
      name: "Dcdos",
    });
    expect(parse("PCKDcuno")).toEqual({
      kind: "party.create",
      leaderName: "Dcuno",
    });
    expect(parse("PL38")).toEqual({ kind: "party.leader", leaderId: 38 });
    expect(parse("PR")).toEqual({ kind: "party.refused" });
    expect(parse("PV")).toEqual({ kind: "party.leave", kickerId: null });
    expect(parse("PV38")).toEqual({ kind: "party.leave", kickerId: 38 });
  });

  it("parses PF follow and unfollow", () => {
    expect(parse("PF+101")).toEqual({
      kind: "party.follow",
      on: true,
      targetId: 101,
    });
    expect(parse("PF-")).toEqual({ kind: "party.follow", on: false });
    expect(parse("PF+").kind).toBe("malformed");
    expect(parse("PFx").kind).toBe("malformed");
  });

  it("parses IH locations and the empty IH", () => {
    expect(parse("IH5;-3;7411;2;101;Aeren|1;1;100;2;102;Vevolan")).toEqual({
      kind: "info.highlight",
      locations: [
        { x: 5, y: -3, mapId: 7411, id: 101, name: "Aeren" },
        { x: 1, y: 1, mapId: 100, id: 102, name: "Vevolan" },
      ],
    });
    expect(parse("IH")).toEqual({ kind: "info.highlight", locations: [] });
    expect(parse("IH1;2;3").kind).toBe("malformed");
  });

  it("parses the ghost phoenix IH (x;y only) apart from the party IH", () => {
    // Player.java:6311 + Constant.java:28 (ALL_PHOENIX): el fantasma recibe solo `<x>;<y>`.
    expect(parse("IH-11;-54|2;-12|27;-33")).toEqual({
      kind: "info.phoenix",
      flags: [
        { x: -11, y: -54 },
        { x: 2, y: -12 },
        { x: 27, y: -33 },
      ],
    });
    // Mezclar las dos variantes en un paquete no existe en el Java.
    expect(parse("IH1;2|5;-3;7411;2;101;Aeren").kind).toBe("malformed");
    expect(parse("IH1;x").kind).toBe("malformed");
  });
});
