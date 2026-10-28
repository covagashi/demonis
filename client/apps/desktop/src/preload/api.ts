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

import type { UpdateStatus } from "../shared/ipc";

// C2, texto literal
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
  };
  assetsBaseUrl: string; // "dca://assets/"
  /** Sprint 31, T5: actualizador de la app (ampliación de C2). Opcional en dobles de test. */
  updates?: {
    status(): Promise<UpdateStatus>; // incluye mode y la versión nueva
    onStatus(cb: (status: UpdateStatus) => void): () => void;
    restartNow(): void; // solo en mode "auto" con la descarga lista
    later(): void;
    openDownload(): void; // solo en mode "notify"
  };
}
export type StoreKey =
  | "settings"
  | "heroes.roster"
  | "heroes.controls"
  | "heroes.preferences"
  | "ui.layout"
  | "demonis.achievements";
