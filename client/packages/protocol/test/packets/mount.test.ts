import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseMount } from "../../src/packets/mount";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

const MOUNT =
  "-6476:10:?,?,?,?,?,?,?,?,?,?,?,?,?,?:,,0:SansNom:1:4000,4000,5500:5:1:524:0:10000,10000:1000,1000:1109,1109:0,-10000,10000:10000,10000:-1:10:7d#5#0#0:0,240:0,20:";

describe("mount packets", () => {
  it("parses mount string fields", () => {
    expect(parseMount(MOUNT)).toEqual({
      id: -6476,
      color: 10,
      ancestors: Array(14).fill("?"),
      capacities: [],
      name: "SansNom",
      sex: 1,
      xp: { cur: 4000, min: 4000, max: 5500 },
      level: 5,
      mountable: true,
      podsMax: 524,
      wild: false,
      stamina: { cur: 10000, max: 10000 },
      maturity: { cur: 1000, max: 1000 },
      energy: { cur: 1109, max: 1109 },
      serenity: { cur: 0, min: -10000, max: 10000 },
      love: { cur: 10000, max: 10000 },
      fecundHours: -1,
      fecund: true,
      effects: [{ effect: 0x7d, value: 5, extra: [0, 0] }],
      tiredness: { cur: 0, max: 240 },
      reproductions: { cur: 0, max: 20 },
    });
    // Capacidades, sin fecundar y castrada.
    const castrated = parseMount(
      MOUNT.replace(",,0:", ",,3,7:")
        .replace(":10:7d", ":0:7d")
        .replace("0,20:", "-1,20:"),
    );
    expect(castrated.capacities).toEqual([3, 7]);
    expect(castrated.fecund).toBe(false);
    expect(castrated.reproductions).toEqual({ cur: -1, max: 20 });
  });

  it("parses Re, Rd, Rr, Rx, Rn", () => {
    expect(parse(`Re+${MOUNT}`)).toMatchObject({
      kind: "mount.equipped",
      error: false,
      mount: { id: -6476 },
    });
    expect(parse("Re-")).toEqual({
      kind: "mount.equipped",
      mount: null,
      error: false,
    });
    expect(parse("ReEr")).toEqual({
      kind: "mount.equipped",
      mount: null,
      error: true,
    });
    expect(parse(`Rd${MOUNT}`)).toMatchObject({ kind: "mount.description" });
    expect(parse("Rr+")).toEqual({ kind: "mount.ride", riding: true });
    expect(parse("Rr-")).toEqual({ kind: "mount.ride", riding: false });
    expect(parse("Rx50")).toEqual({ kind: "mount.xp", percent: 50 });
    expect(parse("RnPippoplo")).toEqual({
      kind: "mount.name",
      name: "Pippoplo",
    });
  });

  it("parses Rp, RD and Rv", () => {
    expect(parse("Rp4216|0;785000;3;3;;;0")).toEqual({
      kind: "mount.park",
      mapId: 4216,
      owner: 0,
      price: 785000,
      size: 3,
      maxObjects: 3,
      guild: null,
    });
    expect(parse("Rp4216|5;0;3;3;Gremio;1,9y6tc,5,73;0")).toMatchObject({
      guild: { name: "Gremio", emblem: { background: 1 } },
    });
    expect(parse("RD4216|785000|0")).toEqual({
      kind: "mount.parkSale",
      mapId: 4216,
      price: 785000,
    });
    expect(parse("Rv")).toEqual({ kind: "mount.parkClose" });
  });

  it("parses Ee and Ef", () => {
    expect(parse("Ee--6476")).toEqual({
      kind: "exchange.stableMove",
      op: "remove",
      id: -6476,
    });
    expect(parse(`Ee+${MOUNT}`)).toMatchObject({ op: "add" });
    expect(parse(`Ee~${MOUNT}`)).toMatchObject({ op: "baby" });
    expect(parse("Ef--6476")).toEqual({
      kind: "exchange.parkMove",
      op: "remove",
      id: -6476,
    });
    expect(parse(`Ef+${MOUNT}`)).toMatchObject({ op: "add" });
  });

  it("malformed mount yields malformed kind", () => {
    expect(parse(`Re+${MOUNT.replace(":5:1:524", ":x:1:524")}`).kind).toBe(
      "malformed",
    );
    expect(parse("Re+-6476:10").kind).toBe("malformed");
    expect(parse(`Rd${MOUNT.replace("4000,4000,5500", "a,b,c")}`).kind).toBe(
      "malformed",
    );
    expect(parse("Rx50%").kind).toBe("malformed");
  });

  it("parses ECK16 lists", () => {
    expect(parse("ECK16|~")).toMatchObject({
      kind: "exchange.create",
      type: 16,
      mounts: { stable: [], paddock: [] },
    });
    const other = MOUNT.replace("-6476", "-6477");
    const packet = parse(`ECK16|${MOUNT};${other}~${other}`);
    expect(packet).toMatchObject({
      kind: "exchange.create",
      mounts: {
        stable: [{ id: -6476 }, { id: -6477 }],
        paddock: [{ id: -6477 }],
      },
    });
    expect(parse("ECK16|sin-tilde").kind).toBe("malformed");
  });

  it("emits mount lines", () => {
    expect(out.mount.ride()).toBe("Rr");
    expect(out.mount.xpShare(50)).toBe("Rx50");
    expect(out.mount.describe(-6476, 0)).toBe("Rd6476|0");
    expect(out.mount.describePark(-6476)).toBe("Rp-6476");
    expect(out.mount.stableMove("fromCertificate", 558474)).toBe("ErC558474");
    expect(out.mount.stableMove("toCertificate", -6476)).toBe("Erc-6476");
    expect(out.mount.stableMove("equip", -6476)).toBe("Erg-6476");
    expect(out.mount.stableMove("unequip", -6476)).toBe("Erp-6476");
    expect(out.mount.parkMove("toPark", -6476)).toBe("Efp-6476");
    expect(out.mount.parkMove("toStable", -6476)).toBe("Efg-6476");
    expect(out.mount.sellPark(500000)).toBe("Rs500000");
    expect(out.mount.buyPark()).toBe("Rb");
    expect(out.mount.closePark()).toBe("Rv");
  });
});
