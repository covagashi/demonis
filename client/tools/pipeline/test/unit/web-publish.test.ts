import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";

import { describe, expect, it } from "vitest";

import type { PipelinePaths } from "../../src/config";
import { sha1 } from "../../src/util/hash";
import { stableStringify } from "../../src/util/json";
import { achievementIcons, buildTilesIndex } from "../../src/web/asset-indexes";
import {
  buildShards,
  fnv1a32,
  objectExt,
  objectPath,
  SHARD_TARGET,
  shardKey,
  stageWebPublish,
  type WebIndex,
} from "../../src/web/publish-web";

function setup(files: Record<string, string | Buffer>): {
  paths: PipelinePaths;
  web: string;
  write: (files: Record<string, string | Buffer>) => void;
} {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "web-publish-"));
  const out = path.join(root, "assets-out");
  const web = path.join(root, "assets-web");
  const write = (next: Record<string, string | Buffer>): void => {
    fs.rmSync(out, { recursive: true, force: true });
    const manifest: Record<string, string> = {};
    for (const [rel, data] of Object.entries(next)) {
      const file = path.join(out, rel);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, data);
      manifest[rel] = sha1(fs.readFileSync(file));
    }
    fs.writeFileSync(
      path.join(out, "manifest.json"),
      stableStringify({
        version: sha1(stableStringify(manifest)).slice(0, 12),
        files: manifest,
      }),
    );
  };
  write(files);
  return {
    web,
    write,
    paths: {
      rc: root,
      out,
      build: path.join(out, "_build"),
      cache: path.join(root, "cache"),
      vendor: root,
      php: root,
      vendorLock: root,
    },
  };
}

const quiet = { log: () => {} };
const bigJson = JSON.stringify({
  cells: Array.from({ length: 400 }, (_, i) => ({ i, g: 1 })),
});

