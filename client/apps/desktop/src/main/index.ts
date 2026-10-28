import { readFileSync } from "node:fs";
import { stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  createReplayTransport,
  systemClock,
  type Transport,
} from "@dc/game-core";
import { createNodeTcpTransport } from "@dc/net-node";
import { type FixtureRecord, parseRecord } from "@dc/protocol";
import {
  app,
  BrowserWindow,
  dialog,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  ipcMain,
  Menu,
  net,
  protocol,
  safeStorage,
} from "electron";
import { appVersionArguments, IPC } from "../shared/ipc";
import { appMenuTemplate } from "./appMenu";
import { ARGS_EXIT_CODE, ArgsError, parseArgs, resolveUserPath } from "./args";
import { type AssetSource, createAssetHandler } from "./assets/AssetServer";
import { type AssetStore, createAssetStore } from "./assets/AssetStore";
import {
  createDevAssetsController,
  registerAssetsHandlers,
} from "./assets/assetsHandlers";
import { normalizeBaseUrl } from "./assets/baseUrl";
import { type AssetsController, createDownloader } from "./assets/Downloader";
import { ASSETS_SCHEME } from "./assetsPath";
import { registerBridgeHandlers } from "./bridgeHandlers";
import {
  createEndpointPolicy,
  createOpenPolicy,
  type EndpointPolicy,
} from "./endpointPolicy";
import { nodeFs } from "./fsLike";
import {
  hardenWebContents,
  isTestPackage,
  REMOTE_DEBUG_SWITCHES,
  remoteDebugArgs,
} from "./hardening";
import { createHeroesFlashImporter } from "./import/heroesFlash";
import { registerImportHandlers } from "./import/importHandlers";
import {
  isTestEnv,
  parseTestClock,
  rendererQuery,
  replayInfo,
} from "./replayInfo";
import { createSecrets } from "./secrets";
import { createSessionHost, type IpcMainLike } from "./sessionHost";
import { focusExistingWindow } from "./singleInstance";
import { createStore } from "./store";
import { createAppUpdater } from "./updates/createAppUpdater";
import type { Updater } from "./updates/Updater";
import { registerUpdatesHandlers } from "./updates/updatesHandlers";
import { LEGACY_USER_DATA, migrateLegacyUserData } from "./userDataMigration";
import { createWindowApi } from "./windowApi";

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  app.exit(ARGS_EXIT_CODE);
  // `app.exit` termina el proceso; esto solo satisface el tipo.
  throw new Error(message);
}

let args: ReturnType<typeof parseArgs>;
try {
  args = parseArgs(process.argv.slice(1));
} catch (err) {
  if (err instanceof ArgsError) fail(err.message);
  throw err;
}

// Paquete normal (no de e2e): sin DevTools remotas (pregunta 11 del sprint 31) ni
// `--update-base-url` (otra base podría servir assets y una app firmada solo por su sha512).
{
  let appPackage: unknown = null;
  try {
    appPackage = JSON.parse(
      readFileSync(join(app.getAppPath(), "package.json"), "utf8"),
    );
  } catch {
    appPackage = null;
  }
  if (!isTestPackage({ isPackaged: app.isPackaged, appPackage })) {
    for (const name of REMOTE_DEBUG_SWITCHES)
      app.commandLine.removeSwitch(name);
    if (remoteDebugArgs(process.argv).length > 0) {
      fail("--remote-debugging-*: no se admite en esta versión de la app");
    }
    if (args.updateBaseUrl !== null) {
      fail("--update-base-url: solo se admite en los paquetes de pruebas");
    }
  }
}

