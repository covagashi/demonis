import { describe, expect, it } from "vitest";
import { createActorLang } from "../../src/actors/lang";
import { reduce } from "../../src/reduce";
import {
  diffWorld,
  selectWorldActors,
  selectWorldModel,
} from "../../src/selectors/world";
import type { SessionState } from "../../src/state/types";
import {
  add,
  alter,
  gm,
  group,
  npc,
  player,
  remove,
  TEST_LANG,
} from "../actors/wires";
import {
  charPickState,
  feed,
  makeFight,
  makeFighter,
  SELECT_AND_ENTER,
} from "../helpers";
import { cellsOf, loadMapFixture, plainOf } from "../rules/mapFixtures";

function gdmFull(id: number, data: string): string {
  const fx = loadMapFixture(id);
  return `GDM|${id}|${fx.date}||${fx.width}|${fx.height}|341|128|0|1|1|${data}|1`;
}

function gdmShort(id: number): string {
  const fx = loadMapFixture(id);
  return `GDM|${id}|${fx.date}|${fx.keyHex}`;
}

function enteringMap(id: number): SessionState {
  return feed(reduce, charPickState(), [
    SELECT_AND_ENTER[0],
    SELECT_AND_ENTER[1],
    gdmShort(id),
  ]);
}

function worldOf(id: number): SessionState {
  return feed(reduce, enteringMap(id), [gdmFull(id, plainOf(id)), "GDK"]);
}

/** Una celda del mapa 7411 con el bit `layerObject2Interactive` a 1 y otra a 0. */
function interactiveCells(): { yes: number; no: number } {
  const cells = cellsOf(7411);
  const yes = cells.findIndex((c) => c.layerObject2Interactive === 1);
  const no = cells.findIndex((c) => c.layerObject2Interactive === 0);
  if (yes < 0 || no < 0) throw new Error("el mapa 7411 no sirve para el test");
  return { yes, no };
}

describe("selectWorldModel (sprint 12 T2)", () => {
  it("selectWorldModel is referentially stable", () => {
    const state = worldOf(10000);
    const model = selectWorldModel(state);
    expect(selectWorldModel(state)).toBe(model);
    expect(model.sessionId).toBe(state.sessionId);
    expect(model.map).toMatchObject({
      mapId: 10000,
      width: 15,
      height: 17,
      cellCount: 479,
      backgroundId: 341,
    });
    // Reutiliza las referencias del estado.
    const map = state.map;
    if (map === null || !("cells" in map)) throw new Error("sin rejilla");
    expect(model.map?.cells).toBe(map.cells);
    expect(model.map?.objectFrames).toBe(map.objectFrames);
    expect(model.map?.objectInteractive).toBe(map.objectInteractive);

    // Un state.map nuevo con las mismas referencias (otro GDK) no cambia el modelo.
    const clone: SessionState = { ...state, map: { ...map } };
    expect(selectWorldModel(clone)).toBe(model);

    // Un GDF cambia el modelo pero conserva `cells`.
    const framed = feed(reduce, state, ["GDF|170;2;1"]);
    const next = selectWorldModel(framed);
    expect(next).not.toBe(model);
    expect(next.map?.cells).toBe(model.map?.cells);
    expect(selectWorldModel(framed)).toBe(next);
  });

  it("selectWorldModel gives a null map without grid or with error", () => {
    const entering = enteringMap(10000);
    const first = selectWorldModel(entering);
    expect(first.map).toBeNull();
    // Un GDF sin rejilla cambia state.map pero el modelo sigue siendo el mismo.
    expect(selectWorldModel(feed(reduce, entering, ["GDF|1;1"]))).toBe(first);
    const fx = loadMapFixture(10000);
    const bad = feed(reduce, entering, [
      gdmFull(10000, `${fx.mapDataHex.slice(0, -2)}!!`),
    ]);
    expect(selectWorldModel(bad).map).toBeNull();
    expect(selectWorldModel(charPickState()).map).toBeNull();
  });
});

