/**
 * Niveles gráficos en la UI (sprint 38, T2): aplicar un nivel y mantener `display.quality` al día
 * cuando se toca un ajuste suelto. Los valores de cada nivel están en `@dc/game-core`
 * (`settings/graphics.ts`).
 */

import { type GraphicsTier, matchingTier, presetSettings } from "@dc/game-core";

import { getSettings, setSetting, subscribeSettings } from "./useSettings";

/** Escribe los valores de `tier` y, el último, `display.quality`. */
export function applyGraphicsTier(tier: GraphicsTier): void {
  const { display, combat } = presetSettings(tier);
  setSetting("display.fpsCap", display.fpsCap);
  setSetting("display.renderScale", display.renderScale);
  setSetting("display.decorAnimations", display.decorAnimations);
  setSetting("display.dayNight", display.dayNight);
  setSetting("display.textureMemory", display.textureMemory);
  setSetting("combat.spellEffects", combat.spellEffects);
  setSetting("display.quality", display.quality);
}

/**
 * Con un nivel elegido, `display.quality` sigue a los valores: el nivel que coincida o `custom`.
 * En `auto` no hace nada (la primera medida escribe el nivel al final). Devuelve la baja.
 */
export function syncGraphicsQuality(): () => void {
  return subscribeSettings(() => {
    const { display, combat } = getSettings();
    if (display.quality === "auto") return;
    const tier = matchingTier(display, combat);
    if (tier !== display.quality) setSetting("display.quality", tier);
  });
}
