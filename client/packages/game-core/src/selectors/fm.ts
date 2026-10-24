/**
 * Selector de la ventana del taller de forjamagia moderno (sprint 26 T5). Datos para la UI sin
 * maquetación; las reglas de las filas son las de `fm/rows.ts` (T3) y el historial sale de
 * `fm/history.ts`. Nada de URL: `iconRef` es la plantilla del objeto (la misma que el inventario
 * pasa a `iconFor`).
 *
 * Los textos del historial son claves `fm.*` de `packages/ui/src/i18n/es.json`. `game-core` no
 * puede importar la UI, así que el selector recibe la función de traducción (`FmTextFn`) y, por
 * defecto, usa `FM_TEXTS`: la misma tabla, que un test de la UI compara con `es.json`.
 */

import type { FmRarity, ItemEffect } from "@dc/protocol";

import type { FmAttemptEntry, FmDelta, FmHistoryEntry } from "../fm/history";
import { buildFmRows, type FmRow } from "../fm/rows";
import { FM_RUNES, FM_SIGNATURE_TEMPLATE } from "../fm/runeTable";
import { formatEffect } from "../items/effectText";
import { langSlot } from "../lang/slot";
import type { LangData } from "../lang/types";
import {
  type FmPhase,
  type FmStopReason,
  fmJobId,
  fmJobLevel,
  fmRuneTotal,
} from "../state/fm";
import type { SessionState } from "../state/types";
import { jobName } from "./jobs";

/** Función de texto: clave `fm.*` y parámetros. */
export type FmTextFn = (
  key: string,
  params?: Readonly<Record<string, string | number>>,
) => string;

/** Textos del historial (las mismas claves y valores que `packages/ui/src/i18n/es.json`). */
export const FM_TEXTS: Readonly<Record<string, string>> = {
  "fm.history.title": "{outcome} · {rune}",
  "fm.history.delta": "{sign}{amount} {effect} ({before} → {after})",
  "fm.history.pit": "Pozo: {before} → {after} · {source}",
  "fm.history.refused": "Rechazado",
  "fm.history.uncertain": "Sin confirmar",
  "fm.source.bank": "Banco",
  "fm.source.inventory": "Inventario",
  "fm.effect.unknown": "Efecto {id}",
  "fm.object.unknown": "Objeto {id}",
};

export const defaultFmText: FmTextFn = (key, params) => {
  const text = FM_TEXTS[key] ?? key;
  if (params === undefined) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = params[name];
    return value === undefined ? whole : String(value);
  });
};

export interface FmViewRow extends FmRow {
  /** Efecto con la tirada actual (`formatEffect` sobre `lang.effects.E[id].d`). */
  text: string;
  selected: boolean;
}

export interface FmViewObject {
  guid: number;
  templateId: number;
  name: string;
  iconRef: number;
  level: number | null;
  puit: number;
  rarity: FmRarity;
}

export interface FmViewRune {
  template: number;
  name: string;
  iconRef: number;
  effectId: number;
  inventory: number;
  bank: number;
  total: number;
  selected: boolean;
}

export interface FmViewEquipment {
  guid: number;
  templateId: number;
  name: string;
  iconRef: number;
  rarity: FmRarity;
  selected: boolean;
}

export interface FmViewHistoryEntry {
  /** Estable mientras la entrada exista (cuenta desde la apertura del taller). */
  id: number;
  outcome: "SC" | "SN" | "EC" | null;
  /** Runa del intento (icono de la tarjeta); `null` en los rechazos. */
  runeTemplate: number | null;
  title: string;
  lines: string[];
  tone: "sc" | "sn" | "ec" | "refused";
}

export interface FmView {
  jobName: string | null;
  jobLevel: number | null;
  phase: FmPhase;
  notice: string | null;
  object: FmViewObject | null;
  rows: FmViewRow[];
  selectedEffectId: number | null;
  runeLabel: string | null;
  signature: {
    /** Primera Runa de Signature sin equipar del inventario. */
    guid: number | null;
    selected: boolean;
    available: boolean;
    reason?: "level" | "missing";
  };
  runesGrid: FmViewRune[];
  equipmentGrid: FmViewEquipment[];
  /** En orden cronológico (la más reciente al final); la UI la invierte. */
  history: FmViewHistoryEntry[];
  canAttempt: boolean;
  canSeries: boolean;
  seriesActive: boolean;
  seriesDone: number;
  seriesStopReason: FmStopReason | null;
  canNative: boolean;
  /** Vuelta al taller moderno posible (mesa nativa vacía y sin serie nativa). */
  canModern: boolean;
  kamas: number;
  pods: { used: number; max: number };
}

