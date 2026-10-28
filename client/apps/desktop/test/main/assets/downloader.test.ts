import { spawn } from "node:child_process";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createAssetStore } from "../../../src/main/assets/AssetStore";
import {
  createDownloader,
  type DownloaderOptions,
} from "../../../src/main/assets/Downloader";
import type { AssetStatus } from "../../../src/shared/ipc";
import {
  CLIENT_ROOT,
  type ReleaseServer,
  removeDir,
  startReleaseServer,
  tempDir,
  writeRemote,
} from "./support";

let remote: string;
let local: string;
const servers: ReleaseServer[] = [];

beforeEach(async () => {
  remote = await tempDir("remote");
  local = await tempDir("local");
});
afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => s.close()));
  await removeDir(remote);
  await removeDir(local);
});

async function serve(extra: string[] = []): Promise<ReleaseServer> {
  const s = await startReleaseServer(remote, extra);
  servers.push(s);
  return s;
}

function downloader(
  baseUrl: string | null,
  extra: Partial<DownloaderOptions> = {},
) {
  const store = createAssetStore({ dir: local });
  const dl = createDownloader({
    store,
    baseUrl,
    appVersion: "1.0.0",
    freeBytes: async () => Number.MAX_SAFE_INTEGER,
    sleep: async () => undefined,
    ...extra,
  });
  return { store, dl };
}

const objectKeys = (stats: Record<string, number>): string[] =>
  Object.keys(stats).filter((k) => k.startsWith("/assets/objects/"));

