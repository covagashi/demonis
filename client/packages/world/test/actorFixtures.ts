/**
 * Sprites sintéticos y una `SpriteLibrary` falsa sin WebGL (sprint 13, T6) para los tests de
 * `PartsClip`, `ActorView` y `ActorLayer`. Las metas pasan por `adaptSpriteMeta` (el mismo
 * adaptador que en producción) y las texturas tienen forma real de Pixi sin imagen; cada textura
 * se llama como su nombre en el atlas.
 */

import {
  type AccessoryMeta,
  adaptSpriteMeta,
  type SpriteKind,
  type SpriteLibrary,
  type SpriteMeta,
} from "@dc/assets-runtime";
import type { ActorLook } from "@dc/game-core";
import { Rectangle, Texture, TextureSource } from "pixi.js";

const timeline = (track: number[], extra: Record<string, unknown> = {}) => ({
  frames: track.length,
  deadFrames: 0,
  loops: {},
  boundsPx: [-10, 10, -40, 0],
  events: [],
  track,
  ...extra,
});

/**
 * Cuerpo de prueba (gfx 80 y 10): pieza plana `1`, pieza de zona `2z1`, sombrero `h5` (hueco 1,
 * `hide: "cabeza"`), mascota `h6` (hueco 3, `fix`, `mf` con la `tx` cambiada de signo), sub
 * `cabeza` de 2 frames (la pieza en `x = 0` o `x = 5`) y sub `8` de 3 frames (pieza en `x = 0`,
 * `5` y `-3`). `walkR` cambia de pose en el frame 1 conservando la instancia de la sub `8`.
 */
export function bodyJson(gfxId: number): Record<string, unknown> {
  const anims: Record<string, unknown> = {
    walkR: { ...timeline([0, 6, 6]), next: null },
  };
  for (const s of ["S", "R", "F", "L", "B"]) {
    anims[`static${s}`] = { ...timeline([0]), next: null };
  }
  return {
    schema: 2,
    gfxId,
    kind: "sprite",
    sourceSha1: "0".repeat(40),
    authorFps: 12,
    playFps: 60,
    mode: "parts",
    special: false,
    atlases: [],
    dirs: { static: "SRFLB", walk: "R" },
    parts: {
      "1": { tex: "p1" },
      "2z1": { tex: "p2", mask: "p2m", zone: 1, zoneSource: "self" },
      h5: { accessorySlot: 1, side: "R", hide: "cabeza" },
      h6: { accessorySlot: 3, side: "R", fix: true },
    },
    subs: {
      "7": timeline([1, 2]),
      "8": timeline([3, 4, 5]),
    },
    anims,
    // biome-ignore format: una matriz por fila
    mats: [
      1, 0, 0, 1, 0, 0,
      1, 0, 0, 1, 5, -10,
      1, 0, 0, 1, -3, 2,
      1, 0, 0, 1, 3, 2,
    ],
    cxs: [],
    places: [
      { d: "1", m: 0, part: "1" },
      { d: "2", m: 0, part: "2z1" },
      { d: "3", m: 1, part: "h5" },
      { d: "4", m: 2, mf: 3, part: "h6" },
      { d: "5", m: 0, sub: "7", i: 1, name: "cabeza" },
      { d: "1", m: 0, part: "1" },
      { d: "1", m: 1, part: "1" },
      { d: "6", m: 0, sub: "8", i: 1 },
      { d: "1", m: 2, part: "1" },
    ],
    poses: [[0, 1, 2, 3, 4, 7], [5], [6], [5], [6], [8], [1, 0, 2, 3, 4, 7]],
  };
}

/** Montura (gfx 7002): `staticR_Back` con una pieza, `staticR_Front` con el anclaje `c9` en (4, -20). */
export function mountJson(): Record<string, unknown> {
  const anims: Record<string, unknown> = {};
  for (const s of ["R", "L"]) {
    anims[`static${s}_Back`] = { ...timeline([0]), next: null };
    anims[`static${s}_Front`] = { ...timeline([1]), next: null };
  }
  return {
    schema: 2,
    gfxId: 7002,
    kind: "sprite",
    sourceSha1: "0".repeat(40),
    authorFps: 12,
    playFps: 60,
    mode: "parts",
    special: false,
    atlases: [],
    dirs: { static_Back: "RL", static_Front: "RL" },
    parts: {
      "1z1m": { tex: "p1", mask: "p1m", zone: 1, zoneSource: "mount" },
      c9: { chevauchor: true },
      "2": { tex: "p2" },
    },
    subs: {},
    anims,
    mats: [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 4, -20],
    cxs: [],
    places: [
      { d: "1", m: 0, part: "1z1m" },
      { d: "1", m: 1, ml: 1, part: "c9" },
      { d: "2", m: 0, part: "2" },
    ],
    poses: [[0], [1, 2]],
  };
}

