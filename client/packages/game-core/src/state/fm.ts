/**
 * Estado y reducer del taller de forjamagia moderno (sprint 26 T4). Fuentes relativas a
 * `02-game/src/`: `feature/maging/ModernFmRuntime.java` (`ModernFmRuntime.kt` en el game Kotlin);
 * formatos reales en `sprints/reports/sprint-26-t1.md` y goldens en `fixtures/golden/fm/`.
 *
 * El taller es el intercambio de tipo 3 (`ECK3|<casillas>;<skill>`) con una skill de la tabla
 * `FM_WORKSHOP_TYPES` (`job/JobAction.java:299-301`, `MagingIngredientPolicy.java:71-104`). El
 * `CraftState` del sprint 24 se crea igualmente con el mismo `ECK3`; mientras `phase !== "native"`
 * sus reducers no reaccionan a los paquetes nativos que acompañan a cada intento (`Em`, `EM`, `Ec`;
 * ver `state/craft.ts`), así que la mesa nativa queda intacta y la visibilidad de la ventana
 * `craft` la decide `phase`.
 *
 * `DemonisState.fm` vale `null` fuera de un taller de forjamagia. Las intenciones viven en
 * `intents/fm.ts`, el conductor de la serie en `fm/series.ts` y la vista en `selectors/fm.ts`.
 */

import type { FmEquipment, FmRuneStock, ServerPacket } from "@dc/protocol";

import {
  type FmHistoryEntry,
  historyEntryFromRefusal,
  historyEntryFromResult,
  historyEntryFromUncertain,
} from "../fm/history";
import { langSlot } from "../lang/slot";
import type { LangData } from "../lang/types";
import type { SessionState } from "./types";

/**
 * Skill del taller -> tipo de objeto que admite (`job/JobAction.java:299-301`,
 * `job/maging/MagingIngredientPolicy.java:71-104`; tabla del sprint 26).
 */
export const FM_WORKSHOP_TYPES: ReadonlyMap<number, number> = new Map([
  [1, 5],
  [113, 6],
  [115, 19],
  [116, 7],
  [117, 8],
  [118, 2],
  [119, 3],
  [120, 4],
  [163, 11],
  [164, 10],
  [165, 17],
  [166, 16],
  [167, 81],
  [168, 9],
  [169, 1],
]);

/** Máximo de entradas del historial; se descartan las más antiguas. */
export const FM_HISTORY_MAX = 200;
/** Espera mínima entre dos `YFM|S` propios (`ModernFmRuntime.java:52` calla bajo 250 ms). */
export const FM_READ_MIN_MS = 300;
/** Sin respuesta a `YFM|S` en este plazo, un único reenvío. */
export const FM_READ_RESEND_MS = 1000;
/** Sin respuesta a un `C` en este plazo, se reenvía una vez el mismo `C` (mismo `seq`). */
export const FM_RESEND_MS = 5000;
/** Sin respuesta a un `C` en este plazo, el resultado es incierto. */
export const FM_TIMEOUT_MS = 15_000;
/** Aviso tras el tiempo de espera agotado (la sesión puede haber ejecutado el intento). */
export const FM_TIMEOUT_NOTICE =
  "Sin respuesta del servidor; no relances. Cierra el taller y vuelve a abrirlo.";

/**
 * Avisos de agotamiento de runa. El game Java manda el texto en francés
 * (`ModernFmRuntime.java:74`: «Rune épuisée dans l’inventaire et la banque.») y el game Kotlin lo
 * traduce (`server/game/src/feature/maging/ModernFmRuntime.kt:125`: «Runa agotada en el
 * inventario y el banco.»). Se compara por los dos primeros términos; el resto de los avisos se
 * trata solo por `status`.
 */
export const FM_EXHAUSTED_NOTICES: readonly string[] = [
  "Rune épuisée dans l’inventaire et la banque.",
  "Runa agotada en el inventario y el banco.",
];

const EXHAUSTED_PREFIXES: readonly string[] = FM_EXHAUSTED_NOTICES.map((n) =>
  n.split(" ").slice(0, 2).join(" "),
);

export function isFmExhaustedNotice(notice: string | null): boolean {
  if (notice === null) return false;
  const text = notice.trim();
  return EXHAUSTED_PREFIXES.some((p) => text.startsWith(p));
}

export type FmPhase =
  | "opening"
  | "ready"
  | "attempting"
  | "refusedLocked"
  | "uncertain"
  | "native";

export type FmStopReason =
  | "refused"
  | "exhausted"
  | "uncertain"
  | "selection"
  | "closed"
  | "user"
  | "session"
  | "timeout";

export interface FmSelection {
  objectGuid: number | null;
  runeTemplate: number | null;
  effectId: number | null;
  signatureGuid: number | null;
}

