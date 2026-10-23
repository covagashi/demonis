import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

describe("zaap packets", () => {
  it("parses WC first field as save map", () => {
    // Ejemplo del sprint 24: el mapa de guardado es 7411.
    expect(parse("WC7411|7411;0|4263;90|7438;30")).toEqual({
      kind: "zaap.list",
      saveMapId: 7411,
      entries: [
        { mapId: 7411, cost: 0 },
        { mapId: 4263, cost: 90 },
        { mapId: 7438, cost: 30 },
      ],
    });
  });

  it("parses WC without destinations", () => {
    expect(parse("WC7411")).toEqual({
      kind: "zaap.list",
      saveMapId: 7411,
      entries: [],
    });
  });

  it("parses Wc with trailing pipe", () => {
    expect(parse("Wc7411|4263;20|7438;20|")).toEqual({
      kind: "zaap.zaapiList",
      currentMapId: 7411,
      entries: [
        { mapId: 4263, price: 20 },
        { mapId: 7438, price: 20 },
      ],
    });
  });

  it("parses Wc without trailing pipe or entries", () => {
    expect(parse("Wc7411|4263;10")).toEqual({
      kind: "zaap.zaapiList",
      currentMapId: 7411,
      entries: [{ mapId: 4263, price: 10 }],
    });
    expect(parse("Wc7411|")).toEqual({
      kind: "zaap.zaapiList",
      currentMapId: 7411,
      entries: [],
    });
  });

  it("parses close and error packets", () => {
    expect(parse("WV")).toEqual({ kind: "zaap.close" });
    expect(parse("Wv")).toEqual({ kind: "zaap.zaapiClose" });
    expect(parse("WUE")).toEqual({ kind: "zaap.error" });
  });

  it("flags malformed entries", () => {
    expect(parse("WC7411|4263")).toMatchObject({ kind: "malformed" });
    expect(parse("WCx")).toMatchObject({ kind: "malformed" });
    expect(parse("Wc7411|4263;x|")).toMatchObject({ kind: "malformed" });
    expect(parse("WVx")).toMatchObject({ kind: "malformed" });
  });

  it("emits zaap lines", () => {
    expect(out.zaap.use(4263)).toBe("WU4263");
    expect(out.zaap.close()).toBe("WV");
    expect(out.zaap.useZaapi(7411)).toBe("Wu7411");
    expect(out.zaap.closeZaapi()).toBe("Wv");
    expect(() => out.zaap.use(1.5)).toThrow(RangeError);
  });
});
