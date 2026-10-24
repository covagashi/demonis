/**
 * Intenciones del taller de forjamagia moderno (sprint 26 T4), con el patrón de `hdvSelect`: las
 * que tocan la selección actualizan el estado local y las que envían lo hacen con `send`.
 * Fuentes relativas a `02-game/src/`: `feature/maging/ModernFmRuntime.java:42-143` (reglas 1 a 10
 * del sprint) y la tabla de formatos, secuencias y rechazos de `sprints/reports/sprint-26-t1.md`.
 *
 * - `fmRead` -> `YFM|S` (`:50-53`); el servidor calla si llegan dos en menos de 250 ms.
 * - `fmAttempt` -> `YFM|C|<sesión>|<seq + 1>|<objeto>|<runa>|<firma o 0>` (`:56-60`); el `seq` se
 *   reserva aunque se rechace (`:57-59`).
 * - `fmToNative` -> `YFM|X|<sesión>` (`:55`, sin respuesta) y `phase: "native"` en el mismo
 *   intercambio. `fmToModern` -> `YFM|S`; el cliente es quien vacía antes la mesa nativa.
 * - `fmClose` -> `YFM|X|<sesión>` antes de `EV`: después de `EV` el servidor ya no borra la sesión
 *   (`:39,61`).
 */

import { out } from "@dc/protocol";

import { historyEntryFromUncertain } from "../fm/history";
import { FM_RUNES, FM_SIGNATURE_TEMPLATE } from "../fm/runeTable";
import { EMPTY_LANG, type LangData } from "../lang/types";
import {
  FM_READ_MIN_MS,
  FM_TIMEOUT_NOTICE,
  type FmPending,
  type FmState,
  fmJobLevel,
  fmRuneTotal,
  pushFmHistory,
  stopFmSeries,
  withFm,
} from "../state/fm";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  FmAttemptIntent,
  FmClearHistoryIntent,
  FmCloseIntent,
  FmReadIntent,
  FmReadResendIntent,
  FmResendIntent,
  FmSelectEffectIntent,
  FmSelectObjectIntent,
  FmSelectRuneIntent,
  FmSelectSignatureIntent,
  FmSeriesStartIntent,
  FmSeriesStopIntent,
  FmTimeoutIntent,
  FmToModernIntent,
  FmToNativeIntent,
  IntentFailure,
  IntentOutcome,
} from "./types";

/** Nivel de oficio mínimo para la firma (`ModernFmRuntime.java:76,84`). */
const SIGNATURE_JOB_LEVEL = 100;

function sends(
  state: SessionState,
  ...lines: readonly string[]
): IntentOutcome {
  return {
    result: { ok: true },
    state,
    effects: lines.map((line) => ({ type: "send" as const, line })),
  };
}

function silent(state: SessionState): IntentOutcome {
  return { result: { ok: true }, state, effects: [] };
}

/** El taller moderno de la sesión, o el motivo del rechazo. */
function workshop(
  state: SessionState,
): { fm: FmState } | { fail: IntentFailure } {
  if (state.phase !== "world" || state.character === null) {
    return { fail: "phase" };
  }
  if (state.fight !== null) return { fail: "fight" };
  const fm = state.demonis.fm;
  if (fm === null || state.exchange === null || state.exchange.type !== 3) {
    return { fail: "noWorkshop" };
  }
  return { fm };
}

/** La selección solo cambia con el taller moderno visible y sin resultado incierto. */
function selectable(fm: FmState): IntentFailure | null {
  if (fm.phase === "uncertain") return "uncertain";
  if (fm.phase === "native") return "locked";
  return null;
}

function select(
  state: SessionState,
  fm: FmState,
  selected: FmState["selected"],
): IntentOutcome {
  const same =
    selected.objectGuid === fm.selected.objectGuid &&
    selected.runeTemplate === fm.selected.runeTemplate &&
    selected.effectId === fm.selected.effectId &&
    selected.signatureGuid === fm.selected.signatureGuid;
  if (same) return silent(state);
  // Cualquier cambio con la serie activa la detiene (el intento ya enviado sigue su curso).
  const next = stopFmSeries({ ...fm, selected }, "selection");
  return silent(withFm(state, next));
}

