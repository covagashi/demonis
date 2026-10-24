/**
 * Sprint 26 T4: conductor de la serie de intentos (`fm/series.ts`) con reloj falso y sesión real
 * sobre un transporte falso.
 */

import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../src/clock";
import { attachFmSeriesDriver, nextFmStep } from "../../src/fm/series";
import { createSession } from "../../src/session/createSession";
import { FM_TIMEOUT_NOTICE } from "../../src/state/fm";
import { LOGIN_OK, SELECT_AND_ENTER, TICKET_AND_LIST } from "../helpers";
import { createFakeTransport } from "../session/fakeTransport";
import {
  BELT_STATS,
  confirmed,
  fmOf,
  LANG,
  oako,
  RUNE_FO,
  RUNE_PA_CHA,
  ready,
  SESSION,
} from "./fmHelpers";

const BEFORE = { guid: 569096, stats: "7b#b#0#0#0d0+11,7d#d#0#0#0d0+13" };
const AFTER = { guid: 569096, stats: "7b#c#0#0#0d0+12,7d#d#0#0#0d0+13" };

function setup() {
  const fake = createFakeTransport();
  const clock = createFakeClock(1000);
  const session = createSession({
    id: "h1",
    transport: fake,
    lang: LANG,
    clock,
  });
  expect(
    session.do({
      type: "login",
      account: "dctest1",
      password: "s3cretPW",
      serverId: 2,
      characterId: 38,
    }),
  ).toEqual({ ok: true });
  const emit = (...lines: string[]) => {
    for (const line of lines) fake.emitLine("h1", line);
  };
  emit(...LOGIN_OK, ...TICKET_AND_LIST, ...SELECT_AND_ENTER);
  emit(
    "JS|62;164~1~0~0~100",
    "JX|62;10;1911;1911;2330;",
    oako(569096, 8124, 1, `${BELT_STATS},f186#64#0#0#0d0+0`),
    "ECK3|3;164",
    ready({ seq: 0, runes: [RUNE_PA_CHA, RUNE_FO], equipment: [569096] }),
  );
  expect(session.getState().demonis.fm?.phase).toBe("ready");
  expect(session.do({ type: "fmSelectObject", guid: 569096 })).toEqual({
    ok: true,
  });
  expect(session.do({ type: "fmSelectRune", template: 1550 })).toEqual({
    ok: true,
  });
  const attempts = () =>
    fake.linesOf("h1").filter((l) => l.startsWith("YFM|C|"));
  return { fake, clock, session, emit, attempts };
}

const confirmedLine = (seq: number, paChaLeft: number) =>
  confirmed({
    seq,
    before: BEFORE,
    after: AFTER,
    rune: 1550,
    effect: 123,
    runes:
      paChaLeft > 0
        ? [{ ...RUNE_PA_CHA, inventory: paChaLeft }, RUNE_FO]
        : [RUNE_FO],
    equipment: [569096],
  });

describe("nextFmStep", () => {
  const base = () => {
    const { session } = setup();
    return session.getState().demonis.fm;
  };

  it("nextFmStep: null without a workshop or without work", () => {
    expect(nextFmStep(null, 0)).toBeNull();
    expect(nextFmStep(base(), 0)).toBeNull();
  });

  it("nextFmStep: attempt only with an active series, ready and stock", () => {
    const fm = fmOf(setup().session.getState());
    expect(
      nextFmStep(
        { ...fm, series: { active: true, done: 0, stopReason: null } },
        0,
      ),
    ).toEqual({ kind: "attempt" });
    expect(
      nextFmStep(
        {
          ...fm,
          series: { active: true, done: 0, stopReason: null },
          runes: [RUNE_FO],
        },
        0,
      ),
    ).toBeNull();
  });

  it("nextFmStep: resend at 5s once, timeout at 15s", () => {
    const fm = fmOf(setup().session.getState());
    const pending = {
      seq: 1,
      sentAt: 100,
      resent: false,
      objectGuid: 569096,
      runeTemplate: 1550,
      signatureGuid: 0,
    };
    const waiting = { ...fm, phase: "attempting" as const, pending };
    expect(nextFmStep(waiting, 5099)).toBeNull();
    expect(nextFmStep(waiting, 5100)).toEqual({ kind: "resend" });
    const resent = { ...waiting, pending: { ...pending, resent: true } };
    expect(nextFmStep(resent, 10_000)).toBeNull();
    expect(nextFmStep(resent, 15_099)).toBeNull();
    expect(nextFmStep(resent, 15_100)).toEqual({ kind: "timeout" });
    expect(nextFmStep(waiting, 15_100)).toEqual({ kind: "timeout" });
  });

  it("nextFmStep: read resend after 1s once", () => {
    const fm = fmOf(setup().session.getState());
    const reading = { ...fm, readPending: { sentAt: 50, resent: false } };
    expect(nextFmStep(reading, 1049)).toBeNull();
    expect(nextFmStep(reading, 1050)).toEqual({ kind: "readResend" });
    expect(
      nextFmStep(
        { ...reading, readPending: { sentAt: 50, resent: true } },
        9999,
      ),
    ).toBeNull();
  });
});