// `dca://` se registra como privilegiado antes de `ready`: sin `standard` y `corsEnabled`, `fetch` y
// las texturas de WebGL (que exigen CORS) lo rechazan (sprint 12, T7).
protocol.registerSchemesAsPrivileged([
  {
    scheme: ASSETS_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

// Directorio de datos propio (tests): antes de `ready`.
if (args.userData !== null) {
  app.setPath("userData", resolveUserPath(args.userData));
}

function loadReplay(path: string): FixtureRecord[] {
  let text: string;
  try {
    text = readFileSync(resolveUserPath(path), "utf8");
  } catch (err) {
    return fail(
      `--replay: no se puede leer ${path} (${(err as NodeJS.ErrnoException).code ?? "error"})`,
    );
  }
  const records: FixtureRecord[] = [];
  const lines = text.split("\n");
  for (const [index, raw] of lines.entries()) {
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    if (line.trim() === "") continue;
    try {
      records.push(parseRecord(line));
    } catch (err) {
      return fail(
        `--replay: ${path}, línea ${index + 1}: ${err instanceof Error ? err.message : "formato inválido"}`,
      );
    }
  }
  return records;
}

/**
 * Origen de `dca://assets/`: `--assets <dir>` o, sin empaquetar, `assets-out/` de la raíz del
 * repositorio (`out/main/index.js` está cuatro niveles por debajo); empaquetada, el almacén por
 * contenido de `userData/assets` (sprint 31).
 */
/** Almacén único del proceso: lo comparten el servidor `dca://` y la descarga (T3). */
let sharedStore: AssetStore | null = null;
function assetStore(): AssetStore {
  sharedStore ??= createAssetStore({
    dir: join(app.getPath("userData"), "assets"),
  });
  return sharedStore;
}

/** `true` si `dca://` se sirve del almacén por contenido (empaquetada y sin `--assets`). */
function usesAssetStore(): boolean {
  return args.assets === null && app.isPackaged;
}

/** Base de distribución: `--update-base-url` o `baseUrl` de `resources/dc-release.json`. */
function updateBaseUrl(): string | null {
  if (args.updateBaseUrl !== null) return args.updateBaseUrl;
  try {
    const raw = JSON.parse(
      readFileSync(join(process.resourcesPath, "dc-release.json"), "utf8"),
    ) as { baseUrl?: unknown };
    return typeof raw.baseUrl === "string"
      ? normalizeBaseUrl(raw.baseUrl)
      : null;
  } catch {
    return null;
  }
}

function assetSource(): AssetSource {
  if (args.assets !== null) {
    return { kind: "dev", root: resolveUserPath(args.assets) };
  }
  if (!app.isPackaged) {
    return {
      kind: "dev",
      root: resolve(
        dirname(fileURLToPath(import.meta.url)),
        "../../../../assets-out",
      ),
    };
  }
  return { kind: "store", store: assetStore() };
}

function registerAssetsProtocol(): void {
  const handler = createAssetHandler({
    source: assetSource(),
    fetchFile: (url, init) => net.fetch(url, init),
  });
  protocol.handle(ASSETS_SCHEME, handler);
}

/**
 * `ipcMain` con el remitente reducido a un id. Un mensaje que no viene del marco principal de
 * su `webContents` recibe `senderId = -1` y el `SessionHost` lo rechaza como `forbidden`.
 */
function adaptIpc(): IpcMainLike {
  const senderOf = (e: IpcMainEvent | IpcMainInvokeEvent): number =>
    e.senderFrame !== null &&
    e.senderFrame !== undefined &&
    e.senderFrame === e.sender.mainFrame
      ? e.sender.id
      : -1;
  return {
    handle(channel, fn) {
      ipcMain.handle(channel, (e, ...rest) =>
        fn({ senderId: senderOf(e) }, ...rest),
      );
    },
    on(channel, fn) {
      ipcMain.on(channel, (e, ...rest) =>
        fn({ senderId: senderOf(e) }, ...rest),
      );
    },
    removeHandler: (channel) => ipcMain.removeHandler(channel),
    removeAllListeners: (channel) => {
      ipcMain.removeAllListeners(channel);
    },
  };
}

/** Descarga de assets y su puente; el `main` la arranca tras abrir la ventana. */
let assetsController: AssetsController = createDevAssetsController();
let activeSessions: () => number = () => 0;
let mainWindow: BrowserWindow | null = null;
let updater: Updater | null = null;

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 768,
    autoHideMenuBar: true,
    webPreferences: {
      preload: fileURLToPath(new URL("../preload/index.cjs", import.meta.url)),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Sprint 30: la música arranca sin gesto previo (`HTMLAudioElement` y `AudioContext`).
      autoplayPolicy: "no-user-gesture-required",
      additionalArguments: appVersionArguments({
        isPackaged: app.isPackaged,
        version: app.getVersion(),
      }),
    },
  });
  mainWindow = win;
  const contents = win.webContents;
  hardenWebContents(contents, (event) => console.info("window:", event));

  let backend: Transport;
  let policy: EndpointPolicy;
  let query = "";
  if (args.replay !== null) {
    const records = loadReplay(args.replay);
    // Interactiva (sprint 15): el renderer abre su sesión `h1` en el login y la réplica avanza
    // cuando el cliente envía lo mismo que el escenario (puerta del transporte).
    query = rendererQuery({
      replay: args.replayInteractive ? null : replayInfo(records),
      perf: process.env.DC_PERF === "1",
      clock: parseTestClock(process.env.DC_TEST_CLOCK),
      test: isTestEnv(process.env),
    });
    backend = createReplayTransport(records, {
      clock: systemClock,
      speed: args.replaySpeed,
      gate: args.replayInteractive,
    });
    policy = createOpenPolicy();
  } else {
    query = rendererQuery({
      replay: null,
      perf: process.env.DC_PERF === "1",
      test: isTestEnv(process.env),
    });
    backend = createNodeTcpTransport();
    policy = createEndpointPolicy({
      loginEndpoints: args.loginEndpoints,
      gameEndpoints: args.gameEndpoints,
      clock: systemClock,
    });
  }

  const ipc = adaptIpc();
  const host = createSessionHost({
    backend,
    ipc,
    target: {
      id: contents.id,
      send: (channel, payload) => contents.send(channel, payload),
      isDestroyed: () => contents.isDestroyed(),
    },
    policy,
  });
  activeSessions = () => host.activeSessions();
  const userData = app.getPath("userData");
  const unregisterAssets = registerAssetsHandlers({
    ipc,
    windowId: contents.id,
    controller: assetsController,
    target: {
      send: (channel, payload) => contents.send(channel, payload),
      isDestroyed: () => contents.isDestroyed(),
    },
  });
  const unregisterUpdates =
    updater === null
      ? () => undefined
      : registerUpdatesHandlers({ ipc, windowId: contents.id, updater });
  const offUpdates =
    updater?.onStatus((status) => {
      if (!contents.isDestroyed()) contents.send(IPC.updatesEvent, status);
    }) ?? (() => undefined);
  const store = createStore({ dir: userData, fs: nodeFs });
  const unregisterImport = registerImportHandlers({
    ipc,
    windowId: contents.id,
    importer: createHeroesFlashImporter({
      store,
      fs: {
        size: async (path) => {
          try {
            return (await stat(path)).size;
          } catch {
            return null;
          }
        },
        readText: (path) => nodeFs.readText(path),
      },
      pickFolder: async () => {
        const picked = await dialog.showOpenDialog(win, {
          properties: ["openDirectory"],
        });
        return picked.canceled ? null : (picked.filePaths[0] ?? null);
      },
    }),
  });
  const unregister = registerBridgeHandlers({
    ipc,
    windowId: contents.id,
    store,
    secrets: createSecrets({ dir: userData, fs: nodeFs, safeStorage }),
    windowApi: createWindowApi(win),
  });

  // Ciclo de vida (docs/ipc.md): sin enlaces huérfanos al recargar, caer o cerrar.
  contents.on("did-start-navigation", (details) => {
    if (details.isMainFrame && !details.isSameDocument) host.closeAll();
  });
  contents.on("render-process-gone", () => host.closeAll());
  contents.on("destroyed", () => host.closeAll());
  app.on("before-quit", () => host.closeAll());
  win.on("closed", () => {
    mainWindow = null;
    host.dispose();
    unregister();
    unregisterUpdates();
    unregisterImport();
    offUpdates();
    unregisterAssets();
  });

  const devUrl = process.env.ELECTRON_RENDERER_URL;
  if (!app.isPackaged && devUrl) {
    void win.loadURL(query === "" ? devUrl : `${devUrl}?${query}`);
  } else {
    void win.loadFile(
      fileURLToPath(new URL("../renderer/index.html", import.meta.url)),
      query === "" ? {} : { search: query },
    );
  }
}

