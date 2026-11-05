/**
 * Contrato C2 (docs/CONTRACTS.md): único puente entre el renderer y el entorno, expuesto como
 * `window.dc`. Solo tipos; la implementación es la del navegador (`../bridge.ts`) y la semántica
 * está en docs/bridge.md.
 *
 * Errores: todo rechazo que cruza el puente llega al renderer como `Error` cuyo `message` es el
 * código. `net.open` rechaza con el código de `TransportOpenErrorCode`; `createBridgeTransport`
 * lo vuelve a convertir en `TransportOpenError`.
 */

import type { Transport } from "@dc/game-core/transport";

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
    // localStorage; solo claves de la lista blanca
    get<T>(key: StoreKey): Promise<T | undefined>;
    set<T>(key: StoreKey, value: T): Promise<void>;
  };
  secrets: {
    // el navegador no tiene almacén cifrado: ver `../bridge.ts`
    get(profileKey: string): Promise<string | undefined>;
    set(profileKey: string, secret: string): Promise<void>;
    delete(profileKey: string): Promise<void>;
  };
  window: {
    setTitle(t: string): void;
    flashFrame(on: boolean): void;
    isFocused(): boolean;
    /**
     * Ampliación del sprint 39: al cerrar o recargar la pestaña, pedir confirmación si
     * `isPlaying()` es `true`. Opcional en dobles de test.
     */
    guardLeave?(isPlaying: () => boolean): void;
  };
  assetsBaseUrl: string; // base de los assets, por defecto "/assets/"
  /**
   * Sprint 42: página de Ko-fi del servidor (`PIPPOP_KOFI_URL`) para el botón «Apoyar» de la
   * pantalla de servidores. Sin ella, el botón no sale.
   */
  kofiUrl?: string;
  /**
   * Sprint 41: informes de errores y problemas de juego a la pasarela (`POST /report`,
   * `../../../docs/telemetria.md`). Sin él, el renderer no informa de nada.
   */
  telemetry?: TelemetryApi;
}
export type StoreKey =
  | "settings"
  | "heroes.roster"
  | "heroes.controls"
  | "heroes.preferences"
  | "ui.layout"
  | "demonis.achievements";
