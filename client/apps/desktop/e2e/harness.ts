/**
 * Utilidades de los tests Playwright. Desde el sprint 39 (T5), `launchApp` abre el build web en
 * Chromium (el que sirve `webServer` en `playwright.config.ts`) y traduce los argumentos y
 * variables que antes recibía Electron:
 *
 * - `--replay=<ruta>`, `--replay-speed=<n>` y `--replay-interactive`: la página descarga el
 *   escenario de `/__dc-replay/` (lo sirve una ruta de Playwright) con `?replaySrc=`.
 * - `--dc-user-data=<dir>`: el `localStorage` de la pestaña se guarda en `<dir>` al cerrar y se
 *   carga al volver a abrir con la misma carpeta (como el `userData` de Electron).
 * - `NODE_ENV=test`, `DC_TEST_CLOCK` y `DC_PERF=1`: `?test=1`, `?clock=` y `?perf=1`.
 *
 * `launchElectron` queda para lo que solo existe en escritorio (transporte TCP, recursos y
 * actualizaciones del sprint 31), hasta que el sprint 43 retire Electron. También hay servidores
 * TCP falsos en 127.0.0.1 con puerto efímero y un registro de eventos del puente en la página.
 * Todo se cierra siempre (navegador, app y sockets) para no dejar procesos.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  type Browser,
  type BrowserContext,
  chromium,
  type ElectronApplication,
  _electron as electron,
  type Page,
} from "@playwright/test";

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Origen del build web de las pruebas (`webServer` de `playwright.config.ts`). */
export const WEB_ORIGIN = process.env.DC_UI_ORIGIN ?? "http://127.0.0.1:5176";
/** Ruta del escenario de la réplica dentro de la página. */
const REPLAY_PATH = "/__dc-replay/scenario.jsonl";
/** Fichero de la carpeta de datos con el `localStorage` de la pestaña. */
const STORAGE_FILE = "web-storage.json";

export const POLICY =
  '<?xml version="1.0"?><cross-domain-policy><allow-access-from domain="*" to-ports="*" /></cross-domain-policy>';
export const HC = "HCabcdefghijklmnopqrstuvwxyzabcdef";

export const nul = (s: string): Buffer => Buffer.from(`${s}\0`, "utf8");

/** Pestaña del build web. */
export interface Launched {
  browser: Browser;
  context: BrowserContext;
  page: Page;
  /** Carpeta de `--dc-user-data`, o `null`. */
  userData: string | null;
}

/** App de Electron (solo los tests de escritorio). */
export interface ElectronLaunched {
  app: ElectronApplication;
  page: Page;
}

interface WebArgs {
  replay: string | null;
  replaySpeed: string | null;
  replayInteractive: boolean;
  userData: string | null;
}

function parseWebArgs(args: readonly string[]): WebArgs {
  const out: WebArgs = {
    replay: null,
    replaySpeed: null,
    replayInteractive: false,
    userData: null,
  };
  for (const arg of args) {
    const eq = arg.indexOf("=");
    const flag = eq === -1 ? arg : arg.slice(0, eq);
    const value = eq === -1 ? "" : arg.slice(eq + 1);
    switch (flag) {
      case "--replay":
        out.replay = value;
        break;
      case "--replay-speed":
        out.replaySpeed = value;
        break;
      case "--replay-interactive":
        out.replayInteractive = true;
        break;
      case "--dc-user-data":
        out.userData = value;
        break;
      default:
        throw new Error(
          `launchApp: ${flag} no existe en el navegador (usa launchElectron)`,
        );
    }
  }
  return out;
}

/** Chromium con la GPU por Vulkan, como `apps/web/scripts/perf.mjs`; `DC_UI_GPU=software` la quita. */
function chromiumArgs(): string[] {
  return process.env.DC_UI_GPU === "software"
    ? []
    : [
        "--use-angle=vulkan",
        "--enable-features=Vulkan",
        "--ignore-gpu-blocklist",
      ];
}

export async function launchApp(
  args: string[] = [],
  env: Record<string, string> = {},
): Promise<Launched> {
  const parsed = parseWebArgs(args);
  const params = new URLSearchParams();
  if (parsed.replay !== null) {
    params.set("replaySrc", REPLAY_PATH);
    if (parsed.replaySpeed !== null)
      params.set("replaySpeed", parsed.replaySpeed);
    if (parsed.replayInteractive) params.set("replayInteractive", "1");
  }
  if (env.DC_TEST_CLOCK !== undefined) params.set("clock", env.DC_TEST_CLOCK);
  if (env.DC_PERF === "1") params.set("perf", "1");
  if (env.NODE_ENV === "test") params.set("test", "1");

  const storageFile =
    parsed.userData === null ? null : join(parsed.userData, STORAGE_FILE);
  const browser = await chromium.launch({ args: chromiumArgs() });
  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      serviceWorkers: "block",
      ...(storageFile !== null && existsSync(storageFile)
        ? { storageState: storageFile }
        : {}),
    });
    const scenario = parsed.replay;
    if (scenario !== null) {
      const body = readFileSync(scenario, "utf8");
      await context.route(`${WEB_ORIGIN}${REPLAY_PATH}`, (route) =>
        route.fulfill({ body, contentType: "text/plain; charset=utf-8" }),
      );
    }
    const page = await context.newPage();
    const query = params.toString();
    await page.goto(`${WEB_ORIGIN}/${query === "" ? "" : `?${query}`}`, {
      waitUntil: "domcontentloaded",
    });
    return { browser, context, page, userData: parsed.userData };
  } catch (err) {
    await browser.close();
    throw err;
  }
}

