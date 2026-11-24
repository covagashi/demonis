/**
 * Carga compartida de `demonis/achievements/texts.es.json` (sprint 63, T8) para la ventana de
 * logros, la búsqueda en español y el aviso de desbloqueo en el chat.
 */

import { type AchievementTexts, parseAchievementTexts } from "@dc/game-core";
import { useEffect, useState } from "react";

const textsCache = new Map<string, Promise<AchievementTexts | null>>();

/** `demonis/achievements/texts.es.json`; `null` si no se puede leer. */
export function loadAchievementTexts(
  assetsBaseUrl: string,
): Promise<AchievementTexts | null> {
  let promise = textsCache.get(assetsBaseUrl);
  if (promise === undefined) {
    promise = fetch(`${assetsBaseUrl}demonis/achievements/texts.es.json`)
      .then(async (r) => (r.ok ? parseAchievementTexts(await r.json()) : null))
      .catch(() => null);
    textsCache.set(assetsBaseUrl, promise);
  }
  return promise;
}

/**
 * Textos traducidos de logros; `undefined` mientras se cargan y `null` si no hay URL base o el
 * fichero no está disponible.
 */
export function useAchievementTexts(
  assetsBaseUrl: string | undefined,
): AchievementTexts | null | undefined {
  const [state, setState] = useState<{
    base: string;
    texts: AchievementTexts | null;
  } | null>(null);
  useEffect(() => {
    if (assetsBaseUrl === undefined) return;
    let alive = true;
    void loadAchievementTexts(assetsBaseUrl).then((texts) => {
      if (alive) setState({ base: assetsBaseUrl, texts });
    });
    return () => {
      alive = false;
    };
  }, [assetsBaseUrl]);
  if (assetsBaseUrl === undefined) return null;
  if (state === null || state.base !== assetsBaseUrl) return undefined;
  return state.texts;
}