export interface FmSeries {
  active: boolean;
  /** Intentos confirmados desde que arrancó la serie. */
  done: number;
  stopReason: FmStopReason | null;
}

/** Intento enviado y sin respuesta; los tres datos permiten reenviar el mismo `C`. */
export interface FmPending {
  seq: number;
  sentAt: number;
  resent: boolean;
  objectGuid: number;
  runeTemplate: number;
  signatureGuid: number;
}

/** `YFM|S` enviado y sin respuesta. */
export interface FmReadPending {
  sentAt: number;
  resent: boolean;
}

export interface FmState {
  skillId: number;
  expectedType: number;
  phase: FmPhase;
  /** Token de la sesión moderna; `null` hasta el primer `ready` y tras `X`. */
  session: string | null;
  /** Último `seq` recibido (el del `ready`/`confirmed`/`refused`); nunca se supone 0. */
  seq: number;
  runes: readonly FmRuneStock[];
  equipment: readonly FmEquipment[];
  selected: FmSelection;
  notice: string | null;
  history: readonly FmHistoryEntry[];
  /** Entradas añadidas al historial desde la apertura (da identidad estable a cada una). */
  historyTotal: number;
  series: FmSeries;
  pending: FmPending | null;
  readPending: FmReadPending | null;
  lastReadAt: number | null;
}

export function createFmState(skillId: number, expectedType: number): FmState {
  return {
    skillId,
    expectedType,
    phase: "opening",
    session: null,
    seq: 0,
    runes: [],
    equipment: [],
    selected: {
      objectGuid: null,
      runeTemplate: null,
      effectId: null,
      signatureGuid: null,
    },
    notice: null,
    history: [],
    historyTotal: 0,
    series: { active: false, done: 0, stopReason: null },
    pending: null,
    readPending: null,
    lastReadAt: null,
  };
}

/** Oficio del taller: `lang.skills.SK[skill].j`; `null` si el lang no lo trae. */
export function fmJobId(lang: LangData, skillId: number): number | null {
  const j = langSlot(lang, "skills", "SK", String(skillId), "j");
  return typeof j === "number" ? j : null;
}

/** Nivel del oficio del taller en `JobsState`; `null` si se desconoce el oficio o el nivel. */
export function fmJobLevel(
  state: SessionState,
  lang: LangData,
  skillId: number,
): number | null {
  const jobId = fmJobId(lang, skillId);
  if (jobId === null) return null;
  return state.jobs.list.find((j) => j.jobId === jobId)?.level ?? null;
}

export function withFm(state: SessionState, fm: FmState | null): SessionState {
  if (state.demonis.fm === fm) return state;
  return { ...state, demonis: { ...state.demonis, fm } };
}

/** `inventory + bank` de la runa `template` en las existencias que publica el servidor. */
export function fmRuneTotal(
  runes: readonly FmRuneStock[],
  template: number,
): number {
  const s = runes.find((r) => r.template === template);
  return s === undefined ? 0 : s.inventory + s.bank;
}

export function stopFmSeries(fm: FmState, reason: FmStopReason): FmState {
  if (!fm.series.active) return fm;
  return { ...fm, series: { ...fm.series, active: false, stopReason: reason } };
}

export function pushFmHistory(fm: FmState, entry: FmHistoryEntry): FmState {
  const history = [...fm.history, entry];
  if (history.length > FM_HISTORY_MAX) {
    history.splice(0, history.length - FM_HISTORY_MAX);
  }
  return { ...fm, history, historyTotal: fm.historyTotal + 1 };
}

/**
 * Tras recibir existencias y equipamientos nuevos: la selección que ya no existe se anula y
 * detiene la serie (`selection`); si la runa elegida se agotó, la serie para por `exhausted`.
 */
function reconcile(fm: FmState, state: SessionState): FmState {
  let next = fm;
  const { selected } = next;
  if (
    selected.objectGuid !== null &&
    !next.equipment.some((e) => e.guid === selected.objectGuid)
  ) {
    next = stopFmSeries(
      { ...next, selected: { ...next.selected, objectGuid: null } },
      "selection",
    );
  }
  if (
    next.selected.signatureGuid !== null &&
    !state.inventory.items.has(next.selected.signatureGuid)
  ) {
    next = stopFmSeries(
      { ...next, selected: { ...next.selected, signatureGuid: null } },
      "selection",
    );
  }
  const rune = next.selected.runeTemplate;
  if (rune !== null && fmRuneTotal(next.runes, rune) <= 0) {
    next = stopFmSeries(next, "exhausted");
  }
  return next;
}

function absorb(
  fm: FmState,
  packet: Extract<ServerPacket, { kind: "demonis.fm" }>,
): FmState {
  return {
    ...fm,
    session: packet.session ?? fm.session,
    seq: packet.seq ?? fm.seq,
    runes: packet.runes ?? fm.runes,
    equipment: packet.equipment ?? fm.equipment,
  };
}

