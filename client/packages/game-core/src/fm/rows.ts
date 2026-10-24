import { type ItemEffect, parseItemEffects } from "@dc/protocol";

import { runesForEffect } from "./runeTable";

/**
 * Filas Min/Max/Modif de la tabla del taller de forjamagia (sprint 26). Reglas fijadas por el
 * sprint; el mínimo y el máximo siguen `ItemRarity.natural` (`feature/rarity/ItemRarity.java:58-62`).
 */

/** Pseudoefecto de rareza `f186` (0xF186); nunca es una fila. */
const RARITY_EFFECT_ID = 0xf186;

/** Efectos de daño de arma (`kernel/Constant.java:497`, ids 91 a 100): solo texto, sin runas. */
export function isFmWeaponEffect(effectId: number): boolean {
  return effectId >= 91 && effectId <= 100;
}

/** Lo mínimo que necesita una existencia de runa (compatible con `FmRuneStock` del paquete `YFM`). */
export interface FmStockLike {
  template: number;
  inventory: number;
  bank: number;
}

export interface FmRuneCell {
  template: number;
  inventory: number;
  bank: number;
  /** `inventory + bank > 0`. */
  available: boolean;
}

export interface FmRow {
  effectId: number;
  kind: "ref" | "exo" | "weapon";
  min: number | null;
  max: number | null;
  value: number;
  modif: number | null;
  /** Celdas Runa, Pa y Ra; `null` si el efecto no tiene runa en ese escalón. */
  runes: [FmRuneCell | null, FmRuneCell | null, FmRuneCell | null];
}

export interface BuildFmRowsInput {
  /** Referencia del modelo: cadena de efectos (`rarity.reference` o `ISTA`) o ya parseada. */
  reference: string | readonly ItemEffect[];
  /** Efectos del objeto (sin `f186`). */
  effects: readonly ItemEffect[];
  stocks: readonly FmStockLike[];
}

const NO_RUNES: FmRow["runes"] = [null, null, null];

function sumByEffect(effects: readonly ItemEffect[]): Map<number, number> {
  const sums = new Map<number, number>();
  for (const e of effects) {
    if (e.id === RARITY_EFFECT_ID) continue;
    sums.set(e.id, (sums.get(e.id) ?? 0) + (e.p1 ?? 0));
  }
  return sums;
}

function runeCells(
  effectId: number,
  stocks: ReadonlyMap<number, FmStockLike>,
): FmRow["runes"] {
  const cells: FmRow["runes"] = [null, null, null];
  for (const rune of runesForEffect(effectId)) {
    const s = stocks.get(rune.template);
    const inventory = s?.inventory ?? 0;
    const bank = s?.bank ?? 0;
    cells[rune.tier] = {
      template: rune.template,
      inventory,
      bank,
      available: inventory + bank > 0,
    };
  }
  return cells;
}

function modifOf(value: number, min: number, max: number): number | null {
  if (value > max) return value - max;
  if (value < min) return -(min - value);
  return null;
}

/**
 * Filas de la tabla: efectos de la referencia en su orden (el primero de cada id; los repetidos
 * se ignoran) y después los exóticos del objeto en su orden. El valor de un efecto es la suma de
 * los `p1` del objeto con ese id; si falta es 0.
 */
export function buildFmRows(input: BuildFmRowsInput): FmRow[] {
  const reference =
    typeof input.reference === "string"
      ? parseItemEffects(input.reference, "reference")
      : input.reference;
  const values = sumByEffect(input.effects);
  const stocks = new Map(input.stocks.map((s) => [s.template, s]));
  const rows: FmRow[] = [];
  const seen = new Set<number>();
  for (const ref of reference) {
    if (ref.id === RARITY_EFFECT_ID || seen.has(ref.id)) continue;
    seen.add(ref.id);
    const value = values.get(ref.id) ?? 0;
    if (isFmWeaponEffect(ref.id)) {
      rows.push({
        effectId: ref.id,
        kind: "weapon",
        min: null,
        max: null,
        value,
        modif: null,
        runes: [...NO_RUNES],
      });
      continue;
    }
    const min = ref.p1 ?? 0;
    const max = (ref.p2 ?? 0) > 0 ? (ref.p2 as number) : min;
    rows.push({
      effectId: ref.id,
      kind: "ref",
      min,
      max,
      value,
      modif: modifOf(value, min, max),
      runes: runeCells(ref.id, stocks),
    });
  }
  for (const [effectId, value] of values) {
    if (seen.has(effectId)) continue;
    seen.add(effectId);
    if (isFmWeaponEffect(effectId)) {
      rows.push({
        effectId,
        kind: "weapon",
        min: null,
        max: null,
        value,
        modif: null,
        runes: [...NO_RUNES],
      });
      continue;
    }
    rows.push({
      effectId,
      kind: "exo",
      min: null,
      max: null,
      value,
      modif: value,
      runes: runeCells(effectId, stocks),
    });
  }
  return rows;
}
