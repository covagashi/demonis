/**
 * Ajustes locales del chat (sprint 16, revisión final): si ya se mostró el aviso de desmarcar el
 * general y si se ve la hora `[hh:mm]` en cada línea (apagada por defecto). Viven en la clave
 * `settings` del almacén (C2), mezclados con el resto del blob como `rememberedAccount`, así que
 * el aviso no vuelve tras cada remontaje del panel ni al reiniciar. Sin almacén (pruebas, vista
 * previa) se quedan en memoria.
 */

import { useSyncExternalStore } from "react";

export interface ChatSettings {
  /** El aviso de «el general sigue siendo visible para los demás» ya se enseñó. */
  generalWarned: boolean;
  /** Hora en cada línea. */
  showTime: boolean;
}

interface Store {
  get<T>(key: "settings"): Promise<T | undefined>;
  set<T>(key: "settings", value: T): Promise<void>;
}

const DEFAULTS: ChatSettings = { generalWarned: false, showTime: false };

let current: ChatSettings = DEFAULTS;
let store: Store | undefined;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of [...listeners]) listener();
}

/** Lee `settings.chat` del almacén y avisa a los suscriptores. Seguro si el almacén falla. */
export async function hydrateChatSettings(
  source: Store | undefined,
): Promise<void> {
  store = source;
  try {
    const blob = await source?.get<Record<string, unknown>>("settings");
    const chat = blob?.chat as Partial<ChatSettings> | undefined;
    current = {
      generalWarned: chat?.generalWarned === true,
      showTime: chat?.showTime === true,
    };
    emit();
  } catch {
    // Sin almacén legible se queda con los valores por defecto.
  }
}

export function setChatSettings(patch: Partial<ChatSettings>): void {
  current = { ...current, ...patch };
  emit();
  const target = store;
  if (target === undefined) return;
  void (async () => {
    try {
      const blob =
        (await target.get<Record<string, unknown>>("settings")) ?? {};
      await target.set("settings", { ...blob, chat: current });
    } catch {
      // No se persiste; el ajuste sigue vivo en memoria.
    }
  })();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useChatSettings(): ChatSettings {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => current,
  );
}

/** Solo para pruebas: vuelve a los valores por defecto y suelta el almacén. */
export function resetChatSettings(): void {
  current = DEFAULTS;
  store = undefined;
  emit();
}