const source = new TextureSource({ width: 64, height: 64, resolution: 2 });

function fakeTexture(name: string): Texture {
  return new Texture({
    source,
    frame: new Rectangle(0, 0, 16, 8),
    orig: new Rectangle(0, 0, 16, 8),
    defaultAnchor: { x: 0.5, y: 1 },
    label: name,
  });
}

export interface FakeSprites extends SpriteLibrary {
  released: object[];
  loads: Array<{ kind: SpriteKind; gfxId: number; anims: readonly string[] }>;
}

/**
 * Objeto compuesto de prueba (T10, `tiles/composed/<id>/`): `_root` de `rootFrames` frames; en todos
 * está la sub `s` de 3 frames (pieza `p1` en `x = 0`, `5` y `-3`), la misma instancia en todas las
 * poses; desde el frame 1 de la raíz se añade la pieza `p2`.
 */
export function composedJson(
  gfxId: number,
  rootFrames = 1,
): Record<string, unknown> {
  const track = Array.from({ length: rootFrames }, (_, i) => (i === 0 ? 0 : 1));
  return {
    schema: 2,
    gfxId,
    kind: "object",
    sourceSha1: "0".repeat(40),
    authorFps: 60,
    playFps: 60,
    mode: "parts",
    special: false,
    atlases: [],
    dirs: {},
    parts: { "1": { tex: "p1" }, "2": { tex: "p2" } },
    subs: { s: timeline([2, 3, 4]) },
    anims: { _root: { ...timeline(track), next: null } },
    // biome-ignore format: una matriz por fila
    mats: [
      1, 0, 0, 1, 0, 0,
      1, 0, 0, 1, 5, 0,
      1, 0, 0, 1, -3, 0,
    ],
    cxs: [],
    places: [
      { d: "1", m: 0, sub: "s", i: 1 },
      { d: "2", m: 0, part: "2" },
      { d: "1", m: 0, part: "1" },
      { d: "1", m: 1, part: "1" },
      { d: "1", m: 2, part: "1" },
    ],
    poses: [[0], [0, 1], [2], [3], [4]],
  };
}

/**
 * Biblioteca falsa: `sprite` 80, 10 y 7002, `rider` 80 y los accesorios `16_1` y `18_1`, más las
 * metas de `extra` (clave `<kind>:<gfxId>`).
 */
export function fakeSprites(
  extra: Record<string, Record<string, unknown>> = {},
): FakeSprites {
  const metas = new Map<string, SpriteMeta>([
    ...Object.entries(extra).map(
      ([key, json]) => [key, adaptSpriteMeta(json)] as [string, SpriteMeta],
    ),
    ["sprite:80", adaptSpriteMeta(bodyJson(80))],
    ["sprite:10", adaptSpriteMeta(bodyJson(10))],
    ["rider:80", adaptSpriteMeta({ ...bodyJson(80), kind: "rider" })],
    ["sprite:7002", adaptSpriteMeta(mountJson())],
  ]);
  const accessories = new Map<string, AccessoryMeta>();
  for (const symbol of ["16_1", "18_1"]) {
    accessories.set(symbol, {
      symbol,
      type: Number(symbol.split("_")[0]),
      gfx: 1,
      atlases: [],
      default: { tex: `${symbol}:default`, origin: [0, 0] },
      sides: { R: { tex: `${symbol}:R`, origin: [0, 0] } },
    });
  }
  const textures = new Map<string, Texture>();
  const tex = (name: string): Texture => {
    let t = textures.get(name);
    if (t === undefined) {
      t = fakeTexture(name);
      textures.set(name, t);
    }
    return t;
  };
  const released: object[] = [];
  const loads: FakeSprites["loads"] = [];
  return {
    released,
    loads,
    load: async (kind, gfxId) => metas.get(`${kind}:${gfxId}`) ?? null,
    meta: (kind, gfxId) => metas.get(`${kind}:${gfxId}`) ?? null,
    loadAnims: async (kind, gfxId, anims) => {
      loads.push({ kind, gfxId, anims });
    },
    texture: (kind, gfxId, name) =>
      metas.has(`${kind}:${gfxId}`) ? tex(name) : undefined,
    accessory: async (symbol) => accessories.get(symbol) ?? null,
    accessoryTexture: (symbol, name) =>
      accessories.has(symbol) ? tex(name) : undefined,
    release: (owner) => {
      released.push(owner);
    },
    memory: () => ({ bytes: 0, pinnedBytes: 0, pages: 0, metas: metas.size }),
    setCacheBudget: () => {},
  };
}

export function look(overrides: Partial<ActorLook> = {}): ActorLook {
  return {
    gfxId: 80,
    scaleX: 100,
    scaleY: 100,
    colors: [0xff0000, null, 0x0000ff],
    accessories: [null, null, null, null, null],
    mount: null,
    noFlip: false,
    ...overrides,
  };
}
