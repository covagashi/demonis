/**
 * Aviso de versión nueva (sprint 43, T1). El build escribe `version.json` junto a `index.html`
 * (`vite.config.ts`: versión, id de build y commit). El cliente lo pide al arrancar, cada
 * `CHECK_INTERVAL_MS` y al volver la pestaña a primer plano, siempre sin caché; si el id de build
 * no es el cargado, `available()` pasa a `true` y el renderer enseña el aviso. Nunca recarga solo:
 * una partida abierta no se interrumpe. El service worker de los assets (sprint 37) no intercepta ni
 * `version.json` ni la navegación (solo vuelve a leer el índice de assets al navegar), así que
 * `location.reload()` trae el `index.html` nuevo y los assets por hash del build nuevo.
 */

import type { UpdatesApi } from "./contract/api";

export const CHECK_INTERVAL_MS = 10 * 60 * 1000;

export interface VersionInfo {
  version: string;
  build: string;
  commit: string;
}

/** `version.json` bien formado, o `null`. */
export function parseVersionInfo(value: unknown): VersionInfo | null {
  if (typeof value !== "object" || value === null) return null;
  const o = value as Record<string, unknown>;
  if (typeof o.build !== "string" || o.build === "") return null;
  return {
    version: typeof o.version === "string" ? o.version : "",
    build: o.build,
    commit: typeof o.commit === "string" ? o.commit : "",
  };
}

export interface UpdateWatcherOptions {
  /** Id del build cargado (`__PIPPOP_CONFIG__.buildId`). */
  currentBuild: string;
  /** Pide `version.json` sin caché y devuelve su JSON; lanza si no hay red o no es 200. */
  fetchInfo: () => Promise<unknown>;
  doc: {
    readonly visibilityState: string;
    addEventListener(type: "visibilitychange", listener: () => void): void;
  };
  reload: () => void;
  intervalMs?: number;
}

export interface UpdateWatcher extends UpdatesApi {
  /** Una comprobación ya (los tests y el arranque). */
  check(): Promise<void>;
  dispose(): void;
}

export function createUpdateWatcher(opts: UpdateWatcherOptions): UpdateWatcher {
  let available = false;
  const listeners = new Set<(available: boolean) => void>();
  let busy = false;
  const check = async (): Promise<void> => {
    if (available || busy) return;
    busy = true;
    try {
      const info = parseVersionInfo(await opts.fetchInfo());
      if (info !== null && info.build !== opts.currentBuild) {
        available = true;
        for (const listener of [...listeners]) listener(true);
      }
    } catch {
      // Sin red o servidor caído: se vuelve a intentar en la próxima ocasión.
    } finally {
      busy = false;
    }
  };
  const onVisible = (): void => {
    if (opts.doc.visibilityState === "visible") void check();
  };
  opts.doc.addEventListener("visibilitychange", onVisible);
  const timer = setInterval(
    () => void check(),
    opts.intervalMs ?? CHECK_INTERVAL_MS,
  );
  void check();
  return {
    available: () => available,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    reload: opts.reload,
    check,
    dispose: () => clearInterval(timer),
  };
}

/** `version.json` del origen, sin caché del navegador ni del service worker. */
export async function fetchVersionInfo(): Promise<unknown> {
  const res = await fetch("/version.json", { cache: "no-store" });
  if (!res.ok) throw new Error(`version.json ${res.status}`);
  return res.json();
}