describe("diffWorld (sprint 12 T2)", () => {
  it("diffWorld emits objectFrame per changed cell", () => {
    const { yes, no } = interactiveCells();
    const base = worldOf(7411);
    const prev = selectWorldModel(base);
    expect(diffWorld(prev, prev)).toEqual([]);

    // Orden creciente de celda, frame de `GDF` e interactive solo si hay entrada (la entrada nueva
    // de `yes + 1` con frame 1 también cuenta: revisión final).
    const next = selectWorldModel(
      feed(reduce, base, [`GDF|${no};2;1|${yes};3;0|${yes + 1};1`]),
    );
    const expected = [
      { kind: "map.objectFrame", cell: yes, frame: 3, interactive: false },
      { kind: "map.objectFrame", cell: no, frame: 2, interactive: true },
      { kind: "map.objectFrame", cell: yes + 1, frame: 1 },
    ].sort((a, b) => a.cell - b.cell);
    expect(diffWorld(prev, next)).toEqual(expected);

    // Frame 1 y la misma interactividad que la del bit de la celda: la entrada nueva sí cuenta,
    // porque `gotoAndStop(1)` fija el frame de un `random_variant` o un `anim_loop` (README §5;
    // corregido en la revisión final: antes no se emitía nada).
    const same = selectWorldModel(
      feed(reduce, base, [`GDF|${yes};1;1|${no};1;0`]),
    );
    expect(same).not.toBe(prev);
    expect(diffWorld(prev, same)).toEqual(
      [
        { kind: "map.objectFrame", cell: yes, frame: 1, interactive: true },
        { kind: "map.objectFrame", cell: no, frame: 1, interactive: false },
      ].sort((a, b) => a.cell - b.cell),
    );
    // La misma entrada otra vez: nada.
    expect(
      diffWorld(
        same,
        selectWorldModel(
          feed(reduce, base, [`GDF|${yes};1;1|${no};1;0`, `GDF|${yes};1;1`]),
        ),
      ),
    ).toEqual([]);

    // Solo cambia la interactividad efectiva (frame igual): se emite con frame 1.
    const flipped = selectWorldModel(feed(reduce, base, [`GDF|${yes};1;0`]));
    expect(diffWorld(prev, flipped)).toEqual([
      { kind: "map.objectFrame", cell: yes, frame: 1, interactive: false },
    ]);

    // Sin entrada de interactividad en el nuevo modelo: sin la clave `interactive`.
    const door = selectWorldModel(feed(reduce, base, [`GDF|${no};4`]));
    const [d] = diffWorld(prev, door);
    expect(d).toEqual({ kind: "map.objectFrame", cell: no, frame: 4 });
    expect(Object.keys(d ?? {})).toEqual(["kind", "cell", "frame"]);

    // Vuelta atrás: el frame efectivo vuelve a 1.
    expect(diffWorld(door, prev)).toEqual([
      { kind: "map.objectFrame", cell: no, frame: 1 },
    ]);
  });

  it("diffWorld emits map.replaced on new map", () => {
    const a = selectWorldModel(worldOf(10000));
    const entering = selectWorldModel(enteringMap(10000));
    expect(entering.map).toBeNull();
    // Uno nulo y el otro no, en los dos sentidos; dos nulos no emiten nada.
    expect(diffWorld(entering, a)).toEqual([
      { kind: "map.replaced", map: a.map },
    ]);
    expect(diffWorld(a, entering)).toEqual([
      { kind: "map.replaced", map: null },
    ]);
    expect(diffWorld(entering, selectWorldModel(enteringMap(6)))).toEqual([]);
    // Otro mapa.
    const b = selectWorldModel(worldOf(6));
    expect(diffWorld(a, b)).toEqual([{ kind: "map.replaced", map: b.map }]);
    // Mismo id pero otra referencia de `cells` (GDM corto y completo de nuevo).
    const refreshed = selectWorldModel(
      feed(reduce, worldOf(10000), [
        gdmShort(10000),
        gdmFull(10000, plainOf(10000)),
      ]),
    );
    expect(diffWorld(a, refreshed)).toEqual([
      { kind: "map.replaced", map: refreshed.map },
    ]);
    // Otra sesión.
    const other = { ...a, sessionId: "h2" };
    expect(diffWorld(a, other)).toEqual([{ kind: "map.replaced", map: a.map }]);
  });
});

