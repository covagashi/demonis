/** Rareza de Demonis (D §3.15, `feature/rarity/ItemRarity.java`): tier 0..3. */
export type RarityName = "common" | "rare" | "epic" | "legendary";

export const RARITY_NAMES: readonly RarityName[] = [
  "common",
  "rare",
  "epic",
  "legendary",
];

/** Tier 0..3 (o cualquier número, acotado) → nombre de rareza. */
export function rarityName(tier: number): RarityName {
  const i = Math.min(3, Math.max(0, Math.trunc(tier)));
  return RARITY_NAMES[i] ?? "common";
}

/** Variable CSS del color de la rareza (definida en `tokens.css`). */
export function rarityStyle(tier: number): string {
  return `--c-rarity-${rarityName(tier)}`;
}

/** Algo con rareza: un tier, un `{ tier }` (`ItemInstance.rarity`) o un objeto con `rarity`. */
export type RarityLike =
  | number
  | { readonly tier: number }
  | { readonly rarity: number | { readonly tier: number } };

function tierOf(value: RarityLike): number {
  if (typeof value === "number") return value;
  if ("tier" in value) return value.tier;
  return tierOf(value.rarity);
}

/** Orden descendente por rareza: la legendaria primero. Usable en `Array.sort`. */
export function compareByRarity(a: RarityLike, b: RarityLike): number {
  return tierOf(b) - tierOf(a);
}
