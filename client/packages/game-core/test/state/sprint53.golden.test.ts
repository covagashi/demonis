/**
 * Pruebas reales del sprint 53 (T2): cada captura de `fixtures/golden/` la grabó
 * `tools/bot/scripts/record-sprint53.ts` contra el Docker de `server/`. Aquí se reproducen las
 * líneas `in` en el reducer y se comprueba lo que el cliente hace con ellas, más las líneas `out`
 * que mandan las intenciones.
 */

import { type FixtureRecord, parseRecord } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import { reduce } from "../../src/reduce";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

const raw = import.meta.glob("../../../../fixtures/golden/**/*.jsonl", {
  query: "?raw",
  import: "default",
  eager: true,
});

function capture(name: string): FixtureRecord[] {
  const entry = Object.entries(raw).find(([path]) =>
    path.endsWith(`/golden/${name}`),
  );
  expect(entry, `falta golden/${name}`).toBeDefined();
  return String((entry as [string, unknown])[1])
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => parseRecord(l));
}

const lines = (records: FixtureRecord[], dir: "in" | "out"): string[] =>
  records.filter((r) => r.dir === dir).map((r) => r.line);

const sends = (effects: { type: string; line?: string }[]): string[] =>
  effects.flatMap((e) =>
    e.type === "send" && e.line !== undefined ? [e.line] : [],
  );

/** Reproduce las líneas `in` hasta la primera que cumple `stop` (incluida). */
function replayUntil(
  from: SessionState,
  records: FixtureRecord[],
  stop: (line: string) => boolean,
): SessionState {
  const ins = lines(records, "in");
  const at = ins.findIndex(stop);
  expect(at, "la línea buscada no está en la captura").toBeGreaterThanOrEqual(
    0,
  );
  return feed(reduce, from, ins.slice(0, at + 1));
}

