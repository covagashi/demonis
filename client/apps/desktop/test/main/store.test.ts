import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { type FsLike, nodeFs } from "../../src/main/fsLike";
import { createStore, StoreError } from "../../src/main/store";
import { MAX_STORE_VALUE_BYTES } from "../../src/shared/ipc";

const dirs: string[] = [];

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "dc-store-"));
  dirs.push(dir);
  return dir;
}

afterEach(async () => {
  for (const dir of dirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (err) {
    expect(err).toBeInstanceOf(StoreError);
    return (err as StoreError).code;
  }
  throw new Error("expected rejection");
}

describe("store", () => {
  it("store returns undefined for a missing key", async () => {
    const dir = await tempDir();
    const store = createStore({ dir, fs: nodeFs });
    expect(await store.get("settings")).toBeUndefined();
    expect(await store.get("heroes.roster")).toBeUndefined();
  });

  it("store rejects a key outside the whitelist", async () => {
    const dir = await tempDir();
    const store = createStore({ dir, fs: nodeFs });
    expect(await code(store.set("evil", 1))).toBe("invalidKey");
    expect(await code(store.set("__proto__", 1))).toBe("invalidKey");
    expect(await code(store.get("evil"))).toBe("invalidKey");
    expect(await code(store.set(5, 1))).toBe("invalidKey");
    expect(await readdir(dir)).toEqual([]); // no se escribe nada
  });

  it("store rejects values that are too large or not serializable", async () => {
    const dir = await tempDir();
    const store = createStore({ dir, fs: nodeFs });
    expect(await code(store.set("settings", undefined))).toBe(
      "notSerializable",
    );
    expect(await code(store.set("settings", () => 1))).toBe("notSerializable");
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(await code(store.set("settings", cyclic))).toBe("notSerializable");
    expect(await code(store.set("settings", 10n))).toBe("notSerializable");
    const big = "ñ".repeat(MAX_STORE_VALUE_BYTES / 2); // 2 bytes por ñ + comillas
    expect(await code(store.set("settings", big))).toBe("tooLarge");
    // Justo en el límite cabe.
    const fits = "a".repeat(MAX_STORE_VALUE_BYTES - 2);
    await store.set("settings", fits);
    expect(await store.get("settings")).toBe(fits);
  });

  it("store write is atomic and survives a reload", async () => {
    const dir = await tempDir();
    const store = createStore({ dir, fs: nodeFs });
    await Promise.all([
      store.set("settings", { volume: 3 }),
      store.set("heroes.roster", ["a", "b"]),
      store.set("settings", { volume: 4 }),
    ]);
    // Sin restos del temporal.
    expect(await readdir(dir)).toEqual(["store.json"]);
    // Otra instancia (recarga) lee lo escrito.
    const reloaded = createStore({ dir, fs: nodeFs });
    expect(await reloaded.get("settings")).toEqual({ volume: 4 });
    expect(await reloaded.get("heroes.roster")).toEqual(["a", "b"]);

    // Atomicidad: se escribe en el temporal y se renombra; si falla la escritura, el fichero
    // anterior queda intacto.
    const calls: string[] = [];
    let failNext = false;
    const spy: FsLike = {
      ...nodeFs,
      async writeText(path, data, mode) {
        calls.push(`write ${path.endsWith(".tmp") ? "tmp" : "final"}`);
        if (failNext) throw new Error("disco lleno");
        await nodeFs.writeText(path, data, mode);
      },
      async rename(from, to) {
        calls.push(
          `rename ${from.endsWith(".tmp") ? "tmp" : "?"}->${to.endsWith("store.json") ? "final" : "?"}`,
        );
        await nodeFs.rename(from, to);
      },
    };
    const guarded = createStore({ dir, fs: spy });
    await guarded.set("ui.layout", { cols: 2 });
    expect(calls).toEqual(["write tmp", "rename tmp->final"]);
    failNext = true;
    const before = await readFile(join(dir, "store.json"), "utf8");
    expect(await code(guarded.set("ui.layout", { cols: 9 }))).toBe("corrupt");
    expect(await readFile(join(dir, "store.json"), "utf8")).toBe(before);
    // El estado en memoria tampoco cambió.
    expect(await guarded.get("ui.layout")).toEqual({ cols: 2 });
  });

  it("store keeps a corrupt file untouched", async () => {
    const dir = await tempDir();
    const path = join(dir, "store.json");
    await writeFile(path, '{"settings": {oops', "utf8");
    const store = createStore({ dir, fs: nodeFs });
    expect(await store.get("settings")).toBeUndefined();
    expect(await store.get("heroes.roster")).toBeUndefined();
    expect(await code(store.set("settings", { a: 1 }))).toBe("corrupt");
    expect(await readFile(path, "utf8")).toBe('{"settings": {oops');
    expect(await readdir(dir)).toEqual(["store.json"]);
    // Un JSON que no es objeto también cuenta como corrupto.
    await writeFile(path, "[1,2]", "utf8");
    const arrayStore = createStore({ dir, fs: nodeFs });
    expect(await code(arrayStore.set("settings", 1))).toBe("corrupt");
  });

  it("store copies values so later mutations do not leak in", async () => {
    const dir = await tempDir();
    const store = createStore({ dir, fs: nodeFs });
    const value = { list: [1] };
    await store.set("settings", value);
    value.list.push(2);
    expect(await store.get("settings")).toEqual({ list: [1] });
  });
});
