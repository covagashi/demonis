/**
 * Adaptador de Linux (AppImage) del e2e de empaquetado (sprint 31, T8). La «instalación» es copiar
 * la AppImage a una carpeta con permiso de escritura, que es lo que hace un usuario y lo que
 * necesita el actualizador (`mode: "auto"`).
 *
 * Playwright no puede lanzar un binario empaquetado con `_electron` (los fusibles quitan
 * `--inspect`): se lanza como proceso y se conecta con `chromium.connectOverCDP` a
 * `--remote-debugging-port`, que los fusibles dejan.
 */

import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import net from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

import type {
  BuildRequest,
  BuiltApp,
  LaunchRequest,
  ReleaseAdapter,
  RunningApp,
} from "./adapter";

const desktopDir = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/** Puerto TCP libre en 127.0.0.1. */
export function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = net.createServer();
    server.once("error", fail);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as net.AddressInfo;
      server.close(() => done(port));
    });
  });
}

function sha512Of(file: string): string {
  return createHash("sha512").update(readFileSync(file)).digest("base64");
}

/** Variable con la que se marcan los procesos de una instalación; la heredan los que relanza el actualizador. */
const MARK = "DC_E2E_INSTALL";

/** PIDs marcados con `MARK=<appImage>` (el entorno inicial de un proceso no cambia). */
function pidsOf(appImage: string): number[] {
  const found: number[] = [];
  for (const entry of readdirSync("/proc")) {
    if (!/^\d+$/.test(entry)) continue;
    try {
      const env = readFileSync(`/proc/${entry}/environ`, "utf8").split("\0");
      if (env.includes(`${MARK}=${appImage}`)) found.push(Number(entry));
    } catch {
      // proceso ajeno o ya terminado
    }
  }
  return found;
}

async function waitFor<T>(
  what: string,
  probe: () => Promise<T | null>,
  timeoutMs: number,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await probe();
    if (value !== null) return value;
    if (Date.now() > deadline) throw new Error(`tiempo agotado: ${what}`);
    await new Promise((r) => setTimeout(r, 200));
  }
}

export function createLinuxAdapter(): ReleaseAdapter {
  const builtBySha = new Map<string, string>();
  const launched = new Set<ChildProcess>();

  return {
    platform: "linux",

    async build(request: BuildRequest): Promise<BuiltApp> {
      const result = spawnSync(
        process.execPath,
        [
          join(desktopDir, "scripts/release-build.mjs"),
          "--platform",
          "linux",
          "--only",
          "appimage",
          "--version",
          request.version,
          "--out",
          request.outDir,
          // Paquete de pruebas: admite `--remote-debugging-port` (pregunta 11 del sprint 31).
          "--e2e",
        ],
        {
          cwd: desktopDir,
          env: { ...process.env, DC_UPDATE_BASE_URL: request.baseUrl },
          encoding: "utf8",
          maxBuffer: 64 * 1024 * 1024,
        },
      );
      if (result.status !== 0) {
        throw new Error(
          `release-build falló (${result.status}): ${result.stderr.slice(-2000)}`,
        );
      }
      const file = join(
        request.outDir,
        `Demonis-${request.version}-x86_64.AppImage`,
      );
      builtBySha.set(sha512Of(file), request.version);
      return { version: request.version, dir: request.outDir, file };
    },

    async install(built: BuiltApp, dir: string): Promise<string> {
      const bin = join(dir, "bin");
      mkdirSync(bin, { recursive: true });
      const target = join(bin, "Demonis.AppImage");
      copyFileSync(built.file, target);
      chmodSync(target, 0o755);
      return target;
    },

    async launch(
      installed: string,
      request: LaunchRequest,
    ): Promise<RunningApp> {
      const port = await freePort();
      let output = "";
      const child = spawn(
        installed,
        [`--remote-debugging-port=${port}`, ...request.args],
        {
          env: { ...process.env, ...request.env, [MARK]: installed },
          stdio: ["ignore", "pipe", "pipe"],
          detached: true,
        },
      );
      launched.add(child);
      child.stdout?.on("data", (d: Buffer) => {
        output += d.toString();
      });
      child.stderr?.on("data", (d: Buffer) => {
        output += d.toString();
      });
      const exited = new Promise<void>((done) => {
        child.once("exit", () => {
          launched.delete(child);
          done();
        });
      });
      const endpoint = `http://127.0.0.1:${port}`;
      await waitFor(
        "DevTools de la AppImage",
        async () => {
          try {
            return (await fetch(`${endpoint}/json/version`)).ok ? true : null;
          } catch {
            return null;
          }
        },
        60_000,
      );
      const browser = await chromium.connectOverCDP(endpoint);
      const page = await waitFor(
        "ventana de la AppImage",
        async () => {
          const pages = browser.contexts().flatMap((c) => c.pages());
          return pages[0] ?? null;
        },
        30_000,
      );
      const killGroup = async (): Promise<void> => {
        for (const pid of pidsOf(installed)) {
          try {
            process.kill(pid, "SIGKILL");
          } catch {
            // ya terminado
          }
        }
        try {
          if (child.pid !== undefined) process.kill(-child.pid, "SIGKILL");
        } catch {
          // ya terminado
        }
        await exited;
      };
      return {
        page,
        browser,
        output: () => output,
        kill: async () => {
          await browser.close().catch(() => undefined);
          await killGroup();
        },
        close: async () => {
          await page.close({ runBeforeUnload: false }).catch(() => undefined);
          await Promise.race([
            exited,
            new Promise((r) => setTimeout(r, 10_000)),
          ]);
          await browser.close().catch(() => undefined);
          await killGroup();
        },
        exited,
      };
    },

    running: (installed) => pidsOf(installed),

    async killAll(installed: string): Promise<void> {
      for (const pid of pidsOf(installed)) {
        try {
          process.kill(pid, "SIGKILL");
        } catch {
          // ya terminado
        }
      }
      for (const child of launched) {
        try {
          if (child.pid !== undefined) process.kill(-child.pid, "SIGKILL");
        } catch {
          // ya terminado
        }
      }
    },

    async installedVersion(installed: string): Promise<string | null> {
      return builtBySha.get(sha512Of(installed)) ?? null;
    },

    async uninstall(installed: string): Promise<void> {
      rmSync(installed, { force: true });
    },

    userDataDir: (env) =>
      join(env.XDG_CONFIG_HOME ?? join(env.HOME ?? "", ".config"), "Demonis"),
  };
}
