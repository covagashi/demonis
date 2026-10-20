import { describe, expect, it } from "vitest";

import type { ActorLang } from "../src/actors/types";
import {
  characterLook,
  classGfx,
  classOfGfx,
  creationLook,
} from "../src/data/classLook";

const lang = {
  itemLook: (id: number) => (id === 8231 ? { type: 16, gfx: 1203 } : null),
} as unknown as ActorLang;

describe("classLook", () => {
  it("classGfx: classic is class * 10 + sex and modern comes from the registry", () => {
    expect(classGfx(8, 0)).toBe(80);
    expect(classGfx(7, 1)).toBe(71);
    expect(classGfx(21, 0)).toBe(31405);
    expect(classGfx(27, 1)).toBe(33633);
  });

  it("classOfGfx: inverse of classGfx and null for other sprites", () => {
    expect(classOfGfx(121)).toEqual({ classId: 12, sex: 1 });
    expect(classOfGfx(33499)).toEqual({ classId: 26, sex: 1 });
    expect(classOfGfx(1001)).toBeNull();
  });

  it("characterLook: resolves accessories with the items lang", () => {
    const look = characterLook(
      {
        id: 38,
        name: "Dcuno",
        level: 1,
        gfx: 80,
        colors: [0xff0000, null, 255],
        accessories: [0, 8231, 999, 0, 0],
        merchant: false,
        serverId: 2,
        dead: false,
      },
      lang,
    );
    expect(look.gfxId).toBe(80);
    expect(look.colors).toEqual([0xff0000, null, 255]);
    expect(look.accessories).toEqual([
      null,
      { templateId: 8231, symbol: "16_1203", frame: null },
      null,
      null,
      null,
    ]);
    expect(creationLook(21, 1, [null, null, null]).gfxId).toBe(31407);
  });
});