/** Efecto de una runa: el que publica el servidor o, si no la tiene, el de la tabla estática. */
function runeEffect(fm: FmState, template: number): number | null {
  return (
    fm.runes.find((r) => r.template === template)?.effect ??
    FM_RUNES.find((r) => r.template === template)?.effect ??
    null
  );
}

function sendRead(
  state: SessionState,
  fm: FmState,
  now: number,
  phase?: FmState["phase"],
): IntentOutcome {
  if (fm.lastReadAt !== null && now - fm.lastReadAt < FM_READ_MIN_MS) {
    return refuse(state, "tooFast");
  }
  const next: FmState = {
    ...fm,
    ...(phase === undefined ? {} : { phase }),
    lastReadAt: now,
    readPending: { sentAt: now, resent: false },
  };
  return sends(withFm(state, next), out.demonis.fmRead());
}

export function fmReadIntent(
  state: SessionState,
  _intent: FmReadIntent,
  now: number,
): IntentOutcome {
  const w = workshop(state);
  if ("fail" in w) return refuse(state, w.fail);
  const { fm } = w;
  if (fm.phase === "attempting") return refuse(state, "busy");
  if (fm.phase === "uncertain") return refuse(state, "uncertain");
  // Desde el taller nativo se vuelve con `fmToModern`, que comprueba la mesa.
  if (fm.phase === "native") return refuse(state, "locked");
  return sendRead(state, fm, now);
}

export function fmReadResendIntent(
  state: SessionState,
  _intent: FmReadResendIntent,
  now: number,
): IntentOutcome {
  const fm = state.demonis.fm;
  if (fm === null || fm.readPending === null || fm.readPending.resent) {
    return refuse(state, "invalid");
  }
  const next: FmState = {
    ...fm,
    lastReadAt: now,
    readPending: { ...fm.readPending, resent: true },
  };
  return sends(withFm(state, next), out.demonis.fmRead());
}

export function fmSelectObjectIntent(
  state: SessionState,
  intent: FmSelectObjectIntent,
  _now: number,
): IntentOutcome {
  const w = workshop(state);
  if ("fail" in w) return refuse(state, w.fail);
  const { fm } = w;
  const blocked = selectable(fm);
  if (blocked !== null) return refuse(state, blocked);
  if (!fm.equipment.some((e) => e.guid === intent.guid)) {
    return refuse(state, "notFound");
  }
  return select(state, fm, { ...fm.selected, objectGuid: intent.guid });
}

export function fmSelectRuneIntent(
  state: SessionState,
  intent: FmSelectRuneIntent,
  _now: number,
): IntentOutcome {
  const w = workshop(state);
  if ("fail" in w) return refuse(state, w.fail);
  const { fm } = w;
  const blocked = selectable(fm);
  if (blocked !== null) return refuse(state, blocked);
  const effectId = runeEffect(fm, intent.template);
  if (effectId === null) return refuse(state, "notFound");
  return select(state, fm, {
    ...fm.selected,
    runeTemplate: intent.template,
    effectId,
  });
}

export function fmSelectEffectIntent(
  state: SessionState,
  intent: FmSelectEffectIntent,
  _now: number,
): IntentOutcome {
  const w = workshop(state);
  if ("fail" in w) return refuse(state, w.fail);
  const { fm } = w;
  const blocked = selectable(fm);
  if (blocked !== null) return refuse(state, blocked);
  if (!Number.isSafeInteger(intent.effectId) || intent.effectId < 0) {
    return refuse(state, "invalid");
  }
  // Una runa de otro efecto deja de valer para la fila elegida.
  const rune = fm.selected.runeTemplate;
  const keepRune =
    rune !== null && runeEffect(fm, rune) === intent.effectId ? rune : null;
  return select(state, fm, {
    ...fm.selected,
    effectId: intent.effectId,
    runeTemplate: keepRune,
  });
}

