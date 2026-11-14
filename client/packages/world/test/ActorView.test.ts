/**
 * Escena de actores sin WebGL (sprint 13, T6): `ActorView`, `ActorLayer` y `PartsClip` sobre el
 * árbol de contenedores de Pixi, con sprites sintéticos (`actorFixtures.ts`).
 */

import type { WorldActorModel } from "@dc/game-core";
import { Container, type Sprite } from "pixi.js";
import { describe, expect, it } from "vitest";

import { ActorLayer } from "../src/actors/ActorLayer";
import {
  ActorView,
  type ActorViewContext,
  PLACEHOLDER_ALPHA,
  PLACEHOLDER_TINT,
} from "../src/actors/ActorView";
import { spriteZIndex } from "../src/layers";
import { CxSprite } from "../src/sprite/cxBatcher";
import { PartsClip, pieceColor } from "../src/sprite/PartsClip";
import { fakeSprites, look } from "./actorFixtures";
import { loadWorldMap } from "./fixtures";

function context(
  sprites = fakeSprites(),
  animate = false,
): ActorViewContext & { warnings: string[] } {
  const warnings: string[] = [];
  return {
    sprites,
    animate,
    now: () => 0,
    warn: (_key, m) => warnings.push(m),
    warnings,
  };
}

async function view(
  overrides: Parameters<typeof look>[0] = {},
  dir = 1,
  ctx = context(),
): Promise<ActorView> {
  const v = new ActorView(
    { id: 7, look: look(overrides), dir, anim: "static" },
    ctx,
  );
  await v.ready;
  v.tick(0);
  return v;
}

/** Hijos del nodo raíz de la línea de tiempo de un clip (las colocaciones de la pose). */
function poseChildren(clip: PartsClip | undefined): Container[] {
  const node = clip?.root.children[0] as Container | undefined;
  return (node?.children ?? []) as Container[];
}

describe("ActorView (sprint 13, T6)", () => {
  it("ActorView: mirror on dirs 3 4 7 unless noFlip", async () => {
    for (const dir of [0, 1, 2, 3, 4, 5, 6, 7]) {
      const v = await view({}, dir);
      expect(v.root.scale.x).toBe([3, 4, 7].includes(dir) ? -1 : 1);
      // La escala del servidor va en `gfx`, nunca en el exterior.
      expect(v.gfx.scale.x).toBe(1);
      v.destroy();
      const nf = await view({ noFlip: true }, dir);
      expect(nf.root.scale.x).toBe(1);
      nf.destroy();
    }
    const scaled = await view({ scaleX: 90, scaleY: 110 }, 3);
    expect([
      scaled.root.scale.x,
      scaled.gfx.scale.x,
      scaled.gfx.scale.y,
    ]).toEqual([-1, 0.9, 1.1]);
    // Símbolo por dirección: 3 dibuja `staticR` (espejado), 5 `staticL`.
    expect(scaled.clips[0]?.anim).toBe("staticR");
    scaled.setDir(5);
    expect(scaled.clips[0]?.anim).toBe("staticL");
    expect(scaled.root.scale.x).toBe(1);
  });

  it("ActorView: zone part uses mask and tint", async () => {
    const v = await view({ colors: [0x12ab34, null, null] });
    const zone = poseChildren(v.clips[0])[1] as Sprite;
    expect(zone).toBeInstanceOf(CxSprite);
    expect(zone.texture.label).toBe("p2m");
    expect(zone.tint).toBe(0x12ab34);
    // La pieza sin zona conserva su textura y no se tiñe.
    const plain = poseChildren(v.clips[0])[0] as Sprite;
    expect([plain.texture.label, plain.tint]).toEqual(["p1", 0xffffff]);
  });

  it("ActorView: null color keeps original texture", async () => {
    const v = await view({ colors: [null, 0x00ff00, null] });
    const zone = poseChildren(v.clips[0])[1] as Sprite;
    expect(zone.texture.label).toBe("p2");
    expect(zone.tint).toBe(0xffffff);
    // Suma de alfa plegada en el multiplicador y suma RGB aparte (preguntas 13-7 y 18-8).
    const c = pieceColor(0x808080, {
      mul: [0.5, 1, 1, 0.5],
      add: [10, 0, 0, 51],
    });
    expect(c.alpha).toBeCloseTo(0.7);
    expect(c.tint).toBe(0x408080);
    expect(c.add).toEqual([10, 0, 0, 51]);
  });

  it("ActorView: hat hides head frame", async () => {
    const headX = (v: ActorView): number => {
      // La sub es un contenedor con sus piezas dentro.
      const sub = poseChildren(v.clips[0])[4];
      return (sub?.children[0] as Container | undefined)?.x ?? Number.NaN;
    };
    const bare = await view();
    // Sin sombrero, la sub `cabeza` se queda en el frame 0 (pieza en x = 0).
    expect(headX(bare)).toBe(0);
    const hat = { templateId: 699, symbol: "16_1", frame: null };
    const withHat = await view({ accessories: [null, hat, null, null, null] });
    // Con sombrero, frame 1 (pieza en x = 5) y el accesorio dentro del hueco.
    expect(headX(withHat)).toBe(5);
    const slot = poseChildren(withHat.clips[0])[2];
    expect(slot?.label).toBe("hole:h5");
    expect((slot?.children[0] as Sprite | undefined)?.texture.label).toBe(
      "16_1:R",
    );
    expect([slot?.x, slot?.y]).toEqual([5, -10]);
  });

  it("ActorView: pet slot fixed on mirrored dirs", async () => {
    const pet = { templateId: 1711, symbol: "18_1", frame: null };
    const accessories = [null, null, null, pet, null];
    const right = await view({ accessories }, 1);
    expect(poseChildren(right.clips[0])[3]?.x).toBe(-3);
    // Dirección 3: el exterior se espeja y el hueco usa `mf` (tx cambiada de signo).
    const mirrored = await view({ accessories }, 3);
    expect(mirrored.root.scale.x).toBe(-1);
    expect(poseChildren(mirrored.clips[0])[3]?.x).toBe(3);
  });

  it("ActorView: mount back rider front order", async () => {
    const sprites = fakeSprites();
    const ctx = context(sprites);
    const v = await view(
      {
        mount: {
          modelId: 12,
          gfxId: 7002,
          colors: [0xff8c00, 0x1a0000, 0x1b1204],
          riderGfxId: 80,
        },
      },
      1,
      ctx,
    );
    expect(v.gfx.children.map((c) => c.label)).toEqual([
      "sprite:7002_Back",
      "rider",
      "sprite:7002_Front",
    ]);
    // El jinete en el anclaje `c9` de `_Front`.
    expect([v.riderHolder?.x, v.riderHolder?.y]).toEqual([4, -20]);
    // La pieza `zoneSource: "mount"` toma el color de la montura.
    const back = poseChildren(v.clips[0])[0] as Sprite;
    expect([back.texture.label, back.tint]).toEqual(["p1m", 0xff8c00]);
    // Se cargan `_Back`/`_Front` de la montura y el jinete (`riders/80/`).
    const mountLoad = sprites.loads.find((l) => l.gfxId === 7002);
    expect(mountLoad?.anims).toContain("staticR_Back");
    expect(mountLoad?.anims).toContain("staticR_Front");
    expect(
      sprites.loads.some((l) => l.kind === "rider" && l.gfxId === 80),
    ).toBe(true);
  });

  it("ActorView: releases its owner on destroy", async () => {
    const sprites = fakeSprites();
    const v = await view({}, 1, context(sprites));
    expect(sprites.loads.some((l) => l.gfxId === 80)).toBe(true);
    v.destroy();
    expect(sprites.released).toEqual([v.owner]);
    expect(v.root.destroyed).toBe(true);
    // Con `releaseAfter`, se suelta cuando la vista que la sustituye ya retiene lo suyo.
    let open: () => void = () => {};
    const gate = new Promise<void>((r) => {
      open = r;
    });
    const w = await view({}, 1, context(sprites));
    w.destroy(gate);
    expect(sprites.released).toHaveLength(1);
    open();
    await gate;
    await Promise.resolve();
    expect(sprites.released).toEqual([v.owner, w.owner]);
  });
});

