/**
 * Huecos de equipo del muñeco (sprint 21, T6; maqueta v9, `ventanas.js` `SLOTS`). `position` es la
 * del servidor (`OM`): 0 amuleto, 1 arma, 2 y 4 anillos, 3 cinturón, 5 botas, 6 sombrero, 7 capa,
 * 8 mascota, 9 a 14 dofus, 15 escudo. `x` e `y` son unidades lógicas dentro del muñeco (270 de ancho).
 */

import type { I18nKey } from "../../i18n";

export interface EquipSlotDef {
  position: number;
  label: I18nKey;
  x: number;
  y: number;
  dofus: boolean;
}

function slot(
  position: number,
  label: I18nKey,
  x: number,
  y: number,
  dofus = false,
): EquipSlotDef {
  return { position, label, x, y, dofus };
}

export const EQUIPMENT_SLOTS: readonly EquipSlotDef[] = [
  slot(6, "inventory.slot.hat", 10, 10),
  slot(0, "inventory.slot.amulet", 10, 70),
  slot(2, "inventory.slot.ring", 10, 130),
  slot(3, "inventory.slot.belt", 10, 190),
  slot(5, "inventory.slot.boots", 10, 250),
  slot(7, "inventory.slot.cape", 204, 10),
  slot(1, "inventory.slot.weapon", 204, 70),
  slot(4, "inventory.slot.ring", 204, 130),
  slot(15, "inventory.slot.shield", 204, 190),
  slot(8, "inventory.slot.pet", 204, 250),
  ...[9, 10, 11, 12, 13, 14].map((position, i) =>
    slot(position, "inventory.slot.dofus", 8 + i * 43, 326, true),
  ),
];

/** Pestañas de categoría: supertipo del lang (`I.t[tipo].t`); `equipment` = tiene posiciones. */
export type BagCategory = "all" | "equipment" | "misc" | "resources" | "quest";

export const BAG_CATEGORIES: readonly BagCategory[] = [
  "all",
  "equipment",
  "misc",
  "resources",
  "quest",
];

/** Supertipos de las pestañas fijas (maqueta v9: Varios 6, Recursos 9, Misión 14). */
export const SUPERTYPE_OF_CATEGORY: Readonly<
  Partial<Record<BagCategory, number>>
> = { misc: 6, resources: 9, quest: 14 };

/** Supertipo de consumibles: el doble clic los usa. */
export const CONSUMABLE_SUPERTYPE = 6;

/** Efecto 987 «Lié à» (`Constant.STATS_OWNER_1`): el objeto está vinculado a un personaje. */
export const OWNER_EFFECT = 987;
