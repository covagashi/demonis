/**
 * Contrato del IPC de Electron (C2 + ampliación del sprint 03). Lo comparten el `main` y el
 * preload: nombres de canal, forma de cada carga y validadores. Semántica en docs/ipc.md.
 *
 * Reglas:
 * 1. El preload solo importa `electron` y este fichero; este fichero solo importa la subruta
 *    pura `@dc/game-core/transport` (valores) y tipos. Así el preload empaquetado en CommonJS
 *    para `sandbox: true` no arrastra nada más.
 * 2. Un canal `invoke` siempre contesta con un objeto `{ ok: true, ... } | { ok: false, code }`;
 *    el `main` nunca lanza hacia el renderer. Los canales `send` no contestan.
 * 3. El `main` vuelve a validar todo lo que llega (tipo, longitud, remitente) aunque el preload
 *    ya lo haya hecho.
 */

import type {
  LinkStatus,
  SessionId,
  TransportOpenErrorCode,
} from "@dc/game-core/transport";

import type { StoreKey } from "../preload/api";

export {
  isTransportOpenErrorCode,
  isValidEndpoint,
  isValidLine,
  isValidSessionId,
  MAX_LINE_LENGTH,
  TransportOpenError,
} from "@dc/game-core/transport";

/** Canales IPC. `invoke` = petición con respuesta; `send` = sin respuesta. */
export const IPC = Object.freeze({
  netOpen: "dc:net:open", // invoke(sessionId, endpoint) -> OpenResult
  netSend: "dc:net:send", // send(sessionId, line)
  netClose: "dc:net:close", // send(sessionId)
  netEvents: "dc:net:events", // main -> renderer: NetEvent[]
  storeGet: "dc:store:get", // invoke(key) -> StoreGetResult
  storeSet: "dc:store:set", // invoke(key, value) -> StoreSetResult
  secretsGet: "dc:secrets:get", // invoke(profileKey) -> SecretsGetResult
  secretsSet: "dc:secrets:set", // invoke(profileKey, secret) -> SecretsSetResult
  secretsDelete: "dc:secrets:delete", // invoke(profileKey) -> SecretsDeleteResult
  windowSetTitle: "dc:window:setTitle", // send(title)
  windowFlashFrame: "dc:window:flashFrame", // send(on)
  updatesStatus: "dc:updates:status", // invoke() -> UpdatesStatusResult
  updatesEvent: "dc:updates:event", // main -> renderer: UpdateStatus
  updatesRestartNow: "dc:updates:restartNow", // send()
  updatesLater: "dc:updates:later", // send()
  updatesOpenDownload: "dc:updates:openDownload", // send()
  assetsStatus: "dc:assets:status", // invoke() -> AssetsStatusResult
  assetsStart: "dc:assets:start", // invoke() -> AssetsVoidResult (vuelve al arrancar; el avance llega por assetsProgress)
  assetsPause: "dc:assets:pause", // send()
  assetsRetry: "dc:assets:retry", // send()
  assetsApply: "dc:assets:apply", // invoke() -> AssetsApplyResult
  assetsProgress: "dc:assets:progress", // main -> renderer: AssetStatus
  importHeroesFlashPreview: "dc:import:heroesFlashPreview", // invoke() -> ImportHeroesFlashPreviewResult
  importHeroesFlashApply: "dc:import:heroesFlashApply", // invoke(mode) -> ImportHeroesFlashApplyResult
} as const);

export type IpcChannel = (typeof IPC)[keyof typeof IPC];

/** Respuesta de `dc:net:open`. */
export type OpenResult =
  | { ok: true }
  | { ok: false; code: TransportOpenErrorCode };

/**
 * Evento de `dc:net:events`. Un lote (`NetEvent[]`) conserva el orden en que el backend produjo
 * líneas y estados (S9); las líneas consecutivas de una misma sesión van juntas en un `lines`.
 */
export type NetEvent =
  | { type: "lines"; sessionId: SessionId; lines: string[] }
  | {
      type: "status";
      sessionId: SessionId;
      status: LinkStatus;
      detail?: string;
    };

// ---------------------------------------------------------------------------------------------
// store, secrets y window
// ---------------------------------------------------------------------------------------------

/** Lista blanca de claves de `store` (C2). */
export const STORE_KEYS: readonly StoreKey[] = Object.freeze([
  "settings",
  "heroes.roster",
  "heroes.controls",
  "heroes.preferences",
  "ui.layout",
  "demonis.achievements",
] as const satisfies readonly StoreKey[]);

