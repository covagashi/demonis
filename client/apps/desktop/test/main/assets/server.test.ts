import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createAssetHandler } from "../../../src/main/assets/AssetServer";
import { createAssetStore } from "../../../src/main/assets/AssetStore";

const SHA = {
  json: "1".repeat(40),
  mp3: "2".repeat(40),
  png: "3".repeat(40),
};

/** `net.fetch("file://...")` de pruebas: decodifica la URL como lo hace Electron y honra `Range`. */
async function fetchFile(
  url: string,
  init?: { headers: Record<string, string> },
): Promise<Response> {
  let data: Buffer;
  try {
    data = await readFile(fileURLToPath(url));
  } catch {
    return new Response("nope", { status: 404 });
  }
  const range = init?.headers.range;
  const m = range === undefined ? null : /^bytes=(\d+)-(\d*)$/.exec(range);
  if (m === null) {
    return new Response(new Uint8Array(data), { status: 200 });
  }
  const start = Number(m[1]);
  const end = m[2] === "" ? data.length - 1 : Number(m[2]);
  return new Response(new Uint8Array(data.subarray(start, end + 1)), {
    status: 206,
    headers: {
      "content-range": `bytes ${start}-${end}/${data.length}`,
      "content-length": String(end - start + 1),
    },
  });
}

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "dc server-"));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

async function install(
  dir: string,
  files: Record<string, string>,
  contents: Record<string, string>,
) {
  await mkdir(join(dir, "manifests"), { recursive: true });
  await writeFile(
    join(dir, "manifests", "v1.json"),
    JSON.stringify({ version: "v1", files }),
  );
  for (const [sha, text] of Object.entries(contents)) {
    const file = join(dir, "objects", sha.slice(0, 2), sha);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, text);
  }
  const store = createAssetStore({ dir });
  await store.commit("v1");
  return store;
}

const get = (
  handler: (r: Request) => Promise<Response>,
  path: string,
  headers: Record<string, string> = {},
) => handler(new Request(`dca://assets/${path}`, { headers }));

describe("AssetServer", () => {
  it("AssetServer resolves path through manifest sha1", async () => {
    const dir = join(root, "assets");
    const store = await install(
      dir,
      { "tiles/tiles.json": SHA.json, "Tiles/Case.png": SHA.png },
      { [SHA.json]: '{"ok":true}', [SHA.png]: "png" },
    );
    const handler = createAssetHandler({
      source: { kind: "store", store },
      fetchFile,
    });
    const res = await get(handler, "tiles/tiles.json");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('{"ok":true}');
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    // Revisión final: nada servido por `dca://` se ejecuta como documento.
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-security-policy")).toBe(
      "default-src 'none'; sandbox",
    );
    // Ruta exacta: mayúsculas distintas no existen; la clave con mayúsculas sí.
    expect((await get(handler, "tiles/Tiles.json")).status).toBe(404);
    expect((await get(handler, "Tiles/Case.png")).status).toBe(200);
    expect((await get(handler, "tiles/case.png")).status).toBe(404);
    expect((await get(handler, "missing.json")).status).toBe(404);
    // Una clave heredada de Object no existe.
    expect((await get(handler, "constructor")).status).toBe(404);
    expect((await get(handler, "__proto__")).status).toBe(404);
  });

  it("AssetServer rejects traversal", async () => {
    const dir = join(root, "assets");
    const store = await install(
      dir,
      { "a.json": SHA.json },
      { [SHA.json]: "{}" },
    );
    await writeFile(join(root, "secret.txt"), "secret");
    const handler = createAssetHandler({
      source: { kind: "store", store },
      fetchFile,
    });
    for (const bad of [
      "%2e%2e/secret.txt",
      "%2E%2E%2Fsecret.txt",
      "a%5C..%5Ca.json",
      "C:/Windows/win.ini",
      "%43%3a/x",
      "a%00.json",
      "%2e",
      "%zz",
      "",
    ]) {
      expect((await get(handler, bad)).status, bad).toBe(404);
    }
    for (const bad of [
      "dca://other/a.json",
      "dca://assets:80/a.json",
      "http://assets/a.json",
    ]) {
      expect((await handler(new Request(bad))).status, bad).toBe(404);
    }
  });

  it("AssetServer serves mp3 with audio/mpeg and honors Range", async () => {
    const dir = join(root, "assets");
    const store = await install(
      dir,
      { "music/a.mp3": SHA.mp3 },
      { [SHA.mp3]: "0123456789" },
    );
    const handler = createAssetHandler({
      source: { kind: "store", store },
      fetchFile,
    });
    const full = await get(handler, "music/a.mp3");
    expect(full.status).toBe(200);
    expect(full.headers.get("content-type")).toBe("audio/mpeg");
    expect(full.headers.get("accept-ranges")).toBe("bytes");
    const part = await get(handler, "music/a.mp3", { range: "bytes=2-5" });
    expect(part.status).toBe(206);
    expect(await part.text()).toBe("2345");
    expect(part.headers.get("content-range")).toBe("bytes 2-5/10");
    expect(part.headers.get("content-type")).toBe("audio/mpeg");
  });

  it("AssetServer 503 without installed version", async () => {
    const store = createAssetStore({ dir: join(root, "assets") });
    const handler = createAssetHandler({
      source: { kind: "store", store },
      fetchFile,
    });
    expect((await get(handler, "tiles/tiles.json")).status).toBe(503);
    // Una petición inválida sigue siendo 404 aunque no haya versión.
    expect((await get(handler, "%2e%2e%2fx")).status).toBe(404);
  });

  it("AssetServer serves from a userData path with spaces", async () => {
    const dir = join(root, "Application Support", "Demonis #1 ñ", "assets");
    const store = await install(
      dir,
      { "a b/ñ.json": SHA.json },
      { [SHA.json]: "espacios" },
    );
    const handler = createAssetHandler({
      source: { kind: "store", store },
      fetchFile,
    });
    const res = await get(handler, "a%20b/%C3%B1.json");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("espacios");
  });

  it("dev mode serves assets-out directly", async () => {
    const out = join(root, "assets out");
    await mkdir(join(out, "tiles"), { recursive: true });
    await writeFile(join(out, "tiles", "tiles.json"), "{}");
    const handler = createAssetHandler({
      source: { kind: "dev", root: out },
      fetchFile,
    });
    const res = await get(handler, "tiles/tiles.json");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("{}");
    expect(res.headers.get("content-type")).toBe("application/json");
    expect((await get(handler, "tiles/none.json")).status).toBe(404);
    expect((await get(handler, "%2e%2e%2fx")).status).toBe(404);
  });
});
