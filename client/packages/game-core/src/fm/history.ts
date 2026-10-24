import type { ItemEffect } from "@dc/protocol";

import { isFmWeaponEffect } from "./rows";

/**
 * Historial de intentos del taller de forjamagia (sprint 26). Los tipos `FmObjectLike` y
 * `FmResultLike` son estructurales y mínimos: son compatibles con `FmResult`/`FmObject` de
 * `packages/protocol/src/packets/fm.ts` (T2) sin depender de ese módulo.
 */

/** Pseudoefecto de rareza `f186` (0xF186). */
const RARITY_EFFECT_ID = 0xf186;

export interface FmObjectLike {
  guid: number;
  /** Efectos sin `f186`. */
  effects: readonly ItemEffect[];
  puit: number;
}

export interface FmResultLike {
  object: FmObjectLike;
  before: FmObjectLike;
  rune: number;
  effect: number;
  outcome: "SC" | "SN" | "EC";
  source: "bank" | "inventory";
}

export interface FmDelta {
  effectId: number;
  before: number;
  after: number;
}

export interface FmAttemptEntry {
  at: number;
  kind: "attempt";
  outcome: "SC" | "SN" | "EC";
  runeTemplate: number;
  source: "bank" | "inventory";
  deltas: FmDelta[];
  puitBefore: number;
  puitAfter: number;
  objectGuid: number;
}

export interface FmRefusedEntry {
  at: number;
  kind: "refused";
  notice: string;
}

/** Resultado sin confirmar: `uncertain` del servidor o plazo agotado en el cliente. */
export interface FmUncertainEntry {
  at: number;
  kind: "uncertain";
  notice: string;
}

export type FmHistoryEntry = FmAttemptEntry | FmRefusedEntry | FmUncertainEntry;

function sums(effects: readonly ItemEffect[]): Map<number, number> {
  const out = new Map<number, number>();
  for (const e of effects) {
    if (e.id === RARITY_EFFECT_ID || isFmWeaponEffect(e.id)) continue;
    out.set(e.id, (out.get(e.id) ?? 0) + (e.p1 ?? 0));
  }
  return out;
}

/**
 * Cambios de valor entre dos listas de efectos (suma de `p1` por id; los efectos de arma quedan
 * fuera). Orden: los ids de `before` y después los nuevos de `after`. Un efecto ausente vale 0.
 */
export function diffEffects(
  before: readonly ItemEffect[],
  after: readonly ItemEffect[],
): FmDelta[] {
  const b = sums(before);
  const a = sums(after);
  const ids = [...b.keys(), ...[...a.keys()].filter((id) => !b.has(id))];
  const out: FmDelta[] = [];
  for (const effectId of ids) {
    const bv = b.get(effectId) ?? 0;
    const av = a.get(effectId) ?? 0;
    if (bv !== av) out.push({ effectId, before: bv, after: av });
  }
  return out;
}

export function historyEntryFromResult(
  result: FmResultLike,
  now: number,
): FmAttemptEntry {
  return {
    at: now,
    kind: "attempt",
    outcome: result.outcome,
    runeTemplate: result.rune,
    source: result.source,
    deltas: diffEffects(result.before.effects, result.object.effects),
    puitBefore: result.before.puit,
    puitAfter: result.object.puit,
    objectGuid: result.object.guid,
  };
}

export function historyEntryFromRefusal(
  notice: string,
  now: number,
): FmRefusedEntry {
  return { at: now, kind: "refused", notice };
}

export function historyEntryFromUncertain(
  notice: string,
  now: number,
): FmUncertainEntry {
  return { at: now, kind: "uncertain", notice };
}