export function fmSelectSignatureIntent(
  state: SessionState,
  intent: FmSelectSignatureIntent,
  _now: number,
  lang: LangData = EMPTY_LANG,
): IntentOutcome {
  const w = workshop(state);
  if ("fail" in w) return refuse(state, w.fail);
  const { fm } = w;
  const blocked = selectable(fm);
  if (blocked !== null) return refuse(state, blocked);
  if (intent.guid === null) {
    return select(state, fm, { ...fm.selected, signatureGuid: null });
  }
  const level = fmJobLevel(state, lang, fm.skillId);
  if (level === null || level < SIGNATURE_JOB_LEVEL) {
    return refuse(state, "jobLevel");
  }
  const item = state.inventory.items.get(intent.guid);
  if (
    item === undefined ||
    item.templateId !== FM_SIGNATURE_TEMPLATE ||
    item.position !== -1
  ) {
    return refuse(state, "notFound");
  }
  return select(state, fm, { ...fm.selected, signatureGuid: intent.guid });
}

/** Comprobaciones comunes de `fmAttempt` y `fmSeriesStart`. */
function attemptable(
  state: SessionState,
): { fm: FmState; session: string } | { fail: IntentFailure } {
  const w = workshop(state);
  if ("fail" in w) return w;
  const { fm } = w;
  if (fm.phase === "uncertain") return { fail: "uncertain" };
  if (fm.phase !== "ready" || fm.pending !== null) return { fail: "busy" };
  const { objectGuid, runeTemplate, signatureGuid } = fm.selected;
  if (
    objectGuid === null ||
    runeTemplate === null ||
    fm.session === null ||
    !fm.equipment.some((e) => e.guid === objectGuid) ||
    (signatureGuid !== null && !state.inventory.items.has(signatureGuid))
  ) {
    return { fail: "selection" };
  }
  if (fmRuneTotal(fm.runes, runeTemplate) <= 0) return { fail: "exhausted" };
  return { fm, session: fm.session };
}

function sendAttempt(
  state: SessionState,
  fm: FmState,
  session: string,
  now: number,
  series?: FmState["series"],
): IntentOutcome {
  const objectGuid = fm.selected.objectGuid as number;
  const runeTemplate = fm.selected.runeTemplate as number;
  const signatureGuid = fm.selected.signatureGuid ?? 0;
  const seq = fm.seq + 1;
  let line: string;
  try {
    line = out.demonis.fmAttempt(
      session,
      seq,
      objectGuid,
      runeTemplate,
      signatureGuid,
    );
  } catch {
    return refuse(state, "invalid");
  }
  const pending: FmPending = {
    seq,
    sentAt: now,
    resent: false,
    objectGuid,
    runeTemplate,
    signatureGuid,
  };
  const next: FmState = {
    ...fm,
    phase: "attempting",
    pending,
    notice: null,
    ...(series === undefined ? {} : { series }),
  };
  return sends(withFm(state, next), line);
}

export function fmAttemptIntent(
  state: SessionState,
  _intent: FmAttemptIntent,
  now: number,
): IntentOutcome {
  const a = attemptable(state);
  if ("fail" in a) return refuse(state, a.fail);
  return sendAttempt(state, a.fm, a.session, now);
}

export function fmSeriesStartIntent(
  state: SessionState,
  _intent: FmSeriesStartIntent,
  now: number,
): IntentOutcome {
  const a = attemptable(state);
  if ("fail" in a) return refuse(state, a.fail);
  return sendAttempt(state, a.fm, a.session, now, {
    active: true,
    done: 0,
    stopReason: null,
  });
}

