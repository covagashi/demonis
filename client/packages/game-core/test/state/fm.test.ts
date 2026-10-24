/**
 * Sprint 26 T4: estado, reducer e intenciones del taller de forjamagia moderno. Los formatos son
 * los de `fixtures/golden/fm/` (T1) y `sprints/reports/sprint-26-t1.md`.
 */

import type { FixtureRecord } from "@dc/protocol";
import { parseRecord } from "@dc/protocol";
import { describe, expect, it } from "vitest";
import { handleIntent } from "../../src/intents/index";
import { reduce } from "../../src/reduce";
import {
  FM_HISTORY_MAX,
  FM_TIMEOUT_NOTICE,
  isFmExhaustedNotice,
} from "../../src/state/fm";
import {
  armed,
  BELT_STATS,
  confirmed,
  fmOf,
  LANG,
  oako,
  opening,
  RUNE_CHA,
  RUNE_FO,
  RUNE_PA_CHA,
  ready,
  readyWorld,
  refusal,
  refused,
  refusedNoSession,
  run,
  SESSION,
  uncertain,
} from "../fm/fmHelpers";
import { feed, worldState } from "../helpers";
import { runEnterScenario, toPlain } from "../scenarios/enterRecords";

const BEFORE = { guid: 569096, stats: "7b#b#0#0#0d0+11,7d#d#0#0#0d0+13" };
const AFTER = { guid: 569096, stats: "7b#c#0#0#0d0+12,7d#d#0#0#0d0+13" };

