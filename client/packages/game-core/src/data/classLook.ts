/**
 * Aspecto de un personaje por clase y sexo (sprint 15 T7): gfx del cuerpo y `ActorLook` para la
 * vista previa de las pantallas de personajes y de creación.
 */

import type {
  ActorLang,
  ActorLook,
  LookColors,
  ResolvedAccessory,
} from "../actors/types";
import type { CharacterListItem } from "../selectors/preGame";

/**
 * Clases modernas: `ModernClassVisualRegistry.java:11-66` (`resolvePlayerGfxId`), `[masculino,
 * femenino]` por clase.
 */
const MODERN_GFX: Readonly<Record<number, readonly [number, number]>> = {
  21: [31405, 31407],
  22: [31437, 31438],
  23: [31663, 31664],
  24: [33179, 33180],
  25: [33285, 33286],
  26: [33498, 33499],
  27: [33221, 33633],
};

/** Clases del juego: 1 a 12 y las modernas 21 a 27 (`ModernClassRegistry.java:20-26`). */
export const CLASS_IDS: readonly number[] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 21, 22, 23, 24, 25, 26, 27,
];

/** Gfx del cuerpo: `clase * 10 + sexo` (Player.java) o el de la tabla moderna. */
export function classGfx(classId: number, sex: number): number {
  const modern = MODERN_GFX[classId];
  if (modern !== undefined) return modern[sex === 1 ? 1 : 0];
  return classId * 10 + (sex === 1 ? 1 : 0);
}

/** Clase y sexo de un gfx de personaje, o `null` si no es de ninguna clase. */
export function classOfGfx(
  gfx: number,
): { classId: number; sex: number } | null {
  for (const [id, pair] of Object.entries(MODERN_GFX)) {
    const sex = pair.indexOf(gfx);
    if (sex !== -1) return { classId: Number(id), sex };
  }
  const classId = Math.floor(gfx / 10);
  const sex = gfx % 10;
  if (classId >= 1 && classId <= 12 && sex <= 1) return { classId, sex };
  return null;
}

const NO_ACCESSORIES: readonly (ResolvedAccessory | null)[] = [
  null,
  null,
  null,
  null,
  null,
];

function look(
  gfxId: number,
  colors: LookColors,
  accessories = NO_ACCESSORIES,
): ActorLook {
  return {
    gfxId,
    scaleX: 100,
    scaleY: 100,
    colors,
    accessories,
    mount: null,
    noFlip: false,
  };
}

/** Muñeco de la creación: la clase y el sexo elegidos con sus tres colores (`null` = original). */
export function creationLook(
  classId: number,
  sex: number,
  colors: LookColors,
): ActorLook {
  return look(classGfx(classId, sex), colors);
}

/**
 * Muñeco de un personaje de `ALK`: su gfx, sus colores y los accesorios resueltos con el lang de
 * objetos (un accesorio que el lang no conoce deja el hueco vacío).
 */
export function characterLook(
  item: CharacterListItem,
  lang: ActorLang,
): ActorLook {
  const accessories = item.accessories.map(
    (templateId): ResolvedAccessory | null => {
      if (templateId <= 0) return null;
      const found = lang.itemLook(templateId);
      return found === null
        ? null
        : { templateId, symbol: `${found.type}_${found.gfx}`, frame: null };
    },
  );
  const padded = [0, 1, 2, 3, 4].map((i) => accessories[i] ?? null);
  return look(item.gfx, item.colors, padded);
}
