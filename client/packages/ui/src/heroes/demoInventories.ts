/**
 * Datos de prueba de la pestaña «Inventarios» (sprint 20, T12): dos héroes del equipo de prueba en
 * el mismo mapa. Solo para historias, tests y las capturas de `heroes-ii.spec.ts`.
 */

import type { TransferProgress } from "@dc/game-core";

import type { InventoriesTabHero, InventoriesTabItem } from "./InventoriesTab";

const CATEGORIES: Readonly<Record<string, string>> = {
  resource: "Recurso",
  potion: "Poción",
  weapon: "Arma",
  ring: "Anillo",
  hat: "Sombrero",
};

let nextGuid = 100;

function item(
  name: string,
  templateId: number,
  category: keyof typeof CATEGORIES,
  level: number,
  quantity: number,
  rarity: 0 | 1 | 2 | 3 = 0,
  position = -1,
): InventoriesTabItem {
  nextGuid += 1;
  return {
    guid: nextGuid,
    templateId,
    quantity,
    position,
    name,
    level,
    category,
    categoryLabel: CATEGORIES[category] ?? category,
    rarity,
  };
}

const LOOT_UN: readonly InventoriesTabItem[] = [
  item("Trigo", 289, "resource", 1, 148),
  item("Cebada", 400, "resource", 1, 62),
  item("Lino", 421, "resource", 1, 35),
  item("Hierro", 312, "resource", 20, 12, 1),
  item("Cobre", 441, "resource", 10, 240),
  item("Ortiga", 254, "resource", 5, 18),
  item("Poción de Curación", 548, "potion", 1, 9),
  item("Poción de Velocidad", 549, "potion", 12, 4, 1),
  item("Espada del Bosque", 802, "weapon", 30, 1, 2),
  item("Daga de Hierro", 803, "weapon", 18, 1),
  item("Arco de Fresno", 804, "weapon", 22, 1, 1),
  item("Anillo del Aprendiz", 1011, "ring", 5, 1),
  item("Anillo de Fuego", 1012, "ring", 40, 1, 3),
  item("Sombrero de Paja", 1301, "hat", 3, 1),
  item("Pluma de Piou", 6900, "resource", 1, 73),
  item("Pétalo de Rosa", 6901, "resource", 1, 24),
  item("Agua", 1782, "resource", 1, 7),
  item("Pan de Trigo", 1737, "potion", 1, 30),
  item("Mineral de Plata", 313, "resource", 30, 5, 1),
  item("Hacha de Piedra", 805, "weapon", 8, 1),
  item("Anillo de Hierro", 1013, "ring", 15, 1),
  item("Piel de Jabalí", 6902, "resource", 6, 11),
  item("Tela Gruesa", 6903, "resource", 14, 3, 1),
  item("Cinta Roja", 1302, "hat", 9, 1),
  item("Capa equipada", 1303, "hat", 12, 1, 0, 7),
];

const MULLY: readonly InventoriesTabItem[] = [
  item("Trigo", 289, "resource", 1, 20),
  item("Poción de Curación", 548, "potion", 1, 3),
];

/** Mully (`h1`) y Loot-Un (`h2`), en el mismo mapa y fuera de combate. */
export const DEMO_INVENTORY_HEROES: readonly InventoriesTabHero[] = [
  { id: "h2", name: "Loot-Un", mapId: 7411, inFight: false, items: LOOT_UN },
  { id: "h1", name: "Mully", mapId: 7411, inFight: false, items: MULLY },
];

/** Transferencia a medias: 3 de 5 pilas, poniendo objetos. */
export const DEMO_INVENTORY_PROGRESS: TransferProgress = {
  busy: true,
  stage: "add",
  done: 3,
  total: 5,
  error: null,
  diagnostic: null,
};
