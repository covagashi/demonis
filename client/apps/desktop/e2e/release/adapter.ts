/**
 * Adaptador por plataforma del e2e de empaquetado (sprint 31, T8). El spec solo habla con esta
 * interfaz; cada sistema aporta cómo construye, «instala», lanza y «desinstala» su paquete
 * (Linux: AppImage en `linux.ts`; Windows y macOS: T9).
 */

import type { Browser, Page } from "@playwright/test";

export interface BuildRequest {
  version: string;
  /** Carpeta de salida de electron-builder (no `dist/`). */
  outDir: string;
  /** Base de actualización que se escribe en el paquete (`http://127.0.0.1:<puerto>`). */
  baseUrl: string;
}

export interface BuiltApp {
  version: string;
  /** Carpeta con los paquetes y los `latest*.yml`, lista para `release publish --app`. */
  dir: string;
  /** Fichero principal (AppImage, instalador...). */
  file: string;
}

export interface LaunchRequest {
  args: string[];
  env: Record<string, string>;
}

export interface RunningApp {
  page: Page;
  browser: Browser;
  /** Salida estándar y de errores del proceso hasta ahora. */
  output(): string;
  /** Mata el proceso y todos sus hijos (como una caída). */
  kill(): Promise<void>;
  /** Cierra con normalidad (cierra la ventana) y espera la salida. */
  close(): Promise<void>;
  /** Se resuelve cuando el proceso principal termina. */
  exited: Promise<void>;
}

export interface ReleaseAdapter {
  platform: NodeJS.Platform;
  /** Construye la versión con `scripts/release-build.mjs`. */
  build(request: BuildRequest): Promise<BuiltApp>;
  /** «Instala» el paquete en `dir` y devuelve la ruta del ejecutable instalado. */
  install(built: BuiltApp, dir: string): Promise<string>;
  launch(installed: string, request: LaunchRequest): Promise<RunningApp>;
  /** Procesos de la instalación que siguen vivos (los que lanza el actualizador incluidos). */
  running(installed: string): number[];
  /** Mata todos los procesos de la instalación. */
  killAll(installed: string): Promise<void>;
  /** Versión del paquete instalado, o `null` si no corresponde a ninguno construido. */
  installedVersion(installed: string): Promise<string | null>;
  /** Borra la instalación (no toca los datos del usuario). */
  uninstall(installed: string): Promise<void>;
  /** Carpeta de datos del usuario (`userData`) de una instalación que corre con `env`. */
  userDataDir(env: Record<string, string>): string;
}

/** Adaptador de `platform`, o `null` si el sprint no lo tiene (T9). */
export async function adapterFor(
  platform: NodeJS.Platform,
): Promise<ReleaseAdapter | null> {
  if (platform === "linux") {
    const { createLinuxAdapter } = await import("./linux");
    return createLinuxAdapter();
  }
  return null;
}
