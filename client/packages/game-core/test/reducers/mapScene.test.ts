import { DEFAULT_PARSE_CONTEXT, parseServer } from "@dc/protocol";
import { describe, expect, it } from "vitest";
import { createActorLang } from "../../src/actors/lang";
import { selectActorLook } from "../../src/actors/look";
import { reduce } from "../../src/reduce";
import type { SessionState } from "../../src/state/types";
import { acc, accs, add, gm, player, prism } from "../actors/wires";
import { deepFreeze, worldState } from "../helpers";

// Sprint 32, T4.2: las líneas son las reales de fixtures/golden y fixtures/scenarios.
const feedLines = (state: SessionState, ...lines: string[]): SessionState =>
  lines.reduce(
    (s, line) => reduce(s, parseServer(line, DEFAULT_PARSE_CONTEXT), 0),
    state,
  );

const withActors = (...actors: Parameters<typeof add>[0][]) =>
  reduce(worldState(), gm(...actors.map(add)), 0);

const ACTOR_LANG = createActorLang({});

describe("Oa", () => {
  it("Oa gives a new look so the world repaints the actor (H26)", () => {
    const base = withActors(player({ id: 38 }));
    const before = selectActorLook(base.actors.get(38)!, ACTOR_LANG);
    const next = feedLines(base, "Oa38|1a2,,,,");
    const after = selectActorLook(next.actors.get(38)!, ACTOR_LANG);
    // `ActorLayer.change` rehace la vista cuando cambia la identidad de `look`.
    expect(after).not.toBe(before);
    expect(after.accessories.length).toBe(before.accessories.length);
  });

  it("Oa replaces actor accessories", () => {
    const base = deepFreeze(
      withActors(
        player({ id: 38, accessories: accs([acc(0x10), null, acc(0x20)]) }),
        player({ id: 39 }),
      ),
    );
    const next = feedLines(base, "Oa38|1a2,,3b~16~2,,");
    const wire = next.actors.get(38)?.wire;
    expect(wire && "accessories" in wire && wire.accessories).toEqual([
      { templateId: 0x1a2, type: null, frame: null },
      null,
      { templateId: 0x3b, type: 16, frame: 1 },
      null,
      null,
    ]);
    // Sin tocar al otro actor, ni mutar el estado anterior.
    expect(next.actors.get(39)).toBe(base.actors.get(39));
    const before = base.actors.get(38)?.wire;
    expect(before && "accessories" in before && before.accessories[0]).toEqual(
      acc(0x10),
    );
    // Línea real: quitar todo.
    const empty = feedLines(next, "Oa38|,,,,");
    const w = empty.actors.get(38)?.wire;
    expect(w && "accessories" in w && w.accessories).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it("Oa ignores unknown actors and actors without accessories", () => {
    const base = withActors(prism({ id: 5 }));
    expect(feedLines(base, "Oa99|,,,,")).toBe(base);
    expect(feedLines(base, "Oa5|,,,,")).toBe(base);
  });
});

describe("eUK", () => {
  it("eUK stores the last emote of the actor", () => {
    const base = withActors(player({ id: 38 }));
    const sat = feedLines(base, "eUK38|1");
    expect(sat.actors.get(38)?.emote).toBe(1);
    expect(feedLines(sat, "eUK38|1")).toBe(sat);
    const stopped = feedLines(sat, "eUK38|0");
    // Sprint 51: el `0` se guarda para tapar el gesto del `GM`.
    expect(stopped.actors.get(38)?.emote).toBe(0);
    expect(feedLines(base, "eUK99|1")).toBe(base);
  });
});

describe("fight flags", () => {
  const GC = "Gc+38;4|38;329;0;-1|-7;314;1;-1";

  it("Gc and Gt build and clear the fight flags of the map", () => {
    const base = deepFreeze(worldState());
    const flagged = feedLines(base, GC, "Gt38|+38;Dcuno;9", "Gt-7|+-1;31;2");
    expect(flagged.world.mapScene.fightFlags.get(38)).toMatchObject({
      fightId: 38,
      type: 4,
    });
    expect(flagged.world.mapScene.fightTeams.get(38)).toEqual([
      { id: 38, name: "Dcuno", level: 9 },
    ]);
    expect(flagged.world.mapScene.fightTeams.get(-7)).toEqual([
      { id: -1, name: "31", level: 2 },
    ]);
    // Otro miembro, repetido: sin duplicados.
    const more = feedLines(flagged, "Gt38|+39;Dcdos;2", "Gt38|+39;Dcdos;3");
    expect(more.world.mapScene.fightTeams.get(38)?.map((m) => m.id)).toEqual([
      38, 39,
    ]);
    expect(more.world.mapScene.fightTeams.get(38)?.[1]?.level).toBe(3);
    // Sale uno; el equipo vacío desaparece.
    const left = feedLines(more, "Gt38|-39;Dcdos;3", "Gt38|-38;Dcuno;9");
    expect(left.world.mapScene.fightTeams.has(38)).toBe(false);
    expect(feedLines(left, "Gt38|-38;Dcuno;9")).toBe(left);
    // `Gc-` borra espada y equipos de los dos bandos.
    const cleared = feedLines(flagged, "Gc-38");
    expect(cleared.world.mapScene.fightFlags.size).toBe(0);
    expect(cleared.world.mapScene.fightTeams.size).toBe(0);
    expect(feedLines(cleared, "Gc-38")).toBe(cleared);
    // El estado de partida no se ha mutado.
    expect(base.world.mapScene.fightFlags.size).toBe(0);
  });
});

describe("ground objects", () => {
  it("GDO adds and removes objects by cell", () => {
    const base = deepFreeze(worldState());
    const dropped = feedLines(base, "GDO+299;289;0");
    expect(dropped.world.mapScene.groundObjects.get(299)).toEqual({
      cell: 299,
      templateId: 289,
      mode: 0,
    });
    const park = feedLines(dropped, "GDO+10;7033;1;100;5|20;7034;1;80;6");
    expect(park.world.mapScene.groundObjects.size).toBe(3);
    const picked = feedLines(park, "GDO-299;0;0");
    expect([...picked.world.mapScene.groundObjects.keys()]).toEqual([10, 20]);
    expect(feedLines(picked, "GDO-299;0;0")).toBe(picked);
  });
});

describe("map change", () => {
  it("a new GDM clears flags, teams and ground objects", () => {
    const busy = feedLines(
      worldState(),
      "Gc+38;4|38;329;0;-1|-7;314;1;-1",
      "Gt38|+38;Dcuno;9",
      "GDO+299;289;0",
    );
    const moved = feedLines(busy, "GDM|10298|0802221745|3a045c");
    expect(moved.world.mapScene.fightFlags.size).toBe(0);
    expect(moved.world.mapScene.fightTeams.size).toBe(0);
    expect(moved.world.mapScene.groundObjects.size).toBe(0);
  });
});
