/**
 * Contrato C2 (docs/CONTRACTS.md): único puente entre el renderer y el `main`, expuesto como
 * `window.dc` con `contextBridge` (contextIsolation + sandbox). Solo tipos; la implementación
 * está en `./index.ts` y la semántica en docs/ipc.md.
 *
 * Errores: todo rechazo que cruza el puente llega al renderer como `Error` cuyo `message` es el
 * código (`contextBridge` no conserva clases ni propiedades propias). `net.open` rechaza con el
 * código de `TransportOpenErrorCode`; `createElectronTransport` lo vuelve a convertir en
 * `TransportOpenError`.
 */

import type { Transport } from "@dc/game-core/transport";

import type {
  AssetStatus,
  ImportHeroesFlashApplied,
  ImportHeroesFlashPreview,
  ImportMode,
  UpdateStatus,
} from "../shared/ipc";

// C2, texto literal
/** Un problema visto por el cliente; `kind` es `familia.problema` (`js.error`, `job.craftNoAnswer`). */
export interface TelemetryEvent {
  kind: string;
  level?: "error" | "warn" | "info";
  msg?: string;
  stack?: string;
  /** Detalle propio del tipo de evento (pequeño y sin texto libre de jugadores). */
  data?: Readonly<Record<string, unknown>>;
}

/** Contexto que acompaña a cada informe: lo que el renderer sabe de la partida en ese momento. */
export interface TelemetryContext {
  account?: string | null;
  player?: string | null;
  hero?: string | null;
  phase?: string | null;
  map?: number | null;
  cell?: number | null;
  fight?: boolean | null;
  renderer?: string | null;
}

export interface TelemetryApi {
  report(event: TelemetryEvent): void;
  /** Rastro de lo último que pasó (intenciones, pantallas, paquetes); va en los informes siguientes. */
  breadcrumb(text: string): void;
  setContext(ctx: TelemetryContext): void;
}

export interface DcBridge {
  version: string;
  net: Transport; // la mitad renderer de C1
  store: {
    // JSON en userData; solo claves de la lista blanca
    get<T>(key: StoreKey): Promise<T | undefined>;
    set<T>(key: StoreKey, value: T): Promise<void>;
  };
  secrets: {
    // safeStorage de Electron, una entrada por perfil
    get(profileKey: string): Promise<string | undefined>;
    set(profileKey: string, secret: string): Promise<void>;
    delete(profileKey: string): Promise<void>;
  };
  window: {
    setTitle(t: string): void;
    flashFrame(on: boolean): void;
    isFocused(): boolean;
    /**
     * Ampliación del sprint 39 (solo navegador): al cerrar o recargar la pestaña, pedir
     * confirmación si `isPlaying()` es `true`. Electron no lo define (en su ventana, cancelar
     * `beforeunload` impediría cerrar sin avisar).
     */
    guardLeave?(isPlaying: () => boolean): void;
  };
  assetsBaseUrl: string; // "dca://assets/"
  /**
   * Sprint 42 (solo navegador): página de Ko-fi del servidor (`PIPPOP_KOFI_URL`) para el botón
   * «Apoyar» de la pantalla de servidores. Electron no lo define.
   */
  kofiUrl?: string;
  /**
   * Sprint 41 (solo navegador): informes de errores y problemas de juego a la pasarela
   * (`POST /report`, `../../docs/telemetria.md`). Electron no lo define.
   */
  telemetry?: TelemetryApi;
  /** Ampliación del sprint 31: descarga diferencial de assets (docs/ipc.md, «`assets`»). */
  assets?: {
    status(): Promise<AssetStatus>;
    /** Cada cambio de estado y, descargando, el avance (como mucho cada 250 ms). */
    onProgress(cb: (status: AssetStatus) => void): () => void;
    /** Arranca (o reanuda) la comprobación y la descarga; vuelve al arrancar. */
    start(): Promise<void>;
    pause(): void;
    retry(): void;
    /** «Aplicar ahora»: rechaza con `busy` si hay sesiones conectadas. */
    apply(): Promise<void>;
  };
  /** Sprint 31, T5: actualizador de la app (ampliación de C2). Opcional en dobles de test. */
  updates?: {
    status(): Promise<UpdateStatus>; // incluye mode y la versión nueva
    onStatus(cb: (status: UpdateStatus) => void): () => void;
    /** Solo en mode "auto" con la descarga lista; con sesiones, el `main` exige confirmarlas todas. */
    restartNow(confirmedSessions?: number): void;
    later(): void;
    openDownload(): void; // solo en mode "notify"
  };
  /** Sprint 32, T5: importador de los datos del Héroes Flash. Opcional en dobles de test. */
  importer?: {
    /** Abre el selector de carpeta, lee los ficheros y devuelve el informe. Rechaza `cancelled`. */
    previewHeroesFlash(): Promise<ImportHeroesFlashPreview>;
    /** Guarda lo previsualizado; el `main` solo escribe tras esta llamada. */
    applyHeroesFlash(mode: ImportMode): Promise<ImportHeroesFlashApplied>;
  };
}
export type StoreKey =
  | "settings"
  | "heroes.roster"
  | "heroes.controls"
  | "heroes.preferences"
  | "ui.layout"
  | "demonis.achievements";