describe("fm state", () => {
  it("fm opens on ECK3 with maging skill", () => {
    const s = opening();
    const fm = fmOf(s);
    expect(fm.skillId).toBe(164);
    expect(fm.expectedType).toBe(10);
    expect(fm.phase).toBe("opening");
    expect(fm.session).toBeNull();
    expect(fm.history).toEqual([]);
    expect(fm.series).toEqual({ active: false, done: 0, stopReason: null });
    // El taller nativo también se crea (T7 decide su visibilidad por `phase`).
    expect(s.world.craft?.skillId).toBe(164);
  });

  it("fm ignores ECK3 with bakery skill", () => {
    const s = opening({ skill: 27 });
    expect(s.demonis.fm).toBeNull();
    expect(s.world.craft?.skillId).toBe(27);
  });

  it("fm ignores YFM of another owner", () => {
    const s = readyWorld();
    const after = feed(reduce, s, [ready({ owner: 99, seq: 5 })]);
    expect(after.demonis.fm).toBe(s.demonis.fm);
  });

  it("fm ignores YFM without a workshop", () => {
    const s = worldState();
    expect(feed(reduce, s, [ready()]).demonis.fm).toBeNull();
  });

  it("fm ready takes session and seq from the server, never assuming 0", () => {
    const s = feed(reduce, opening(), [ready({ seq: 9 })]);
    const fm = fmOf(s);
    expect(fm.phase).toBe("ready");
    expect(fm.session).toBe(SESSION);
    expect(fm.seq).toBe(9);
    expect(fm.runes).toHaveLength(3);
    expect(fm.equipment.map((e) => e.guid)).toEqual([569096, 569101]);
  });

  it("fmAttempt uses last seq plus one", () => {
    const s = armed(feed(reduce, opening(), [ready({ seq: 7 })]));
    const r = run(s, { type: "fmAttempt" }, 5000);
    expect(r.lines).toEqual([`YFM|C|${SESSION}|8|569096|1550|0`]);
    const fm = fmOf(r.state);
    expect(fm.phase).toBe("attempting");
    expect(fm.pending).toMatchObject({ seq: 8, sentAt: 5000, resent: false });
    // Un segundo intento con otro en vuelo se rechaza.
    expect(refusal(r.state, { type: "fmAttempt" })).toBe("busy");
  });

  it("fmAttempt refused locally when exhausted", () => {
    let s = readyWorld();
    s = run(s, { type: "fmSelectObject", guid: 569096 }).state;
    expect(refusal(s, { type: "fmAttempt" })).toBe("selection");
    s = run(s, { type: "fmSelectRune", template: 1519 }).state;
    // Ya no quedan runas Fo en ningún sitio.
    s = feed(reduce, s, [ready({ seq: 0, runes: [RUNE_CHA] })]);
    expect(refusal(s, { type: "fmAttempt" })).toBe("exhausted");
    expect(refusal(s, { type: "fmSeriesStart" })).toBe("exhausted");
  });

  it("confirmed moves selection to new object guid", () => {
    let s = readyWorld();
    s = run(s, { type: "fmSelectObject", guid: 569101 }).state;
    s = run(s, { type: "fmSelectRune", template: 1519 }).state;
    s = run(s, { type: "fmAttempt" }).state;
    s = feed(reduce, s, [
      confirmed({
        seq: 1,
        before: {
          guid: 569101,
          template: 252,
          quantity: 2,
          stats: "7d#2#0#0#0d0+2",
        },
        after: {
          guid: 569205,
          template: 252,
          stats: "76#1#0#0#0d0+1,7d#2#0#0#0d0+2",
        },
        rune: 1519,
        effect: 118,
        runes: [{ ...RUNE_FO, inventory: 19 }],
        equipment: [569096, 569101, 569205],
      }),
    ]);
    const fm = fmOf(s);
    expect(fm.selected.objectGuid).toBe(569205);
    expect(fm.phase).toBe("ready");
    expect(fm.pending).toBeNull();
    expect(fm.seq).toBe(1);
    expect(fm.history).toHaveLength(1);
    // El siguiente intento usa el guid nuevo.
    const next = run(s, { type: "fmAttempt" });
    expect(next.lines).toEqual([`YFM|C|${SESSION}|2|569205|1519|0`]);
  });

  it("confirmed keeps a selection changed while the attempt was in flight", () => {
    let s = armed();
    s = run(s, { type: "fmAttempt" }).state;
    s = run(s, { type: "fmSelectObject", guid: 569101 }).state;
    s = feed(reduce, s, [
      confirmed({
        seq: 1,
        before: BEFORE,
        after: AFTER,
        rune: 1550,
        effect: 123,
        runes: [RUNE_PA_CHA],
        equipment: [569096, 569101],
      }),
    ]);
    expect(fmOf(s).selected.objectGuid).toBe(569101);
  });

  it("confirmed ignores a repeated seq", () => {
    let s = armed();
    s = run(s, { type: "fmAttempt" }).state;
    const line = confirmed({
      seq: 1,
      before: BEFORE,
      after: AFTER,
      rune: 1550,
      effect: 123,
      runes: [RUNE_PA_CHA],
      equipment: [569096],
    });
    s = feed(reduce, s, [line]);
    const again = feed(reduce, s, [line]);
    expect(again.demonis.fm).toBe(s.demonis.fm);
    expect(fmOf(again).history).toHaveLength(1);
  });

  it("refused keeps reserved seq", () => {
    let s = armed();
    s = run(s, { type: "fmAttempt" }).state;
    s = feed(reduce, s, [refused(1, "Nivel de oficio insuficiente.")]);
    const fm = fmOf(s);
    expect(fm.seq).toBe(1);
    expect(fm.phase).toBe("ready");
    expect(fm.pending).toBeNull();
    expect(fm.history).toEqual([
      { at: 0, kind: "refused", notice: "Nivel de oficio insuficiente." },
    ]);
    // El rechazo reservó el 1: el siguiente es el 2.
    expect(run(s, { type: "fmAttempt" }).lines).toEqual([
      `YFM|C|${SESSION}|2|569096|1550|0`,
    ]);
  });

  it("refused without session locks until a new read", () => {
    let s = readyWorld();
    s = run(s, { type: "fmRead" }, 1000).state;
    s = feed(reduce, s, [refusedNoSession("Abre un taller de forjamagia.")]);
    const fm = fmOf(s);
    expect(fm.phase).toBe("refusedLocked");
    expect(fm.notice).toBe("Abre un taller de forjamagia.");
    expect(refusal(s, { type: "fmAttempt" })).toBe("busy");
    s = run(s, { type: "fmRead" }, 3000).state;
    s = feed(reduce, s, [ready({ seq: 4 })]);
    expect(fmOf(s).phase).toBe("ready");
    expect(fmOf(s).seq).toBe(4);
  });

  it("uncertain blocks attempts and native switch", () => {
    let s = armed();
    s = run(s, { type: "fmSeriesStart" }).state;
    expect(fmOf(s).series.active).toBe(true);
    s = feed(reduce, s, [uncertain(1)]);
    const fm = fmOf(s);
    expect(fm.phase).toBe("uncertain");
    expect(fm.pending).toBeNull();
    expect(fm.series).toMatchObject({ active: false, stopReason: "uncertain" });
    expect(refusal(s, { type: "fmAttempt" })).toBe("uncertain");
    expect(refusal(s, { type: "fmSeriesStart" })).toBe("uncertain");
    expect(refusal(s, { type: "fmToNative" })).toBe("locked");
    expect(refusal(s, { type: "fmRead" })).toBe("uncertain");
    // Un `ready` posterior no lo levanta: hay que cerrar y reabrir el taller.
    expect(feed(reduce, s, [ready({ seq: 2 })]).demonis.fm).toBe(s.demonis.fm);
  });

  it("selection change stops series", () => {
    let s = armed();
    s = run(s, { type: "fmSeriesStart" }).state;
    expect(fmOf(s).series.active).toBe(true);
    // Elegir lo mismo no cambia nada.
    const same = run(s, { type: "fmSelectRune", template: 1550 }).state;
    expect(fmOf(same).series.active).toBe(true);
    s = run(s, { type: "fmSelectRune", template: 1525 }).state;
    expect(fmOf(s).series).toMatchObject({
      active: false,
      stopReason: "selection",
    });
    // Elegir una fila de otro efecto suelta la runa que no le corresponde.
    let t = armed();
    t = run(t, { type: "fmSelectEffect", effectId: 125 }).state;
    expect(fmOf(t).selected).toMatchObject({
      effectId: 125,
      runeTemplate: null,
    });
  });

  it("series stops on exhausted after last rune", () => {
    let s = armed();
    s = run(s, { type: "fmSeriesStart" }).state;
    s = feed(reduce, s, [
      confirmed({
        seq: 1,
        before: BEFORE,
        after: AFTER,
        rune: 1550,
        effect: 123,
        runes: [{ ...RUNE_PA_CHA, inventory: 1 }],
        equipment: [569096],
      }),
    ]);
    expect(fmOf(s).series).toMatchObject({ active: true, done: 1 });
    s = run(s, { type: "fmAttempt" }).state;
    s = feed(reduce, s, [
      confirmed({
        seq: 2,
        before: AFTER,
        after: BEFORE,
        outcome: "EC",
        rune: 1550,
        effect: 123,
        runes: [RUNE_FO],
        equipment: [569096],
      }),
    ]);
    expect(fmOf(s).series).toMatchObject({
      active: false,
      done: 2,
      stopReason: "exhausted",
    });
  });

  it("refused exhausted notice stops series in both languages", () => {
    expect(
      isFmExhaustedNotice("Rune épuisée dans l’inventaire et la banque."),
    ).toBe(true);
    expect(
      isFmExhaustedNotice("Runa agotada en el inventario y el banco."),
    ).toBe(true);
    expect(isFmExhaustedNotice("Nivel de oficio insuficiente.")).toBe(false);
    for (const [notice, reason] of [
      ["Rune épuisée dans l’inventaire et la banque.", "exhausted"],
      ["Runa agotada en el inventario y el banco.", "exhausted"],
      ["Selecciona un objeto y una runa referenciada.", "refused"],
    ] as const) {
      let s = armed();
      s = run(s, { type: "fmSeriesStart" }).state;
      s = feed(reduce, s, [refused(1, notice)]);
      expect(fmOf(s).series).toMatchObject({
        active: false,
        stopReason: reason,
      });
    }
  });

  it("fmRead throttled under 300ms", () => {
    const s0 = opening();
    const a = run(s0, { type: "fmRead" }, 1000);
    expect(a.lines).toEqual(["YFM|S"]);
    expect(fmOf(a.state).readPending).toEqual({ sentAt: 1000, resent: false });
    expect(refusal(a.state, { type: "fmRead" }, 1299)).toBe("tooFast");
    expect(run(a.state, { type: "fmRead" }, 1300).lines).toEqual(["YFM|S"]);
    expect(refusal(worldState(), { type: "fmRead" })).toBe("noWorkshop");
  });

  it("fmToNative sends X and switches phase in the same exchange", () => {
    const s = readyWorld();
    const r = run(s, { type: "fmToNative" });
    expect(r.lines).toEqual([`YFM|X|${SESSION}`]);
    const fm = fmOf(r.state);
    expect(fm.phase).toBe("native");
    expect(fm.session).toBeNull();
    expect(r.state.exchange).toBe(s.exchange);
  });

  it("fmToModern refused while native craft has ingredients", () => {
    let s = run(readyWorld(), { type: "fmToNative" }).state;
    s = feed(reduce, s, ["EMKO+569096|1|100"]);
    expect(s.world.craft?.ingredients.size).toBe(1);
    expect(refusal(s, { type: "fmToModern" })).toBe("nativeBusy");
    s = feed(reduce, s, ["EMKO-569096"]);
    const r = run(s, { type: "fmToModern" }, 2000);
    expect(r.lines).toEqual(["YFM|S"]);
    expect(fmOf(r.state).phase).toBe("opening");
    // El nuevo `ready` trae token y `seq` propios.
    const back = feed(reduce, r.state, [ready({ session: "otro", seq: 0 })]);
    expect(fmOf(back)).toMatchObject({ phase: "ready", session: "otro" });
  });

  it("fmClose sends X before EV", () => {
    const r = run(readyWorld(), { type: "fmClose" });
    expect(r.lines).toEqual([`YFM|X|${SESSION}`, "EV"]);
    expect(fmOf(r.state).series.active).toBe(false);
    // Sin sesión (nunca llegó el `ready`) solo sale `EV`.
    expect(run(opening(), { type: "fmClose" }).lines).toEqual(["EV"]);
  });

  it("EV clears fm state", () => {
    const s = readyWorld();
    expect(s.demonis.fm).not.toBeNull();
    const after = feed(reduce, s, ["EV"]);
    expect(after.demonis.fm).toBeNull();
    // Otro intercambio también lo borra.
    expect(feed(reduce, s, ["ECK3|3;27"]).demonis.fm).toBeNull();
  });

  it("fmSelectSignature needs the job at level 100", () => {
    const sig = oako(569100, 7508, 1);
    const low = feed(reduce, opening({ extra: [sig] }), [ready()]);
    expect(refusal(low, { type: "fmSelectSignature", guid: 569100 })).toBe(
      "jobLevel",
    );
    const high = feed(reduce, opening({ jobLevel: 100, extra: [sig] }), [
      ready(),
    ]);
    const ok = run(high, { type: "fmSelectSignature", guid: 569100 }).state;
    expect(fmOf(ok).selected.signatureGuid).toBe(569100);
    // Una plantilla que no es la firma no vale.
    expect(refusal(high, { type: "fmSelectSignature", guid: 569096 })).toBe(
      "notFound",
    );
    const armedHigh = run(ok, { type: "fmSelectObject", guid: 569096 }).state;
    const withRune = run(armedHigh, {
      type: "fmSelectRune",
      template: 1550,
    }).state;
    expect(run(withRune, { type: "fmAttempt" }).lines).toEqual([
      `YFM|C|${SESSION}|1|569096|1550|569100`,
    ]);
  });

  it("history keeps the newest 200 entries and fmClearHistory empties it", () => {
    let s = armed();
    for (let i = 1; i <= FM_HISTORY_MAX + 5; i++) {
      s = run(s, { type: "fmAttempt" }).state;
      s = feed(reduce, s, [refused(i, `aviso ${i}`)]);
    }
    const fm = fmOf(s);
    expect(fm.history).toHaveLength(FM_HISTORY_MAX);
    expect(fm.historyTotal).toBe(FM_HISTORY_MAX + 5);
    expect(fm.history[0]).toMatchObject({ notice: "aviso 6" });
    const cleared = run(s, { type: "fmClearHistory" }).state;
    expect(fmOf(cleared).history).toEqual([]);
    expect(fmOf(cleared).historyTotal).toBe(FM_HISTORY_MAX + 5);
  });

  it("native packets of an attempt keep the native table but no craft result while modern", () => {
    let s = armed();
    s = run(s, { type: "fmAttempt" }).state;
    const natives = [
      `OAKO8af08~1fbc~1~~${BELT_STATS},f186#64#0#0#0d0+0~100;`,
      "EmKO+569096|1|8124|7b#c#0#0#0d0+12,7d#d#0#0#0d0+13,f186#64#0#0#0d0+0|100",
      "EcK;8124",
      "EMKO+569096|1|100",
    ];
    const modern = feed(reduce, s, natives);
    // El servidor deja el objeto en la mesa nativa (`JobAction.java:1807`): el cliente la sigue.
    expect([...(modern.world.craft?.ingredients ?? new Map())]).toEqual([
      [569096, 1],
    ]);
    expect(modern.world.craft?.result).toBeNull();
    // Con la mesa ocupada no se vuelve al moderno hasta retirarla.
    const answered = feed(reduce, modern, [
      confirmed({
        seq: 1,
        before: BEFORE,
        after: AFTER,
        rune: 1550,
        effect: 123,
        runes: [RUNE_PA_CHA],
      }),
    ]);
    expect(fmOf(answered).phase).toBe("ready");
    const native = run(answered, { type: "fmToNative" }).state;
    expect(refusal(native, { type: "fmToModern" }, 20_000)).toBe("nativeBusy");
    const emptied = feed(reduce, native, ["EMKO-569096"]);
    expect(emptied.world.craft?.ingredients.size).toBe(0);
    expect(run(emptied, { type: "fmToModern" }, 20_000).lines).toEqual([
      "YFM|S",
    ]);
  });

  it("native packets count in the native phase", () => {
    // En el taller nativo, los mismos paquetes sí cuentan.
    const nativeOnly = run(readyWorld(), { type: "fmToNative" }).state;
    const nat = feed(reduce, nativeOnly, ["EMKO+569096|1|100"]);
    expect(nat.world.craft?.ingredients.size).toBe(1);
  });

  it("fm intents are refused outside the world and the timeout notice is fixed", () => {
    const login = handleIntent(
      { ...opening(), phase: "login" },
      { type: "fmRead" },
      0,
      LANG,
    );
    expect(login.result).toEqual({ ok: false, reason: "phase" });
    expect(FM_TIMEOUT_NOTICE).toContain("no relances");
  });
});

const raw = import.meta.glob(
  "../../../../fixtures/scenarios/sprint26-fm.jsonl",
  {
    query: "?raw",
    import: "default",
    eager: true,
  },
);

describe("scenario sprint26-fm", () => {
  it("scenario sprint26-fm reduces to snapshot", async () => {
    const text = Object.values(raw)[0];
    expect(typeof text, "falta fixtures/scenarios/sprint26-fm.jsonl").toBe(
      "string",
    );
    const records: FixtureRecord[] = String(text)
      .split("\n")
      .filter((l) => l.trim() !== "")
      .map(parseRecord);
    const result = await runEnterScenario(records, {
      sessionId: "h1",
      characterId: 38,
    });
    expect(result.finished).toBe(true);
    const fm = result.state.demonis.fm;
    expect(fm).not.toBeNull();
    expect(fm?.phase).toBe("uncertain");
    expect(fm?.history.map((h) => h.kind)).toEqual([
      "attempt",
      "attempt",
      "attempt",
      "uncertain",
    ]);
    expect(toPlain(fm)).toMatchSnapshot();
  });
});