// Instancia única por directorio de datos (tests con `--dc-user-data` no se estorban). La
// segunda ejecución termina y la primera enfoca su ventana.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    focusExistingWindow(mainWindow);
  });
  // Datos de antes de `productName` (`<appData>/@dc/desktop`): se copian una vez si faltan.
  if (args.userData === null) {
    const migrated = migrateLegacyUserData({
      from: join(app.getPath("appData"), ...LEGACY_USER_DATA),
      to: app.getPath("userData"),
    });
    if (migrated.result !== "skipped") {
      console.info(
        "userData: migración",
        migrated.result,
        migrated.files.join(","),
      );
    }
  }
  void app.whenReady().then(async () => {
    const menu = appMenuTemplate(process.platform);
    if (menu !== null) Menu.setApplicationMenu(Menu.buildFromTemplate(menu));
    let downloader: ReturnType<typeof createDownloader> | null = null;
    if (usesAssetStore()) {
      downloader = createDownloader({
        store: assetStore(),
        baseUrl: updateBaseUrl(),
        appVersion: app.getVersion(),
        hasSessions: () => activeSessions() > 0,
      });
      assetsController = downloader;
      // Una versión descargada en la ejecución anterior se activa ahora, antes de que haya sesiones.
      await downloader.applyPendingAtBoot().catch(() => undefined);
    }
    registerAssetsProtocol();
    void createAppUpdater({
      updateBaseUrl: args.updateBaseUrl,
      sessionsConnected: () => activeSessions(),
    })
      .then((created) => {
        updater = created;
        created.start();
      })
      .catch((err: unknown) => {
        console.error(
          "updates: no se pudo crear el actualizador",
          err instanceof Error ? err.name : typeof err,
        );
      })
      .finally(() => createWindow());
    // Con versión instalada la app ya abre con ella; se comprueba el canal en segundo plano.
    void downloader?.start();
  });
}

app.on("window-all-closed", () => {
  app.quit();
});