describe("PartsClip (sprint 13, T6)", () => {
  it("PartsClip: sub keeps playhead across parent frames", async () => {
    const sprites = fakeSprites();
    const meta = await sprites.load("sprite", 80);
    if (meta === null) throw new Error("sin meta");
    const clip = new PartsClip({
      meta,
      texture: (n) => sprites.texture("sprite", 80, n),
    });
    const subX = (): number => {
      const sub = poseChildren(clip)[5];
      return (sub?.children[0] as Container | undefined)?.x ?? Number.NaN;
    };
    clip.play("walkR", 0);
    const subBefore = poseChildren(clip)[5];
    expect(subX()).toBe(0);
    // Frame 1 del padre: otra pose (orden distinto) con la misma instancia `(6, 8, 1)`.
    clip.tick(1000 / 60);
    expect(clip.frame).toBe(1);
    expect(poseChildren(clip)[0]?.label).not.toBe(subBefore?.label);
    expect(poseChildren(clip)[5]).toBe(subBefore);
    // La sub sigue su cabeza (frame 1, x = 5), no vuelve a empezar.
    expect(subX()).toBe(5);
    clip.tick(2000 / 60);
    expect(subX()).toBe(-3);
    // Sin objetos nuevos con la misma pose: los mismos hijos.
    const children = [...poseChildren(clip)];
    clip.tick(2000 / 60 + 1);
    expect(poseChildren(clip)).toEqual(children);
    clip.destroy();
  });

  it("PartsClip: a new pose with the same pieces keeps the children", async () => {
    // Sprint 56: quitar y poner hijos hace que Pixi rehaga las instrucciones de la escena entera.
    const sprites = fakeSprites();
    const meta = await sprites.load("sprite", 80);
    if (meta === null) throw new Error("sin meta");
    const clip = new PartsClip({
      meta,
      texture: (n) => sprites.texture("sprite", 80, n),
    });
    clip.play("walkR", 0);
    // La sub `8` cambia de pose en cada frame (x = 0, 5, -3) con la misma pieza.
    const sub = poseChildren(clip)[5] as Container;
    const piece = sub.children[0];
    let changes = 0;
    sub.on("childAdded", () => changes++);
    sub.on("childRemoved", () => changes++);
    clip.tick(1000 / 60);
    clip.tick(2000 / 60);
    expect(sub.children[0]).toBe(piece);
    expect(sub.children[0]?.x).toBe(-3);
    expect(changes).toBe(0);
    // Otra pose de la raíz con piezas distintas: los hijos sí cambian.
    const root = clip.root.children[0] as Container;
    const before = [...root.children];
    clip.play("staticR", 0);
    expect((clip.root.children[0] as Container).children).not.toEqual(before);
    clip.destroy();
  });
});

