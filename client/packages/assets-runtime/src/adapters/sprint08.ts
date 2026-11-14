/**
 * Única conversión entre el JSON que publica el sprint 08 y la vista de runtime de
 * `spriteTypes.ts` (sprint 13, T5). Si el pipeline cambia de formato, solo cambia este fichero.
 *
 * - `meta.json.gz` (schema 2): `mats` pasa a `Float32Array`; `parts`, `subs`, `places` y `poses`
 *   se conservan tal cual (sin expandir); se construye `animKeys`; las animaciones horneadas pasan
 *   a `BakedAnim` (`deadFrames = 0`, sin eventos `remove`).
 * - `accessories/<símbolo>/meta.json` (schema 1) a `AccessoryMeta`.
 * Lanzan `Error` si el `schema` no es el esperado o falta un campo obligatorio (la biblioteca lo
 * convierte en aviso y `null`).
 */

import { placeTableOf, poseTableOf } from "../placeTables";
import type {
  AccessoryMeta,
  BakedAnim,
  BakedSpriteMeta,
  PartsAnim,
  PartsSpriteMeta,
  PartsTimeline,
  Place,
  SideTex,
  SpriteKind,
  SpriteMeta,
  TimelineEvent,
} from "../spriteTypes";

const KINDS: ReadonlySet<string> = new Set<SpriteKind>([
  "sprite",
  "rider",
  "creature",
  "aura",
  "object",
]);

type Obj = Record<string, unknown>;

function obj(value: unknown, what: string): Obj {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${what}: se esperaba un objeto`);
  }
  return value as Obj;
}

function arr(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${what}: se esperaba un array`);
  return value;
}