describe("sprint 53 T2: pruebas reales contra el Docker", () => {
  it("H04: SF+ opens the forget window, SF<id> forgets and SF-1 closes (spell/forget)", () => {
    const records = capture("spell/forget.jsonl");
    const base = worldState();
    const start: SessionState = {
      ...base,
      spells: {
        ...base.spells,
        byId: new Map([[141, { id: 141, level: 1 }]]),
      },
    };
    // Subir el hechizo (SB141 -> SUK141~2) y abrir la ventana con SF+.
    let s = replayUntil(start, records, (l) => l === "SUK141~2");
    expect(s.spells.byId.get(141)?.level).toBe(2);
    expect(s.spells.forgetOpen).toBe(false);
    s = feed(reduce, s, ["SF+"]);
    expect(s.spells.forgetOpen).toBe(true);
    expect(
      sends(handleIntent(s, { type: "forgetSpell", spellId: 141 }, 0).effects),
    ).toEqual(
      lines(records, "out")
        .filter((l) => l === "SF141")
        .slice(0, 1),
    );
    // SUK141~1: el hechizo vuelve al nivel 1 y la ventana se cierra.
    s = feed(reduce, s, ["SUK141~1"]);
    expect(s.spells.byId.get(141)?.level).toBe(1);
    expect(s.spells.forgetOpen).toBe(false);
    expect(
      handleIntent(s, { type: "forgetSpell", spellId: 141 }, 0).result,
    ).toEqual({
      ok: false,
      reason: "phase",
    });
    // Segunda apertura y cierre con SF-1, que el servidor responde sin paquete.
    s = feed(reduce, s, ["SF+"]);
    const close = handleIntent(s, { type: "forgetSpell", spellId: -1 }, 0);
    expect(sends(close.effects)).toEqual(["SF-1"]);
    expect(close.state.spells.forgetOpen).toBe(false);
    expect(lines(records, "out").slice(-2)).toEqual(["SF-1", "SF141"]);
  });

  it("H22: ER8 opens the collector loot, EMO- and EMG- take it (exchange/collector-loot)", () => {
    const records = capture("exchange/collector-loot.jsonl");
    const world = feed(
      reduce,
      worldState(),
      lines(records, "in").slice(
        0,
        lines(records, "in").findIndex((l) => l.startsWith("ECK8")),
      ),
    );
    const actor = [...world.actors.values()].find(
      (a) => a.wire.type === "collector",
    );
    expect(actor?.id).toBe(-10000);
    expect(
      sends(
        handleIntent(world, { type: "collectorLoot", actorId: -10000 }, 0)
          .effects,
      ),
    ).toEqual(["ER8|-10000"]);
    const open = replayUntil(world, records, (l) => l.startsWith("EL"));
    expect(open.exchange?.type).toBe(8);
    expect(open.exchange?.storage?.kamas).toBe(7500);
    expect(
      [...(open.exchange?.storage?.items.values() ?? [])].map((i) => [
        i.guid,
        i.templateId,
        i.quantity,
      ]),
    ).toEqual([
      [0xb58a6, 0x137, 7],
      [0xb58a5, 0x121, 12],
    ]);
    const take = handleIntent(
      open,
      { type: "takeItem", guid: 0xb58a6, quantity: 7 },
      0,
    );
    expect(sends(take.effects)).toEqual(["EMO-743590|7"]);
    expect(
      sends(
        handleIntent(open, { type: "storeKamas", amount: -7500 }, 0).effects,
      ),
    ).toEqual(["EMG-7500"]);
    // Todo el botín fuera: el almacén queda vacío y la ventana se cierra con EV.
    const done = feed(
      reduce,
      open,
      lines(records, "in").slice(
        lines(records, "in").findIndex((l) => l.startsWith("EL")) + 1,
      ),
    );
    expect(done.exchange?.storage?.items.size ?? 0).toBe(0);
    expect(done.exchange?.storage?.kamas ?? 0).toBe(0);
    expect(
      lines(records, "out").filter((l) => /^(EMO-|EMG-|EV$|gF)/.test(l)),
    ).toEqual(["EMO-743590|7", "EMO-743589|12", "EMG-7500", "EV", "gF-10000"]);
  });

  it("H38: Ol, Os, Of and Ox update the living object through OCO (item/obvi)", () => {
    const records = capture("item/obvi.jsonl");
    const ins = lines(records, "in");
    const AMULET = 0xb58a7;
    const effectsAfter = (
      nth: number,
    ): readonly { id: number; p3?: number | string }[] => {
      const marks = ins
        .map((l, i) => (l.startsWith(`OCO${AMULET.toString(16)}~`) ? i : -1))
        .filter((i) => i >= 0);
      const stop = marks[nth];
      expect(stop).toBeDefined();
      const s = feed(reduce, worldState(), ins.slice(0, (stop as number) + 1));
      return s.inventory.items.get(AMULET)?.effects ?? [];
    };
    // El OAKO del obvijevan trae 970 a 975 pegados sin comas (`GameObject.java:1152-1166`).
    const start = feed(
      reduce,
      worldState(),
      ins.slice(
        0,
        ins.findIndex((l) => l.startsWith("OR")),
      ),
    );
    expect(start.inventory.items.size).toBe(3);
    expect(
      start.inventory.items.get(0xb58a9)?.effects.map((e) => e.id),
    ).toEqual([0x3cb, 0x3cc, 0x3cd, 0x3ce]);
    // 0: asociar, 1: apariencia, 2: alimentar, 3: vincular, 4: desvincular, 5: disociar.
    const ids = (n: number): number[] => effectsAfter(n).map((e) => e.id);
    expect(ids(0)).toContain(970);
    expect(effectsAfter(1).find((e) => e.id === 0x3cc)?.p3).toBe(3);
    expect(ids(2)).toContain(0x328);
    expect(ids(3)).toContain(987);
    expect(ids(4)).not.toContain(987);
    expect(ids(5)).not.toContain(970);
    // Las intenciones mandan las líneas de la captura.
    const withObvi = feed(
      reduce,
      worldState(),
      ins.slice(0, ins.findIndex((l) => l.startsWith("OCO")) + 1),
    );
    const run = (intent: Parameters<typeof handleIntent>[1]): string[] =>
      sends(handleIntent(withObvi, intent, 0).effects);
    expect(run({ type: "obvi", action: "link", guid: AMULET })).toEqual([
      "Ol743591",
    ]);
    expect(
      run({ type: "obvi", action: "skin", guid: AMULET, skin: 3 }),
    ).toEqual(["Os743591|0|3"]);
    expect(
      run({ type: "obvi", action: "feed", guid: AMULET, victimGuid: 0xb58a8 }),
    ).toEqual(["Of743591|0|743592"]);
    expect(run({ type: "obvi", action: "dissociate", guid: AMULET })).toEqual([
      "Ox743591|0",
    ]);
    expect(lines(records, "out").filter((l) => /^O[lsfx]/.test(l))).toEqual([
      "Os743591|0|3",
      "Of743591|0|743592",
      "Ol743591",
      "Ol743591",
      "Ox743591|0",
    ]);
  });

  it("H60: ER2 opens the NPC trade and EK without id is the NPC side (exchange/npc-trade)", () => {
    const records = capture("exchange/npc-trade.jsonl");
    const ins = lines(records, "in");
    const world = feed(
      reduce,
      worldState(),
      ins.slice(
        0,
        ins.findIndex((l) => l.startsWith("ECK2")),
      ),
    );
    expect(
      sends(handleIntent(world, { type: "npcTrade", actorId: -1 }, 0).effects),
    ).toEqual(["ER2|-1"]);
    const open = replayUntil(world, records, (l) => l.startsWith("ECK2"));
    expect(open.exchange).toMatchObject({ type: 2, phase: "open", npcId: -1 });
    // EK038 y EK0 (nadie listo), EMKO+ y EmKO+ (lo que da el PNJ) y EK1: listo el PNJ, no yo.
    const offered = replayUntil(open, records, (l) => l === "EK1");
    expect(offered.exchange?.ready).toEqual({ local: false, distant: true });
    expect([...(offered.exchange?.local.items.keys() ?? [])]).toEqual([
      0xb58ac,
    ]);
    expect(
      [...(offered.exchange?.distant.items.values() ?? [])].map(
        (i) => i.templateId,
      ),
    ).toEqual([683]);
    // EK (yo) -> EK138: los dos listos; luego OR, OAKO del pergamino y EVa.
    expect(
      sends(handleIntent(offered, { type: "toggleReady" }, 0).effects),
    ).toEqual(["EK"]);
    const end = feed(reduce, offered, ins.slice(ins.indexOf("EK1") + 1));
    expect(end.inventory.items.has(0xb58ac)).toBe(false);
    expect(
      [...end.inventory.items.values()].some((i) => i.templateId === 0x2ab),
    ).toBe(true);
    expect(
      lines(records, "out").filter((l) => /^(ER2|EMO|EK)/.test(l)),
    ).toEqual(["ER2|-1", "EMO+743596|100", "EK"]);
  });

  it("H67: Rd<id> from a certificate in the bag describes its mount (mount/certificate)", () => {
    const records = capture("mount/certificate.jsonl");
    // El certificado del inventario (efecto 995 = 1, `GameClient.java:3456`): lo manda `ASK`.
    const cert =
      "b58a5~1e85~1~~3e4#0#0#0#Dcuno,3e5#0#0#0#SansNom,3e3#1#0#0#0d0+1~0;";
    const s = feed(reduce, worldState(), [`OAKO${cert}`]);
    const sent = handleIntent(s, { type: "describeMount", id: -1, time: 0 }, 0);
    expect(sends(sent.effects)).toEqual(lines(records, "out"));
    // Otro id que no sea el de un certificado, el establo o el cercado se rechaza.
    expect(
      handleIntent(s, { type: "describeMount", id: -2, time: 0 }, 0).result,
    ).toEqual({ ok: false, reason: "notFound" });
    const done = feed(reduce, s, lines(records, "in"));
    expect(done.world.mount.lastDescription).toMatchObject({
      id: -1,
      name: "SansNom",
    });
  });
});