function reduceFmPacket(
  state: SessionState,
  fm: FmState,
  packet: Extract<ServerPacket, { kind: "demonis.fm" }>,
  now: number,
): SessionState {
  if (packet.owner !== state.character?.id) return state;
  switch (packet.status) {
    case "ready": {
      // Solo se acepta mientras se espera el estado; en intento, incierto o nativo es un eco.
      if (
        fm.phase === "attempting" ||
        fm.phase === "uncertain" ||
        fm.phase === "native"
      ) {
        return state;
      }
      const next = reconcile(
        {
          ...absorb(fm, packet),
          phase: "ready",
          notice: null,
          readPending: null,
        },
        state,
      );
      return withFm(state, next);
    }
    case "confirmed": {
      const result = packet.result;
      // Incierto y nativo son pegajosos. Un `confirmed` con un `seq` ya visto es la copia
      // reenviada por el servidor (`ModernFmRuntime.java:57`): no se registra dos veces.
      if (
        result === null ||
        packet.seq === null ||
        packet.seq <= fm.seq ||
        fm.phase === "uncertain" ||
        fm.phase === "native"
      ) {
        return state;
      }
      // El siguiente intento usa `object.guid`, que difiere de `before.guid` con una pila; si el
      // jugador eligió otro objeto mientras tanto, su elección se respeta.
      const moved =
        fm.selected.objectGuid === result.before.guid
          ? { ...fm.selected, objectGuid: result.object.guid }
          : fm.selected;
      let next: FmState = pushFmHistory(
        {
          ...absorb(fm, packet),
          phase: "ready",
          notice: null,
          pending: null,
          selected: moved,
          series: fm.series.active
            ? { ...fm.series, done: fm.series.done + 1 }
            : fm.series,
        },
        historyEntryFromResult(result, now),
      );
      next = reconcile(next, state);
      return withFm(state, next);
    }
    case "refused": {
      const notice = packet.notice ?? "";
      if (fm.phase === "uncertain" || fm.phase === "native") return state;
      if (fm.pending !== null || (packet.seq !== null && packet.seq > fm.seq)) {
        // Respuesta a un intento: el `seq` queda reservado aunque se rechace.
        let next: FmState = pushFmHistory(
          {
            ...absorb(fm, packet),
            phase: packet.session === null ? "refusedLocked" : "ready",
            notice,
            pending: null,
          },
          historyEntryFromRefusal(notice, now),
        );
        next = stopFmSeries(
          next,
          isFmExhaustedNotice(notice) ? "exhausted" : "refused",
        );
        return withFm(state, reconcile(next, state));
      }
      if (fm.readPending !== null) {
        // Respuesta a `YFM|S`: no hay taller utilizable hasta volver a leer.
        const next = stopFmSeries(
          {
            ...absorb(fm, packet),
            phase: "refusedLocked",
            notice,
            readPending: null,
          },
          "refused",
        );
        return withFm(state, next);
      }
      return state;
    }
    case "uncertain": {
      const notice = packet.notice ?? "";
      const next = stopFmSeries(
        pushFmHistory(
          {
            ...absorb(fm, packet),
            phase: "uncertain",
            notice,
            pending: null,
            readPending: null,
          },
          historyEntryFromUncertain(notice, now),
        ),
        "uncertain",
      );
      return withFm(state, next);
    }
  }
}

function parseOpen(data: string | null): { skillId: number } | null {
  const m = /^(\d+);(\d+)$/.exec(data ?? "");
  return m === null ? null : { skillId: Number(m[2]) };
}

/**
 * Reducer del taller moderno; se aplica antes del reducer del taller nativo (`reduce.ts`).
 * `exchange.create` de tipo 3 con una skill de forjamagia crea el estado; cualquier otro
 * intercambio o el `EV` lo borran; `demonis.fm` de otro personaje se ignora.
 */
export function reduceFm(
  state: SessionState,
  packet: ServerPacket,
  now: number,
): SessionState {
  switch (packet.kind) {
    case "exchange.create": {
      if (packet.type === 3) {
        const open = parseOpen(packet.data);
        const expectedType =
          open === null ? undefined : FM_WORKSHOP_TYPES.get(open.skillId);
        if (open !== null && expectedType !== undefined) {
          return withFm(state, createFmState(open.skillId, expectedType));
        }
      }
      return withFm(state, null);
    }
    case "exchange.leave":
      return withFm(state, null);
    case "demonis.fm": {
      const fm = state.demonis.fm;
      return fm === null ? state : reduceFmPacket(state, fm, packet, now);
    }
    default:
      return state;
  }
}
