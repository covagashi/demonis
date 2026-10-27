import { describe, expect, it } from "vitest";

import { nextAmbientNoise } from "../../src/audio/ambient";
import { selectAmbiance, selectMusic } from "../../src/audio/music";
import { resolveSound } from "../../src/audio/sounds";
import type { AudioIndex } from "../../src/audio/types";

const INDEX: AudioIndex = {
  version: 1,
  effects: {
    "466": { file: "fx/fx_466.mp3", volume: 70, loop: false },
    "627": { file: "fx/fx_627.mp3", volume: 150, loop: false },
  },
  effectNames: { HIT_DEFAUT: 466, CLICK: 627, GAME_EVENT: 766 },
  musics: { "115": { file: "music/loc_amakna.mp3", volume: 100, loop: true } },
  musicNames: { PLACE_AMAKNA: 115 },
  ambiances: {
    "1": {
      noises: [514, 513, 512],
      backgrounds: [515],
      minDelaySec: 15,
      maxDelaySec: 30,
    },
  },
  ambianceNames: { ENVIRONMENT_COUNTRYSIDE: 1 },
  missing: [766],
};

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe("resolveSound", () => {
  it("resolveSound: hit_defaut resolves via uppercase", () => {
    expect(resolveSound("hit_defaut", INDEX)).toEqual({
      id: 466,
      file: "fx/fx_466.mp3",
      volume: 70,
      loop: false,
    });
  });
  it("resolveSound: numeric id", () => {
    expect(resolveSound(627, INDEX)?.volume).toBe(150);
    expect(resolveSound("627", INDEX)?.id).toBe(627);
    expect(resolveSound(1, INDEX)).toBeNull();
  });
  it("resolveSound: GAME_EVENT is null", () => {
    // 766 apunta a `EVENT`, que está en `missing` y no tiene entrada en `effects`.
    expect(resolveSound("GAME_EVENT", INDEX)).toBeNull();
    expect(resolveSound(766, INDEX)).toBeNull();
    expect(resolveSound("nope", INDEX)).toBeNull();
    expect(resolveSound("__proto__", INDEX)).toBeNull();
  });
  it("resolveSound: id in missing is null", () => {
    const idx = { ...INDEX, missing: [466] };
    expect(resolveSound(466, idx)).toBeNull();
  });
});

describe("selectMusic and selectAmbiance", () => {
  it("selectMusic: zero keeps none", () => {
    expect(selectMusic({ musicId: 0, ambianceId: 0 }, INDEX)).toBeNull();
    expect(selectMusic({ musicId: 999, ambianceId: 0 }, INDEX)).toBeNull();
    expect(selectMusic({ musicId: 115, ambianceId: 0 }, INDEX)).toEqual({
      id: 115,
      file: "music/loc_amakna.mp3",
      volume: 100,
      loop: true,
    });
  });
  it("selectAmbiance: zero keeps none", () => {
    expect(selectAmbiance({ musicId: 0, ambianceId: 0 }, INDEX)).toBeNull();
    expect(selectAmbiance({ musicId: 0, ambianceId: 1 }, INDEX)?.id).toBe(1);
  });
});

describe("nextAmbientNoise", () => {
  const amb = INDEX.ambiances["1"] as AudioIndex["ambiances"][string];
  it("nextAmbientNoise: delay within min max", () => {
    const rng = seeded(7);
    for (let i = 0; i < 200; i++) {
      const r = nextAmbientNoise(amb, rng, 1000);
      expect(r).not.toBeNull();
      const dt = (r?.at ?? 0) - 1000;
      expect(dt).toBeGreaterThanOrEqual(15000);
      expect(dt).toBeLessThan(30000);
      expect(amb.noises).toContain(r?.effectId);
    }
    expect(nextAmbientNoise(amb, () => 0, 0)).toEqual({
      effectId: 514,
      at: 15000,
    });
    expect(nextAmbientNoise({ ...amb, noises: [] }, () => 0, 0)).toBeNull();
  });
  it("nextAmbientNoise: deterministic with seeded rng", () => {
    const a = nextAmbientNoise(amb, seeded(42), 5000);
    const b = nextAmbientNoise(amb, seeded(42), 5000);
    expect(a).toEqual(b);
  });
});