function actorModel(
  id: number,
  cell: number,
  addedSeq: number,
  extra: Partial<WorldActorModel> = {},
): WorldActorModel {
  return {
    id,
    cell,
    dir: 1,
    look: look(),
    followers: [],
    anim: null,
    movement: null,
    label: { lines: [`a${id}`], color: 0xffffff },
    addedSeq,
    ...extra,
  };
}

function layer(sprites = fakeSprites()) {
  const warnings: string[] = [];
  const object2 = new Container();
  const overlay = new Container();
  const l = new ActorLayer({
    map: loadWorldMap(10000),
    object2,
    overlay,
    sprites,
    animate: false,
    options: { showAllNames: false, viewAllMonstersInGroup: false },
    now: () => 0,
    warn: (m) => warnings.push(m),
    onAnimEvent: () => {},
    createLabel: () => new Container({ label: "label" }),
  });
  return { l, object2, overlay, warnings };
}

describe("ActorLayer (sprint 13, T6)", () => {
  it("ActorLayer: zIndex from depth slots", async () => {
    const { l } = layer();
    l.addAll([
      actorModel(3, 400, 3),
      actorModel(1, 400, 1),
      actorModel(2, 400, 2),
    ]);
    await l.ready();
    const z = (id: number) => l.view(id)?.root.zIndex;
    expect([z(1), z(2), z(3)]).toEqual([
      spriteZIndex(400, 0),
      spriteZIndex(400, 1),
      spriteZIndex(400, 2),
    ]);
    l.remove(2);
    l.add(actorModel(4, 400, 4));
    expect(z(4)).toBe(spriteZIndex(400, 1));
    // Cambio de celda: suelta el hueco y pide otro en la nueva.
    l.change(actorModel(4, 386, 4));
    expect(z(4)).toBe(spriteZIndex(386, 0));
    l.destroy();
  });

  it("ActorLayer: follower click targets parent", async () => {
    const { l } = layer();
    l.add(
      actorModel(9, 400, 1, {
        followers: [
          { look: look(), childIndex: 0, linkedTo: "actor", role: "follower" },
        ],
      }),
    );
    await l.ready();
    const follower = l.linkedViews(9)[0];
    expect(follower).toBeDefined();
    // Dirección 1, hueco 0: `aroundCell(400, 1, 0) = 414` (T4).
    const f = follower?.root;
    expect(f?.zIndex).toBe(spriteZIndex(414, 0));
    expect(l.actorAt((f?.x ?? 0) + 1, (f?.y ?? 0) - 5)).toBe(9);
    const parent = l.view(9)?.root;
    expect(l.actorAt((parent?.x ?? 0) - 1, (parent?.y ?? 0) - 20)).toBe(9);
    expect(l.actorAt(-500, -500)).toBeNull();
    // Los miembros extra de un grupo solo con `viewAllMonstersInGroup`.
    l.add(
      actorModel(-3, 300, 2, {
        followers: [
          {
            look: look(),
            childIndex: 0,
            linkedTo: "actor",
            role: "groupMember",
          },
        ],
      }),
    );
    expect(l.linkedViews(-3)).toHaveLength(0);
    l.setOptions({ showAllNames: false, viewAllMonstersInGroup: true });
    expect(l.linkedViews(-3)).toHaveLength(1);
    expect(l.linkedViews(-3)[0]?.dir).toBe(3); // groupMemberDir(1)
    l.destroy();
  });

  it("ActorLayer: missing gfx draws placeholder", async () => {
    const { l, warnings } = layer();
    l.add(actorModel(5, 250, 1, { look: look({ gfxId: 999 }) }));
    l.add(actorModel(6, 251, 2, { look: look({ gfxId: 999 }) }));
    await l.ready();
    const v = l.view(5);
    expect(v?.placeholder).toBe(true);
    expect(v?.gfx.tint).toBe(PLACEHOLDER_TINT);
    expect(v?.gfx.alpha).toBe(PLACEHOLDER_ALPHA);
    // Silueta del gfx 10 en su `static` de la dirección del actor.
    expect(v?.clips[0]?.anim).toBe("staticR");
    expect(warnings.filter((w) => w.includes("999"))).toHaveLength(1);
    l.destroy();
  });
});
