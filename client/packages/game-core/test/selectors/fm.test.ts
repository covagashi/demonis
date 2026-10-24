/**
 * Sprint 26 T5: `selectFmView`. Mismo mundo y lang sintético que los tests de T4.
 */

import { describe, expect, it } from "vitest";
import { EMPTY_LANG } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import { selectFmView } from "../../src/selectors/fm";
import {
  armed,
  confirmed,
  fmOf,
  LANG,
  oako,
  opening,
  RUNE_CHA,
  RUNE_PA_CHA,
  ready,
  readyWorld,
  refused,
  run,
  uncertain,
} from "../fm/fmHelpers";
import { feed, worldState } from "../helpers";

const BEFORE = { guid: 569096, stats: "7b#b#0#0#0d0+11,7d#d#0#0#0d0+13" };
const AFTER = { guid: 569096, stats: "7b#c#0#0#0d0+12,7d#d#0#0#0d0+13" };

function view(state = armed()) {
  const v = selectFmView(state, LANG);
  if (v === null) throw new Error("sin vista");
  return v;
}

describe("selectFmView", () => {
  it("selectFmView: null without a workshop", () => {
    expect(selectFmView(worldState(), LANG)).toBeNull();
  });

  it("selectFmView: opening has job, no object and no actions", () => {
    const v = view(opening());
    expect(v.jobName).toBe("Zapateromago");
    expect(v.jobLevel).toBe(10);
    expect(v.phase).toBe("opening");
    expect(v.object).toBeNull();
    expect(v.rows).toEqual([]);
    expect(v.canAttempt).toBe(false);
    expect(v.canSeries).toBe(false);
    expect(v.canNative).toBe(true);
    expect(v.kamas).toBe(0);
  });

  it("selectFmView: rows carry effect text", () => {
    const v = view();
    expect(v.object).toMatchObject({
      guid: 569096,
      templateId: 8124,
      name: "Cinturón del Paisano",
      iconRef: 8124,
      level: 20,
      puit: 0,
    });
    expect(
      v.rows.map((r) => [r.effectId, r.text, r.min, r.max, r.modif]),
    ).toEqual([
      [123, "12 Suerte", 11, 15, null],
      [125, "13 Vitalidad", 11, 15, null],
    ]);
    // Las celdas de runa salen de la tabla estática y las existencias del servidor.
    const suerte = v.rows[0];
    expect(suerte?.runes[0]).toMatchObject({
      template: 1525,
      inventory: 1,
      bank: 2,
    });
    expect(suerte?.runes[1]).toMatchObject({ template: 1550, inventory: 2 });
    expect(suerte?.runes[2]?.available).toBe(false);
    // La fila del efecto de la runa elegida (Pa Cha, Suerte) queda marcada.
    expect(v.rows.map((r) => r.selected)).toEqual([true, false]);
    expect(v.selectedEffectId).toBe(123);
  });

  it("selectFmView: rows fall back to ISTA when the reference is empty", () => {
    const s = readyWorld();
    const fm = fmOf(s);
    const equipment = fm.equipment.map((e) => ({
      ...e,
      rarity: { ...e.rarity, reference: "" },
    }));
    const patched = {
      ...s,
      demonis: { ...s.demonis, fm: { ...fm, equipment } },
    };
    const v = view(armed(patched));
    expect(v.rows.map((r) => [r.effectId, r.min, r.max])).toEqual([
      [123, 11, 15],
      [125, 11, 15],
    ]);
  });

  it("selectFmView: rune label from lang", () => {
    expect(view().runeLabel).toBe("Runa Pa Cha");
    // Sin lang cae al nombre de la tabla estática.
    const s = armed();
    expect(selectFmView(s, EMPTY_LANG)?.runeLabel).toBe("Rune Pa Cha");
    expect(view(readyWorld()).runeLabel).toBeNull();
  });

  it("selectFmView: runes sorted by name with totals and selection", () => {
    const v = view();
    expect(
      v.runesGrid.map((r) => [
        r.name,
        r.inventory,
        r.bank,
        r.total,
        r.selected,
      ]),
    ).toEqual([
      ["Runa Cha", 1, 2, 3, false],
      ["Runa Fo", 20, 0, 20, false],
      ["Runa Pa Cha", 2, 0, 2, true],
    ]);
  });

  it("selectFmView: equipment grid keeps server order and skips unknown items", () => {
    const s = feed(reduce, readyWorld(), [
      ready({ equipment: [569101, 569096, 999999] }),
    ]);
    const v = view(s);
    expect(v.equipmentGrid.map((e) => [e.guid, e.name, e.selected])).toEqual([
      [569101, "Cinturón fijo", false],
      [569096, "Cinturón del Paisano", false],
    ]);
  });

  it("selectFmView: signature unavailable under level 100", () => {
    const sig = oako(569100, 7508, 1);
    const low = view(armed(feed(reduce, opening({ extra: [sig] }), [ready()])));
    expect(low.signature).toEqual({
      guid: 569100,
      selected: false,
      available: false,
      reason: "level",
    });
    const high = view(
      armed(feed(reduce, opening({ jobLevel: 100, extra: [sig] }), [ready()])),
    );
    expect(high.signature).toEqual({
      guid: 569100,
      selected: false,
      available: true,
    });
    const missing = view(
      armed(feed(reduce, opening({ jobLevel: 100 }), [ready()])),
    );
    expect(missing.signature).toEqual({
      guid: null,
      selected: false,
      available: false,
      reason: "missing",
    });
  });

  it("selectFmView: history lines for confirmed SC", () => {
    let s = armed();
    s = run(s, { type: "fmSelectRune", template: 1525 }).state;
    s = run(s, { type: "fmAttempt" }).state;
    s = feed(reduce, s, [
      confirmed({
        seq: 1,
        before: { ...BEFORE, puit: 4 },
        after: { ...AFTER, puit: 2 },
        rune: 1525,
        effect: 123,
        runes: [RUNE_CHA, RUNE_PA_CHA],
        equipment: [569096],
      }),
    ]);
    const v = view(s);
    expect(v.history).toEqual([
      {
        id: 0,
        outcome: "SC",
        runeTemplate: 1525,
        title: "SC · Runa Cha",
        lines: ["+1 Suerte (11 → 12)", "Pozo: 4 → 2 · Inventario"],
        tone: "sc",
      },
    ]);
  });

  it("selectFmView: history shows losses, bank source and refusals", () => {
    let s = armed();
    s = run(s, { type: "fmAttempt" }).state;
    s = feed(reduce, s, [
      confirmed({
        seq: 1,
        before: AFTER,
        after: { guid: 569096, stats: "7b#a#0#0#0d0+10,7d#d#0#0#0d0+13" },
        outcome: "EC",
        source: "bank",
        rune: 1550,
        effect: 123,
        runes: [RUNE_PA_CHA],
        equipment: [569096],
      }),
    ]);
    s = run(s, { type: "fmAttempt" }).state;
    s = feed(reduce, s, [refused(2, "Nivel de oficio insuficiente.")]);
    const v = view(s);
    expect(
      v.history.map((h) => [h.id, h.tone, h.title, h.runeTemplate]),
    ).toEqual([
      [0, "ec", "EC · Runa Pa Cha", 1550],
      [1, "refused", "Rechazado", null],
    ]);
    expect(v.history[0]?.lines).toEqual([
      "-2 Suerte (12 → 10)",
      "Pozo: 0 → 0 · Banco",
    ]);
    // El aviso del servidor se muestra tal cual.
    expect(v.history[1]?.lines).toEqual(["Nivel de oficio insuficiente."]);
  });

  it("selectFmView: uncertain entry is titled as unconfirmed, not refused", () => {
    let s = armed();
    s = run(s, { type: "fmAttempt" }).state;
    s = feed(reduce, s, [uncertain(1)]);
    const entry = view(s).history.at(-1);
    expect(entry?.title).toBe("Sin confirmar");
    expect(entry?.tone).toBe("refused");
    expect(entry?.lines).toEqual([fmOf(s).notice]);
  });

  it("selectFmView: history texts go through the given text function", () => {
    let s = armed();
    s = run(s, { type: "fmAttempt" }).state;
    s = feed(reduce, s, [refused(1, "x")]);
    const v = selectFmView(s, LANG, (key) => `<${key}>`);
    expect(v?.history[0]?.title).toBe("<fm.history.refused>");
  });

  it("selectFmView: canNative false while attempting", () => {
    const s = armed();
    expect(view(s).canNative).toBe(true);
    expect(view(s).canAttempt).toBe(true);
    expect(view(s).canSeries).toBe(true);
    const attempting = run(s, { type: "fmAttempt" }).state;
    const v = view(attempting);
    expect(v.phase).toBe("attempting");
    expect(v.canNative).toBe(false);
    expect(v.canAttempt).toBe(false);
    expect(v.canSeries).toBe(false);
  });

  it("selectFmView: series and native state", () => {
    const started = view(run(armed(), { type: "fmSeriesStart" }).state);
    expect(started.seriesActive).toBe(true);
    expect(started.canSeries).toBe(false);
    const native = view(run(armed(), { type: "fmToNative" }).state);
    expect(native.phase).toBe("native");
    expect(native.canNative).toBe(false);
    expect(native.canModern).toBe(true);
  });
});
