/**
 * `Updater` (sprint 31, T5): envuelve a electron-updater con la política por plataforma. Sin
 * dependencias de Electron: el `main` le pasa el `autoUpdater`, el reloj y las funciones de
 * efecto, así se prueba con dobles.
 *
 * Reglas (sprint 31, «Actualización de la app»):
 * - Comprueba a los 30 s del arranque y cada 6 h.
 * - `auto`: `autoDownload` y `autoInstallOnAppQuit`; **nunca** reinicia por sí solo, solo
 *   `restartNow()` (pedido por el renderer) llama a `quitAndInstall`.
 * - `notify`: nunca descarga; `openDownload()` abre la URL de `downloads.json` si está dentro de
 *   `<base>/app/`.
 * - El registro lleva nombres de evento y versiones, nunca rutas ni mensajes de error.
 */

import type { Clock, TimerHandle } from "@dc/game-core";

import type { UpdateMode, UpdateState, UpdateStatus } from "../../shared/ipc";
import { isAllowedUpdateUrl } from "./baseUrl";

export const FIRST_CHECK_MS = 30_000;
export const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

/** Superficie de `AppUpdater` (electron-updater) que usamos. */
export interface AutoUpdaterLike {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  setFeedURL(options: { provider: "generic"; url: string }): void;
  on(event: string, listener: (...args: never[]) => void): unknown;
  checkForUpdates(): Promise<unknown>;
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void;
}

export interface UpdaterOptions {
  autoUpdater: AutoUpdaterLike;
  clock: Clock;
  sessionsConnected: () => number;
  mode: UpdateMode;
  /** Base sin barra final (`<base>`); el feed es `<base>/app`. `null` desactiva las comprobaciones. */
  baseUrl: string | null;
  /** Fija el feed con `setFeedURL` (cuando la base viene de `--update-base-url`). */
  overrideFeed?: boolean;
  platform: NodeJS.Platform;
  arch: string;
  /** `appimage` | `deb` | ...; en Linux elige la clave de `downloads.json`. */
  packageType: string | undefined;
  openExternal: (url: string) => void | Promise<void>;
  fetchJson: (url: string) => Promise<unknown>;
  /** En tests la URL de descarga se registra en lugar de abrirse. */
  testEnv?: boolean;
  log?: (
    event: string,
    data?: Record<string, string | number | boolean>,
  ) => void;
}

export interface Updater {
  start(): void;
  /** Una comprobación inmediata (también la usa el temporizador). */
  checkNow(): Promise<void>;
  status(): UpdateStatus;
  onStatus(cb: (status: UpdateStatus) => void): () => void;
  /**
   * Reinicia e instala. Con sesiones conectadas solo actúa si el renderer confirma al menos
   * tantas como hay ahora (`confirmedSessions`): la regla de Héroes se cumple también en `main`.
   */
  restartNow(confirmedSessions?: number): void;
  later(): void;
  openDownload(): Promise<void>;
  dispose(): void;
}

/** Clave de `downloads.json` de esta plataforma, arquitectura y paquete; `null` si no hay. */
export function downloadKey(
  platform: NodeJS.Platform,
  arch: string,
  packageType: string | undefined,
): string | null {
  if (platform === "win32") return "win32-x64";
  if (platform === "darwin") {
    return arch === "arm64" || arch === "x64" ? `darwin-${arch}` : null;
  }
  if (platform === "linux") {
    return packageType === "deb" ? "linux-x64-deb" : "linux-x64-appimage";
  }
  return null;
}

/** Código corto y seguro de un error de electron-updater o de Node. */
function errorCodeOf(err: unknown): string {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === "string" && /^[A-Za-z0-9_]{1,40}$/.test(code)
    ? code
    : "unknown";
}

