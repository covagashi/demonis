/**
 * Ejemplos documentados del contrato (sprint 08 T1). Los valida
 * `test/unit/sprites-schema.test.ts` contra el esquema y contra los tipos.
 *
 * Basados en `10.swf` (Feca macho) y `1001.swf`: los eventos de `staticR` y
 * `anim0R` y la estructura de piezas son los reales (README §4-6); las
 * matrices y los bounds son ilustrativos. El hueco con `hide`, la sub `148`
 * (como `L_Tete` de `80.swf`), el anclaje `c51` y el sonido aleatorio están
 * para mostrar todos los campos, no salen de `10.swf`.
 *
 * `PARTS_EXPANDED` es la vista expandida; `PARTS_EXAMPLE` es lo que se publica (schema 2,
 * tablas compartidas, README §12).
 */
import { packSpriteMeta } from "./packed";
import type {
  AccessoryMeta,
  BakedSpriteMeta,
  Matrix6,
  PackedPartsSpriteMeta,
  PartsSpriteMeta,
  TrackPlacement,
} from "./types";

const I: Matrix6 = [1, 0, 0, 1, 0, 0];
const SHA_10 = "0f5c6d7e8a9b0c1d2e3f405162738495a6b7c8d9";
const SHA_1001 = "1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d";

/** Pose de reposo de `staticR` (mismas piezas en todos los frames). */
function staticPose(): TrackPlacement[] {
  return [
    { d: "1", part: "3", m: [1, 0, 0, 1, 0.35, -1.05] },
    { d: "3", part: "h69", m: [0.98, 0.17, -0.17, 0.98, -3.4, -38.2] },
    { d: "5.1", part: "79z2", m: [1, 0, 0, 1, 4.1, -2.6] },
    { d: "5.3", part: "80", m: [1, 0, 0, 1, 4.1, -2.6] },
    {
      d: "40",
      sub: "148",
      i: 0,
      m: [1, 0, 0, 1, 1.2, -52.3],
      name: "R_Tete",
    },
    { d: "85", part: "h103", m: [1, 0, 0, 1, 0.8, -58.9] },
    {
      d: "101",
      part: "h213",
      m: [1, 0, 0, 1, -12.5, -8.0],
      mf: [1, 0, 0, 1, 12.5, -8.0],
    },
  ];
}

