import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

describe("friends packets", () => {
  it("parses FL online and offline entries", () => {
    expect(
      parse("FL|Aeren;?;Aerenjo;42;1;3;0;31|Vevolan|Kira;?;Kirita;?;-1;7;1;71"),
    ).toEqual({
      kind: "friends.list",
      entries: [
        {
          account: "Aeren",
          online: true,
          name: "Aerenjo",
          level: 42,
          alignment: 1,
          classId: 3,
          sex: 0,
          gfx: 31,
        },
        { account: "Vevolan", online: false },
        {
          account: "Kira",
          online: true,
          name: "Kirita",
          level: null,
          alignment: -1,
          classId: 7,
          sex: 1,
          gfx: 71,
        },
      ],
    });
    expect(parse("FL")).toEqual({ kind: "friends.list", entries: [] });
  });

  it("rejects malformed FL entries", () => {
    expect(parse("FL|Aeren;?;Aerenjo").kind).toBe("malformed");
    expect(parse("FLAeren").kind).toBe("malformed");
  });

  it("parses FAK, FAE, FDK and FDE", () => {
    expect(parse("FAKVevolan;?;Vevo;?;-1;2;1;20")).toMatchObject({
      kind: "friends.add",
      entry: { account: "Vevolan", online: true, name: "Vevo", level: null },
    });
    expect(parse("FAEf")).toEqual({ kind: "friends.addError", code: "f" });
    expect(parse("FAEa")).toEqual({ kind: "friends.addError", code: "a" });
    expect(parse("FAEy")).toEqual({ kind: "friends.addError", code: "y" });
    expect(parse("FDK")).toEqual({ kind: "friends.remove" });
    expect(parse("FDEf")).toEqual({ kind: "friends.removeError", code: "f" });
  });

  it("parses FO and FS", () => {
    expect(parse("FO+")).toEqual({ kind: "friends.notify", on: true });
    expect(parse("FO-")).toEqual({ kind: "friends.notify", on: false });
    expect(parse("FS|")).toEqual({ kind: "friends.spouse", spouse: null });
    expect(parse("FSMiEsposa|10|-1|255|0||")).toEqual({
      kind: "friends.spouse",
      spouse: {
        name: "MiEsposa",
        gfx: 10,
        colors: [-1, 255, 0],
        location: null,
      },
    });
    expect(parse("FSMiEsposa|10|-1|255|0|7411|120|1|")).toMatchObject({
      spouse: { location: { mapId: 7411, level: 120, inFight: true } },
    });
  });

  it("parses iL like FL", () => {
    expect(parse("iL|Mala;?;Malota;?;-1;4;0;40|Otra")).toEqual({
      kind: "friends.enemyList",
      entries: [
        {
          account: "Mala",
          online: true,
          name: "Malota",
          level: null,
          alignment: -1,
          classId: 4,
          sex: 0,
          gfx: 40,
        },
        { account: "Otra", online: false },
      ],
    });
  });

  it("parses iAK fixed format", () => {
    expect(parse("iAKcuenta;2;Nombre;36;10;0;100.FL.")).toEqual({
      kind: "friends.enemyAdd",
      entry: { account: "cuenta", online: true, name: "Nombre" },
    });
    expect(parse("iAKcuenta;2;Nombre;36;10;0;100").kind).toBe("malformed");
    expect(parse("iAEA.")).toEqual({
      kind: "friends.enemyAddError",
      code: "A",
    });
    expect(parse("iDK")).toEqual({ kind: "friends.enemyRemove" });
    expect(parse("iDEf")).toEqual({
      kind: "friends.enemyRemoveError",
      code: "f",
    });
  });

  it("emits friend and enemy lines", () => {
    const name = { kind: "name", value: "Aeren" } as const;
    const account = { kind: "account", value: "Cuenta" } as const;
    expect(out.friends.list()).toBe("FL");
    expect(out.friends.add(name)).toBe("FA%Aeren");
    expect(out.friends.add(account)).toBe("FA*Cuenta");
    expect(out.friends.remove(account)).toBe("FD*Cuenta");
    expect(out.friends.remove(name)).toBe("FD%Aeren");
    expect(out.friends.notify(true)).toBe("FO+");
    expect(out.friends.notify(false)).toBe("FO-");
    expect(out.friends.enemyList()).toBe("iL");
    expect(out.friends.enemyAdd(name)).toBe("iA%Aeren");
    expect(out.friends.enemyRemove(account)).toBe("iD*Cuenta");
  });
});
