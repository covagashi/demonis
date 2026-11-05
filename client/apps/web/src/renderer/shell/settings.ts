/**
 * Clave `settings` del almacén (C2) vista desde el login: solo `rememberedAccount`. Se mezcla con
 * lo que haya (el sprint 30 guarda ahí sus ajustes) y nunca contiene la contraseña.
 */

import type { LoginSettings } from "./ShellContext";

export interface SettingsStore {
  get<T>(key: "settings"): Promise<T | undefined>;
  set<T>(key: "settings", value: T): Promise<void>;
}

type SettingsBlob = Record<string, unknown>;

const ACCOUNT_RE = /^[a-zA-Z0-9_@.-]{3,40}$/;

export async function loadLoginSettings(
  store: SettingsStore | undefined,
): Promise<LoginSettings> {
  try {
    const blob = await store?.get<SettingsBlob>("settings");
    const name = blob?.rememberedAccount;
    return {
      rememberedAccount:
        typeof name === "string" && ACCOUNT_RE.test(name) ? name : null,
    };
  } catch {
    return { rememberedAccount: null };
  }
}

export async function saveLoginSettings(
  store: SettingsStore | undefined,
  settings: LoginSettings,
): Promise<void> {
  if (store === undefined) return;
  try {
    const blob = (await store.get<SettingsBlob>("settings")) ?? {};
    await store.set("settings", {
      ...blob,
      rememberedAccount: settings.rememberedAccount,
    });
  } catch {
    // Sin almacén escribible no se recuerda nada; el login sigue funcionando.
  }
}