export const PARTS_EXPANDED: PartsSpriteMeta = {
  schema: 2,
  gfxId: 10,
  kind: "sprite",
  sourceSha1: SHA_10,
  authorFps: 60,
  playFps: 60,
  mode: "parts",
  special: false,
  atlases: ["atlas-0.json"],
  parts: {
    "3": { tex: "p3" },
    "79z2": { tex: "p79", mask: "p79m", zone: 2, zoneSource: "self" },
    "80": { tex: "p80" },
    "143z2": { tex: "p143", mask: "p143m", zone: 2, zoneSource: "self" },
    "146z2": { tex: "p146", mask: "p146m", zone: 2, zoneSource: "self" },
    "681r21845": { tex: "p681r21845" },
    "681r43690": { tex: "p681r43690" },
    h69: { accessorySlot: 2, side: "R" },
    h103: { accessorySlot: 1, side: "R", hide: "R_Tete" },
    h213: { accessorySlot: 3, side: "R", fix: true },
    c51: { chevauchor: true },
  },
  subs: {
    "148": {
      frames: 2,
      deadFrames: 0,
      loops: {},
      boundsPx: [-9.5, 10.2, -14.0, 3.1],
      events: [],
      track: [
        [{ d: "2", part: "143z2", m: I }],
        [{ d: "2", part: "146z2", m: I }],
      ],
    },
  },
  anims: {
    staticR: {
      frames: 7,
      deadFrames: 14,
      loops: { static: 6 },
      next: null,
      boundsPx: [-15.2, 14.8, -60.1, 6.3],
      events: [
        {
          f: 0,
          type: "anim",
          name: "anim18end",
          cond: [{ k: "lastAnim", eq: "anim18" }],
        },
        {
          f: 0,
          type: "goto",
          frame: 6,
          label: "static",
          play: false,
          cond: [{ k: "lastAnim", eq: "anim18", not: true }],
        },
        { f: 6, type: "stop" },
      ],
      track: Array.from({ length: 7 }, staticPose),
    },
    anim0R: {
      frames: 49,
      deadFrames: 2,
      loops: {},
      next: "static",
      boundsPx: [-22.0, 31.5, -64.0, 7.0],
      events: [
        { f: 9, type: "sound", id: "attak_m" },
        { f: 15, type: "sound", id: "punch" },
        { f: 15, type: "end" },
        { f: 48, type: "anim", name: "static" },
      ],
      track: Array.from({ length: 49 }, (_, f): TrackPlacement[] => [
        { d: "1", part: "3", m: [1, 0, 0, 1, 0.35, -1.05] },
        {
          d: "7",
          part: f < 24 ? "681r21845" : "681r43690",
          m: [1, 0, 0, 1, 6 + f * 0.1, -30],
          cx: { mul: [1, 1, 1, 0.5], add: [0, 0, 0, 0] },
        },
        { d: "60", part: "c51", m: [1, 0, 0, 1, 0, -20], ml: I },
      ]),
    },
    emote3R: {
      frames: 3,
      deadFrames: 0,
      loops: {},
      next: null,
      boundsPx: [-15.2, 14.8, -60.1, 6.3],
      events: [
        {
          f: 0,
          type: "sound",
          id: "drink1",
          cond: [{ k: "random", draw: 0, n: 3, op: "==", v: 0, not: true }],
        },
        {
          f: 0,
          type: "sound",
          id: "drink_burp",
          cond: [{ k: "random", draw: 0, n: 3, op: "==", v: 0 }],
        },
        { f: 2, type: "goto", frame: 0, play: true, span: 2, draw: 0 },
      ],
      track: [
        [{ d: "1", part: "3", m: I, clip: 4 }],
        [{ d: "1", part: "3", m: I }],
        [{ d: "1", part: "3", m: I }],
      ],
    },
  },
  dirs: { static: "R", anim0: "R", emote3: "R" },
};

export const PARTS_EXAMPLE = packSpriteMeta(
  PARTS_EXPANDED,
) as PackedPartsSpriteMeta;

const BAKED_TEX = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 18, 17,
  16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0,
];

export const BAKED_EXAMPLE: BakedSpriteMeta = {
  schema: 2,
  gfxId: 1001,
  kind: "sprite",
  sourceSha1: SHA_1001,
  authorFps: 40,
  playFps: 60,
  mode: "baked",
  special: false,
  atlases: ["atlas-0.json"],
  parts: {},
  subs: {},
  anims: {
    walkR: {
      frames: 39,
      loopFrom: 0,
      loops: {},
      next: null,
      boundsPx: [-30.5, 28.0, -45.2, 8.1],
      events: [
        { f: 6, type: "sound", id: "step_little" },
        { f: 25, type: "sound", id: "step_little" },
      ],
      bakedFrames: BAKED_TEX.map((k) => ({
        tex: `f${k}`,
        origin: [30.5, 45.2],
      })),
    },
  },
  dirs: { walk: "R" },
  mats: [],
  cxs: [],
  places: [],
  poses: [],
};

export const ACCESSORY_EXAMPLE: AccessoryMeta = {
  schema: 1,
  symbol: "16_249",
  type: 16,
  gfx: 249,
  inChain: true,
  source: "a1.swf",
  sourceSha1: "9f8e7d6c5b4a39281706f5e4d3c2b1a098f7e6d5",
  atlases: ["atlas-0.json"],
  default: { tex: "R", origin: [12.4, 20.1] },
  sides: {
    R: { tex: "R", origin: [12.4, 20.1] },
    L: { tex: "L", origin: [11.9, 20.3] },
    F: { tex: "F", origin: [12.0, 19.8] },
    B: { tex: "B", origin: [12.1, 19.9] },
    S: { tex: "S", origin: [13.0, 20.0] },
  },
};
