import { deflateSync } from "node:zlib";

import { describe, expect, it } from "vitest";
import { artworkScale } from "../../src/shapes/artworks";
import {
  addMissingShowFrames,
  buttonsToSprites,
} from "../../src/shapes/swf-patch";
import { readButtonRecords } from "../../src/swf/button";
import { parseSwf } from "../../src/swf/parse";

/** Cabecera de tag en forma corta (longitud < 63) o larga. */
function tag(code: number, body: Buffer, long = false): Buffer {
  if (!long && body.length < 0x3f) {
    const h = Buffer.alloc(2);
    h.writeUInt16LE((code << 6) | body.length);
    return Buffer.concat([h, body]);
  }
  const h = Buffer.alloc(6);
  h.writeUInt16LE((code << 6) | 0x3f);
  h.writeUInt32LE(body.length, 2);
  return Buffer.concat([h, body]);
}

/** PlaceObject2 con carácter: flags 0x02, profundidad, id. */
const place = (depth: number, cid: number): Buffer => {
  const b = Buffer.alloc(5);
  b.writeUInt8(0x02, 0);
  b.writeUInt16LE(depth, 1);
  b.writeUInt16LE(cid, 3);
  return tag(26, b);
};

const END = tag(0, Buffer.alloc(0));
const SHOW = tag(1, Buffer.alloc(0));

/** DefineSprite `id` con `frameCount` en la cabecera y las etiquetas dadas (más End). */
const sprite = (id: number, frameCount: number, tags: Buffer[]): Buffer => {
  const h = Buffer.alloc(4);
  h.writeUInt16LE(id, 0);
  h.writeUInt16LE(frameCount, 2);
  return tag(39, Buffer.concat([h, ...tags, END]));
};

/** SWF 6 sin comprimir: RECT vacío (1 byte), 12 fps, 1 frame. */
function swf(tags: Buffer[], compress = false): Buffer {
  const body = Buffer.concat([
    Buffer.from([0x00]),
    Buffer.from([0x00, 0x0c, 0x01, 0x00]),
    ...tags,
    END,
  ]);
  const head = Buffer.alloc(8);
  head.write(compress ? "CWS" : "FWS", 0, "latin1");
  head.writeUInt8(6, 3);
  head.writeUInt32LE(8 + body.length, 4);
  return Buffer.concat([head, compress ? deflateSync(body) : body]);
}

describe("swf missing ShowFrame", () => {
  it("adds the missing ShowFrame of a sprite that has placements", () => {
    for (const compress of [false, true]) {
      const raw = swf(
        [
          sprite(2, 0, [place(1, 1), place(2, 1)]),
          sprite(3, 1, [place(1, 1), SHOW]),
          place(1, 2),
          place(2, 3),
          SHOW,
        ],
        compress,
      );
      expect(parseSwf(raw).characters.get(2)).toMatchObject({
        kind: "sprite",
        sprite: { frames: [] },
      });
      const fixed = addMissingShowFrames(raw);
      expect(fixed).not.toBeNull();
      const out = fixed as { swf: Buffer; sprites: number[] };
      expect(out.sprites).toEqual([2]);
      expect(out.swf.toString("latin1", 0, 3)).toBe("FWS");
      expect(out.swf.readUInt32LE(4)).toBe(out.swf.length);
      const sw = parseSwf(out.swf);
      const s2 = sw.characters.get(2);
      const s3 = sw.characters.get(3);
      if (s2?.kind !== "sprite" || s3?.kind !== "sprite") throw new Error();
      expect(s2.sprite.frames.length).toBe(1);
      expect(s2.sprite.frameCount).toBe(1);
      expect([...(s2.sprite.frames[0]?.keys() ?? [])]).toEqual([1, 2]);
      // el resto del fichero no cambia
      expect(s3.sprite.frames.length).toBe(1);
      expect(sw.root.frames.length).toBe(1);
      expect([...(sw.root.frames[0]?.keys() ?? [])]).toEqual([1, 2]);
    }
  });

  it("returns null when every sprite with placements already has a frame", () => {
    const raw = swf([
      sprite(2, 1, [place(1, 1), SHOW]),
      // sin colocaciones: Flash tampoco dibuja nada, no se toca
      sprite(3, 0, []),
      place(1, 2),
      SHOW,
    ]);
    expect(addMissingShowFrames(raw)).toBeNull();
  });
});

