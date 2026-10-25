/**
 * Sprint 29 T3: `YEM` (salidas de borde), `YAM` S->C (archimonstruos) y los emisores `YEQ`, `YED`,
 * `YAP` y `YAC`. Líneas reales de `fixtures/golden/demonis/{nav-edges,archimonster}.jsonl`.
 */

import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../../src/context";
import { out } from "../../../src/emit/index";
import { parseServer, type ServerPacket } from "../../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

describe("YEM parser", () => {
  it("parses YEM french directions", () => {
    expect(parse("YEM|7411|bas:456,droite:376,gauche:247,haut:22")).toEqual({
      kind: "demonis.edgeExits",
      mapId: 7411,
      exits: [
        { dir: "bottom", cell: 456 },
        { dir: "right", cell: 376 },
        { dir: "left", cell: 247 },
        { dir: "top", cell: 22 },
      ],
    });
  });

  it("keeps repeated directions and accepts an empty list", () => {
    expect(parse("YEM|20605|bas:555,bas:556,droite:202")).toEqual({
      kind: "demonis.edgeExits",
      mapId: 20605,
      exits: [
        { dir: "bottom", cell: 555 },
        { dir: "bottom", cell: 556 },
        { dir: "right", cell: 202 },
      ],
    });
    expect(parse("YEM|7438|")).toEqual({
      kind: "demonis.edgeExits",
      mapId: 7438,
      exits: [],
    });
  });

  it("rejects unknown directions and bad cells as malformed", () => {
    expect(parse("YEM|7438|arriba:3").kind).toBe("malformed");
    expect(parse("YEM|7438|haut:x").kind).toBe("malformed");
    expect(parse("YEM|7438").kind).toBe("malformed");
  });
});

describe("YAM server parser", () => {
  it("parses YAM negative ids and empty", () => {
    expect(parse("YAM|-7,-6,-5")).toEqual({
      kind: "demonis.archimonsters",
      groupIds: [-7, -6, -5],
    });
    expect(parse("YAM|")).toEqual({
      kind: "demonis.archimonsters",
      groupIds: [],
    });
    expect(parse("YAM|-5,x").kind).toBe("malformed");
  });
});

describe("navigation emitters", () => {
  it("emits YEQ, YED, YAP and YAC", () => {
    expect(out.demonis.edgeQuery()).toBe("YEQ");
    expect(out.demonis.edgeGo("left")).toBe("YED|gauche");
    expect(out.demonis.edgeGo("right")).toBe("YED|droite");
    expect(out.demonis.edgeGo("top")).toBe("YED|haut");
    expect(out.demonis.edgeGo("bottom")).toBe("YED|bas");
    expect(out.demonis.autopilotTo(4, -17)).toBe("YAP|4|-17");
    expect(out.demonis.autopilotCancel()).toBe("YAC");
    expect(() => out.demonis.autopilotTo(1.5, 2)).toThrow(RangeError);
    expect(() => out.demonis.edgeGo("zzz" as never)).toThrow(RangeError);
  });
});
