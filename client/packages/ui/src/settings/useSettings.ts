/**
 * Hooks de ajustes (sprint 30, T3) sobre `useSyncExternalStore`. La app registra el almacén real
 * con `installSettingsStore`; sin ninguno (tests, catálogo) se usan los defectos en memoria.
 */

import {
  type SettingPath,
  type SettingsSection,
  type SettingsV1,
  type SettingValue,
  systemClock,
} from "@dc/game-core";
import { useSyncExternalStore } from "react";

import {
  createSettingsStore,
  type SetResult,
  type SettingsStatus,
  type SettingsStore,
} from "./store";

let installed: SettingsStore | undefined;
let fallback: SettingsStore | undefined;
const listeners = new Set<() => void>();
let detach: (() => void) | undefined;

function attach(): void {
  detach?.();
  detach = current().subscribe(emit);
}

function current(): SettingsStore {
  fallback ??= createSettingsStore(undefined, systemClock);
  return installed ?? fallback;
}

function emit(): void {
  for (const l of [...listeners]) l();
}

/** Registra el almacén que usan los hooks; `undefined` vuelve a los defectos en memoria. */
export function installSettingsStore(store: SettingsStore | undefined): void {
  installed = store;
  attach();
  emit();
}

function subscribe(listener: () => void): () => void {
  if (detach === undefined) attach();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getIn(settings: SettingsV1, path: string): unknown {
  let value: unknown = settings;
  for (const part of path.split(".")) {
    if (typeof value !== "object" || value === null) return undefined;
    value = (value as Record<string, unknown>)[part];
  }
  return value;
}

/** Ajustes vigentes para código que no es React (el almacén instalado o los defectos). */
export function getSettings(): SettingsV1 {
  return current().get();
}

/** Avisa de cada cambio de ajustes (o de almacén instalado). Devuelve la baja. */
export function subscribeSettings(listener: () => void): () => void {
  return subscribe(listener);
}

export function useSettings(): SettingsV1 {
  return useSyncExternalStore(
    subscribe,
    () => current().get(),
    () => current().get(),
  );
}

export function useSetting<P extends SettingPath>(path: P): SettingValue<P> {
  const read = () => getIn(current().get(), path) as SettingValue<P>;
  return useSyncExternalStore(subscribe, read, read);
}

/** Estado de la carga: fichero corrupto y errores de lectura (aviso de la pestaña General). */
export function useSettingsStatus(): SettingsStatus {
  return useSyncExternalStore(
    subscribe,
    () => current().status(),
    () => current().status(),
  );
}

export function setSetting<P extends SettingPath>(
  path: P,
  value: SettingValue<P>,
): SetResult {
  return current().set(path, value);
}

/** Vuelve a los defectos una sección (botón «Restablecer esta sección» de Opciones). */
export function resetSettings(section?: SettingsSection): void {
  current().reset(section);
}