describe("actors in the world model (sprint 13 T3)", () => {
  const lang = createActorLang(TEST_LANG);

  function withActors(
    state: SessionState,
    ...entries: Parameters<typeof gm>
  ): SessionState {
    return reduce(state, gm(...entries), 0);
  }

  it("selectWorldModel: stable with same actors", () => {
    const state = withActors(
      worldOf(10000),
      add(player({ id: 60, cell: 120 })),
      add(npc({ id: 61, cell: 121 })),
      add(player({ id: 70, cell: -1 })),
    );
    const model = selectWorldModel(state, lang);
    expect(selectWorldModel(state, lang)).toBe(model);
    // Los de celda -1 no están en el modelo.
    expect([...model.actors.keys()].sort()).toEqual([60, 61]);
    // Otro Map con los mismos actores: mismo modelo.
    expect(
      selectWorldModel({ ...state, actors: new Map(state.actors) }, lang),
    ).toBe(model);
    // Sin lang no hay actores, y volver a pedirlos con lang los devuelve.
    expect(selectWorldModel(state).actors.size).toBe(0);
    expect(selectWorldModel(state, lang).actors).toBe(model.actors);
    // Un actor nuevo cambia el modelo pero conserva los modelos de los que no cambiaron.
    const more = withActors(state, add(player({ id: 62, cell: 122 })));
    const next = selectWorldModel(more, lang);
    expect(next).not.toBe(model);
    expect(next.map).toBe(model.map);
    expect(next.actors.get(60)).toBe(model.actors.get(60));
    expect(next.actors.get(62)).toBeDefined();
    // Un GDF no toca los actores.
    const framed = feed(reduce, state, ["GDF|170;2;1"]);
    expect(selectWorldModel(framed, lang).actors).toBe(model.actors);
  });

  it("selectWorldModel: actor model has resolved look and label", () => {
    const state = withActors(
      worldOf(10000),
      add(group({ id: 80, cell: 130, dir: 3, bonus: 20 })),
    );
    const actors = selectWorldActors(state, lang);
    expect(selectWorldActors(state, lang)).toBe(actors);
    const g = actors.get(80);
    expect(g).toMatchObject({
      id: 80,
      cell: 130,
      dir: 3,
      anim: null,
      movement: null,
      addedSeq: 1,
      label: { title: "Niveau 13", stars: 20 },
      look: { gfxId: 1500 },
    });
    expect(g?.followers).toHaveLength(1);
  });

  it("diffWorld: actor added removed changed", () => {
    const base = worldOf(10000);
    const s1 = withActors(base, add(player({ id: 60 })), add(npc({ id: 61 })));
    const m0 = selectWorldModel(base, lang);
    const m1 = selectWorldModel(s1, lang);
    // El último se procesa primero: 61 recibe el addedSeq 1 y sale primero.
    expect(diffWorld(m0, m1).map((d) => d.kind)).toEqual([
      "actor.added",
      "actor.added",
    ]);
    expect(
      diffWorld(m0, m1).map((d) => (d.kind === "actor.added" ? d.actor.id : 0)),
    ).toEqual([61, 60]);
    expect(diffWorld(m1, m1)).toEqual([]);

    // Quitar 60, re-crear 61 con otra dirección y añadir 62; más un GDF: el orden es
    // objectFrame, removed, changed, added.
    const s2 = feed(
      reduce,
      withActors(
        s1,
        add(player({ id: 62 })),
        alter(npc({ id: 61, dir: 3 })),
        remove(60),
      ),
      ["GDF|170;2;1"],
    );
    const m2 = selectWorldModel(s2, lang);
    const d2 = diffWorld(m1, m2);
    expect(d2.map((d) => d.kind)).toEqual([
      "map.objectFrame",
      "actor.removed",
      "actor.changed",
      "actor.added",
    ]);
    expect(d2[1]).toEqual({ kind: "actor.removed", id: 60 });
    expect(d2[2]).toMatchObject({
      kind: "actor.changed",
      actor: { id: 61, dir: 3 },
    });
    expect(d2[3]).toMatchObject({ kind: "actor.added", actor: { id: 62 } });

    // Solo cambia la dirección: un `actor.changed`.
    const s3 = reduce(s2, { kind: "actor.direction", id: 62, dir: 6 }, 0);
    expect(diffWorld(m2, selectWorldModel(s3, lang))).toMatchObject([
      { kind: "actor.changed", actor: { id: 62, dir: 6 } },
    ]);
  });

  it("diffWorld: map replaced re-adds actors", () => {
    const a = selectWorldModel(
      withActors(worldOf(10000), add(player({ id: 60 })), add(npc({ id: 61 }))),
      lang,
    );
    // Otro mapa con sus propios actores (el cambio de mapa vació los anteriores).
    const nextState = withActors(
      worldOf(6),
      add(player({ id: 61, cell: 50 })),
      add(npc({ id: 63, cell: 51 })),
    );
    const b = selectWorldModel(nextState, lang);
    const diffs = diffWorld(a, b);
    expect(diffs.map((d) => d.kind)).toEqual([
      "map.replaced",
      "actor.added",
      "actor.added",
    ]);
    expect(
      diffs.slice(1).map((d) => (d.kind === "actor.added" ? d.actor.id : 0)),
    ).toEqual([63, 61]);
    // También sin rejilla en ninguno de los dos lados: solo cambian los actores.
    const entering = selectWorldModel(
      withActors(enteringMap(10000), add(player({ id: 90 }))),
      lang,
    );
    expect(entering.map).toBeNull();
    expect(
      diffWorld(selectWorldModel(enteringMap(10000), lang), entering),
    ).toMatchObject([{ kind: "actor.added", actor: { id: 90 } }]);
  });
});

