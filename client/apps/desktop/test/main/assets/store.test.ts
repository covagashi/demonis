import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  utimes,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  type AssetFs,
  createAssetStore,
  nodeAssetFs,
  PART_MAX_AGE_MS,
} from "../../../src/main/assets/AssetStore";

const A = "a".repeat(40);
const B = "b".repeat(40);
const C = "c".repeat(40);

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "dc-store-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function putManifest(
  version: string,
  files: Record<string, string>,
): Promise<void> {
  await mkdir(join(dir, "manifests"), { recursive: true });
  await writeFile(
    join(dir, "manifests", `${version}.json`),
    JSON.stringify({ version, files }),
  );
}
async function putObject(sha1: string, name = sha1): Promise<string> {
  const file = join(dir, "objects", sha1.slice(0, 2), name);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, "x");
  return file;
}

describe("AssetStore", () => {
  it("AssetStore commit is atomic", async () => {
    await putManifest("v1", { "a.json": A });
    await putObject(A);
    const store = createAssetStore({ dir });
    expect(await store.current()).toBeNull();
    await store.commit("v1");
    expect(
      JSON.parse(await readFile(join(dir, "current.json"), "utf8")),
    ).toEqual({
      version: "v1",
      previous: null,
    });

    // v2 con un objeto que falta: no se escribe nada y el puntero queda en v1.
    await putManifest("v2", { "a.json": A, "b.json": B });
    await expect(store.commit("v2")).rejects.toMatchObject({
      code: "missingObjects",
      missing: [B],
    });
    expect(await store.current()).toEqual({ version: "v1", previous: null });
    expect(
      JSON.parse(await readFile(join(dir, "current.json"), "utf8")).version,
    ).toBe("v1");

    // Un fallo al escribir el temporal tampoco toca current.json ni deja basura.
    await putObject(B);
    const failing: AssetFs = {
      ...nodeAssetFs,
      writeDurable: () => Promise.reject(new Error("disk full")),
    };
    const broken = createAssetStore({ dir, fs: failing });
    await expect(broken.commit("v2")).rejects.toThrow("disk full");
    expect(
      JSON.parse(await readFile(join(dir, "current.json"), "utf8")).version,
    ).toBe("v1");

    await store.commit("v2");
    expect(await store.current()).toEqual({ version: "v2", previous: "v1" });
    const fresh = createAssetStore({ dir });
    expect(await fresh.current()).toEqual({ version: "v2", previous: "v1" });
    expect(
      (await nodeAssetFs.list(dir)).filter((n) => n.endsWith(".tmp")),
    ).toEqual([]);
  });

  it("AssetStore commit retries rename on EPERM", async () => {
    await putManifest("v1", { "a.json": A });
    await putObject(A);
    let calls = 0;
    const sleeps: number[] = [];
    const flaky: AssetFs = {
      ...nodeAssetFs,
      async rename(from, to) {
        calls++;
        if (calls < 3) {
          throw Object.assign(new Error("busy"), {
            code: calls === 1 ? "EPERM" : "EBUSY",
          });
        }
        await nodeAssetFs.rename(from, to);
      },
    };
    const store = createAssetStore({
      dir,
      fs: flaky,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
    });
    await store.commit("v1");
    expect(calls).toBe(3);
    expect(sleeps).toEqual([200, 200]);
    expect((await store.current())?.version).toBe("v1");

    // Tres fallos seguidos: se rinde y el puntero no cambia.
    await putManifest("v2", { "a.json": A });
    const always: AssetFs = {
      ...nodeAssetFs,
      rename: () =>
        Promise.reject(Object.assign(new Error("x"), { code: "EACCES" })),
    };
    const stuck = createAssetStore({ dir, fs: always, sleep: async () => {} });
    await expect(stuck.commit("v2")).rejects.toThrow("x");
    // Un código distinto no se reintenta.
    let enoent = 0;
    const other: AssetFs = {
      ...nodeAssetFs,
      rename: () => {
        enoent++;
        return Promise.reject(
          Object.assign(new Error("y"), { code: "ENOSPC" }),
        );
      },
    };
    await expect(
      createAssetStore({ dir, fs: other, sleep: async () => {} }).commit("v2"),
    ).rejects.toThrow("y");
    expect(enoent).toBe(1);
  });

  it("AssetStore gc keeps current and previous", async () => {
    await putManifest("v1", { "a.json": A, "b.json": B });
    await putManifest("v2", { "a.json": A, "c.json": C });
    await putManifest("v3", { "c.json": C });
    const D = "d".repeat(40);
    for (const sha of [A, B, C, D]) await putObject(sha);
    const oldPart = await putObject(D, `${D}.part`);
    const newPart = await putObject(A, `${A}.part`);
    const now = Date.now();
    const old = new Date(now - PART_MAX_AGE_MS - 60_000);
    await utimes(oldPart, old, old);

    const store = createAssetStore({ dir });
    await store.commit("v1");
    await store.commit("v2"); // current v2, previous v1
    // v3 no es ni current ni previous: sus objetos exclusivos sobran.
    const result = await store.gc();
    expect(result).toEqual({ removedObjects: 1, removedParts: 1 });
    for (const sha of [A, B, C]) expect(await store.has(sha)).toBe(true);
    expect(await store.has(D)).toBe(false);
    expect(await nodeAssetFs.exists(oldPart)).toBe(false);
    expect(await nodeAssetFs.exists(newPart)).toBe(true);
    expect(await nodeAssetFs.exists(join(dir, "manifests", "v3.json"))).toBe(
      false,
    );
    expect(await nodeAssetFs.exists(join(dir, "manifests", "v1.json"))).toBe(
      true,
    );

    // Al pasar a v3, v1 deja de estar protegida y B se retira; A sigue por v2.
    await putManifest("v3", { "c.json": C });
    await store.commit("v3");
    expect(await store.current()).toEqual({ version: "v3", previous: "v2" });
    expect(await store.gc()).toEqual({ removedObjects: 1, removedParts: 0 });
    expect(await store.has(B)).toBe(false);
    expect(await store.has(A)).toBe(true);
  });
});
