/**
 * Almacén de ajustes (sprint 30, T3). Carga `settings` de `window.dc.store` una vez, valida cada
 * cambio con `parseSettings` y escribe agrupando con un retardo de 300 ms. Los ajustes son
 * globales (sin sesión). Un fichero corrupto deja los defectos, avisa por `corrupt` y no se
 * sobrescribe nunca.
 */

import {
  type Clock,
  DEFAULT_SETTINGS,
  type HeroesControls,
  parseSettings,
  type SettingPath,
  type SettingsError,
  type SettingsSection,
  type SettingsV1,
  type SettingValue,
  type TimerHandle,
} from "@dc/game-core";

/** Mitad `store` del puente C2 (`window.dc`), lo único que necesita el almacén. */
export interface SettingsBridge {
  store: {
    get<T>(key: "settings"): Promise<T | undefined>;
    set<T>(key: "settings", value: T): Promise<void>;
  };
}

export interface SettingsStatus {
  readonly loaded: boolean;
  /** El fichero está corrupto: se usan los defectos y no se escribe. */
  readonly corrupt: boolean;
  /** Errores de la carga (valores que volvieron a su defecto). */
  readonly errors: readonly SettingsError[];
}

export type SetResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly error: SettingsError };

export interface SettingsStore {
  load(): Promise<void>;
  get(): SettingsV1;
  status(): SettingsStatus;
  readonly corrupt: boolean;
  readonly errors: readonly SettingsError[];
  subscribe(listener: () => void): () => void;
  set<P extends SettingPath>(path: P, value: SettingValue<P>): SetResult;
  /** Vuelve a los defectos una sección o, sin argumento, todo salvo la cuenta recordada. */
  reset(section?: SettingsSection): void;
  /** Escribe ya lo pendiente (cierre de la app). */
  flush(): Promise<void>;
}

export const WRITE_DELAY_MS = 300;

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function errorCode(err: unknown): string {
  return err instanceof Error ? err.message : "";
}

/** Copia con `value` en `path`, o `null` si la ruta no existe en el esquema. */
function withValue(
  settings: SettingsV1,
  path: string,
  value: unknown,
): SettingsV1 | null {
  const parts = path.split(".");
  const [head, key] = parts;
  const base = settings as unknown as Obj;
  if (parts.length === 1) {
    if (head !== "shortcuts" && head !== "rememberedAccount") return null;
    return { ...settings, [head]: value } as SettingsV1;
  }
  if (parts.length !== 2 || head === undefined || key === undefined) {
    return null;
  }
  const section = base[head];
  if (!isObj(section) || head === "version") return null;
  if (!(key in section)) return null;
  return { ...settings, [head]: { ...section, [key]: value } } as SettingsV1;
}

export function createSettingsStore(
  bridge: SettingsBridge | undefined,
  clock: Clock,
  heroesControls?: HeroesControls,
): SettingsStore {
  const listeners = new Set<() => void>();
  let settings: SettingsV1 = DEFAULT_SETTINGS;
  let status: SettingsStatus = {
    loaded: bridge === undefined,
    corrupt: false,
    errors: [],
  };
  let loading: Promise<void> | undefined;
  let timer: TimerHandle | undefined;
  let writing: Promise<void> = Promise.resolve();

  const emit = () => {
    for (const l of [...listeners]) l();
  };
  const setStatus = (patch: Partial<SettingsStatus>) => {
    status = { ...status, ...patch };
  };

  function load(): Promise<void> {
    if (bridge === undefined) return Promise.resolve();
    loading ??= (async () => {
      try {
        const raw = await bridge.store.get<unknown>("settings");
        const parsed = parseSettings(raw, heroesControls);
        settings = parsed.settings;
        setStatus({ loaded: true, errors: parsed.errors });
      } catch (err) {
        setStatus({ loaded: true, corrupt: errorCode(err) === "corrupt" });
      }
      emit();
    })();
    return loading;
  }

  async function write(): Promise<void> {
    if (bridge === undefined || status.corrupt || !status.loaded) return;
    const snapshot = settings;
    try {
      const fresh = await bridge.store.get<unknown>("settings");
      const blob: Obj = isObj(fresh) ? { ...fresh } : {};
      const remembered =
        typeof blob.rememberedAccount === "string" ||
        blob.rememberedAccount === null
          ? blob.rememberedAccount
          : snapshot.rememberedAccount;
      await bridge.store.set("settings", {
        ...blob,
        ...snapshot,
        rememberedAccount: remembered ?? snapshot.rememberedAccount,
      });
    } catch (err) {
      if (errorCode(err) === "corrupt") {
        setStatus({ corrupt: true });
        emit();
      }
    }
  }

  function schedule(): void {
    if (bridge === undefined) return;
    if (timer !== undefined) clock.clearTimeout(timer);
    timer = clock.setTimeout(() => {
      timer = undefined;
      writing = writing.then(write);
    }, WRITE_DELAY_MS);
  }

  function apply(next: SettingsV1): void {
    if (JSON.stringify(next) === JSON.stringify(settings)) return;
    settings = next;
    emit();
    schedule();
  }

  return {
    load,
    get: () => settings,
    status: () => status,
    get corrupt() {
      return status.corrupt;
    },
    get errors() {
      return status.errors;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set(path, value) {
      if (!status.loaded) {
        return { ok: false, error: { path, reason: "not loaded" } };
      }
      const candidate = withValue(settings, path, value);
      if (candidate === null) {
        return { ok: false, error: { path, reason: "unknown path" } };
      }
      const parsed = parseSettings(candidate, heroesControls);
      const error = parsed.errors[0];
      if (error !== undefined) return { ok: false, error };
      apply(parsed.settings);
      return { ok: true };
    },
    reset(section) {
      const defaults = DEFAULT_SETTINGS as unknown as Obj;
      const next: Obj = { ...(settings as unknown as Obj) };
      if (section === undefined) {
        for (const key of Object.keys(defaults)) {
          if (key !== "rememberedAccount") next[key] = defaults[key];
        }
      } else {
        next[section] = defaults[section];
      }
      apply(parseSettings(next, heroesControls).settings);
    },
    async flush() {
      if (timer !== undefined) {
        clock.clearTimeout(timer);
        timer = undefined;
        writing = writing.then(write);
      }
      await writing;
    },
  };
}