describe("dead fighters leave the world (sprint 18, final review)", () => {
  const lang = createActorLang(TEST_LANG);

  function duel(): SessionState {
    const state = reduce(
      worldOf(10000),
      gm(
        add(player({ id: 60, cell: 120 })),
        add(player({ id: 61, cell: 121 })),
      ),
      0,
    );
    return {
      ...state,
      fight: makeFight({
        phase: "active",
        fighters: new Map([
          [60, makeFighter(60, { team: 0 })],
          [61, makeFighter(61, { team: 1 })],
        ]),
      }),
    };
  }

  it("selectWorldModel: a dead fighter has no actor in the model", () => {
    const alive = duel();
    const before = selectWorldModel(alive, lang);
    expect([...before.actors.keys()].sort()).toEqual([60, 61]);
    // El `dead` de `GA;103` o de `GTM` no toca `actors`: mismo Map, otros luchadores.
    const killed: SessionState = {
      ...alive,
      fight: {
        ...(alive.fight ?? makeFight()),
        fighters: new Map([
          [60, makeFighter(60, { team: 0 })],
          [61, makeFighter(61, { team: 1, dead: true })],
        ]),
      },
    };
    expect(killed.actors).toBe(alive.actors);
    const after = selectWorldModel(killed, lang);
    expect([...after.actors.keys()]).toEqual([60]);
    expect(after.actors.get(60)).toBe(before.actors.get(60));
    expect(
      diffWorld(before, after).filter((d) => d.kind.startsWith("actor.")),
    ).toEqual([{ kind: "actor.removed", id: 61 }]);
    // Fuera de pelea el actor vuelve a contar (no hay luchadores).
    expect(
      selectWorldModel({ ...killed, fight: null }, lang).actors.has(61),
    ).toBe(true);
  });
});
