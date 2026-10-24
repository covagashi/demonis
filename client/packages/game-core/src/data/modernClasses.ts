/**
 * Clases modernas de Demonis (ids 21 a 27), que no están en el lang (sprint 15 T5). Ids según
 * `feature/modernclass/ModernClassRegistry.java:20-26`.
 *
 * Nombres y descripciones PROVISIONALES (pregunta abierta 1 del sprint 15, impacto bajo): se
 * cambian aquí. `original` es el nombre oficial en francés/inglés.
 *
 * Sprint 28 T5: gfx del cuerpo y de las entidades especiales según
 * `feature/modernclass/ModernClassVisualRegistry.java:11-49`; `assetKey` y `visualFallbackClass`
 * según la tabla `demonis_login.demonis_modern_class_registry` (columnas `asset_key` y
 * `visual_fallback_class_id`, leídas por `database/statics/data/ModernClassRegistryData.java:35-52`).
 */

/** Gfx del cuerpo por sexo (`sex` 1 = mujer, `ModernClassVisualRegistry.java:54-72`). */
export interface ModernClassGfx {
  readonly male: number;
  readonly female: number;
}

export interface ModernClass {
  id: number;
  original: string;
  name: string;
  /** Descripción corta (equivalente a `G[id].sd` de las clases 1 a 12). */
  description: string;
  /** `asset_key` del registro de clases modernas (`roublard`, `zobal`...). */
  assetKey: string;
  gfx: ModernClassGfx;
  /** Clase clásica (1 a 12) que el servidor usa de respaldo visual (`visual_fallback_class_id`). */
  visualFallbackClass: number;
  /**
   * Entidades especiales de la clase, nombre a gfx. Casi todas son `clips/sprites/<gfx>.swf`
   * (salida `sprites/<gfx>/`); las de `SPELL_CLIP_ENTITIES` son clips de hechizo
   * (`clips/spells/<gfx>.swf`, salida `spells/<gfx>/`).
   */
  entities: Readonly<Record<string, number>>;
}

export const MODERN_CLASSES: readonly ModernClass[] = [
  {
    id: 21,
    original: "Roublard",
    name: "Tymador",
    description: "Especialista en bombas y en el combate cuerpo a cuerpo.",
    assetKey: "roublard",
    gfx: { male: 31405, female: 31407 },
    visualFallbackClass: 4,
    // `ModernClassVisualRegistry.java:14-18`
    entities: {
      roublabot: 31519,
      bombWater: 31561,
      bombFire: 31562,
      bombAir: 31563,
      bombEarth: 32865,
    },
  },
  {
    id: 22,
    original: "Zobal",
    name: "Zobal",
    description: "Guerrero enmascarado que cambia de estilo según su máscara.",
    assetKey: "zobal",
    gfx: { male: 31437, female: 31438 },
    visualFallbackClass: 11,
    // `:24`
    entities: { grimacingMask: 34754 },
  },
  {
    id: 23,
    original: "Steamer",
    name: "Steamer",
    description: "Maestro de las torretas y del vapor, a media distancia.",
    assetKey: "steamer",
    gfx: { male: 31663, female: 31664 },
    visualFallbackClass: 3,
    // `:28-30`
    entities: { tactirelle: 31926, gardienne: 31928, harponneuse: 31930 },
  },
  {
    id: 24,
    original: "Eliotrope",
    name: "Selotrop",
    description: "Manipula portales para desplazarse y golpear a distancia.",
    assetKey: "eliotrope",
    gfx: { male: 33179, female: 33180 },
    visualFallbackClass: 5,
    // `:34`
    entities: { portal: 33092 },
  },
  {
    id: 25,
    original: "Huppermage",
    name: "Hipermago",
    description: "Domina los cuatro elementos con hechizos de gran alcance.",
    assetKey: "huppermage",
    gfx: { male: 33285, female: 33286 },
    visualFallbackClass: 1,
    // `:38-41`
    entities: {
      runeWater: 33405,
      runeFire: 33406,
      runeAir: 33407,
      runeEarth: 33408,
    },
  },
  {
    id: 26,
    original: "Ouginak",
    name: "Uginak",
    description: "Combatiente salvaje que se vuelve más fuerte con la sangre.",
    assetKey: "ouginak",
    gfx: { male: 33498, female: 33499 },
    visualFallbackClass: 6,
    // `:44`
    entities: { roquet: 33907 },
  },
  {
    id: 27,
    original: "Forgelance",
    name: "Forjalanza",
    description: "Guerrero de lanza que forja su arma durante el combate.",
    assetKey: "forgelance",
    gfx: { male: 33221, female: 33633 },
    visualFallbackClass: 8,
    // `:47-48`: el servidor usa la copia Demonis 37139, no la fuente 7139
    entities: { spear: 37139 },
  },
];

/**
 * Entidades que no son sprites sino clips de hechizo: el portal del Eliotrope y las runas del
 * Huppermage (`*_PLACEHOLDER` y `HUPPERMAGE_RUNE_*`). En el retrocliente solo existen como
 * `clips/spells/{33092,33405..33408}.swf`; no hay `clips/sprites/<gfx>.swf` para ellos.
 */
export const SPELL_CLIP_ENTITIES: ReadonlySet<number> = new Set([
  33092, 33405, 33406, 33407, 33408,
]);

/** Piel de celda del muro del Roublard (`ROUBLARD_WALL_CELL_SKIN`, `:19`), para `GDC`. */
export const ROUBLARD_WALL_CELL_SKIN = "Haaaaaaaaa3005;";

/** Una clase moderna por id, o `undefined` si no lo es. */
export function modernClassById(id: number): ModernClass | undefined {
  return MODERN_CLASSES.find((c) => c.id === id);
}

/**
 * Gfx del cuerpo de un jugador: el de la tabla si la clase es moderna (mujer si `sex === 1`,
 * hombre en cualquier otro caso) y `fallback` si no lo es. Igual que
 * `ModernClassVisualRegistry.resolvePlayerGfxId` (`ModernClassVisualRegistry.java:54-72`).
 */
export function resolvePlayerGfx(
  classId: number,
  sex: number,
  fallback: number,
): number {
  const modern = modernClassById(classId);
  if (modern === undefined) return fallback;
  return sex === 1 ? modern.gfx.female : modern.gfx.male;
}