describe("web-publish", () => {
  it("hashes FNV-1a like the reference vectors (shared with the service worker)", () => {
    expect(fnv1a32("")).toBe(0x811c9dc5);
    expect(fnv1a32("a")).toBe(0xe40c292c);
    expect(fnv1a32("foobar")).toBe(0xbf9cf968);
    expect(fnv1a32("maps/10000.json")).toBe(fnv1a32("maps/10000.json"));
  });

  it("names objects by hash with the file extension", () => {
    expect(objectExt("maps/1.json")).toBe(".json");
    expect(objectExt("creatures/3/meta.json.gz")).toBe(".gz");
    expect(objectExt("x/.hidden")).toBe("");
    expect(objectExt("data/README")).toBe("");
    expect(objectPath("ab12.webp")).toBe("_o/ab/ab12.webp");
    expect(shardKey("maps/1.json")).toBe("maps");
    expect(shardKey("top.json")).toBe("");
  });

  it("splits each folder into ceil(n / target) shards by hash", () => {
    const files: Record<string, string> = {};
    for (let i = 0; i < SHARD_TARGET + 10; i++)
      files[`maps/${i}.json`] = "aa".repeat(20);
    files["ui/a.webp"] = "bb".repeat(20);
    const shards = buildShards(files);
    expect(shards.get("maps")).toHaveLength(2);
    expect(shards.get("ui")).toHaveLength(1);
    const rel = "maps/7.json";
    const bucket = fnv1a32(rel) % 2;
    expect(shards.get("maps")?.[bucket]?.[rel]).toBe(`${"aa".repeat(20)}.json`);
  });

  it("publishes objects, shards, a small index, brotli and the hard-linked tree", async () => {
    const { paths, web } = setup({
      "maps/1.json": bigJson,
      "maps/2.json": bigJson, // mismo contenido: un objeto
      "ui/a.webp": Buffer.from([1, 2, 3]),
      "creatures/3/meta.json.gz": zlib.gzipSync("{}"),
    });
    const r = await stageWebPublish(paths, { webOut: web, ...quiet });
    expect(r.code).toBe(0);
    expect(r.newObjects).toBe(3);
    const index = JSON.parse(
      fs.readFileSync(path.join(web, "_index.json"), "utf8"),
    ) as WebIndex;
    expect(index.files).toBe(4);
    expect(Object.keys(index.shards).sort()).toEqual([
      "creatures",
      "maps",
      "ui",
    ]);
    const jsonHash = sha1(bigJson);
    const obj = path.join(web, "_o", jsonHash.slice(0, 2), `${jsonHash}.json`);
    expect(fs.readFileSync(obj, "utf8")).toBe(bigJson);
    expect(
      zlib.brotliDecompressSync(fs.readFileSync(`${obj}.br`)).toString(),
    ).toBe(bigJson);
    // Sin .br para lo que ya va comprimido.
    const gzHash = sha1(
      fs.readFileSync(path.join(paths.out, "creatures/3/meta.json.gz")),
    );
    expect(
      fs.existsSync(
        path.join(web, "_o", gzHash.slice(0, 2), `${gzHash}.gz.br`),
      ),
    ).toBe(false);
    // Árbol: enlaces duros al objeto (mismo inodo), con su .br.
    expect(fs.statSync(path.join(web, "maps/1.json")).ino).toBe(
      fs.statSync(obj).ino,
    );
    expect(fs.statSync(path.join(web, "maps/2.json.br")).ino).toBe(
      fs.statSync(`${obj}.br`).ino,
    );
    // Cada trozo resuelve sus rutas.
    const shardHash = index.shards.maps?.[0] as string;
    const shard = JSON.parse(
      fs.readFileSync(path.join(web, "_shards", `${shardHash}.json`), "utf8"),
    );
    expect(shard["maps/1.json"]).toBe(`${jsonHash}.json`);
  });

  it("is incremental and keeps the previous version's objects for one publish", async () => {
    const s = setup({ "maps/1.json": bigJson, "ui/a.webp": "v1" });
    await stageWebPublish(s.paths, { webOut: s.web, ...quiet });
    const again = await stageWebPublish(s.paths, { webOut: s.web, ...quiet });
    expect(again.newObjects).toBe(0);
    expect(again.removed).toBe(0);

    const v1 = path.join(s.web, objectPath(`${sha1("v1")}.webp`));
    s.write({ "maps/1.json": bigJson, "ui/b.webp": "v2" });
    const second = await stageWebPublish(s.paths, { webOut: s.web, ...quiet });
    expect(second.newObjects).toBe(1);
    expect(fs.existsSync(v1)).toBe(true); // lo nombra _index.prev.json
    expect(fs.existsSync(path.join(s.web, "ui/a.webp"))).toBe(false); // el árbol es el vigente
    expect(fs.existsSync(path.join(s.web, "ui/b.webp"))).toBe(true);

    s.write({ "maps/1.json": bigJson, "ui/c.webp": "v3" });
    await stageWebPublish(s.paths, { webOut: s.web, ...quiet });
    expect(fs.existsSync(v1)).toBe(false); // dos publicaciones después
    expect(
      fs.existsSync(path.join(s.web, objectPath(`${sha1("v2")}.webp`))),
    ).toBe(true);
  });

  it("fails when a file does not match the manifest", async () => {
    const s = setup({ "maps/1.json": bigJson });
    fs.writeFileSync(path.join(s.paths.out, "maps/1.json"), "otro");
    const err = console.error;
    console.error = () => {};
    try {
      const r = await stageWebPublish(s.paths, { webOut: s.web, ...quiet });
      expect(r.code).toBe(1);
    } finally {
      console.error = err;
    }
  });
});

describe("asset-indexes", () => {
  it("lists each page's image, size and sorted frame names in atlas order", () => {
    const pages: Record<string, unknown> = {
      "tiles/atlas/ground-0.json": {
        frames: { g3_f2: {}, g3_f1: {} },
        meta: { image: "ground-0.webp", size: { w: 64, h: 32 } },
      },
      "tiles/atlas/object-0.json": {
        frames: { o1_f1: {} },
        meta: { image: "object-0.webp" },
      },
    };
    const index = buildTilesIndex(
      ["tiles/atlas/ground-0.json", "tiles/atlas/object-0.json"],
      (rel) => pages[rel] as never,
    );
    expect(index).toEqual({
      v: 1,
      atlases: ["tiles/atlas/ground-0.json", "tiles/atlas/object-0.json"],
      pages: [
        { image: "ground-0.webp", size: [64, 32], frames: ["g3_f1", "g3_f2"] },
        { image: "object-0.webp", size: [0, 0], frames: ["o1_f1"] },
      ],
    });
  });
});

describe("asset-indexes: achievement icons", () => {
  it("lists the icons under demonis/achievements relative to demonis/", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "asset-indexes-"));
    const dir = path.join(root, "demonis", "achievements");
    fs.mkdirSync(path.join(dir, "monsters"), { recursive: true });
    fs.writeFileSync(path.join(dir, "12.webp"), "x");
    fs.writeFileSync(path.join(dir, "monsters", "31.webp"), "x");
    fs.writeFileSync(path.join(dir, "index.json"), "{}");
    expect(achievementIcons(root)).toEqual([
      "achievements/12.webp",
      "achievements/monsters/31.webp",
    ]);
    expect(achievementIcons(path.join(root, "nada"))).toEqual([]);
  });
});