describe("attachFmSeriesDriver", () => {
  it("series continues after each confirmed and stops on exhausted", () => {
    const { clock, session, emit, attempts } = setup();
    attachFmSeriesDriver(session, clock);
    session.do({ type: "fmSeriesStart" });
    expect(attempts()).toEqual([`YFM|C|${SESSION}|1|569096|1550|0`]);
    emit(confirmedLine(1, 1));
    expect(attempts()).toHaveLength(2);
    expect(attempts()[1]).toBe(`YFM|C|${SESSION}|2|569096|1550|0`);
    emit(confirmedLine(2, 0));
    expect(attempts()).toHaveLength(2);
    const fm = fmOf(session.getState());
    expect(fm.series).toMatchObject({
      active: false,
      done: 2,
      stopReason: "exhausted",
    });
    expect(fm.phase).toBe("ready");
  });

  it("series resends same seq once after 5s", () => {
    const { clock, session, attempts } = setup();
    attachFmSeriesDriver(session, clock);
    session.do({ type: "fmSeriesStart" });
    const first = attempts()[0];
    clock.advance(4999);
    expect(attempts()).toHaveLength(1);
    clock.advance(1);
    expect(attempts()).toEqual([first, first]);
    expect(fmOf(session.getState()).pending?.resent).toBe(true);
    // Solo una vez.
    clock.advance(9000);
    expect(attempts()).toHaveLength(2);
  });

  it("series times out after 15s as uncertain", () => {
    const { clock, session, attempts } = setup();
    attachFmSeriesDriver(session, clock);
    session.do({ type: "fmSeriesStart" });
    clock.advance(14_999);
    expect(fmOf(session.getState()).phase).toBe("attempting");
    clock.advance(1);
    const fm = fmOf(session.getState());
    expect(fm.phase).toBe("uncertain");
    expect(fm.notice).toBe(FM_TIMEOUT_NOTICE);
    expect(fm.pending).toBeNull();
    expect(fm.series).toMatchObject({ active: false, stopReason: "timeout" });
    expect(fm.history.at(-1)).toMatchObject({
      kind: "uncertain",
      notice: FM_TIMEOUT_NOTICE,
    });
    clock.advance(60_000);
    expect(attempts()).toHaveLength(2);
    expect(clock.pending()).toBe(0);
  });

  it("series stops with session when Heroes switches the active session", () => {
    const { clock, session, emit, attempts } = setup();
    const driver = attachFmSeriesDriver(session, clock);
    session.do({ type: "fmSeriesStart" });
    driver.setActive(false);
    expect(fmOf(session.getState()).series).toMatchObject({
      active: false,
      stopReason: "session",
    });
    // El intento en vuelo sigue: su respuesta se registra, pero no se lanza otro.
    emit(confirmedLine(1, 1));
    expect(attempts()).toHaveLength(1);
    expect(fmOf(session.getState()).history).toHaveLength(1);
  });

  it("series driver resends an unanswered read once after 1s", () => {
    const { fake, clock, session } = setup();
    attachFmSeriesDriver(session, clock);
    session.do({ type: "fmToNative" });
    clock.advance(1);
    session.do({ type: "fmToModern" });
    const reads = () => fake.linesOf("h1").filter((l) => l === "YFM|S");
    expect(reads()).toHaveLength(1);
    clock.advance(999);
    expect(reads()).toHaveLength(1);
    clock.advance(1);
    expect(reads()).toHaveLength(2);
    clock.advance(10_000);
    expect(reads()).toHaveLength(2);
  });

  it("series driver detach cancels the timer", () => {
    const { clock, session, attempts } = setup();
    const driver = attachFmSeriesDriver(session, clock);
    session.do({ type: "fmSeriesStart" });
    expect(clock.pending()).toBe(1);
    driver.detach();
    expect(clock.pending()).toBe(0);
    clock.advance(20_000);
    expect(attempts()).toHaveLength(1);
  });
});
