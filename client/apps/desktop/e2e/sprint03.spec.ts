import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test } from "@playwright/test";

import {
  closeApp,
  type ElectronLaunched,
  events,
  HC,
  launchElectron,
  nul,
  openFromPage,
  POLICY,
  recordEvents,
  startServer,
} from "./harness";

const tempDirs: string[] = [];
async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "dc-ui-"));
  tempDirs.push(dir);
  return dir;
}

test.afterEach(async () => {
  for (const dir of tempDirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

test("bridge exposes only the C2 surface", async () => {
  let launched: ElectronLaunched | undefined;
  try {
    launched = await launchElectron();
    const { page } = launched;
    const keys = await page.evaluate(() => Object.keys(window.dc).sort());
    // Sprint 31 amplía C2 con `assets` y `updates` (T3 y T5); el sprint 32, con `importer` (T5).
    expect(keys).toEqual([
      "assets",
      "assetsBaseUrl",
      "importer",
      "net",
      "secrets",
      "store",
      "updates",
      "version",
      "window",
    ]);
    expect(await page.evaluate(() => typeof require)).toBe("undefined");
    expect(await page.evaluate(() => typeof process)).toBe("undefined");
    expect(
      await page.evaluate(() => Object.keys(window.dc.net).sort()),
    ).toEqual(["close", "onLine", "onStatus", "open", "send"]);
    expect(await page.evaluate(() => window.dc.assetsBaseUrl)).toBe(
      "dca://assets/",
    );
    expect(await page.evaluate(() => typeof window.dc.window.isFocused())).toBe(
      "boolean",
    );
  } finally {
    await closeApp(launched);
  }
});

test("net round-trip with a fake login server", async () => {
  const server = await startServer((socket) => {
    // La política y un mensaje vacío no deben llegar al renderer.
    socket.write(nul(POLICY));
    socket.write(Buffer.from("\0", "utf8"));
    socket.write(nul(HC));
  });
  let launched: ElectronLaunched | undefined;
  try {
    launched = await launchElectron([
      `--login-endpoint=127.0.0.1:${server.port}`,
    ]);
    const { page } = launched;
    await recordEvents(page);
    expect(
      await openFromPage(page, "h1", {
        host: "127.0.0.1",
        port: server.port,
        role: "login",
      }),
    ).toBe("ok");
    await expect
      .poll(async () => (await events(page)).filter((e) => e.kind === "line"))
      .toEqual([{ kind: "line", sessionId: "h1", line: HC }]);
    await page.evaluate(() => window.dc.net.send("h1", "1.43.7e|es"));
    await expect
      .poll(() => server.received().toString("utf8"))
      .toBe("1.43.7e|es\n\0");
    await page.evaluate(() => window.dc.net.close("h1"));
    await expect
      .poll(async () =>
        (await events(page))
          .filter((e) => e.kind === "status")
          .map((e) => (e.kind === "status" ? e.status : "")),
      )
      .toEqual(["connecting", "open", "closed"]);
    const lines = (await events(page)).filter((e) => e.kind === "line");
    expect(lines).toHaveLength(1);
    // Una línea inválida lanza RangeError síncrono en el renderer.
    expect(
      await page.evaluate(() => {
        try {
          window.dc.net.send("h1", "a\0b");
          return "sent";
        } catch (err) {
          return err instanceof Error ? err.name : "?";
        }
      }),
    ).toMatch(/RangeError|Error/);
  } finally {
    await closeApp(launched);
    await server.close();
  }
});

test("unknown endpoint is forbidden", async () => {
  const server = await startServer();
  let launched: ElectronLaunched | undefined;
  try {
    // El login permitido es otro puerto; este servidor no está configurado.
    launched = await launchElectron(["--login-endpoint=127.0.0.1:1"]);
    const { page } = launched;
    expect(
      await openFromPage(page, "h1", {
        host: "127.0.0.1",
        port: server.port,
        role: "login",
      }),
    ).toBe("forbidden");
    // Un game sin anuncio de AYK tampoco.
    expect(
      await openFromPage(page, "h1", {
        host: "127.0.0.1",
        port: server.port,
        role: "game",
      }),
    ).toBe("forbidden");
    expect(
      await openFromPage(page, "h1", { host: "", port: 1, role: "login" }),
    ).toBe("invalid");
    expect(server.sockets).toHaveLength(0);
  } finally {
    await closeApp(launched);
    await server.close();
  }
});

test("game endpoint allowed after AYK", async () => {
  const game = await startServer((socket) => socket.write(nul("HG")));
  const login = await startServer((socket) => {
    socket.write(nul(HC));
    socket.write(nul(`AYK127.0.0.1:${game.port};17`));
  });
  let launched: ElectronLaunched | undefined;
  try {
    launched = await launchElectron([
      `--login-endpoint=127.0.0.1:${login.port}`,
    ]);
    const { page } = launched;
    await recordEvents(page);
    const gameEndpoint = {
      host: "127.0.0.1",
      port: game.port,
      role: "game" as const,
    };
    // Antes del anuncio, nadie puede abrir el game.
    expect(await openFromPage(page, "h2", gameEndpoint)).toBe("forbidden");
    expect(
      await openFromPage(page, "h1", {
        host: "127.0.0.1",
        port: login.port,
        role: "login",
      }),
    ).toBe("ok");
    await expect
      .poll(async () =>
        (await events(page)).some(
          (e) => e.kind === "line" && e.line.startsWith("AYK"),
        ),
      )
      .toBe(true);
    // El anuncio es de h1: h2 sigue sin permiso.
    expect(await openFromPage(page, "h2", gameEndpoint)).toBe("forbidden");
    await page.evaluate(() => window.dc.net.close("h1"));
    expect(await openFromPage(page, "h1", gameEndpoint)).toBe("ok");
    await expect
      .poll(async () =>
        (await events(page)).some((e) => e.kind === "line" && e.line === "HG"),
      )
      .toBe(true);
    expect(game.sockets).toHaveLength(1);
  } finally {
    await closeApp(launched);
    await login.close();
    await game.close();
  }
});

test("replay mode serves a synthetic fixture", async () => {
  const dir = await tempDir();
  const path = join(dir, "login.jsonl");
  const records = [
    { t: 0, dir: "in", s: "h1", ch: "login", line: POLICY },
    { t: 10, dir: "in", s: "h1", ch: "login", line: HC },
    { t: 20, dir: "out", s: "h1", ch: "login", line: "1.43.7e|es" },
    { t: 30, dir: "in", s: "h1", ch: "login", line: "AlK1" },
  ];
  await writeFile(
    path,
    `${records.map((r) => JSON.stringify(r)).join("\n")}\n`,
  );
  let launched: ElectronLaunched | undefined;
  try {
    launched = await launchElectron([`--replay=${path}`, "--replay-speed=0"]);
    const { page } = launched;
    await recordEvents(page);
    // En modo réplica no hay política de destinos.
    expect(
      await openFromPage(page, "h1", {
        host: "203.0.113.7",
        port: 1135,
        role: "login",
      }),
    ).toBe("ok");
    await expect
      .poll(async () =>
        (await events(page))
          .filter((e) => e.kind === "line")
          .map((e) => (e.kind === "line" ? e.line : "")),
      )
      .toEqual([HC, "AlK1"]);
  } finally {
    await closeApp(launched);
  }
});

test("renderer reload closes the sockets", async () => {
  const server = await startServer((socket) => socket.write(nul(HC)));
  let launched: ElectronLaunched | undefined;
  try {
    launched = await launchElectron([
      `--login-endpoint=127.0.0.1:${server.port}`,
    ]);
    const { page } = launched;
    expect(
      await openFromPage(page, "h1", {
        host: "127.0.0.1",
        port: server.port,
        role: "login",
      }),
    ).toBe("ok");
    await expect.poll(() => server.sockets.length).toBe(1);
    expect(server.closedCount()).toBe(0);
    await page.reload();
    await expect.poll(() => server.closedCount(), { timeout: 2000 }).toBe(1);
  } finally {
    await closeApp(launched);
    await server.close();
  }
});

test("store survives an app restart", async () => {
  const userData = await tempDir();
  let first: ElectronLaunched | undefined;
  let second: ElectronLaunched | undefined;
  try {
    first = await launchElectron([`--dc-user-data=${userData}`]);
    expect(
      await first.page.evaluate(() => window.dc.store.get("settings")),
    ).toBeUndefined();
    await first.page.evaluate(() =>
      window.dc.store.set("settings", { volume: 7, name: "héroe" }),
    );
    expect(
      await first.page.evaluate(async () => {
        try {
          await window.dc.store.set("evil" as "settings", 1);
          return "ok";
        } catch (err) {
          return err instanceof Error ? err.message : "?";
        }
      }),
    ).toBe("invalidKey");
    await closeApp(first);
    first = undefined;

    second = await launchElectron([`--dc-user-data=${userData}`]);
    expect(
      await second.page.evaluate(() => window.dc.store.get("settings")),
    ).toEqual({ volume: 7, name: "héroe" });
  } finally {
    await closeApp(first);
    await closeApp(second);
  }
});

test("window api sets the title without control characters", async () => {
  let launched: ElectronLaunched | undefined;
  try {
    launched = await launchElectron();
    const { app, page } = launched;
    await page.evaluate(() =>
      window.dc.window.setTitle("  Demonis \u0007 h1  "),
    );
    await expect
      .poll(() =>
        app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0]?.getTitle(),
        ),
      )
      .toBe("Demonis  h1");
  } finally {
    await closeApp(launched);
  }
});
