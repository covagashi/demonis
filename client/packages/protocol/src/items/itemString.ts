/**
 * Objeto de inventario con la firma exacta del sprint 21 (T2), fijada por el sprint 20 (T1) para
 * que `InventoryState.items` y el intercambio entre héroes la usen ya. `parseItemString` y
 * `parseItemList` (guid, plantilla, cantidad y posición en hex; rareza en decimal; sin el
 * pseudoefecto `f186`) los escribe el sprint 20, T4 (`object/GameObject.java:867-874`).
 */

/** Efecto de un objeto: `<id hex>#<p1>#<p2>#<p3>#<dados>`; lo que falta queda ausente. */
export interface ItemEffect {
  id: number;
  p1?: number;
  p2?: number;
  p3?: number | string;
  dice?: string;
}

/** Rareza: el sexto campo manda; si falta, el efecto `f186`. `tier` 0 a 3. */
export interface ItemRarity {
  raw: number;
  tier: 0 | 1 | 2 | 3;
}

/** Objeto ya interpretado. `position` es `-1` si no está equipado. */
export interface ItemInstance {
  guid: number;
  templateId: number;
  quantity: number;
  position: number;
  effects: ItemEffect[];
  rarity: ItemRarity;
  /** Bloque original, sin el `;` final. */
  raw: string;
}
