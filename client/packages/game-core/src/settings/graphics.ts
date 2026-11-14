/**
 * Niveles gráficos (sprint 38, T2): qué valores pone cada nivel y cómo se elige el nivel con la
 * primera medida de fps. Sin DOM: el renderer mide y escribe los ajustes.
 */

import type { CombatSettings, DisplaySettings } from "./schema";

/** Ajustes que fija un nivel. Tocar cualquiera a mano pasa `display.quality` a `custom`. */
export interface GraphicsPreset {
  readonly fpsCap: DisplaySettings["fpsCap"];
  readonly renderScale: DisplaySettings["renderScale"];
  readonly decorAnimations: boolean;
  readonly dayNight: boolean;
  readonly textureMemory: DisplaySettings["textureMemory"];
  readonly spellEffects: CombatSettings["spellEffects"];
}

export type GraphicsTier = "low" | "medium" | "high";

export const GRAPHICS_PRESETS: Readonly<Record<GraphicsTier, GraphicsPreset>> =
  Object.freeze({
    low: Object.freeze({
      // Sprint 56: 60 como los demás. Con 30, el mundo se quedaba en 30 (o en 20 con la máquina
      // cargada) aunque el equipo diera para más; donde no da, el tope no frena nada.
      fpsCap: 60,
      renderScale: 0.5,
      decorAnimations: false,
      dayNight: false,
      textureMemory: 128,
      spellEffects: false,
    }),
    medium: Object.freeze({
      fpsCap: 60,
      renderScale: 0.75,
      decorAnimations: true,
      dayNight: true,
      textureMemory: 256,
      spellEffects: true,
    }),
    high: Object.freeze({
      fpsCap: 60,
      renderScale: 1,
      decorAnimations: true,
      dayNight: true,
      textureMemory: 512,
      spellEffects: true,
    }),
  });

/** Rutas de los ajustes que forman un nivel (para saber cuándo pasar a `custom`). */
export const GRAPHICS_PRESET_PATHS = [
  "display.fpsCap",
  "display.renderScale",
  "display.decorAnimations",
  "display.dayNight",
  "display.textureMemory",
  "combat.spellEffects",
] as const;

/** Duración de la primera medida, con el mapa ya dibujado. */
export const QUALITY_PROBE_MS = 5000;

/**
 * Nivel para una media de `fps` medida con los valores por defecto (resolución completa, tope de
 * 60): 50 o más, alto; de 30 a 50, medio; menos, bajo.
 */
export function tierForFps(fps: number): GraphicsTier {
  if (!Number.isFinite(fps) || fps < 30) return "low";
  return fps < 50 ? "medium" : "high";
}

/** Valores de `display` y `combat` que pone `tier`. */
export function presetSettings(tier: GraphicsTier): {
  display: Pick<
    DisplaySettings,
    | "fpsCap"
    | "renderScale"
    | "decorAnimations"
    | "dayNight"
    | "textureMemory"
    | "quality"
  >;
  combat: Pick<CombatSettings, "spellEffects">;
} {
  const p = GRAPHICS_PRESETS[tier];
  return {
    display: {
      fpsCap: p.fpsCap,
      renderScale: p.renderScale,
      decorAnimations: p.decorAnimations,
      dayNight: p.dayNight,
      textureMemory: p.textureMemory,
      quality: tier,
    },
    combat: { spellEffects: p.spellEffects },
  };
}

/** El nivel cuyos valores coinciden con los actuales, o `custom`. */
export function matchingTier(
  display: Pick<
    DisplaySettings,
    "fpsCap" | "renderScale" | "decorAnimations" | "dayNight" | "textureMemory"
  >,
  combat: Pick<CombatSettings, "spellEffects">,
): GraphicsTier | "custom" {
  for (const tier of ["low", "medium", "high"] as const) {
    const p = GRAPHICS_PRESETS[tier];
    if (
      p.fpsCap === display.fpsCap &&
      p.renderScale === display.renderScale &&
      p.decorAnimations === display.decorAnimations &&
      p.dayNight === display.dayNight &&
      p.textureMemory === display.textureMemory &&
      p.spellEffects === combat.spellEffects
    ) {
      return tier;
    }
  }
  return "custom";
}
