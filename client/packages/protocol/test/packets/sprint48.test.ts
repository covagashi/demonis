import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

// Líneas reales de fixtures/golden/job/public-mode.jsonl, crafter-book.jsonl y
// fixtures/golden/exchange/secure-craft.jsonl (sprint 48).
describe("sprint 48: modo público y libro de artesanos", () => {
  it("parses own public mode and map crafters with empty skill gaps", () => {
    expect(parse("EW+")).toEqual({ kind: "job.publicMode", enabled: true });
    expect(parse("EW-")).toEqual({ kind: "job.publicMode", enabled: false });
    expect(parse("EW+38|;;;;163;164;;1;113")).toEqual({
      kind: "job.publicCrafts",
      actorId: 38,
      visible: true,
      skills: [163, 164, 1, 113],
    });
    expect(parse("EW+38|27;109")).toMatchObject({ skills: [27, 109] });
    expect(parse("EW-38")).toMatchObject({ actorId: 38, visible: false });
  });

  it("parses Ej crafter references", () => {
    expect(parse("Ej+25")).toEqual({
      kind: "job.crafterReference",
      added: true,
      jobId: 25,
    });
    expect(parse("Ej-50")).toMatchObject({ added: false, jobId: 50 });
  });

  it("parses EJ crafter rows", () => {
    expect(parse("EJ+25;38;Dcuno;3;900;0;8;0;-1,-1,-1;,9aa,9a9,,;0,0")).toEqual(
      {
        kind: "job.crafter",
        jobId: 25,
        playerId: 38,
        op: "add",
        name: "Dcuno",
        level: 3,
        mapId: 900,
        inWorkshop: false,
        breed: 8,
        sex: 0,
        colors: [-1, -1, -1],
        accessories: ",9aa,9a9,,",
        notFree: false,
        freeIfFailed: false,
        resourcesNeeded: false,
        publicSlots: 0,
      },
    );
    expect(
      parse("EJ+27;39;Dcdos;1;10298;1;8;1;ff,10,-1;,,,,;5,4"),
    ).toMatchObject({
      inWorkshop: true,
      sex: 1,
      colors: [255, 16, -1],
      notFree: true,
      freeIfFailed: false,
      resourcesNeeded: true,
      publicSlots: 4,
    });
    expect(parse("EJ-25;38")).toEqual({
      kind: "job.crafter",
      jobId: 25,
      playerId: 38,
      op: "remove",
    });
    expect(parse("EJ+25;38;Dcuno").kind).toBe("malformed");
  });

  it("emits EJF and EW", () => {
    expect(out.job.findCrafters(25)).toBe("EJF25");
    expect(out.job.publicMode(true)).toBe("EW+");
    expect(out.job.publicMode(false)).toBe("EW-");
  });
});

describe("sprint 48: taller con cliente", () => {
  it("parses Ep pay moves on both sides", () => {
    expect(parse("Ep1;G100")).toEqual({
      kind: "exchange.payMove",
      bar: 1,
      what: "kamas",
      kamas: 100,
    });
    // Cliente (lado local), sin plantilla.
    expect(parse("Ep1;O+729932|2")).toEqual({
      kind: "exchange.payMove",
      bar: 1,
      what: "item",
      op: "add",
      guid: 729932,
      quantity: 2,
    });
    // Artesano (lado distante), con plantilla y efectos vacíos.
    expect(parse("Ep2;O+729932|1|289|")).toEqual({
      kind: "exchange.payMove",
      bar: 2,
      what: "item",
      op: "add",
      guid: 729932,
      quantity: 1,
      templateId: 289,
      effects: [],
    });
    expect(parse("Ep2;O-729932")).toEqual({
      kind: "exchange.payMove",
      bar: 2,
      what: "item",
      op: "remove",
      guid: 729932,
    });
    expect(parse("Ep3;G1").kind).toBe("malformed");
  });

  it("parses ErK coop result and EcK with the peer", () => {
    const coop = parse("ErKO+729933|1|468|6e#a#0#0#0d0+10");
    expect(coop).toMatchObject({
      kind: "exchange.coopMove",
      op: "add",
      guid: 729933,
      quantity: 1,
      templateId: 468,
    });
    expect(parse("EcK;468;TDcdos;6e#a#0#0#0d0+10")).toEqual({
      kind: "job.craftResult",
      ok: true,
      templateId: 468,
      peer: { role: "target", name: "Dcdos" },
    });
    expect(parse("EcK;468;BDcuno;6e#a#0#0#0d0+10")).toMatchObject({
      peer: { role: "by", name: "Dcuno" },
    });
    // El taller normal sigue igual.
    expect(parse("EcK;8378")).toEqual({
      kind: "job.craftResult",
      ok: true,
      templateId: 8378,
    });
  });

  it("emits ER12/ER13 and EP", () => {
    expect(out.exchange.requestCraft(12, 39, 27)).toBe("ER12|39|27");
    expect(out.exchange.requestCraft(13, 38, 27)).toBe("ER13|38|27");
    expect(out.exchange.payKamas(1, 100)).toBe("EP1G100");
    expect(out.exchange.payItem(1, true, 729932, 2)).toBe("EP1O+729932|2");
    expect(out.exchange.payItem(2, false, 729932, 1)).toBe("EP2O-729932|1");
  });
});