/** Clave de perfil de `secrets`: minúsculas, dígitos y guiones, de 1 a 64. */
export const PROFILE_KEY_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const MAX_SECRET_LENGTH = 4096;
/** Tamaño máximo de `JSON.stringify(value)` en bytes UTF-8 para `store.set`. */
export const MAX_STORE_VALUE_BYTES = 1_048_576;
export const MAX_TITLE_LENGTH = 200;
/** `DcBridge.assetsBaseUrl`: lo sirve el `main` con `protocol.handle` (`src/main/assetsPath.ts`, sprint 12). */
export const ASSETS_BASE_URL = "dca://assets/";

export function isStoreKey(x: unknown): x is StoreKey {
  return typeof x === "string" && (STORE_KEYS as readonly string[]).includes(x);
}

export function isProfileKey(x: unknown): x is string {
  return typeof x === "string" && PROFILE_KEY_RE.test(x);
}

/**
 * Códigos comunes a todos los `invoke`: `forbidden` (remitente que no es la ventana) e
 * `invalid` (argumento de tipo o forma incorrectos).
 */
export type IpcCommonErrorCode = "forbidden" | "invalid";
/** Rechazos de `store` (sprint 03, T6). */
export type StoreErrorCode =
  | IpcCommonErrorCode
  | "invalidKey"
  | "tooLarge"
  | "notSerializable"
  | "corrupt";
/** Rechazos de `secrets` (sprint 03, T6). */
export type SecretsErrorCode =
  | IpcCommonErrorCode
  | "invalidKey"
  | "tooLong"
  | "unavailable";

/** Respuesta de un `invoke` con valor. */
export type IpcReply<T, C extends string> =
  | { ok: true; value: T }
  | { ok: false; code: C };
/** Respuesta de un `invoke` sin valor. */
export type IpcVoidReply<C extends string> =
  | { ok: true }
  | { ok: false; code: C };

/** `value` ausente en el store = `undefined`. */
export type StoreGetResult = IpcReply<
  unknown,
  IpcCommonErrorCode | "invalidKey"
>;
export type StoreSetResult = IpcVoidReply<StoreErrorCode>;
export type SecretsGetResult = IpcReply<
  string | undefined,
  IpcCommonErrorCode | "invalidKey"
>;
export type SecretsSetResult = IpcVoidReply<SecretsErrorCode>;
export type SecretsDeleteResult = IpcVoidReply<
  IpcCommonErrorCode | "invalidKey"
>;

// ---------------------------------------------------------------------------------------------
// updates (sprint 31, T5)
// ---------------------------------------------------------------------------------------------

/** Cómo se actualiza esta instalación (tabla «Actualización de la app» del sprint 31). */
export type UpdateMode = "auto" | "notify" | "disabled";
/** `available` = hay versión nueva en modo `notify`; `ready` = descargada, lista para reiniciar. */
export type UpdateState =
  | "idle"
  | "checking"
  | "downloading"
  | "ready"
  | "available"
  | "error"
  | "disabled";

export interface UpdateStatus {
  state: UpdateState;
  mode: UpdateMode;
  /** Versión nueva (en `available`, `downloading` y `ready`), si se conoce. */
  version: string | null;
  /** Porcentaje 0 a 100 de la descarga, solo en `downloading`. */
  progress: number | null;
  /** Sesiones abiertas ahora (Héroes): el aviso de reinicio las muestra. */
  sessionsConnected: number;
  /** `true` tras `later()`: el aviso se silencia hasta la siguiente comprobación. */
  dismissed: boolean;
  /** Código corto del último fallo (sin mensajes ni rutas), o `null`. */
  errorCode: string | null;
}

export type UpdatesStatusResult = IpcReply<UpdateStatus, IpcCommonErrorCode>;

// ---------------------------------------------------------------------------------------------
// assets (sprint 31, T3): descarga diferencial de recursos
// ---------------------------------------------------------------------------------------------

/** Estados de la descarga de assets (docs/ipc.md, «`assets`»). */
export type AssetState =
  | "idle"
  | "checking"
  | "downloading"
  | "paused"
  | "verifying"
  | "ready"
  | "offline"
  | "appTooOld"
  | "incompatible"
  | "noSpace"
  | "error";