export function createUpdater(opts: UpdaterOptions): Updater {
  const { autoUpdater, clock, mode } = opts;
  const log = opts.log ?? (() => undefined);
  const listeners = new Set<(status: UpdateStatus) => void>();
  const effectiveMode: UpdateMode = opts.baseUrl === null ? "disabled" : mode;

  let state: UpdateState = effectiveMode === "disabled" ? "disabled" : "idle";
  let version: string | null = null;
  let progress: number | null = null;
  let dismissed = false;
  let errorCode: string | null = null;
  let timer: TimerHandle | null = null;
  let started = false;
  let disposed = false;

  function status(): UpdateStatus {
    return {
      state,
      mode: effectiveMode,
      version,
      progress,
      sessionsConnected: opts.sessionsConnected(),
      dismissed,
      errorCode,
    };
  }

  function emit(): void {
    const snapshot = status();
    for (const cb of [...listeners]) {
      try {
        cb(snapshot);
      } catch {
        log("listener-threw");
      }
    }
  }

  function set(next: UpdateState): void {
    state = next;
    emit();
  }

  if (effectiveMode !== "disabled") {
    autoUpdater.autoDownload = effectiveMode === "auto";
    autoUpdater.autoInstallOnAppQuit = effectiveMode === "auto";
    if (opts.overrideFeed === true && opts.baseUrl !== null) {
      autoUpdater.setFeedURL({
        provider: "generic",
        url: `${opts.baseUrl}/app`,
      });
    }
    autoUpdater.on("checking-for-update", () => {
      log("checking-for-update");
    });
    autoUpdater.on("update-available", (info?: { version?: unknown }) => {
      version = typeof info?.version === "string" ? info.version : null;
      progress = null;
      log("update-available", version === null ? {} : { version });
      set(effectiveMode === "auto" ? "downloading" : "available");
    });
    autoUpdater.on("update-not-available", () => {
      log("update-not-available");
      version = null;
      progress = null;
      set("idle");
    });
    autoUpdater.on("download-progress", (p?: { percent?: unknown }) => {
      if (effectiveMode !== "auto") return;
      const percent = typeof p?.percent === "number" ? p.percent : 0;
      progress = Math.max(0, Math.min(100, Math.round(percent)));
      set("downloading");
    });
    autoUpdater.on("update-downloaded", (info?: { version?: unknown }) => {
      if (effectiveMode !== "auto") return;
      if (typeof info?.version === "string") version = info.version;
      progress = 100;
      log("update-downloaded", version === null ? {} : { version });
      // Solo se avisa; reiniciar lo decide el usuario con `restartNow()`.
      set("ready");
    });
    autoUpdater.on("error", (err?: unknown) => {
      errorCode = errorCodeOf(err);
      log("error", { code: errorCode });
      set("error");
    });
  }

  function schedule(ms: number): void {
    if (disposed || effectiveMode === "disabled") return;
    timer = clock.setTimeout(() => {
      timer = null;
      void checkNow();
    }, ms);
  }

  async function checkNow(): Promise<void> {
    if (disposed || effectiveMode === "disabled") return;
    // Con la descarga en curso o terminada no se vuelve a preguntar.
    if (state === "downloading" || state === "ready") {
      schedule(CHECK_INTERVAL_MS);
      return;
    }
    dismissed = false;
    errorCode = null;
    set("checking");
    try {
      await autoUpdater.checkForUpdates();
    } catch (err) {
      errorCode = errorCodeOf(err);
      log("check-failed", { code: errorCode });
      set("error");
    }
    schedule(CHECK_INTERVAL_MS);
  }

  async function openDownload(): Promise<void> {
    if (effectiveMode !== "notify" || opts.baseUrl === null) return;
    const key = downloadKey(opts.platform, opts.arch, opts.packageType);
    if (key === null) return;
    const feedBase = `${opts.baseUrl}/app/`;
    let target: URL;
    try {
      const json = (await opts.fetchJson(`${feedBase}downloads.json`)) as {
        files?: Record<string, unknown>;
      } | null;
      const file = json?.files?.[key];
      if (typeof file !== "string" || file === "") return;
      target = new URL(file, feedBase);
    } catch {
      log("download-lookup-failed");
      return;
    }
    // Solo dentro de `<base>/app/` y con un esquema admitido; nada de URL absolutas ajenas.
    if (!isAllowedUpdateUrl(target) || !target.href.startsWith(feedBase)) {
      log("download-url-rejected");
      return;
    }
    if (opts.testEnv === true) {
      log("open-download", { url: target.href });
      return;
    }
    log("open-download", { key });
    await opts.openExternal(target.href);
  }

  return {
    start() {
      if (started || disposed || effectiveMode === "disabled") return;
      started = true;
      schedule(FIRST_CHECK_MS);
    },
    checkNow,
    status,
    onStatus(cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    restartNow(confirmedSessions = 0) {
      if (effectiveMode !== "auto" || state !== "ready") return;
      const connected = opts.sessionsConnected();
      if (connected > 0 && confirmedSessions < connected) {
        // Sin confirmar todas las sesiones no se reinicia; el aviso recibe la cifra nueva.
        log("restart-needs-confirmation", { sessions: connected });
        emit();
        return;
      }
      log("restart-now");
      autoUpdater.quitAndInstall();
    },
    later() {
      if (state !== "ready" && state !== "available") return;
      dismissed = true;
      emit();
    },
    openDownload,
    dispose() {
      disposed = true;
      if (timer !== null) clock.clearTimeout(timer);
      timer = null;
      listeners.clear();
    },
  };
}