function num(value: unknown, what: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${what}: se esperaba un número`);
  }
  return value;
}

function str(value: unknown, what: string): string {
  if (typeof value !== "string") {
    throw new Error(`${what}: se esperaba una cadena`);
  }
  return value;
}

/** `[x, y]` de números. */
function point(value: unknown, what: string): readonly [number, number] {
  const a = arr(value, what);
  if (a.length !== 2) throw new Error(`${what}: se esperaban 2 números`);
  return [num(a[0], what), num(a[1], what)];
}

function bounds(
  value: unknown,
  what: string,
): readonly [number, number, number, number] {
  const a = arr(value, what);
  if (a.length !== 4) throw new Error(`${what}: se esperaban 4 números`);
  return [num(a[0], what), num(a[1], what), num(a[2], what), num(a[3], what)];
}

function events(value: unknown, what: string): TimelineEvent[] {
  // Los eventos ya tienen la forma de `TimelineEvent`; un `remove` (propio de los hechizos) no
  // debe llegar a los sprites y, si llegara, se descarta.
  return (arr(value, what) as TimelineEvent[]).filter(
    (event) => (event as { type: string }).type !== "remove",
  );
}

function loops(value: unknown, what: string): Record<string, number> {
  return obj(value, what) as Record<string, number>;
}

function partsTimeline(value: unknown, what: string): PartsTimeline {
  const o = obj(value, what);
  const track = arr(o.track, `${what}.track`);
  if (track.length === 0) throw new Error(`${what}.track: vacío`);
  return {
    frames: num(o.frames, `${what}.frames`),
    deadFrames: num(o.deadFrames, `${what}.deadFrames`),
    loops: loops(o.loops, `${what}.loops`),
    events: events(o.events, `${what}.events`),
    boundsPx: bounds(o.boundsPx, `${what}.boundsPx`),
    track: track as number[],
  };
}

function nextAnim(value: unknown, what: string): string | null {
  if (value === null) return null;
  return str(value, what);
}

function bakedAnim(value: unknown, what: string): BakedAnim {
  const o = obj(value, what);
  const frames = arr(o.bakedFrames, `${what}.bakedFrames`);
  if (frames.length === 0) throw new Error(`${what}.bakedFrames: vacío`);
  const loopFrom = o.loopFrom;
  if (loopFrom !== null && typeof loopFrom !== "number") {
    throw new Error(`${what}.loopFrom: se esperaba un número o null`);
  }
  return {
    frames: num(o.frames, `${what}.frames`),
    deadFrames: 0,
    loops: loops(o.loops, `${what}.loops`),
    events: events(o.events, `${what}.events`),
    loopFrom,
    next: nextAnim(o.next, `${what}.next`),
    boundsPx: bounds(o.boundsPx, `${what}.boundsPx`),
    bakedFrames: frames.map((frame, i) => {
      const f = obj(frame, `${what}.bakedFrames[${i}]`);
      return {
        tex: str(f.tex, `${what}.bakedFrames[${i}].tex`),
        origin: point(f.origin, `${what}.bakedFrames[${i}].origin`),
      };
    }),
  };
}

/** Nombre en minúsculas -> clave real; si dos claves solo difieren en mayúsculas, gana la primera. */
function animKeysOf(anims: Obj): Map<string, string> {
  const keys = new Map<string, string>();
  for (const key of Object.keys(anims)) {
    const lower = key.toLowerCase();
    if (!keys.has(lower)) keys.set(lower, key);
  }
  return keys;
}

export function adaptSpriteMeta(json: unknown): SpriteMeta {
  const o = obj(json, "meta");
  if (o.schema !== 2) {
    throw new Error(`meta: schema ${String(o.schema)}, se esperaba 2`);
  }
  const kind = str(o.kind, "meta.kind");
  if (!KINDS.has(kind)) throw new Error(`meta.kind: "${kind}" desconocido`);
  const mode = o.mode;
  if (mode !== "parts" && mode !== "baked") {
    throw new Error(`meta.mode: "${String(mode)}" desconocido`);
  }
  const anims = obj(o.anims, "meta.anims");
  const base = {
    gfxId: num(o.gfxId, "meta.gfxId"),
    kind: kind as SpriteKind,
    special: o.special === true,
    dirs: obj(o.dirs, "meta.dirs") as Record<string, string>,
    atlases: arr(o.atlases, "meta.atlases").map((name, i) =>
      str(name, `meta.atlases[${i}]`),
    ),
    animKeys: animKeysOf(anims),
  };

  if (mode === "baked") {
    const out: Record<string, BakedAnim> = {};
    for (const [name, anim] of Object.entries(anims)) {
      out[name] = bakedAnim(anim, `meta.anims.${name}`);
    }
    const meta: BakedSpriteMeta = { ...base, mode: "baked", anims: out };
    return meta;
  }

  const mats = arr(o.mats, "meta.mats");
  if (mats.length % 6 !== 0) {
    throw new Error("meta.mats: la longitud no es múltiplo de 6");
  }
  const subs: Record<string, PartsTimeline> = {};
  for (const [name, sub] of Object.entries(obj(o.subs, "meta.subs"))) {
    subs[name] = partsTimeline(sub, `meta.subs.${name}`);
  }
  const partsAnims: Record<string, PartsAnim> = {};
  for (const [name, anim] of Object.entries(anims)) {
    const what = `meta.anims.${name}`;
    partsAnims[name] = {
      ...partsTimeline(anim, what),
      next: nextAnim(obj(anim, what).next, `${what}.next`),
    };
  }
  const meta: PartsSpriteMeta = {
    ...base,
    mode: "parts",
    parts: obj(o.parts, "meta.parts") as PartsSpriteMeta["parts"],
    subs,
    anims: partsAnims,
    mats: Float32Array.from(mats as number[]),
    cxs: arr(o.cxs, "meta.cxs") as PartsSpriteMeta["cxs"],
    places: placeTableOf(arr(o.places, "meta.places") as Place[]),
    poses: poseTableOf(arr(o.poses, "meta.poses") as number[][]),
  };
  return meta;
}

function sideTex(value: unknown, what: string): SideTex {
  const o = obj(value, what);
  return {
    tex: str(o.tex, `${what}.tex`),
    origin: point(o.origin, `${what}.origin`),
  };
}

export function adaptAccessoryMeta(json: unknown): AccessoryMeta {
  const o = obj(json, "accessory");
  if (o.schema !== 1) {
    throw new Error(`accessory: schema ${String(o.schema)}, se esperaba 1`);
  }
  const sides: Record<string, SideTex> = {};
  for (const [name, side] of Object.entries(obj(o.sides, "accessory.sides"))) {
    sides[name] = sideTex(side, `accessory.sides.${name}`);
  }
  return {
    symbol: str(o.symbol, "accessory.symbol"),
    type: num(o.type, "accessory.type"),
    gfx: num(o.gfx, "accessory.gfx"),
    atlases: arr(o.atlases, "accessory.atlases").map((name, i) =>
      str(name, `accessory.atlases[${i}]`),
    ),
    default: sideTex(o.default, "accessory.default"),
    sides,
  };
}
