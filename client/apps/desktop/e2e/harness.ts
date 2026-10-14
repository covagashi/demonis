/**
 * Utilidades de los tests Playwright de Electron (sprint 03): lanzar la app, servidores TCP
 * falsos en 127.0.0.1 con puerto efímero y un registro de eventos del puente en la página.
 * Todo se cierra siempre (la app y los sockets) para no dejar procesos.
 */

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  type ElectronApplication,
  _electron as electron,
  type Page,
} from "@playwright/test";

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const POLICY =
  '<?xml version="1.0"?><cross-domain-policy><allow-access-from domain="*" to-ports="*" /></cross-domain-policy>';
export const HC = "HCabcdefghijklmnopqrstuvwxyzabcdef";

export const nul = (s: string): Buffer => Buffer.from(`${s}\0`, "utf8");

export interface Launched {
  app: ElectronApplication;
  page: Page;
}

export async function launchApp(
  args: string[] = [],
  env: Record<string, string> = {},
): Promise<Launched> {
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

/** Cierra la app aunque falle; nunca lanza. */
export async function closeApp(launched: Launched | undefined): Promise<void> {
  if (launched === undefined) return;
  try {
    await launched.app.close();
  } catch {
    // ya cerrada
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
