/**
 * Compañeros de Frigost (sprint 29, T7). El compañero activo no es una opción del personaje: es el
 * signo activo que hay en la mochila (`feature/frigost/quests/QuestCompanionSelection.java:22-31`,
 * posición -1 y cantidad 1, como mucho uno). Usar un signo (`OU<guid>|||1`) lo cambia el servidor
 * por su pareja en una transacción (`FrigostQuestRuntime.java:216-233`): el activo pasa a sellado
 * (desactivar) y un sellado pasa a activo, sellando antes el activo anterior (cambiar,
 * `QuestCompanionSelection.java:33-44`). Tabla de `02-game/frigost-quests/catalog.json` (`companions`).
 *
 * En combate el compañero es un luchador controlado por su dueño con el protocolo de cambio de
 * control (`SC`, `AB`, `AI`, `SL`, `Aa`, `XC`; `fight/Fight.java:2030-2060`) que ya implementa
 * `fight/control.ts` (sprint 17): aquí no hay nada propio del combate.
 */

import { useItemIntent } from "../intents/item";
import { refuse } from "../intents/login";
import type { IntentOutcome, ToggleCompanionIntent } from "../intents/types";
import type { ItemInstance, SessionState } from "../state/types";

export interface CompanionSign {
  /** Id del compañero en el catálogo de Frigost (84 a 87). */
  readonly id: number;
  readonly name: string;
  /** Plantilla del signo sellado (inactivo). */
  readonly sealed: number;
  /** Plantilla del signo activo. */
  readonly active: number;
  /** Sus 6 hechizos (`catalog.json`, `companions[].spells`). */
  readonly spells: readonly number[];
}

const spellsFrom = (first: number): readonly number[] =>
  Object.freeze([0, 1, 2, 3, 4, 5].map((i) => first + i));

/** Tabla del sprint 29 («Compañeros de Frigost»), VERIFICADA con `catalog.json`. */
export const COMPANION_SIGNS: readonly CompanionSign[] = Object.freeze([
  {
    id: 84,
    name: "Inferno",
    sealed: 172944,
    active: 172945,
    spells: spellsFrom(27242),
  },
  {
    id: 85,
    name: "Styx",
    sealed: 172946,
    active: 172947,
    spells: spellsFrom(27248),
  },
  {
    id: 86,
    name: "Mandrin",
    sealed: 172948,
    active: 172949,
    spells: spellsFrom(27254),
  },
  {
    id: 87,
    name: "Will Killson",
    sealed: 172950,
    active: 172951,
    spells: spellsFrom(27260),
  },
]);

/** Nivel del personaje con el que el servidor acepta el cambio (`FrigostQuestRuntime.java:222`). */
export const COMPANION_MIN_LEVEL = 30;
export const COMPANION_MAX_LEVEL = 200;

const BY_TEMPLATE: ReadonlyMap<number, CompanionSign> = new Map(
  COMPANION_SIGNS.flatMap((s) => [
    [s.sealed, s],
    [s.active, s],
  ]),
);

/** Signo de compañero de esa plantilla (sellado o activo), o `null`. */
export function companionSignOf(templateId: number): CompanionSign | null {
  return BY_TEMPLATE.get(templateId) ?? null;
}

/** Signo del personaje: el objeto, su compañero y si es el activo. */
export interface OwnedCompanionSign {
  readonly guid: number;
  readonly templateId: number;
  readonly companion: CompanionSign;
  readonly active: boolean;
}

type InventoryLike = { readonly items: ReadonlyMap<number, ItemInstance> };

/** El servidor solo cuenta los signos en la mochila (posición -1) y de cantidad 1. */
const usable = (item: ItemInstance): boolean =>
  item.position === -1 && item.quantity === 1;

/**
 * Signos de compañero que tiene el personaje en la mochila (sellados o activo), en el orden de la
 * tabla y, dentro de un compañero, por guid.
 */
export function companionSigns(inventory: InventoryLike): OwnedCompanionSign[] {
  const owned: OwnedCompanionSign[] = [];
  for (const item of inventory.items.values()) {
    const companion = companionSignOf(item.templateId);
    if (companion === null || !usable(item)) continue;
    owned.push({
      guid: item.guid,
      templateId: item.templateId,
      companion,
      active: item.templateId === companion.active,
    });
  }
  const order = (s: OwnedCompanionSign): number =>
    COMPANION_SIGNS.indexOf(s.companion);
  return owned.sort((a, b) => order(a) - order(b) || a.guid - b.guid);
}

/**
 * Compañero activo: el del signo activo en la mochila. Si hubiera más de uno (el servidor lo trata
 * como inventario inválido, `QuestCompanionSelection.java:28`) se toma el primero de la tabla.
 */
export function selectActiveCompanion(
  inventory: InventoryLike,
): { id: number; name: string } | null {
  const sign = companionSigns(inventory).find((s) => s.active);
  return sign === undefined
    ? null
    : { id: sign.companion.id, name: sign.companion.name };
}

/** `true` si el hechizo es de un compañero de Frigost (ids 27242 a 27265). */
export function isCompanionSpell(spellId: number): boolean {
  return COMPANION_SIGNS.some((s) => s.spells.includes(spellId));
}

/**
 * Icono suelto de un hechizo de compañero (`RC/demonis/images/sorts/compagnons/<id>.png`, en
 * `assets-out` como WebP); `lang.spells` no les da cuadro en el atlas `spellicons/up`.
 */
export function companionSpellIconPath(spellId: number): string | null {
  return isCompanionSpell(spellId)
    ? `demonis/images/sorts/compagnons/${spellId}.webp`
    : null;
}

/**
 * `toggleCompanion { guid }`: usa el signo (`useItem`, `OU<guid>|||1`). Reglas locales del servidor
 * (`FrigostQuestRuntime.java:220-222`): nivel 30 a 200, fuera de combate, sin intercambio ni
 * artesanía (los dos viven en `exchange`) y el signo en la mochila con cantidad 1.
 */
export function toggleCompanionIntent(
  state: SessionState,
  intent: ToggleCompanionIntent,
  now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (state.fight !== null) return refuse(state, "fight");
  if (state.exchange !== null) return refuse(state, "busy");
  const level = state.character.level;
  if (level < COMPANION_MIN_LEVEL || level > COMPANION_MAX_LEVEL) {
    return refuse(state, "level");
  }
  const item = state.inventory.items.get(intent.guid);
  if (item === undefined) return refuse(state, "notFound");
  if (companionSignOf(item.templateId) === null || !usable(item)) {
    return refuse(state, "invalid");
  }
  return useItemIntent(
    state,
    { type: "useItem", guid: intent.guid, quantity: 1 },
    now,
  );
}