export const ASSET_STATES: readonly AssetState[] = Object.freeze([
  "idle",
  "checking",
  "downloading",
  "paused",
  "verifying",
  "ready",
  "offline",
  "appTooOld",
  "incompatible",
  "noSpace",
  "error",
] as const satisfies readonly AssetState[]);

export interface AssetProgress {
  doneFiles: number;
  totalFiles: number;
  doneBytes: number;
  totalBytes: number;
  /** Ruta de `files` del último objeto que se empezó a descargar. */
  currentPath: string | null;
}

/** Estado completo; es también la carga de `dc:assets:progress` (como mucho cada 250 ms). */
export interface AssetStatus {
  state: AssetState;
  /** Versión del manifiesto en uso (`current.json`), o `null` si no hay ninguna instalada. */
  installedVersion: string | null;
  /** Versión del canal que se descarga o se descargó. */
  targetVersion: string | null;
  /** `true` si la versión nueva ya está descargada y espera a `apply()` o al siguiente arranque. */
  pendingApply: boolean;
  progress: AssetProgress;
  /** Ruta que falló tras los reintentos (`state: "error"`). */
  errorPath: string | null;
  /** Código corto de la causa (`network`, `manifestSha1`, `download`...), sin datos personales. */
  detail: string | null;
  /** `minApp` del canal cuando `state` es `appTooOld`. */
  minApp: string | null;
}

export type AssetsErrorCode = IpcCommonErrorCode;
export type AssetsApplyErrorCode =
  | IpcCommonErrorCode
  | "busy"
  | "nothingPending"
  | "failed";
export type AssetsStatusResult = IpcReply<AssetStatus, AssetsErrorCode>;
export type AssetsVoidResult = IpcVoidReply<AssetsErrorCode>;
export type AssetsApplyResult = IpcVoidReply<AssetsApplyErrorCode>;

/** Argumento con el que el `main` pasa la versión real de la app al preload (sprint 31, T8). */
export const APP_VERSION_ARG = "--dc-app-version=";

/**
 * Versión de la app que lee el preload: la del `main` (`app.getVersion()`, que refleja
 * `-c.extraMetadata.version` de electron-builder) y, si no llega o no es una versión, la del
 * `package.json` con el que se compiló el preload.
 */
/**
 * `additionalArguments` del renderer con la versión del paquete. Sin empaquetar no se pasa nada:
 * Electron lanzado con un script (`_electron.launch`, `out/main/index.js`) no lee el
 * `package.json` y `app.getVersion()` es la de Electron; el preload usa entonces la compilada.
 */
export function appVersionArguments(opts: {
  isPackaged: boolean;
  version: string;
}): string[] {
  return opts.isPackaged ? [`${APP_VERSION_ARG}${opts.version}`] : [];
}

export function parseAppVersion(
  argv: readonly string[],
  fallback: string,
): string {
  for (const arg of argv) {
    if (!arg.startsWith(APP_VERSION_ARG)) continue;
    const value = arg.slice(APP_VERSION_ARG.length);
    if (/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(value)) return value;
  }
  return fallback;
}

// ---------------------------------------------------------------------------------------------
// import (sprint 32, T5): importador del Héroes Flash
// ---------------------------------------------------------------------------------------------

/** Entrada del informe (misma forma que `ImportFileReport` de game-core). */
export interface ImportReportEntry {
  file: string;
  imported: number;
  skipped: Array<{ path: string; reason: string }>;
}

export type ImportMode = "replace" | "merge";

export interface ImportHeroesFlashPreview {
  report: ImportReportEntry[];
  /** Ya hay equipos, preferencias o atajos de Héroes guardados en este cliente. */
  hasExisting: boolean;
}

/** Valores guardados tras aplicar (el renderer los copia a su estado en memoria). */
export interface ImportHeroesFlashApplied {
  roster: unknown;
  preferences: unknown;
  controls: unknown;
  /** `settings` cambió: se verá al reiniciar el cliente. */
  settingsChanged: boolean;
}

export type ImportErrorCode =
  | IpcCommonErrorCode
  | "cancelled"
  | "noFiles"
  | "noPending"
  | "storeError";

export type ImportHeroesFlashPreviewResult = IpcReply<
  ImportHeroesFlashPreview,
  ImportErrorCode
>;
export type ImportHeroesFlashApplyResult = IpcReply<
  ImportHeroesFlashApplied,
  ImportErrorCode
>;
