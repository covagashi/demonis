/**
 * Arranque de los ajustes y de los atajos (sprint 30, T7). `bootSettings` crea el almacén sobre
 * `window.dc.store`, lo registra para los hooks de `@dc/ui`, lo carga y fija el idioma guardado.
 * `useSettingsRuntime` (raíz de la app) repinta al cambiar de idioma, mantiene el idioma al día
 * con `general.language` (también tras «Restablecer esta sección») y monta el despachador de
 * atajos con los atajos vigentes. El contexto es el mínimo (`world`; `typing` por el foco): T6 lo
 * refinará con los diálogos, el chat y el panel de código.
 */

import { systemClock } from "@dc/game-core";
import {
  createSettingsStore,
  installSettingsStore,
  type SettingsBridge,
  type SettingsStore,
  setLanguage,
  useLanguage,
  useSetting,
} from "@dc/ui";
import { useEffect } from "react";

import {
  attachShortcutDispatcher,
  isTypingTarget,
} from "../shortcuts/ShortcutDispatcher";

export async function bootSettings(
  bridge: SettingsBridge | undefined,
): Promise<SettingsStore> {
  const store = createSettingsStore(bridge, systemClock);
  installSettingsStore(store);
  await store.load();
  setLanguage(store.get().general.language);
  return store;
}

export function useSettingsRuntime(store: SettingsStore): void {
  useLanguage();
  const language = useSetting("general.language");
  useEffect(() => setLanguage(language), [language]);
  useEffect(
    () =>
      attachShortcutDispatcher({
        getShortcuts: () => store.get().shortcuts,
        getContext: () => ({
          active: ["world"],
          typing: isTypingTarget(document.activeElement),
        }),
      }),
    [store],
  );
}