describe("Downloader", () => {
  it("downloads only files with unknown sha1", async () => {
    const v1 = await writeRemote(remote, {
      files: {
        "a.json": "contenido a",
        "b.json": "contenido b",
        "c/copia.json": "contenido a",
      },
    });
    const server = await serve();
    const first = downloader(server.url);
    await first.dl.start();
    let st = await first.dl.status();
    expect(st.state).toBe("ready");
    expect(st.installedVersion).toBe(v1.version);
    // Dos rutas con el mismo contenido: un solo objeto.
    expect(st.progress).toMatchObject({ doneFiles: 2, totalFiles: 2 });
    expect(objectKeys(await server.stats())).toHaveLength(2);

    const v2 = await writeRemote(remote, {
      files: {
        "a.json": "contenido a",
        "b.json": "contenido b cambiado",
        "c/copia.json": "contenido a",
        "d.json": "nuevo",
      },
    });
    const before = await server.stats();
    const second = downloader(server.url);
    await second.dl.start();
    st = await second.dl.status();
    expect(st).toMatchObject({
      state: "ready",
      installedVersion: v1.version,
      targetVersion: v2.version,
      pendingApply: true,
    });
    const after = await server.stats();
    const fetched = objectKeys(after).filter(
      (k) => (after[k] ?? 0) > (before[k] ?? 0),
    );
    expect(fetched.sort()).toEqual(
      [v2.shas["b.json"], v2.shas["d.json"]]
        .map((s) => `/assets/objects/${(s as string).slice(0, 2)}/${s}`)
        .sort(),
    );
    // La versión nueva no se activa hasta `apply`.
    expect((await second.store.current())?.version).toBe(v1.version);
    expect(await second.dl.apply()).toBe("applied");
    expect(await second.store.current()).toEqual({
      version: v2.version,
      previous: v1.version,
    });
    expect((await second.dl.status()).pendingApply).toBe(false);
  });

  it("apply waits while there are connected sessions", async () => {
    const v1 = await writeRemote(remote, { files: { "a.json": "uno" } });
    const server = await serve();
    await downloader(server.url).dl.start();
    const v2 = await writeRemote(remote, { files: { "a.json": "dos" } });
    let sessions = true;
    const { store, dl } = downloader(server.url, {
      hasSessions: () => sessions,
    });
    await dl.start();
    expect(await dl.apply()).toBe("busy");
    expect((await store.current())?.version).toBe(v1.version);
    sessions = false;
    expect(await dl.apply()).toBe("applied");
    expect((await store.current())?.version).toBe(v2.version);
    expect(await dl.apply()).toBe("none");
  });

  it("applies a pending version at boot", async () => {
    await writeRemote(remote, { files: { "a.json": "uno" } });
    const server = await serve();
    await downloader(server.url).dl.start();
    const v2 = await writeRemote(remote, { files: { "a.json": "dos" } });
    await downloader(server.url).dl.start();
    const { store, dl } = downloader(server.url);
    expect(await dl.applyPendingAtBoot()).toBe("applied");
    expect((await store.current())?.version).toBe(v2.version);
  });

  it("uses sizes.json and falls back to HEAD", async () => {
    const files = { "a.json": "x".repeat(100), "b.json": "y".repeat(50) };
    await writeRemote(remote, { files });
    const server = await serve();
    const withSizes = downloader(server.url);
    await withSizes.dl.start();
    let stats = await server.stats();
    expect(
      stats[
        "/assets/manifests/" +
          (await withSizes.dl.status()).targetVersion +
          ".sizes.json"
      ],
    ).toBe(1);
    // Con sizes.json cada objeto se pide una sola vez (GET) y el total sale de él.
    expect(Object.values(objectKeys(stats).map((k) => stats[k]))).toEqual([
      1, 1,
    ]);
    expect((await withSizes.dl.status()).progress.totalBytes).toBe(150);

    await removeDir(local);
    local = await tempDir("local");
    await writeRemote(remote, { files, noSizes: true });
    await rmSizes(remote);
    const second = await serve();
    const noSizes = downloader(second.url);
    await noSizes.dl.start();
    stats = await second.stats();
    // HEAD + GET por objeto, y el total sale de `content-length`.
    expect(Object.values(objectKeys(stats).map((k) => stats[k]))).toEqual([
      2, 2,
    ]);
    expect((await noSizes.dl.status()).progress.totalBytes).toBe(150);
    expect((await noSizes.dl.status()).state).toBe("ready");
  });

  it("resumes part file with Range", async () => {
    const content = "0123456789".repeat(1000);
    const v = await writeRemote(remote, { files: { "a.bin": content } });
    const server = await serve();
    const { store, dl } = downloader(server.url);
    const sha = v.shas["a.bin"] as string;
    await mkdir(join(local, "objects", sha.slice(0, 2)), { recursive: true });
    await writeFile(store.partPathFor(sha), content.slice(0, 4000));
    const ranges: (string | null)[] = [];
    const spy = downloader(server.url, {
      fetch: async (input, init) => {
        const headers = new Headers(init?.headers);
        if (String(input).includes("/objects/"))
          ranges.push(headers.get("range"));
        return fetch(input, init);
      },
    });
    await spy.dl.start();
    expect(ranges).toEqual(["bytes=4000-"]);
    expect((await spy.dl.status()).state).toBe("ready");
    expect(await readFile(store.pathFor(sha), "utf8")).toBe(content);
    await expect(stat(store.partPathFor(sha))).rejects.toThrow();
    void dl;
  });

  it("retries 3 times then reports path", async () => {
    const v = await writeRemote(remote, {
      files: { "roto.json": "no llega", "bueno.json": "si llega" },
    });
    const bad = v.shas["roto.json"] as string;
    const server = await serve([
      "--fail",
      `/assets/objects/${bad.slice(0, 2)}/${bad}:99`,
    ]);
    const waits: number[] = [];
    const { store, dl } = downloader(server.url, {
      sleep: async (ms) => void waits.push(ms),
    });
    await dl.start();
    const st = await dl.status();
    expect(st.state).toBe("error");
    expect(st.errorPath).toBe("roto.json");
    expect(waits).toEqual([1000, 4000, 16000]);
    const stats = await server.stats();
    expect(stats[`/assets/objects/${bad.slice(0, 2)}/${bad}`]).toBe(4);
    // El resto siguió y la versión no se activó.
    expect(await store.has(v.shas["bueno.json"] as string)).toBe(true);
    expect(await store.current()).toBeNull();
  });

  it("recovers when a cut connection succeeds on retry", async () => {
    const content = "abcdefghij".repeat(2000);
    const v = await writeRemote(remote, { files: { "a.bin": content } });
    const sha = v.shas["a.bin"] as string;
    const server = await serve([
      "--fail",
      `/assets/objects/${sha.slice(0, 2)}/${sha}:1:cut`,
    ]);
    const { store, dl } = downloader(server.url);
    await dl.start();
    expect((await dl.status()).state).toBe("ready");
    expect(await readFile(store.pathFor(sha), "utf8")).toBe(content);
  });

  it("rejects manifest with wrong sha1", async () => {
    const v = await writeRemote(remote, {
      files: { "a.json": "uno" },
      channelManifestSha1: "0".repeat(40),
    });
    const server = await serve();
    const { store, dl } = downloader(server.url);
    await dl.start();
    expect(await dl.status()).toMatchObject({
      state: "error",
      detail: "manifestSha1",
    });
    expect(await store.manifest(v.version)).toBeNull();
    expect(await store.current()).toBeNull();
    expect(objectKeys(await server.stats())).toHaveLength(0);
  });

  it("rejects manifest whose version does not match files", async () => {
    await writeRemote(remote, {
      files: { "a.json": "uno" },
      mutateManifest: (m) => {
        m.files = { ...(m.files as object), "extra.json": "1".repeat(40) };
      },
    });
    const server = await serve();
    const { store, dl } = downloader(server.url);
    await dl.start();
    expect(await dl.status()).toMatchObject({
      state: "error",
      detail: "manifestVersion",
    });
    expect(await store.current()).toBeNull();
    expect(objectKeys(await server.stats())).toHaveLength(0);
  });

  it("appTooOld when minApp is newer", async () => {
    await writeRemote(remote, { files: { "a.json": "uno" }, minApp: "2.0.0" });
    const server = await serve();
    const { dl } = downloader(server.url);
    await dl.start();
    expect(await dl.status()).toMatchObject({
      state: "appTooOld",
      minApp: "2.0.0",
    });
    const stats = await server.stats();
    expect(Object.keys(stats).some((k) => k.includes("/manifests/"))).toBe(
      false,
    );
  });

  it("incompatible when the pipeline major differs", async () => {
    await writeRemote(remote, {
      files: { "a.json": "uno" },
      pipelineVersion: "1.0.0",
    });
    const server = await serve();
    const { dl } = downloader(server.url);
    await dl.start();
    expect((await dl.status()).state).toBe("incompatible");
  });

  it("noSpace before downloading", async () => {
    await writeRemote(remote, { files: { "a.json": "uno" } });
    const server = await serve();
    const { dl } = downloader(server.url, { freeBytes: async () => 1024 });
    await dl.start();
    expect((await dl.status()).state).toBe("noSpace");
    expect(objectKeys(await server.stats())).toHaveLength(0);
  });

  it("offline uses installed version", async () => {
    const v = await writeRemote(remote, { files: { "a.json": "uno" } });
    const server = await serve();
    await downloader(server.url).dl.start();
    await server.close();
    servers.length = 0;
    const { dl } = downloader("http://127.0.0.1:1");
    await dl.start();
    expect(await dl.status()).toMatchObject({
      state: "offline",
      installedVersion: v.version,
    });
  });

  it("without network and without a version reports error", async () => {
    const { dl } = downloader("http://127.0.0.1:1");
    await dl.start();
    expect(await dl.status()).toMatchObject({
      state: "error",
      detail: "network",
      installedVersion: null,
    });
  });

  it("pause stops the download and start resumes it", async () => {
    const files: Record<string, string> = {};
    for (let i = 0; i < 6; i++) files[`f${i}.bin`] = `${i}`.repeat(5000);
    await writeRemote(remote, { files });
    const server = await serve(["--slow", "150"]);
    const states: string[] = [];
    const { store, dl } = downloader(server.url);
    dl.onProgress((s) => states.push(s.state));
    const run = dl.start();
    await waitFor(() => states.includes("downloading"));
    dl.pause();
    await run;
    expect((await dl.status()).state).toBe("paused");
    expect(await store.current()).toBeNull();
    await dl.start();
    expect((await dl.status()).state).toBe("ready");
    expect((await store.current())?.version).toBeTruthy();
  });

  it("emits progress at most every 250 ms", async () => {
    const files: Record<string, string> = {};
    for (let i = 0; i < 30; i++) files[`f${i}.bin`] = `${i}`.repeat(200);
    await writeRemote(remote, { files });
    const server = await serve();
    let clock = 0;
    const seen: AssetStatus[] = [];
    const { dl } = downloader(server.url, { now: () => clock });
    dl.onProgress((s) => {
      if (s.state === "downloading") seen.push(s);
    });
    await dl.start();
    // Con el reloj parado solo salen los cambios de estado, no cada fichero.
    expect(seen.length).toBeLessThanOrEqual(2);
    expect((await dl.status()).progress.doneFiles).toBe(30);
    clock = 0;
  });

  it("kill mid download keeps current version", async () => {
    await writeRemote(remote, { files: { "base.json": "version uno" } });
    const server = await serve();
    const first = downloader(server.url);
    await first.dl.start();
    const v1 = (await first.store.current())?.version;
    expect(v1).toBeTruthy();

    const files: Record<string, string> = { "base.json": "version uno" };
    for (let i = 0; i < 24; i++) files[`n${i}.bin`] = `${i}-`.repeat(3000);
    const v2 = await writeRemote(remote, { files });
    const slow = await serve(["--slow", "120"]);

    const child = spawn(
      process.execPath,
      [
        "--import",
        "tsx",
        join(CLIENT_ROOT, "apps/desktop/test/main/assets/killChild.ts"),
        local,
        slow.url,
      ],
      { cwd: CLIENT_ROOT, stdio: ["ignore", "pipe", "inherit"] },
    );
    let out = "";
    child.stdout?.on("data", (c: Buffer) => {
      out += c.toString();
    });
    await waitFor(
      () => /PROGRESS [3-9]/.test(out) || out.includes("DONE"),
      30_000,
    );
    expect(out).not.toContain("DONE");
    child.kill("SIGKILL");
    await new Promise<void>((r) => child.once("exit", () => r()));

    // La versión instalada sigue intacta.
    const afterKill = createAssetStore({ dir: local });
    expect((await afterKill.current())?.version).toBe(v1);
    expect(
      JSON.parse(await readFile(join(local, "current.json"), "utf8")).version,
    ).toBe(v1);

    // Relanzado, termina sin repetir lo ya verificado y deja la versión nueva pendiente.
    const again = downloader(server.url);
    await again.dl.start();
    expect(await again.dl.status()).toMatchObject({
      state: "ready",
      pendingApply: true,
      targetVersion: v2.version,
    });
    expect((await again.store.current())?.version).toBe(v1);
    expect(await again.dl.apply()).toBe("applied");
    expect((await again.store.current())?.version).toBe(v2.version);
  }, 60_000);
});

async function waitFor(cond: () => boolean, timeoutMs = 10_000): Promise<void> {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeoutMs)
      throw new Error("waitFor: tiempo agotado");
    await new Promise((r) => setTimeout(r, 20));
  }
}

async function rmSizes(base: string): Promise<void> {
  const { readdir, rm } = await import("node:fs/promises");
  const dir = join(base, "assets/manifests");
  for (const name of await readdir(dir)) {
    if (name.endsWith(".sizes.json")) await rm(join(dir, name));
  }
}
