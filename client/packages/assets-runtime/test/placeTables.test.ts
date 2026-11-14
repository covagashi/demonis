import { gzipSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import {
  packSpriteMeta,
  placeTableOf,
  poseTableOf,
  unpackSpriteMeta,
} from "../src/placeTables";
import { decodeSpriteMeta } from "../src/spriteMetaDecode";
import type { PartsSpriteMeta, Place, SpriteMeta } from "../src/spriteTypes";

const places: Place[] = [
  { d: "1", part: "3", m: 0 },
  { d: "3", part: "h114", m: 1, mf: 2, ml: 0, cx: 0 },
  { d: "5.1", sub: "7", i: 0, m: 2, clip: 6, blend: 3, name: "arme" },
  {
    d: "6",
    sub: "8",
    i: 1,
    m: 0,
    zone: { kind: "rect" } as never,
    zoneSource: "self" as never,
  },
  { d: "7", part: "3", m: 0.5 },
];
const poses = [[0, 1, 2], [], [3, 4]];

function partsMeta(): PartsSpriteMeta {
  return {
    gfxId: 1,
    kind: "sprite",
    mode: "parts",
    special: false,
    dirs: {},
    atlases: [],
    animKeys: new Map(),
    parts: {},
    subs: {},
    anims: {},
    mats: Float32Array.from([1, 0, 0, 1, 0, 0]),
    cxs: [],
    places: placeTableOf(places),
    poses: poseTableOf(poses),
  };
}

function parts(meta: SpriteMeta): PartsSpriteMeta {
  if (meta.mode !== "parts") throw new Error("se esperaba modo piezas");
  return meta;
}

describe("placeTables", () => {
  it("packs and unpacks places and poses without losing keys", () => {
    const { wire, transfer } = packSpriteMeta(partsMeta());
    expect(transfer).toHaveLength(5);
    const meta = parts(unpackSpriteMeta(structuredClone(wire, { transfer })));
    expect(meta.places.length).toBe(places.length);
    places.forEach((place, i) => {
      expect(meta.places.get(i)).toEqual(place);
    });
    // Lo que no estaba no aparece: `"sub" in place` distingue piezas de subs.
    expect("sub" in (meta.places.get(0) ?? {})).toBe(false);
    expect("mf" in (meta.places.get(0) ?? {})).toBe(false);
    expect(meta.places.get(1)).toBe(meta.places.get(1));
    expect(meta.places.get(places.length)).toBeUndefined();
    expect(meta.places.get(-1)).toBeUndefined();
    expect(meta.poses.length).toBe(poses.length);
    poses.forEach((pose, p) => {
      expect([...(meta.poses.get(p) ?? [])]).toEqual(pose);
    });
    expect(meta.poses.get(poses.length)).toBeUndefined();
    expect(meta.mats).toEqual(Float32Array.from([1, 0, 0, 1, 0, 0]));
  });

  it("decodes gzip and plain bodies and separates invalid from broken", async () => {
    const json = JSON.stringify({
      schema: 2,
      gfxId: 4,
      kind: "sprite",
      mode: "parts",
      dirs: {},
      atlases: [],
      anims: {},
      subs: {},
      parts: {},
      mats: [1, 0, 0, 1, 0, 0],
      cxs: [],
      places,
      poses,
    });
    for (const bytes of [
      new Uint8Array(gzipSync(json)),
      new TextEncoder().encode(json),
    ]) {
      const { reply, transfer } = await decodeSpriteMeta(bytes);
      if (!("wire" in reply)) throw new Error(JSON.stringify(reply));
      const meta = parts(
        unpackSpriteMeta(structuredClone(reply.wire, { transfer })),
      );
      expect(meta.gfxId).toBe(4);
      expect(meta.places.get(2)).toEqual(places[2]);
    }

    const invalid = await decodeSpriteMeta(
      new TextEncoder().encode('{"mode":"nada"}'),
    );
    expect(invalid.reply).toMatchObject({ invalid: expect.any(String) });
    const broken = await decodeSpriteMeta(new TextEncoder().encode("{"));
    expect(broken.reply).toMatchObject({ failed: expect.any(String) });
  });
});
