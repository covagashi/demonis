/**
 * Sprint 31, T8 (`@release`): instalación, primera descarga de assets, versión diferencial y
 * actualización de la app contra la AppImage real (`release-build`) y el `serve` de `tools/release`.
 * Todo en carpetas temporales. Los assets son un subconjunto del `assets-out` real (idioma, UI y
 * catálogos que pide el login) más ficheros propios en `e2e/`, para no bajar los 40.000 reales.
 * El adaptador de cada sistema está en `e2e/release/` (`linux.ts`; Windows y macOS son de T9).
 */

import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import {
  adapterFor,
  type BuiltApp,
  type ReleaseAdapter,
  type RunningApp,
} from "./release/adapter";
import { freePort } from "./release/linux";
import {
  createBaseSample,
  deriveSample,
  hasRealAssets,
  objectRequests,
  publish,
  type Sample,
  type ServeProcess,
  serve,
} from "./release/support";

interface Status {
  state: string;
  installedVersion: string | null;
  targetVersion: string | null;
  pendingApply: boolean;
  progress: { doneFiles: number; totalFiles: number; doneBytes: number };
  detail: string | null;
}

interface DcWindow {
  dc: {
    version: string;
    assets: { status(): Promise<Status>; apply(): Promise<void> };
    store: {
      get(key: string): Promise<unknown>;
      set(key: string, value: unknown): Promise<void>;
    };
  };
}

test.describe.configure({ mode: "serial" });

