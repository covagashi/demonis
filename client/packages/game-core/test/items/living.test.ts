import { parseItemString } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { feedCandidates, livingItemInfo } from "../../src/items/living";
import type { LangData } from "../../src/lang/types";

/** Objeto real de `fixtures/golden/item/obvi.jsonl` (OC del amuleto vivo, línea 25). */
const OVI =
  "b58a7~27~1~0~64#1#7#0#1d7+0,3ca#0#0#2427,3cb#0#0#1,3cc#0#0#3,3cd#0#0#1,3ce#0#0#3,f186#64#0#0#0d0+0";

describe("livingItemInfo (H81)", () => {
  it("lee estado, apariencia y XP de los efectos 971 a 975", () => {
    const info = livingItemInfo(parseItemString(OVI));
    expect(info).toEqual({
      mood: 1,
      skin: 3,
      level: 1,
      maxLevel: 20,
      xp: 3,
      xpMin: 0,
      xpMax: 10,
    });
  });

  it("el nivel sube con la XP según LEVEL_STEP y respeta el 975", () => {
    const base = "b58a7~27~1~0~3ca#0#0#2427,3cb#0#0#2,3cc#0#0#1";
    const at = (xp: string, extra = "") =>
      livingItemInfo(parseItemString(`${base},3ce#0#0#${xp}${extra}`));
    expect(at("a")).toMatchObject({ level: 2, xpMin: 10, xpMax: 21, mood: 2 });
    expect(at("1f4")).toMatchObject({ level: 20, xpMax: null });
    expect(at("1f4", ",3cf#0#0#5")).toMatchObject({ level: 5, maxLevel: 5 });
  });

  it("devuelve null si no es un objeto vivo", () => {
    expect(
      livingItemInfo(parseItemString("1~27~1~0~64#1#7#0#1d7+0")),
    ).toBeNull();
  });
});

describe("feedCandidates (E11)", () => {
  const lang = {
    items: {
      I: {
        u: {
          "39": { n: "Amuleto", t: 1, l: 1 },
          "40": { n: "Otro amuleto", t: 1, l: 1 },
          "41": { n: "Anillo", t: 3, l: 1 },
        },
      },
    },
  } as unknown as LangData;
  const mk = (guid: number, tpl: number, fx: string, pos = -1) =>
    parseItemString(
      `${guid.toString(16)}~${tpl.toString(16)}~1~${pos < 0 ? "" : pos.toString(16)}~${fx}`,
    );
  // Tipo real (973) 1 = amuleto, aunque la plantilla del obvijevan sea otra.
  const living = mk(1, 0x27, "3ca#0#0#2427,3cd#0#0#1,3cc#0#0#1");

  it("solo ofrece objetos del mismo tipo, sueltos, no vivos y intercambiables", () => {
    const items = [
      living,
      mk(2, 0x28, "64#1#7#0#1d7+0"), // amuleto suelto: sí
      mk(3, 0x29, "64#1#7#0#1d7+0"), // anillo: no
      mk(4, 0x28, "64#1#7#0#1d7+0", 1), // equipado: no
      mk(5, 0x28, "3ca#0#0#2427,3cc#0#0#1"), // objeto vivo: no
      mk(6, 0x28, "64#1#7#0#1d7+0,3d7#0#0#9"), // ligado a la cuenta (983): no
    ];
    expect(feedCandidates(lang, items, living).map((i) => i.guid)).toEqual([2]);
  });
});
