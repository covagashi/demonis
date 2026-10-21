import type { ActorWire } from "@dc/protocol";
import { describe, expect, it, vi } from "vitest";
import { createActorLang } from "../../src/actors/lang";
import { selectActorFollowers, selectActorLook } from "../../src/actors/look";
import type { Actor } from "../../src/actors/types";
import {
  acc,
  accs,
  collector,
  fighterMonster,
  gfxEntry,
  gfxField,
  group,
  merchant,
  monster,
  npc,
  parkMount,
  player,
  prism,
  TEST_LANG,
} from "./wires";

const lang = createActorLang(TEST_LANG);

function wrap(wire: ActorWire, over: Partial<Actor> = {}): Actor {
  return {
    id: wire.id,
    cell: wire.cell,
    dir: wire.dir,
    kind: wire.type,
    wire,
    addedSeq: 1,
    movement: null,
    anim: null,
    ...over,
  };
}

describe("look (sprint 13 T3)", () => {
  it("look: accessory symbol from items lang", () => {
    const warn = vi.fn();
    const pnj = wrap(
      npc({
        id: 1,
        accessories: accs([null, acc(703), acc(777), acc(1530), null]),
      }),
    );
    const look = selectActorLook(pnj, lang, warn);
    expect(look.accessories).toEqual([
      null,
      { templateId: 703, symbol: "16_9", frame: null },
      { templateId: 777, symbol: "17_10", frame: null },
      null,
      null,
    ]);
    expect(look.accessories).toHaveLength(5);
    // Obvijevan: el tipo y el frame del paquete mandan sobre el del lang.
    const obvi = wrap(
      player({
        id: 2,
        accessories: accs([acc(500, 17, 1), acc(500)]),
        colors: [0x112233, null, 0x445566],
        gfx: gfxField(80, {
          main: { gfxId: 80, scaleX: 120, scaleY: 110 },
          noFlip: true,
        }),
      }),
    );
    const o = selectActorLook(obvi, lang, warn);
    expect(o.accessories[0]).toEqual({
      templateId: 500,
      symbol: "17_17",
      frame: 1,
    });
    expect(o.accessories[1]).toEqual({
      templateId: 500,
      symbol: "5_17",
      frame: null,
    });
    expect(o).toMatchObject({
      gfxId: 80,
      scaleX: 120,
      scaleY: 110,
      colors: [0x112233, null, 0x445566],
      noFlip: true,
      mount: null,
    });
    // Accesorios ausentes: 5 huecos vacíos.
    const bare = selectActorLook(wrap(player({ id: 3 })), lang);
    expect(bare.accessories).toEqual([null, null, null, null, null]);
  });

  it("look: unknown accessory is null and warns once", () => {
    const warn = vi.fn();
    const pnj = wrap(
      npc({ id: 1, accessories: accs([null, acc(703), null, acc(1530)]) }),
    );
    const first = selectActorLook(pnj, lang, warn);
    selectActorLook(pnj, lang, warn);
    expect(first.accessories[3]).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain("1530");
    // Sin `warn` no lanza.
    expect(() =>
      selectActorLook(
        wrap(npc({ id: 9, accessories: accs([acc(1530)]) })),
        lang,
      ),
    ).not.toThrow();
  });

  it("look: mount from rides with chameleon fallback", () => {
    const warn = vi.fn();
    const mounted = wrap(
      player({ id: 1, mount: { modelId: 12, customColors: null } }),
    );
    expect(selectActorLook(mounted, lang, warn).mount).toEqual({
      modelId: 12,
      gfxId: 7002,
      colors: [0xff8c00, 0x1a0000, 0x1b1204],
      riderGfxId: 10,
    });
    // Camaleón: cada `null` se sustituye por el color del propio jugador.
    const chameleon = wrap(
      player({
        id: 2,
        gfx: gfxField(80),
        colors: [0xff8800, 0x123456, 0x3a2b1c],
        mount: { modelId: 12, customColors: [0xff0000, null, 0x00ff00] },
      }),
    );
    expect(selectActorLook(chameleon, lang, warn).mount).toEqual({
      modelId: 12,
      gfxId: 7002,
      colors: [0xff0000, 0x123456, 0x00ff00],
      riderGfxId: 80,
    });
    expect(warn).not.toHaveBeenCalled();
    // Un jugador sin colores propios deja `null` donde el camaleón no pone nada.
    const bare = wrap(
      player({
        id: 3,
        mount: { modelId: 1, customColors: [null, 0x010203, null] },
      }),
    );
    expect(selectActorLook(bare, lang).mount?.colors).toEqual([
      null,
      0x010203,
      null,
    ]);
    // Modelo desconocido: sin montura y un aviso.
    const unknown = wrap(
      player({ id: 4, mount: { modelId: 999, customColors: null } }),
    );
    expect(selectActorLook(unknown, lang, warn).mount).toBeNull();
    expect(selectActorLook(unknown, lang, warn).gfxId).toBe(10);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("look: park mount colors from rides", () => {
    const look = selectActorLook(
      wrap(parkMount({ id: 1, modelId: 1, gfx: gfxField(7002) })),
      lang,
    );
    expect(look.colors).toEqual([0xffebcd, null, 0xffebcd]);
    expect(look.gfxId).toBe(7002);
    expect(look.accessories).toEqual([null, null, null, null, null]);
    expect(look.mount).toBeNull();
    // Modelo desconocido: sin colores.
    expect(
      selectActorLook(wrap(parkMount({ id: 2, modelId: 77 })), lang).colors,
    ).toEqual([null, null, null]);
  });

  it("look: monster group leader and followers", () => {
    const g = wrap(group({ id: 1, noFlip: true }));
    const look = selectActorLook(g, lang);
    expect(look).toMatchObject({
      gfxId: 1500,
      scaleX: 80,
      scaleY: 80,
      colors: [0xffebcd, null, 0xffebcd],
      noFlip: true,
      mount: null,
    });
    expect(look.accessories).toEqual([
      null,
      { templateId: 0x1c3c, symbol: "16_145", frame: null },
      { templateId: 0x1c40, symbol: "17_111", frame: null },
      null,
      null,
    ]);
    const members = selectActorFollowers(g, lang);
    expect(members).toHaveLength(1);
    expect(members[0]).toMatchObject({
      role: "groupMember",
      childIndex: 0,
      linkedTo: "actor",
      look: { gfxId: 1501, scaleX: 100, scaleY: 100, noFlip: true },
    });
    // Monstruo suelto con accesorios `0,1C3C,1C40,0`: el hueco 4 queda vacío.
    const mob = selectActorLook(wrap(monster({ id: 2 })), lang);
    expect(mob.accessories).toEqual([
      null,
      { templateId: 0x1c3c, symbol: "16_145", frame: null },
      { templateId: 0x1c40, symbol: "17_111", frame: null },
      null,
      null,
    ]);
    // Más de 9 miembros: `childIndex` da la vuelta cada 8.
    const many = wrap(
      group({
        id: 3,
        members: Array.from({ length: 10 }, (_, i) => ({
          templateId: 171,
          gfx: gfxEntry(1500 + i),
          level: 1,
          colors: [null, null, null] as const,
          accessories: accs([]),
        })),
      }),
    );
    const f = selectActorFollowers(many, lang);
    expect(f).toHaveLength(9);
    expect(f.map((x) => x.childIndex)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 0]);
  });

  it("look: followers circle and line", () => {
    const circle = wrap(
      player({
        id: 1,
        gfx: gfxField(10, {
          shape: "circle",
          followers: [gfxEntry(100), { gfxId: 101, scaleX: 50, scaleY: 40 }],
        }),
      }),
    );
    const c = selectActorFollowers(circle, lang);
    expect(c).toEqual([
      {
        role: "follower",
        childIndex: 0,
        linkedTo: "actor",
        look: {
          gfxId: 100,
          scaleX: 100,
          scaleY: 100,
          colors: [null, null, null],
          accessories: [null, null, null, null, null],
          mount: null,
          noFlip: false,
        },
      },
      {
        role: "follower",
        childIndex: 1,
        linkedTo: "actor",
        look: {
          gfxId: 101,
          scaleX: 50,
          scaleY: 40,
          colors: [null, null, null],
          accessories: [null, null, null, null, null],
          mount: null,
          noFlip: false,
        },
      },
    ]);
    const line = wrap(
      npc({
        id: 2,
        gfx: gfxField(10, {
          shape: "line",
          followers: [gfxEntry(100), gfxEntry(101), gfxEntry(102)],
        }),
      }),
    );
    const l = selectActorFollowers(line, lang);
    expect(l.map((x) => [x.childIndex, x.linkedTo, x.role])).toEqual([
      [2, "previous", "follower"],
      [2, "previous", "follower"],
      [2, "previous", "follower"],
    ]);
    expect(selectActorFollowers(wrap(player({ id: 3 })), lang)).toEqual([]);
    expect(selectActorFollowers(circle, lang)).toBe(c);
  });

  it("look: kinds without colors or accessories", () => {
    for (const w of [
      collector({ id: 1 }),
      prism({ id: 2 }),
    ] satisfies ActorWire[]) {
      const look = selectActorLook(wrap(w), lang);
      expect(look.colors).toEqual([null, null, null]);
      expect(look.accessories).toEqual([null, null, null, null, null]);
    }
    expect(
      selectActorLook(wrap(merchant({ id: 3, colors: [1, 2, 3] })), lang)
        .colors,
    ).toEqual([1, 2, 3]);
    expect(
      selectActorLook(wrap(fighterMonster({ id: 4 })), lang).colors,
    ).toEqual([0xaabbcc, null, null]);
  });

  it("look: memoized by actor identity", () => {
    const a = wrap(player({ id: 1 }));
    const first = selectActorLook(a, lang);
    expect(selectActorLook(a, lang)).toBe(first);
    // Otro objeto Actor (aunque igual en contenido) o otro lang: otro look.
    expect(selectActorLook({ ...a }, lang)).not.toBe(first);
    expect(selectActorLook(a, createActorLang(TEST_LANG))).not.toBe(first);
    // El `dir` no cambia la apariencia, pero la identidad del Actor sí manda.
    const g = wrap(group({ id: 2 }));
    expect(selectActorFollowers(g, lang)).toBe(selectActorFollowers(g, lang));
  });
});