test.describe("sprint31 release @release", () => {
  let adapter: ReleaseAdapter | null = null;
  let root = "";
  let port = 0;
  let baseUrl = "";
  let pub = "";
  let home = "";
  let installRoot = "";
  let installed = "";
  let userData = "";
  let env: Record<string, string> = {};
  let server: ServeProcess | undefined;
  let running: RunningApp | undefined;
  let app0: BuiltApp;
  let app1: BuiltApp;
  const samples: Record<"A" | "B" | "C" | "D", Sample> = {} as never;

  const args = (): string[] => [
    `--update-base-url=${baseUrl}`,
    `--dc-user-data=${userData}`,
    "--password-store=basic",
  ];

  async function start(
    extraEnv: Record<string, string> = {},
  ): Promise<RunningApp> {
    if (adapter === null) throw new Error("sin adaptador");
    running = await adapter.launch(installed, {
      args: args(),
      env: { ...env, ...extraEnv },
    });
    return running;
  }

  async function stop(): Promise<void> {
    if (running === undefined) return;
    await running.close();
    running = undefined;
  }

  async function status(page: Page): Promise<Status> {
    return page.evaluate(() =>
      (window as unknown as DcWindow).dc.assets.status(),
    );
  }

  async function until(
    page: Page,
    what: string,
    pred: (s: Status) => boolean,
    timeoutMs = 60_000,
  ): Promise<Status> {
    const deadline = Date.now() + timeoutMs;
    let last: Status | undefined;
    for (;;) {
      last = await status(page);
      if (pred(last)) return last;
      if (Date.now() > deadline)
        throw new Error(
          `tiempo agotado: ${what}; último estado ${JSON.stringify(last)}`,
        );
      await page.waitForTimeout(100);
    }
  }

  const current = (): { version: string; previous: string | null } =>
    JSON.parse(
      readFileSync(join(userData, "assets", "current.json"), "utf8"),
    ) as { version: string; previous: string | null };

  function partFiles(): string[] {
    const objects = join(userData, "assets", "objects");
    if (!existsSync(objects)) return [];
    return readdirSync(objects, { recursive: true, encoding: "utf8" })
      .filter((p) => p.endsWith(".part"))
      .map((p) => join(objects, p));
  }

  const objectPath = (sha: string): string =>
    `/assets/objects/${sha.slice(0, 2)}/${sha}`;

  function newObjects(from: Sample, to: Sample): string[] {
    const had = new Set(Object.values(from.manifest.files));
    return [...new Set(Object.values(to.manifest.files))]
      .filter((sha) => !had.has(sha))
      .map(objectPath)
      .sort();
  }

  async function serverStats(): Promise<Record<string, number>> {
    if (server === undefined) throw new Error("servidor parado");
    return server.stats();
  }

  async function restartServer(
    opts: { fail?: string[]; slow?: number } = {},
  ): Promise<ServeProcess> {
    await server?.stop();
    server = await serve({ dir: pub, port, ...opts });
    return server;
  }

  test.beforeAll(async () => {
    test.setTimeout(300_000);
    adapter = await adapterFor(process.platform);
    if (adapter === null) {
      throw new Error(
        `sin adaptador para ${process.platform}: ver T9 del sprint 31`,
      );
    }
    expect(
      hasRealAssets(),
      "falta assets-out/manifest.json (subconjunto del login)",
    ).toBe(true);
    root = mkdtempSync(join(tmpdir(), "dc-s31-t8-"));
    pub = join(root, "pub");
    home = join(root, "home");
    installRoot = join(root, "install");
    mkdirSync(home, { recursive: true });
    env = {
      HOME: home,
      XDG_CONFIG_HOME: join(home, "config"),
      XDG_CACHE_HOME: join(home, "cache"),
    };
    userData = adapter.userDataDir(env);
    port = await freePort();
    baseUrl = `http://127.0.0.1:${port}`;

    // Paso 1: dos versiones de la app (0.31.0 y 0.31.1) y las cuatro versiones de assets.
    app0 = await adapter.build({
      version: "0.31.0",
      outDir: join(root, "build-0"),
      baseUrl,
    });
    app1 = await adapter.build({
      version: "0.31.1",
      outDir: join(root, "build-1"),
      baseUrl,
    });
    samples.A = createBaseSample(join(root, "assets-A"));
    samples.B = deriveSample(samples.A, join(root, "assets-B"), (put) => {
      for (const i of [0, 1, 2])
        put(`e2e/a${i}.bin`, Buffer.from(`cambiado ${i} ${Math.random()}`));
      put("e2e/nuevo.bin", Buffer.from(`nuevo ${Math.random()}`));
    });
    samples.C = deriveSample(samples.B, join(root, "assets-C"), (put) => {
      for (let i = 0; i < 5; i++)
        put(`e2e/c${i}.bin`, Buffer.from(`c${i} ${Math.random()}`));
    });
    samples.D = deriveSample(samples.C, join(root, "assets-D"), (put) => {
      for (let i = 0; i < 3; i++)
        put(
          `e2e/big${i}.bin`,
          Buffer.alloc(3 * 1024 * 1024, `${i}${Math.random()}`),
        );
    });
    console.log(
      `muestra A: ${Object.keys(samples.A.manifest.files).length} ficheros, ${samples.A.uniqueObjects} objetos, ${samples.A.bytes} bytes (versión ${samples.A.manifest.version})`,
    );
    // La app 0.31.0 y los assets A; la 0.31.1 se publica más tarde.
    publish({ out: pub, assets: samples.A.dir, app: app0.dir });
    installed = await adapter.install(app0, installRoot);
  });

  test.afterAll(async () => {
    await running?.kill().catch(() => undefined);
    if (adapter !== null && installed !== "") await adapter.killAll(installed);
    await server?.stop();
    if (installRoot !== "") {
      try {
        chmodSync(join(installRoot, "bin"), 0o755);
      } catch {
        // no existe
      }
    }
    if (root !== "") rmSync(root, { recursive: true, force: true });
  });

  test("first run downloads the assets with progress and reaches the login", async () => {
    test.setTimeout(180_000);
    await restartServer({ slow: 60 });
    const app = await start();
    const seen = {
      screen: false,
      meter: false,
      maxDone: 0,
      states: new Set<string>(),
    };
    const deadline = Date.now() + 120_000;
    for (;;) {
      const view = await app.page.evaluate(() => ({
        screen:
          document
            .querySelector("[data-screen]")
            ?.getAttribute("data-screen") ?? null,
        meter: document.querySelector('[role="meter"]') !== null,
      }));
      if (view.screen === "assets") seen.screen = true;
      if (view.meter) seen.meter = true;
      const s = await status(app.page);
      seen.states.add(s.state);
      seen.maxDone = Math.max(seen.maxDone, s.progress.doneFiles);
      if (view.screen === "login") break;
      if (Date.now() > deadline)
        throw new Error(
          `el login no apareció: ${JSON.stringify([...seen.states])}`,
        );
      await app.page.waitForTimeout(50);
    }
    expect(seen.screen).toBe(true);
    expect(seen.meter).toBe(true);
    expect(seen.states.has("downloading")).toBe(true);
    expect(seen.maxDone).toBeGreaterThan(0);
    expect(
      await app.page.evaluate(() => (window as unknown as DcWindow).dc.version),
    ).toBe("0.31.0");

    const done = await status(app.page);
    expect(done.state).toBe("ready");
    expect(done.installedVersion).toBe(samples.A.manifest.version);
    expect(current()).toEqual({
      version: samples.A.manifest.version,
      previous: null,
    });
    const requests = objectRequests(await serverStats());
    expect(requests.paths).toHaveLength(samples.A.uniqueObjects);
    expect(requests.total).toBe(samples.A.uniqueObjects);
    // Un ajuste del usuario que tiene que sobrevivir a la actualización de la app.
    await app.page.evaluate(() =>
      (window as unknown as DcWindow).dc.store.set("settings", {
        e2e: "conservado",
      }),
    );
    await stop();
  });

  test("a new assets version downloads only the new objects", async () => {
    test.setTimeout(120_000);
    publish({ out: pub, assets: samples.B.dir, app: app0.dir });
    await restartServer();
    const app = await start();
    // Con versión instalada la app abre sin pantalla de recursos y baja la nueva en segundo plano.
    await app.page
      .locator('[data-screen="login"]')
      .waitFor({ timeout: 60_000 });
    const s = await until(
      app.page,
      "B descargada",
      (x) => x.pendingApply && x.state === "ready",
    );
    expect(s.installedVersion).toBe(samples.A.manifest.version);
    const requests = objectRequests(await serverStats());
    expect(requests.total).toBe(4);
    expect(requests.paths).toEqual(newObjects(samples.A, samples.B));
    expect(requests.paths).toHaveLength(4);
    await app.page.evaluate(() =>
      (window as unknown as DcWindow).dc.assets.apply(),
    );
    expect(current()).toEqual({
      version: samples.B.manifest.version,
      previous: samples.A.manifest.version,
    });
    expect((await status(app.page)).installedVersion).toBe(
      samples.B.manifest.version,
    );
    await stop();
  });

  test("injected server failures are retried and the download recovers", async () => {
    test.setTimeout(120_000);
    publish({ out: pub, assets: samples.C.dir, app: app0.dir });
    await restartServer({ fail: ["*/objects/*:2"] });
    const app = await start();
    await app.page
      .locator('[data-screen="login"]')
      .waitFor({ timeout: 60_000 });
    const s = await until(
      app.page,
      "C descargada",
      (x) => x.pendingApply && x.state === "ready",
      90_000,
    );
    expect(s.detail).toBeNull();
    const requests = objectRequests(await serverStats());
    const wanted = newObjects(samples.B, samples.C);
    expect(requests.paths).toEqual(wanted);
    expect(requests.total).toBe(wanted.length + 2);
    await app.page.evaluate(() =>
      (window as unknown as DcWindow).dc.assets.apply(),
    );
    expect(current()).toEqual({
      version: samples.C.manifest.version,
      previous: samples.B.manifest.version,
    });
    await stop();
  });

  test("a killed download resumes and the installed version keeps serving", async () => {
    test.setTimeout(150_000);
    publish({ out: pub, assets: samples.D.dir, app: app0.dir });
    await restartServer({ fail: ["*/objects/*:1:cut"] });
    const app = await start();
    await app.page
      .locator('[data-screen="login"]')
      .waitFor({ timeout: 60_000 });
    const deadline = Date.now() + 60_000;
    while (!partFiles().some((p) => statSync(p).size > 0)) {
      if (Date.now() > deadline) throw new Error("no apareció ningún .part");
      await app.page.waitForTimeout(20);
    }
    await app.kill();
    running = undefined;
    const parts = partFiles();
    expect(parts.length).toBeGreaterThan(0);
    expect(current().version).toBe(samples.C.manifest.version);

    await restartServer();
    const again = await start();
    await again.page
      .locator('[data-screen="login"]')
      .waitFor({ timeout: 60_000 });
    // Mientras D no está aplicada, la instalada (C) sigue sirviendo sus ficheros.
    const served = await again.page.evaluate(
      async () => (await fetch("dca://assets/e2e/a0.bin")).status,
    );
    expect(served).toBe(200);
    const s = await until(
      again.page,
      "D descargada",
      (x) => x.pendingApply && x.state === "ready",
      90_000,
    );
    expect(s.installedVersion).toBe(samples.C.manifest.version);
    const requests = objectRequests(await serverStats());
    expect(requests.ranged, "la descarga reanuda con Range").toBeGreaterThan(0);
    // Solo se piden los objetos que no quedaron completos antes de matar la app (entre ellos, los
    // que tenían .part), y todos son de D.
    const wanted = newObjects(samples.C, samples.D);
    expect(requests.paths.length).toBeGreaterThan(0);
    for (const path of requests.paths) expect(wanted).toContain(path);
    for (const part of parts) {
      expect(requests.paths).toContain(objectPath(basename(part, ".part")));
    }
    expect(partFiles()).toEqual([]);
    await again.page.evaluate(() =>
      (window as unknown as DcWindow).dc.assets.apply(),
    );
    expect(current()).toEqual({
      version: samples.D.manifest.version,
      previous: samples.C.manifest.version,
    });
    await stop();
  });

  test("without write permission the update notice is notify and Descargar logs the download url", async () => {
    test.setTimeout(150_000);
    publish({ out: pub, assets: samples.D.dir, app: app1.dir });
    await restartServer();
    const bin = join(installRoot, "bin");
    chmodSync(bin, 0o555);
    try {
      const app = await start({ NODE_ENV: "test" });
      const notice = app.page.locator('[role="status"][data-update-mode]');
      await expect(notice).toBeVisible({ timeout: 90_000 });
      await expect(notice).toHaveAttribute("data-update-mode", "notify");
      await expect(notice).toContainText("0.31.1");
      await notice.getByRole("button", { name: "Descargar" }).click();
      await expect
        .poll(() => app.output(), { timeout: 15_000 })
        .toContain("open-download");
      const line =
        app
          .output()
          .split("\n")
          .find((l) => l.includes("open-download")) ?? "";
      expect(line).toContain(`${baseUrl}/app/Demonis-0.31.1-x86_64.AppImage`);
      expect(
        JSON.parse(readFileSync(join(pub, "app", "downloads.json"), "utf8"))
          .files["linux-x64-appimage"],
      ).toBe("Demonis-0.31.1-x86_64.AppImage");
      await stop();
    } finally {
      chmodSync(bin, 0o755);
    }
  });

  test("the app updates to a major version from latest-linux.yml and keeps its settings", async () => {
    test.setTimeout(240_000);
    if (adapter === null) throw new Error("sin adaptador");
    expect(await adapter.installedVersion(installed)).toBe("0.31.0");
    const app = await start();
    const notice = app.page.locator('[role="status"][data-update-mode]');
    await expect(notice).toBeVisible({ timeout: 150_000 });
    await expect(notice).toHaveAttribute("data-update-mode", "auto");
    await expect(notice).toContainText("0.31.1");
    const before = adapter.running(installed);
    expect(before.length).toBeGreaterThan(0);
    await notice.getByRole("button", { name: "Reiniciar ahora" }).click();
    // El actualizador sustituye la AppImage y relanza la nueva (sin los argumentos de la prueba).
    await Promise.race([app.exited, new Promise((r) => setTimeout(r, 60_000))]);
    await expect
      .poll(() => adapter?.installedVersion(installed), { timeout: 60_000 })
      .toBe("0.31.1");
    await expect
      .poll(
        () =>
          (adapter?.running(installed) ?? []).filter(
            (pid) => !before.includes(pid),
          ).length,
        { timeout: 60_000 },
      )
      .toBeGreaterThan(0);
    await app.browser.close().catch(() => undefined);
    running = undefined;
    await adapter.killAll(installed);
    await expect
      .poll(() => adapter?.running(installed).length, { timeout: 30_000 })
      .toBe(0);

    // La versión nueva vuelve con los mismos ajustes y los mismos assets.
    const next = await start();
    await next.page
      .locator('[data-screen="login"]')
      .waitFor({ timeout: 60_000 });
    expect(
      await next.page.evaluate(
        () => (window as unknown as DcWindow).dc.version,
      ),
    ).toBe("0.31.1");
    expect(
      await next.page.evaluate(() =>
        (window as unknown as DcWindow).dc.store.get("settings"),
      ),
    ).toEqual({ e2e: "conservado" });
    expect((await status(next.page)).installedVersion).toBe(
      samples.D.manifest.version,
    );
    await stop();
  });

  test("uninstalling the app keeps the user data", async () => {
    if (adapter === null) throw new Error("sin adaptador");
    await adapter.killAll(installed);
    await adapter.uninstall(installed);
    expect(existsSync(installed)).toBe(false);
    expect(existsSync(join(userData, "assets", "current.json"))).toBe(true);
    expect(
      readdirSync(join(userData, "assets", "objects")).length,
    ).toBeGreaterThan(0);
  });
});
