import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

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
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  ipcMain,
  net,
  protocol,
  safeStorage,
} from "electron";

import { ARGS_EXIT_CODE, ArgsError, parseArgs, resolveUserPath } from "./args";
import { ASSETS_SCHEME, assetMime, resolveAssetPath } from "./assetsPath";
import { registerBridgeHandlers } from "./bridgeHandlers";
import {
  createEndpointPolicy,
  createOpenPolicy,
  type EndpointPolicy,
} from "./endpointPolicy";
import { nodeFs } from "./fsLike";
import {
  isTestEnv,
  parseTestClock,
  rendererQuery,
  replayInfo,
} from "./replayInfo";
import { createSecrets } from "./secrets";
import { createSessionHost, type IpcMainLike } from "./sessionHost";
import { createStore } from "./store";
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
 * Carpeta que sirve `dca://assets/`: `--assets <dir>`; empaquetada, `resources/assets`; en
 * desarrollo, `assets-out/` de la raíz del repositorio (`out/main/index.js` está cuatro niveles
 * por debajo).
 */
function assetsRoot(): string {
  if (args.assets !== null) return resolveUserPath(args.assets);
  if (app.isPackaged) return join(process.resourcesPath, "assets");
  return resolve(
    dirname(fileURLToPath(import.meta.url)),
    "../../../../assets-out",
  );
}

function registerAssetsProtocol(): void {
  const root = assetsRoot();
  const headers = (
    extra: Record<string, string> = {},
  ): Record<string, string> => ({
    // La página es otro origen (`http://localhost` en desarrollo, `file://` empaquetada).
    "Access-Control-Allow-Origin": "*",
    ...extra,
  });
  const notFound = (): Response =>
    new Response("not found", { status: 404, headers: headers() });
  protocol.handle(ASSETS_SCHEME, async (request) => {
    const file = resolveAssetPath(root, request.url);
    if (file === null) return notFound();
    try {
      // `Range` se reenvía: el `<audio>` de la música (sprint 30) necesita buscar para el bucle.
      const range = request.headers.get("range");
      const upstream = await net.fetch(
        pathToFileURL(file).toString(),
        range === null ? undefined : { headers: { range } },
      );
      if (!upstream.ok) return notFound();
      const extra: Record<string, string> = {
        "Content-Type": assetMime(file),
        "Accept-Ranges": "bytes",
      };
      for (const name of ["content-range", "accept-ranges", "content-length"]) {
        const value = upstream.headers.get(name);
        if (value !== null && range !== null) extra[name] = value;
      }
      return new Response(upstream.body, {
        status: upstream.status,
        headers: headers(extra),
      });
    } catch {
      return notFound();
    }
  });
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
    },
  });
  const contents = win.webContents;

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
  const userData = app.getPath("userData");
  const unregister = registerBridgeHandlers({
    ipc,
    windowId: contents.id,
    store: createStore({ dir: userData, fs: nodeFs }),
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
    host.dispose();
    unregister();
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

void app.whenReady().then(() => {
  registerAssetsProtocol();
  createWindow();
});

app.on("window-all-closed", () => {
  app.quit();
});
