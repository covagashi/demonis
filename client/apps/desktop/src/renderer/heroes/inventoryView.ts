/**
 * Héroes con sus objetos resueltos con el lang para `InventoriesTab` (sprint 20, T12): nombre
 * (`items.I.u[id].n`), nivel (`.l`) y categoría (tipo `.t` con su nombre en `items.I.t[tipo].n`).
 */

import type {
  HeroSessionView,
  ItemInstance,
  LangData,
  SessionState,
} from "@dc/game-core";
import type { InventoriesTabHero, InventoriesTabItem } from "@dc/ui";

import { itemName, itemTypeName } from "../hud/langLookup";

type Rec = Readonly<Record<string, unknown>>;

function templateOf(lang: LangData, templateId: number): Rec | null {
  const units = (lang.items as Rec | undefined)?.I as Rec | undefined;
  const unit = (units?.u as Rec | undefined)?.[String(templateId)];
  return typeof unit === "object" && unit !== null ? (unit as Rec) : null;
}

function itemView(lang: LangData, item: ItemInstance): InventoriesTabItem {
  const template = templateOf(lang, item.templateId);
  const type = template?.t;
  const level = template?.l;
  const typeName = itemTypeName(lang, item.templateId);
  return {
    guid: item.guid,
    templateId: item.templateId,
    quantity: item.quantity,
    position: item.position,
    name: itemName(lang, item.templateId) ?? `#${item.templateId}`,
    level: typeof level === "number" ? level : 1,
    category: typeof type === "number" ? String(type) : "unknown",
    categoryLabel: typeName ?? "Otros",
    rarity: item.rarity.tier,
  };
}

/** Sesiones conectadas con personaje y su inventario (solo lectura del estado). */
export function inventoryHeroes(
  sessions: readonly HeroSessionView[],
  stateOf: (id: HeroSessionView["id"]) => SessionState | null,
  lang: LangData,
): InventoriesTabHero[] {
  const heroes: InventoriesTabHero[] = [];
  for (const session of sessions) {
    if (session.status !== "connected" || session.character === null) continue;
    const state = stateOf(session.id);
    if (state === null) continue;
    heroes.push({
      id: session.id,
      name: session.character.name,
      mapId: state.map?.id ?? null,
      inFight: session.fight,
      items: [...state.inventory.items.values()].map((item) =>
        itemView(lang, item),
      ),
    });
  }
  return heroes;
}
