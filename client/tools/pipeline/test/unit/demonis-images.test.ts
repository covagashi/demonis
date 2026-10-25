import sharp from "sharp";
import { describe, expect, it } from "vitest";

import {
  DEMONIS_RESIZED,
  demonisImageWebp,
} from "../../src/shapes/demonis-images";

/** PNG RGBA de `w x h` de un solo color (sin ficheros). */
const png = (width: number, height: number): Promise<Buffer> =>
  sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 40, g: 120, b: 220, alpha: 1 },
    },
  })
    .png()
    .toBuffer();

describe("shapes-demonis images (sprint 29, T8)", () => {
  it("archimonstre.png goes to 96 px high keeping its ratio", async () => {
    expect(DEMONIS_RESIZED["archimonstre.png"]).toEqual({ height: 96 });
    // Mismas proporciones que el original de 1095x1437.
    const out = await demonisImageWebp(
      "archimonstre.png",
      await png(1095, 1437),
    );
    const meta = await sharp(out).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["webp", 73, 96]);
  });

  it("other images keep their size", async () => {
    const out = await demonisImageWebp(
      "ui/coffre_recompenses.png",
      await png(40, 30),
    );
    const meta = await sharp(out).metadata();
    expect([meta.width, meta.height]).toEqual([40, 30]);
  });
});