export function fmSeriesStopIntent(
  state: SessionState,
  intent: FmSeriesStopIntent,
  _now: number,
): IntentOutcome {
  const fm = state.demonis.fm;
  if (fm === null) return refuse(state, "noWorkshop");
  // No toca `pending`: un intento ya enviado sigue su curso y su respuesta se registra.
  return silent(withFm(state, stopFmSeries(fm, intent.reason ?? "user")));
}

export function fmResendIntent(
  state: SessionState,
  _intent: FmResendIntent,
  _now: number,
): IntentOutcome {
  const fm = state.demonis.fm;
  if (
    fm === null ||
    fm.pending === null ||
    fm.pending.resent ||
    fm.session === null
  ) {
    return refuse(state, "invalid");
  }
  const p = fm.pending;
  let line: string;
  try {
    line = out.demonis.fmAttempt(
      fm.session,
      p.seq,
      p.objectGuid,
      p.runeTemplate,
      p.signatureGuid,
    );
  } catch {
    return refuse(state, "invalid");
  }
  return sends(withFm(state, { ...fm, pending: { ...p, resent: true } }), line);
}

export function fmTimeoutIntent(
  state: SessionState,
  _intent: FmTimeoutIntent,
  now: number,
): IntentOutcome {
  const fm = state.demonis.fm;
  if (fm === null || fm.pending === null) return refuse(state, "invalid");
  const next = stopFmSeries(
    pushFmHistory(
      { ...fm, phase: "uncertain", pending: null, notice: FM_TIMEOUT_NOTICE },
      historyEntryFromUncertain(FM_TIMEOUT_NOTICE, now),
    ),
    "timeout",
  );
  return silent(withFm(state, next));
}

export function fmToNativeIntent(
  state: SessionState,
  _intent: FmToNativeIntent,
  _now: number,
): IntentOutcome {
  const w = workshop(state);
  if ("fail" in w) return refuse(state, w.fail);
  const { fm } = w;
  if (fm.phase === "attempting" || fm.phase === "uncertain") {
    return refuse(state, "locked");
  }
  if (fm.phase === "native") return refuse(state, "invalid");
  const next = stopFmSeries(
    {
      ...fm,
      phase: "native",
      // `X` borra la sesión: el siguiente `S` trae token nuevo y su `seq`.
      session: null,
      pending: null,
      readPending: null,
      notice: null,
    },
    "closed",
  );
  const lines = fm.session === null ? [] : [out.demonis.fmClose(fm.session)];
  return sends(withFm(state, next), ...lines);
}

export function fmToModernIntent(
  state: SessionState,
  _intent: FmToModernIntent,
  now: number,
): IntentOutcome {
  const w = workshop(state);
  if ("fail" in w) return refuse(state, w.fail);
  const { fm } = w;
  if (fm.phase !== "native") return refuse(state, "invalid");
  const craft = state.world.craft;
  if (
    craft !== null &&
    (craft.ingredients.size > 0 ||
      craft.repeat !== null ||
      craft.pendingRepeat !== null)
  ) {
    return refuse(state, "nativeBusy");
  }
  return sendRead(state, fm, now, "opening");
}

export function fmCloseIntent(
  state: SessionState,
  _intent: FmCloseIntent,
  _now: number,
): IntentOutcome {
  const w = workshop(state);
  if ("fail" in w) return refuse(state, w.fail);
  const { fm } = w;
  const next = stopFmSeries(
    {
      ...fm,
      phase: "opening",
      session: null,
      pending: null,
      readPending: null,
    },
    "closed",
  );
  // `X` va antes de `EV`: después, el servidor ya no encuentra el taller (T1).
  const lines = fm.session === null ? [] : [out.demonis.fmClose(fm.session)];
  return sends(withFm(state, next), ...lines, out.exchange.leave());
}

export function fmClearHistoryIntent(
  state: SessionState,
  _intent: FmClearHistoryIntent,
  _now: number,
): IntentOutcome {
  const fm = state.demonis.fm;
  if (fm === null) return refuse(state, "noWorkshop");
  return silent(withFm(state, { ...fm, history: [] }));
}
