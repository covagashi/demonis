/**
 * Modo Criaturas sobre la capa de actores sin WebGL (sprint 18, T4): cambio de sprite, montura,
 * escala y `anim*` → `anim8`, y vuelta al sprite normal.
 */

import type { CreatureSource, WorldActorModel } from "@dc/game-core";
import { Container } from "pixi.js";
import { describe, expect, it } from "vitest";

import { ActorLayer } from "../../src/actors/ActorLayer";
import { Creatures, creatureAnim } from "../../src/fight/Creatures";
import { bodyJson, fakeSprites, look } from "../actorFixtures";
import { loadWorldMap } from "../fixtures";
import { fightModel } from "./fightFixtures";

function actor(id: number, cell: number, overrides = {}): WorldActorModel {
  return {
    id,
    cell,
    dir: 1,
    look: look(overrides),
    followers: [],
    anim: null,
    movement: null,
    label: null,
    addedSeq: id,
  };
}

describe("Creatures (sprint 18, T4)", () => {
  it("Creatures: swap and restore", async () => {
    const sprites = fakeSprites({
      "creature:1747": { ...bodyJson(1747), kind: "creature" },
      "sprite:82": bodyJson(82),
    });
    // Criatura de prueba: el personaje (clase 8) da `sprites/82`, el monstruo `creatures/1747`.
    const resolver = (s: CreatureSource) =>
      s.kind === "character"
        ? { kind: "sprite" as const, gfx: s.classId * 10 + 2 }
        : s.kind === "monster"
          ? { kind: "creature" as const, gfx: 1747 }
          : null;
    const creatures = new Creatures(resolver);
    const layer = new ActorLayer({
      map: loadWorldMap(10000),
      object2: new Container(),
      overlay: new Container(),
      sprites,
      animate: false,
      options: { showAllNames: false, viewAllMonstersInGroup: false },
      now: () => 0,
      warn: () => {},
      onAnimEvent: () => {},
      createLabel: () => new Container(),
      creatureOf: (id) => creatures.creatureOf(id),
    });
    const mounted = look({
      scaleX: 120,
      scaleY: 120,
      mount: {
        modelId: 1,
        gfxId: 7002,
        riderGfxId: 80,
        colors: [null, null, null],
      },
    });
    layer.add({ ...actor(1, 312), look: mounted });
    layer.add(actor(2, 311));
    layer.add(actor(3, 300));
    await layer.ready();
    const before1 = layer.view(1);
    const before3 = layer.view(3);
    expect(before1?.look.mount).not.toBeNull();

    const sources = new Map<number, CreatureSource>([
      [1, { kind: "character", classId: 8 }],
      [2, { kind: "monster", templateId: 31 }],
      [3, { kind: "none" }],
    ]);
    creatures.setModel(fightModel({ creatures: true, sources }), layer);
    await layer.ready();

    // Personaje: `sprites/82`, sin montura y a escala 100.
    const v1 = layer.view(1);
    expect(v1).not.toBe(before1);
    expect([v1?.kind, v1?.look.gfxId, v1?.look.mount]).toEqual([
      "sprite",
      82,
      null,
    ]);
    expect([v1?.gfx.scale.x, v1?.gfx.scale.y]).toEqual([1, 1]);
    // Monstruo: `creatures/1747` (nunca `sprites/1747`).
    const v2 = layer.view(2);
    expect([v2?.kind, v2?.look.gfxId]).toEqual(["creature", 1747]);
    expect(
      sprites.loads.some((l) => l.kind === "creature" && l.gfxId === 1747),
    ).toBe(true);
    expect(
      sprites.loads.some((l) => l.kind === "sprite" && l.gfxId === 1747),
    ).toBe(false);
    // Invocación (`none`): sin cambio, la misma vista.
    expect(layer.view(3)).toBe(before3);
    expect(layer.creatureOf(3)).toBeNull();

    // `anim*` se reproduce como `anim8`; el resto, igual.
    expect(creatureAnim("anim2")).toBe("anim8");
    expect(creatureAnim("walk")).toBe("walk");
    layer.playAnim(2, "anim3", 1000);
    // Sube las páginas de la animación y la arranca.
    await new Promise((r) => setTimeout(r, 0));
    expect(v2?.anim).toBe("anim8");
    expect(
      sprites.loads.some(
        (l) => l.gfxId === 1747 && l.anims.some((a) => a.startsWith("anim8")),
      ),
    ).toBe(true);

    // Fuera el modo (o fin de la pelea): vuelven sprite, montura y escala.
    creatures.setModel(fightModel({ creatures: false, sources }), layer);
    await layer.ready();
    const after1 = layer.view(1);
    expect([after1?.kind, after1?.look.gfxId]).toEqual(["sprite", 80]);
    expect(after1?.look.mount?.gfxId).toBe(7002);
    expect([after1?.gfx.scale.x, after1?.gfx.scale.y]).toEqual([1.2, 1.2]);
    expect(layer.view(2)?.kind).toBe("sprite");
    expect(layer.view(2)?.look.gfxId).toBe(80);
    expect(layer.creatureOf(1)).toBeNull();
  });
});
