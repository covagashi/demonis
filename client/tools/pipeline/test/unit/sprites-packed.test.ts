import zlib from "node:zlib";

import { describe, expect, it } from "vitest";

import { concatCx } from "../../src/sprites/compose-svg";
import { PARTS_EXAMPLE, PARTS_EXPANDED } from "../../src/sprites/examples";
import {
  encodeSpriteMetaFile,
  gzipDeterministic,
  packedTableErrors,
  packSpriteMeta,
  quantizeMatrix,
  unpackSpriteMeta,
} from "../../src/sprites/packed";
import { validateSpriteMeta } from "../../src/sprites/schema";
import type {
  PackedPartsSpriteMeta,
  PartsSpriteMeta,
  TrackPlacement,
} from "../../src/sprites/types";

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** La vista expandida con las matrices redondeadas como en el fichero. */
function quantized(meta: PartsSpriteMeta): PartsSpriteMeta {
  const q = clone(meta);
  const fix = (pl: TrackPlacement): void => {
    const r = pl as unknown as Record<string, unknown>;
    for (const k of ["m", "mf", "ml"]) {
      if (r[k]) r[k] = quantizeMatrix(r[k] as never);
    }
  };
  for (const tl of [...Object.values(q.anims), ...Object.values(q.subs)]) {
    for (const fr of tl.track) for (const pl of fr) fix(pl);
  }
  return q;
}

describe("sprites packed format", () => {
  it("pack and unpack round trip to the quantized expanded view", () => {
    const file = packSpriteMeta(PARTS_EXPANDED) as PackedPartsSpriteMeta;
    expect(file.schema).toBe(2);
    expect(packedTableErrors(file)).toEqual([]);
    expect(unpackSpriteMeta(clone(file))).toEqual(quantized(PARTS_EXPANDED));
  });

  it("identical frames share a pose and identical placements share a place", () => {
    const file = PARTS_EXAMPLE;
    const staticR = file.anims.staticR;
    if (!staticR) throw new Error("falta staticR");
    // staticR repite la misma pose en sus 7 frames
    expect(new Set(staticR.track).size).toBe(1);
    const frames = [
      ...Object.values(PARTS_EXPANDED.anims),
      ...Object.values(PARTS_EXPANDED.subs),
    ].reduce((n, tl) => n + tl.track.length, 0);
    expect(file.poses.length).toBeLessThan(frames);
    const keys = file.places.map((p) => JSON.stringify(p));
    expect(new Set(keys).size).toBe(keys.length);
    expect(file.mats.length % 6).toBe(0);
  });

  it("matrices keep 4 decimals in a-d and 2 in tx-ty", () => {
    expect(
      quantizeMatrix([0.7199845, -0.0000049, 1.23456, 1, -2.656, 27.62981]),
    ).toEqual([0.72, 0, 1.2346, 1, -2.66, 27.63]);
  });

  it("validator rejects table indices out of range", () => {
    const bad = (mutate: (m: PackedPartsSpriteMeta) => void): boolean => {
      const m = clone(PARTS_EXAMPLE);
      mutate(m);
      return validateSpriteMeta(m).ok;
    };
    expect(bad(() => {})).toBe(true);
    expect(
      bad((m) => {
        (m.anims.staticR as { track: number[] }).track[0] = m.poses.length;
      }),
    ).toBe(false);
    expect(
      bad((m) => {
        (m.places[0] as { m: number }).m = m.mats.length;
      }),
    ).toBe(false);
    expect(
      bad((m) => {
        m.mats.push(1);
      }),
    ).toBe(false);
  });

  it("gzip output is deterministic and round trips", () => {
    const a = encodeSpriteMetaFile(PARTS_EXAMPLE);
    const b = encodeSpriteMetaFile(clone(PARTS_EXAMPLE));
    expect(a.gz.equals(b.gz)).toBe(true);
    // sin fecha y con sistema "desconocido" en la cabecera
    expect(a.gz.readUInt32LE(4)).toBe(0);
    expect(a.gz[9]).toBe(255);
    const back = JSON.parse(zlib.gunzipSync(a.gz).toString("utf8"));
    expect(back).toEqual(clone(PARTS_EXAMPLE));
    expect(a.jsonBytes).toBe(zlib.gunzipSync(a.gz).length);
    expect(gzipDeterministic("x").length).toBeGreaterThan(10);
  });

  it("color transforms concatenate inner first, then outer", () => {
    const inner = { mul: [1, 1, 1, 0.5], add: [0, 0, 0, 0] } as const;
    const outer = { mul: [0.5, 0.5, 0.5, 1], add: [100, 50, 0, 0] } as const;
    expect(
      concatCx(
        { mul: [...outer.mul], add: [...outer.add] },
        { mul: [...inner.mul], add: [...inner.add] },
      ),
    ).toEqual({ mul: [0.5, 0.5, 0.5, 0.5], add: [100, 50, 0, 0] });
    expect(concatCx(undefined, undefined)).toBeUndefined();
  });
});
