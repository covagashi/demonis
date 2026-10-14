import { describe, expect, it } from "vitest";

import { createActorLang } from "../../src/actors/lang";
import { EMPTY_LANG } from "../../src/lang/types";
import { TEST_LANG } from "./wires";

describe("lang (sprint 13 T3)", () => {
  it("lang: text replaces %n in order", () => {
    const lang = createActorLang(TEST_LANG);
    expect(
      lang.text("MOUNT_PARK_OVERHEAD", ["Dragodinde", 5, "Sans Maitre"]),
    ).toBe("Monture de Sans Maitre\nDragodinde\nNiveau 5");
    expect(lang.text("LEVEL")).toBe("Niveau");
    expect(lang.text("NO_EXISTE", ["x"])).toBeNull();
    // Un parámetro que falta deja el marcador tal cual.
    expect(lang.text("MOUNT_PARK_OVERHEAD", ["a"])).toBe(
      "Monture de %3\na\nNiveau %2",
    );
  });

  it("lang: numbers given as text are converted", () => {
    const lang = createActorLang(TEST_LANG);
    expect(lang.itemLook(703)).toEqual({ type: 16, gfx: 9 });
    expect(lang.itemLook(1530)).toBeNull();
    expect(lang.npcName(192)).toBe("Hersa Griffe Sombre ");
    expect(lang.npcName(1)).toBeNull();
    expect(lang.monster(171)).toEqual({
      name: "Dragodinde Amande Sauvage",
      alignment: -1,
      levels: [25, 26],
    });
    expect(lang.monster(200)?.levels).toEqual([35]);
    expect(lang.monster(300)?.alignment).toBe(1);
    expect(lang.monster(999)).toBeNull();
    expect(lang.mountModel(1)).toEqual({
      gfxId: 7002,
      colors: [0xffebcd, null, 0xffebcd],
      name: "Dragodinde Amande Sauvage",
    });
    expect(lang.mountModel(12)?.colors).toEqual([0xff8c00, 0x1a0000, 0x1b1204]);
    expect(lang.mountModel(99)).toBeNull();
    expect(lang.collectorName(1, 1)).toBe("Ael Do'Anister");
    expect(lang.collectorName(1, 2)).toBeNull();
  });

  it("lang: empty lang answers null everywhere", () => {
    const lang = createActorLang(EMPTY_LANG);
    expect(lang.itemLook(703)).toBeNull();
    expect(lang.npcName(192)).toBeNull();
    expect(lang.monster(171)).toBeNull();
    expect(lang.mountModel(1)).toBeNull();
    expect(lang.collectorName(1, 1)).toBeNull();
    expect(lang.text("LEVEL")).toBeNull();
  });
});