/** Tamaño de la página (antes, `setContentSize` de la ventana de Electron). */
export async function sizeWindow(
  launched: Launched,
  width = 1280,
  height = 800,
): Promise<void> {
  await launched.page.setViewportSize({ width, height });
}

export async function launchElectron(
  args: string[] = [],
  env: Record<string, string> = {},
): Promise<ElectronLaunched> {
  const require = createRequire(resolve(appDir, "package.json"));
  const executablePath = require("electron") as string;
  const app = await electron.launch({
    executablePath,
    args: [resolve(appDir, "out/main/index.js"), ...args],
    // `process.env` completo: `env` sustituye al del proceso, no se suma.
    env: { ...(process.env as Record<string, string>), ...env },
  });
  const page = await app.firstWindow();
  await page.waitForLoadState("domcontentloaded");
  return { app, page };
}

/** Cierra la pestaña o la app aunque falle; nunca lanza. Guarda el `localStorage` en `userData`. */
export async function closeApp(
  launched: Launched | ElectronLaunched | undefined,
): Promise<void> {
  if (launched === undefined) return;
  if ("app" in launched) {
    try {
      await launched.app.close();
    } catch {
      // ya cerrada
    }
    return;
  }
  try {
    if (launched.userData !== null) {
      const state = await launched.context.storageState();
      writeFileSync(
        join(launched.userData, STORAGE_FILE),
        JSON.stringify(state),
        "utf8",
      );
    }
  } catch {
    // pestaña ya cerrada: no hay nada que guardar
  }
  try {
    await launched.browser.close();
  } catch {
    // ya cerrado
  }
}

export interface FakeServer {
  port: number;
  /** Sockets aceptados. */
  sockets: net.Socket[];
  /** Todo lo recibido, concatenado. */
  received(): Buffer;
  /** Cierres vistos (sockets cuyo cliente cerró). */
  closedCount(): number;
  close(): Promise<void>;
}

export async function startServer(
  onConnection?: (socket: net.Socket) => void,
): Promise<FakeServer> {
  const sockets: net.Socket[] = [];
  const chunks: Buffer[] = [];
  let closed = 0;
  const server = net.createServer((socket) => {
    sockets.push(socket);
    socket.on("data", (d) => chunks.push(d));
    socket.on("close", () => {
      closed++;
    });
    socket.on("error", () => {});
    onConnection?.(socket);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as net.AddressInfo).port;
  return {
    port,
    sockets,
    received: () => Buffer.concat(chunks),
    closedCount: () => closed,
    close: () =>
      new Promise<void>((resolveClose) => {
        for (const s of sockets) s.destroy();
        server.close(() => resolveClose());
      }),
  };
}

export type BridgeEvent =
  | { kind: "line"; sessionId: string; line: string }
  | { kind: "status"; sessionId: string; status: string; detail?: string };

interface Hooked {
  __events?: BridgeEvent[];
}

/** Engancha oyentes del puente en la página y acumula los eventos en `window.__events`. */
export async function recordEvents(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as Hooked;
    const events: BridgeEvent[] = [];
    w.__events = events;
    window.dc.net.onLine((sessionId, line) => {
      events.push({ kind: "line", sessionId, line });
    });
    window.dc.net.onStatus((sessionId, status, detail) => {
      events.push(
        detail === undefined
          ? { kind: "status", sessionId, status }
          : { kind: "status", sessionId, status, detail },
      );
    });
  });
}

export function events(page: Page): Promise<BridgeEvent[]> {
  return page.evaluate(() => (window as unknown as Hooked).__events ?? []);
}

/** Rechazo de `open` desde la página: el `message` del error, o `"ok"` si resolvió. */
export function openFromPage(
  page: Page,
  sessionId: string,
  endpoint: { host: string; port: number; role: "login" | "game" },
): Promise<string> {
  return page.evaluate(
    async ({ sessionId, endpoint }) => {
      try {
        await window.dc.net.open(sessionId, endpoint);
        return "ok";
      } catch (err) {
        return err instanceof Error ? err.message : "?";
      }
    },
    { sessionId, endpoint },
  );
}

export function readText(path: string): string {
  return readFileSync(path, "utf8");
}