function templateName(lang: LangData, templateId: number): string | null {
  const n = langSlot(lang, "items", "I", "u", String(templateId), "n");
  return typeof n === "string" ? n : null;
}

function templateLevel(lang: LangData, templateId: number): number | null {
  const l = langSlot(lang, "items", "I", "u", String(templateId), "l");
  return typeof l === "number" ? l : null;
}

function runeName(lang: LangData, template: number): string {
  return (
    templateName(lang, template) ??
    FM_RUNES.find((r) => r.template === template)?.name ??
    `#${template}`
  );
}

function effectPattern(lang: LangData, effectId: number): string | null {
  const d = langSlot(lang, "effects", "E", String(effectId), "d");
  return typeof d === "string" ? d : null;
}

/** Nombre del efecto sin cifras (`+`, `-` y espacios iniciales fuera). */
function effectName(lang: LangData, effectId: number, text: FmTextFn): string {
  const pattern = effectPattern(lang, effectId);
  if (pattern === null) return text("fm.effect.unknown", { id: effectId });
  const name = formatEffect(pattern, [])
    .replace(/^[\s+-]+/u, "")
    .trim();
  return name === "" ? text("fm.effect.unknown", { id: effectId }) : name;
}

const nz = <T>(v: T | undefined): T | undefined =>
  (v as unknown) === 0 ? undefined : v;

function rowText(
  lang: LangData,
  row: FmRow,
  item: { effects: readonly ItemEffect[] },
  text: FmTextFn,
): string {
  const pattern = effectPattern(lang, row.effectId);
  if (pattern === null) return text("fm.effect.unknown", { id: row.effectId });
  if (row.kind === "weapon") {
    const e = item.effects.find((x) => x.id === row.effectId);
    if (e !== undefined) {
      return formatEffect(pattern, [nz(e.p1), nz(e.p2), nz(e.p3), e.dice]);
    }
  }
  return formatEffect(pattern, [row.value]);
}

function deltaLine(d: FmDelta, lang: LangData, text: FmTextFn): string {
  const gain = d.after > d.before;
  return text("fm.history.delta", {
    sign: gain ? "+" : "-",
    amount: Math.abs(d.after - d.before),
    effect: effectName(lang, d.effectId, text),
    before: d.before,
    after: d.after,
  });
}

function attemptView(
  id: number,
  entry: FmAttemptEntry,
  lang: LangData,
  text: FmTextFn,
): FmViewHistoryEntry {
  const lines = entry.deltas.map((d) => deltaLine(d, lang, text));
  lines.push(
    text("fm.history.pit", {
      before: entry.puitBefore,
      after: entry.puitAfter,
      source: text(`fm.source.${entry.source}`),
    }),
  );
  return {
    id,
    outcome: entry.outcome,
    runeTemplate: entry.runeTemplate,
    title: text("fm.history.title", {
      outcome: entry.outcome,
      rune: runeName(lang, entry.runeTemplate),
    }),
    lines,
    tone: entry.outcome === "SC" ? "sc" : entry.outcome === "SN" ? "sn" : "ec",
  };
}

function historyView(
  id: number,
  entry: FmHistoryEntry,
  lang: LangData,
  text: FmTextFn,
): FmViewHistoryEntry {
  if (entry.kind === "attempt") return attemptView(id, entry, lang, text);
  // El aviso del servidor se muestra tal cual (en español en el game Kotlin).
  return {
    id,
    outcome: null,
    runeTemplate: null,
    title: text(
      entry.kind === "uncertain"
        ? "fm.history.uncertain"
        : "fm.history.refused",
    ),
    lines: [entry.notice],
    tone: "refused",
  };
}

/**
 * Vista del taller moderno; `null` si no hay ninguno. `text` traduce las claves `fm.*` (por
 * defecto, `defaultFmText`).
 */
