/**
 * Pegamento del `main` (sprint 31, T5): lee la política del sistema real y crea el `Updater`
 * con el `autoUpdater` de electron-updater. Es el único fichero de `updates/` que importa
 * `electron` y `electron-updater`; no se prueba con vitest (lo cubre el e2e de T8).
 */

import { systemClock } from "@dc/game-core";
import { app, net, shell } from "electron";
import electronUpdater from "electron-updater";
import { normalizeBaseUrl } from "../assets/baseUrl";
import { isTestEnv } from "../replayInfo";
import { createUpdater, type Updater } from "./Updater";
import { readPolicyInputs, updatePolicy } from "./updatePolicy";

export async function createAppUpdater(opts: {
  /** `--update-base-url` (tests). */
  updateBaseUrl: string | null;
  sessionsConnected: () => number;
}): Promise<Updater> {
  const { input, release } = await readPolicyInputs({
    platform: process.platform,
    resourcesPath: process.resourcesPath,
    isPackaged: app.isPackaged,
    env: process.env,
  });
  const override = opts.updateBaseUrl !== null;
  const rawBase = override ? opts.updateBaseUrl : release.baseUrl;
  const baseUrl = rawBase === null ? null : normalizeBaseUrl(rawBase);
  // Con `--update-base-url` los tests también ejercitan el actualizador sin empaquetar solo si
  // el paquete lo está; sin empaquetar sigue `disabled`.
  const mode = updatePolicy(input);
  return createUpdater({
    autoUpdater: electronUpdater.autoUpdater,
    clock: systemClock,
    sessionsConnected: opts.sessionsConnected,
    mode,
    baseUrl,
    overrideFeed: override,
    platform: process.platform,
    arch: process.arch,
    packageType: release.packageType,
    openExternal: (url) => shell.openExternal(url),
    fetchJson: async (url) => {
      const response = await net.fetch(url);
      if (!response.ok) throw new Error("http");
      return response.json();
    },
    testEnv: isTestEnv(process.env),
    log: (event, data) => {
      console.info(
        "updates:",
        event,
        data === undefined ? "" : JSON.stringify(data),
      );
    },
  });
}
