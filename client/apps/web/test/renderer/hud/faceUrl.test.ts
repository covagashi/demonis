import { describe, expect, it } from "vitest";

import { faceCandidates } from "../../../src/renderer/hud/faceUrl";

const BASE = "/assets/";

describe("faceCandidates (sprint 63, T3)", () => {
  it("usa la cara del gfx en una clase clásica", () => {
    expect(faceCandidates(BASE, { classId: 8, sex: 0, gfx: 80 })).toEqual([
      "/assets/artworks/faces/80.webp",
    ]);
  });

  it("una clase moderna usa su retrato, no una cara que no existe (gfx 31405)", () => {
    const urls = faceCandidates(BASE, { classId: 21, sex: 0, gfx: 31405 });
    expect(urls[0]).toBe(
      "/assets/demonis/images/personnage/portraits/portrait-roublard.webp",
    );
    expect(urls).not.toContain("/assets/artworks/faces/31405.webp");
  });

  it("un disfraz sin cara cae a la cara de la clase", () => {
    expect(faceCandidates(BASE, { classId: 3, sex: 1, gfx: 99999 })).toEqual([
      "/assets/artworks/faces/99999.webp",
      "/assets/artworks/faces/31.webp",
    ]);
  });
});