export function selectFmView(
  state: SessionState,
  lang: LangData,
  text: FmTextFn = defaultFmText,
): FmView | null {
  const fm = state.demonis.fm;
  if (fm === null) return null;
  const items = state.inventory.items;

  // Equipamientos admisibles, en el orden del servidor y solo los que el inventario conoce.
  const equipmentGrid: FmViewEquipment[] = [];
  for (const e of fm.equipment) {
    const item = items.get(e.guid);
    if (item === undefined) continue;
    equipmentGrid.push({
      guid: e.guid,
      templateId: item.templateId,
      name:
        templateName(lang, item.templateId) ??
        text("fm.object.unknown", { id: item.templateId }),
      iconRef: item.templateId,
      rarity: e.rarity,
      selected: e.guid === fm.selected.objectGuid,
    });
  }

  // Objeto elegido y filas de la tabla.
  let object: FmViewObject | null = null;
  let rows: FmViewRow[] = [];
  const selectedGuid = fm.selected.objectGuid;
  const entry = fm.equipment.find((e) => e.guid === selectedGuid);
  const item = selectedGuid === null ? undefined : items.get(selectedGuid);
  if (entry !== undefined && item !== undefined) {
    object = {
      guid: item.guid,
      templateId: item.templateId,
      name:
        templateName(lang, item.templateId) ??
        text("fm.object.unknown", { id: item.templateId }),
      iconRef: item.templateId,
      level: templateLevel(lang, item.templateId),
      puit: entry.puit,
      rarity: entry.rarity,
    };
    const ista = langSlot(lang, "itemstats", "ISTA", String(item.templateId));
    const reference =
      entry.rarity.reference !== ""
        ? entry.rarity.reference
        : typeof ista === "string"
          ? ista
          : "";
    rows = buildFmRows({
      reference,
      effects: item.effects,
      stocks: fm.runes,
    }).map((row) => ({
      ...row,
      text: rowText(lang, row, item, text),
      selected: row.effectId === fm.selected.effectId,
    }));
  }

  // Runas: las que el servidor publica, por nombre.
  const runesGrid: FmViewRune[] = fm.runes
    .map((r) => ({
      template: r.template,
      name: runeName(lang, r.template),
      iconRef: r.template,
      effectId: r.effect,
      inventory: r.inventory,
      bank: r.bank,
      total: r.inventory + r.bank,
      selected: r.template === fm.selected.runeTemplate,
    }))
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, "es", { sensitivity: "base" }) ||
        a.template - b.template,
    );

  // Firma: Runa de Signature del inventario (sin equipar) y oficio a nivel 100.
  const signatureItem = [...items.values()].find(
    (i) => i.templateId === FM_SIGNATURE_TEMPLATE && i.position === -1,
  );
  const jobLevel = fmJobLevel(state, lang, fm.skillId);
  const signature: FmView["signature"] = {
    guid: signatureItem?.guid ?? null,
    selected: fm.selected.signatureGuid !== null,
    available:
      jobLevel !== null && jobLevel >= 100 && signatureItem !== undefined,
  };
  if (!signature.available) {
    signature.reason =
      jobLevel === null || jobLevel < 100 ? "level" : "missing";
  }

  const runeTemplate = fm.selected.runeTemplate;
  const stockOk =
    runeTemplate !== null && fmRuneTotal(fm.runes, runeTemplate) > 0;
  const signatureOk =
    fm.selected.signatureGuid === null || items.has(fm.selected.signatureGuid);
  const canAttempt =
    fm.phase === "ready" &&
    fm.pending === null &&
    fm.session !== null &&
    object !== null &&
    stockOk &&
    signatureOk;

  const craft = state.world.craft;
  const jobId = fmJobId(lang, fm.skillId);
  const firstId = fm.historyTotal - fm.history.length;

  return {
    jobName: jobId === null ? null : jobName(lang, jobId),
    jobLevel,
    phase: fm.phase,
    notice: fm.notice,
    object,
    rows,
    selectedEffectId: fm.selected.effectId,
    runeLabel: runeTemplate === null ? null : runeName(lang, runeTemplate),
    signature,
    runesGrid,
    equipmentGrid,
    history: fm.history.map((h, i) => historyView(firstId + i, h, lang, text)),
    canAttempt,
    canSeries: canAttempt && !fm.series.active,
    seriesActive: fm.series.active,
    seriesDone: fm.series.done,
    seriesStopReason: fm.series.stopReason,
    canNative:
      fm.phase === "opening" ||
      fm.phase === "ready" ||
      fm.phase === "refusedLocked",
    canModern:
      fm.phase === "native" &&
      (craft === null ||
        (craft.ingredients.size === 0 &&
          craft.repeat === null &&
          craft.pendingRepeat === null)),
    kamas: state.inventory.kamas,
    pods: state.inventory.pods,
  };
}