/** Bits MSB primero, rellenados a byte. */
function bits(spec: [number, number][]): Buffer {
  let str = "";
  for (const [v, n] of spec) {
    str += ((v < 0 ? (1 << n) + v : v) >>> 0).toString(2).padStart(n, "0");
  }
  while (str.length % 8) str += "0";
  const out = Buffer.alloc(str.length / 8);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(str.slice(i * 8, i * 8 + 8), 2);
  }
  return out;
}

/** DefineButton2: un registro *up* desplazado (200, -100) twips y uno solo *down*. */
function button2(id: number): Buffer {
  const head = Buffer.alloc(5);
  head.writeUInt16LE(id, 0);
  head.writeUInt8(0, 2);
  head.writeUInt16LE(0, 3);
  const rec = (flags: number, cid: number, depth: number, m: Buffer) => {
    const b = Buffer.alloc(5);
    b.writeUInt8(flags, 0);
    b.writeUInt16LE(cid, 1);
    b.writeUInt16LE(depth, 3);
    // CXFORMWITHALPHA vacío (HasAdd 0, HasMult 0, Nbits 0)
    return Buffer.concat([b, m, bits([[0, 6]])]);
  };
  const moved = bits([
    [0, 1],
    [0, 1],
    [10, 5],
    [200, 10],
    [-100, 10],
  ]);
  const ident = bits([[0, 7]]);
  return tag(
    34,
    Buffer.concat([
      head,
      rec(0x01, 1, 3, moved),
      rec(0x04, 5, 4, ident),
      Buffer.from([0]),
    ]),
  );
}

describe("swf buttons as sprites", () => {
  it("turns a button into a one frame sprite with its up state", () => {
    const raw = swf([
      button2(7),
      sprite(8, 1, [place(1, 7), SHOW]),
      place(1, 8),
      SHOW,
    ]);
    const before = readButtonRecords(parseSwf(raw), 7);
    expect(before.map((r) => [r.up, r.charId, r.depth])).toEqual([
      [true, 1, 3],
      [false, 5, 4],
    ]);
    const fixed = buttonsToSprites(raw);
    expect(fixed?.buttons).toEqual([7]);
    const sw = parseSwf(fixed?.swf as Buffer);
    const b = sw.characters.get(7);
    if (b?.kind !== "sprite") throw new Error(`no es sprite: ${b?.kind}`);
    expect(b.sprite.frames.length).toBe(1);
    const fr = b.sprite.frames[0];
    expect([...(fr?.keys() ?? [])]).toEqual([3]);
    expect(fr?.get(3)?.characterId).toBe(1);
    expect(fr?.get(3)?.matrix).toEqual(before[0]?.matrix);
    // el resto no cambia
    const s8 = sw.characters.get(8);
    if (s8?.kind !== "sprite") throw new Error();
    expect(s8.sprite.frames[0]?.get(1)?.characterId).toBe(7);
  });

  it("returns null without buttons", () => {
    expect(buttonsToSprites(swf([place(1, 2), SHOW]))).toBeNull();
  });
});

describe("artworks scale", () => {
  it("keeps scale 2 and caps huge artworks below 2048 px", () => {
    expect(artworkScale(381, 381)).toBe(2);
    expect(artworkScale(1023, 10)).toBe(2);
    const s = artworkScale(2349, 4572);
    expect(Math.ceil(4572 * s)).toBeLessThan(2048);
    expect(Math.ceil(4572 * s)).toBeGreaterThan(2040);
  });
});
