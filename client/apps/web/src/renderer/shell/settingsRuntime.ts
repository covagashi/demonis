/**
 * Arranque de los ajustes y de los atajos (sprint 30, T7). `bootSettings` crea el almacén sobre
 * `window.dc.store`, lo registra para los hooks de `@dc/ui`, lo carga y fija el idioma guardado.
 * `useSettingsRuntime` (raíz de la app) repinta al cambiar de idioma, mantiene el idioma al día
 * con `general.language` (también tras «Restablecer esta sección») y monta el despachador de
 * atajos con los atajos vigentes. El contexto (`shortcutContext`) sale del DOM: las ventanas y campos
 * que importan llevan `data-shortcut-context` (`chatInput`, `dialog`, `codePad`, `fm`) y el mundo
 * se reconoce por `data-world-status`.
 */

import { type Context, systemClock } from "@dc/game-core";
import {
  createSettingsStore,
  installSettingsStore,
  type SettingsBridge,
  type SettingsStore,
  setLanguage,
  syncGraphicsQuality,
  useLanguage,
  useSetting,
  useShortcut,
} from "@dc/ui";
import { useEffect } from "react";

import {
  attachShortcutDispatcher,
  type DispatcherContext,
  isTypingTarget,
} from "../shortcuts/ShortcutDispatcher";
import { attachHistoryGuard } from "./browserGuards";
import { toggleFullscreen } from "./fullscreen";

/**
 * Contextos que una ventana abierta declara con `data-shortcut-context`, de más a menos específico.
 * `dialog` va antes que `fm`: un diálogo modal tapa el taller y su `Enter` (`acceptDialog`) debe
 * ganar al `Enter` de `mergeRune`.
 */
const WINDOW_CONTEXTS = ["codePad", "dialog", "fm"] as const;

/**
 * Contexto activo de los atajos: `chatInput` con el foco dentro del campo del chat, `codePad`, `fm`
 * y `dialog` con esa ventana abierta, y `world` mientras el mundo esté visible. Las acciones de
 * combate (`passTurn`, `weaponAttack`, `showCell`) comparten `world`: su consumidor comprueba la pelea.
 */
export function shortcutContext(doc: Document = document): DispatcherContext {
  const active: Context[] = [];
  const focus = doc.activeElement;
  if (focus?.closest('[data-shortcut-context="chatInput"]') != null) {
    active.push("chatInput");
  }
  for (const context of WINDOW_CONTEXTS) {
    if (doc.querySelector(`[data-shortcut-context="${context}"]`) !== null) {
      active.push(context);
    }
  }
  if (doc.querySelector("[data-world-status]") !== null) active.push("world");
  return { active, typing: isTypingTarget(focus) };
}

export async function bootSettings(
  bridge: SettingsBridge | undefined,
): Promise<SettingsStore> {
  const store = createSettingsStore(bridge, systemClock);
  installSettingsStore(store);
  await store.load();
  setLanguage(store.get().general.language);
  // Sprint 38 (T2): tocar un ajuste gráfico suelto deja el nivel en «Personalizada».
  syncGraphicsQuality();
  return store;
}

export function useSettingsRuntime(store: SettingsStore): void {
  useLanguage();
  const language = useSetting("general.language");
  useEffect(() => setLanguage(language), [language]);
  // Sprint 55 (C2): los paneles de cristal táctiles pierden el desenfoque con la calidad baja.
  const quality = useSetting("display.quality");
  useEffect(() => {
    document.documentElement.dataset.quality = quality;
  }, [quality]);
  useEffect(() => {
    const offShortcuts = attachShortcutDispatcher({
      getShortcuts: () => store.get().shortcuts,
      getContext: () => shortcutContext(),
    });
    // Sprint 39: después del despachador, para que los atajos con `Alt+←` vayan antes.
    const offHistory = attachHistoryGuard();
    return () => {
      offShortcuts();
      offHistory();
    };
  }, [store]);
  useShortcut("fullscreen", () => toggleFullscreen(), { context: "all" });
}
