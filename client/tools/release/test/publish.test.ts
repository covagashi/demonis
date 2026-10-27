import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sha1OfString } from "../src/manifest";
import { publish } from "../src/publish";
import { makeAssets, makeDist, tempDir } from "./support";

async function walk(dir: string, base = dir): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p, base)));
    else out.push(p.slice(base.length + 1));
  }
  return out.sort();
}

async function setup() {
  const assets = await tempDir("assets");
  const app = await tempDir("app");
  const out = await tempDir("out");
  return { assets, app, out };
}

const opts = (
  d: { assets: string; app: string; out: string },
  minApp = "0.1.0",
) => ({
  ...d,
  channel: "stable",
  minApp,
});

describe("release publish", () => {
  it("publish copies only new objects", async () => {
    const d = await setup();
    await makeAssets(d.assets, { "a.json": "uno", "b/c.webp": "dos" });
    const first = await publish(opts(d));
    expect(first.newObjects).toBe(2);
    await makeAssets(d.assets, {
      "a.json": "uno",
      "b/c.webp": "dos",
      "n.json": "tres",
    });
    const second = await publish(opts(d));
    expect(second.newObjects).toBe(1);
    const sha = sha1OfString("tres");
    expect(second.written).toContain(
      `assets/objects/${sha.slice(0, 2)}/${sha}`,
    );
    const objects = (await walk(join(d.out, "assets", "objects"))).length;
    expect(objects).toBe(3);
  });

  it("publish fails on sha1 mismatch with path", async () => {
    const d = await setup();
    await makeAssets(d.assets, {
      "ok.json": "bien",
      "mal/roto.webp": "original",
    });
    await writeFile(join(d.assets, "mal/roto.webp"), "alterado");
    await expect(publish(opts(d))).rejects.toThrow(/mal\/roto\.webp/);
    await expect(stat(join(d.out, "assets"))).rejects.toThrow();
  });

  it("publish never copies _build", async () => {
    const d = await setup();
    await makeAssets(
      d.assets,
      { "a.json": "uno" },
      { junk: { "_build/secreto.bin": "no", "_build/x/y.json": "no" } },
    );
    await publish(opts(d));
    const all = await walk(d.out);
    expect(all.some((p) => p.includes("_build"))).toBe(false);
    for (const p of all.filter((x) => x.startsWith("assets/objects/"))) {
      expect(await readFile(join(d.out, p), "utf8")).toBe("uno");
    }
  });

  it("publish second run writes nothing", async () => {
    const d = await setup();
    await makeAssets(d.assets, { "a.json": "uno", "b.json": "dos" });
    await makeDist(d.app, "1.0.0");
    const first = await publish(opts(d));
    expect(first.written.length).toBeGreaterThan(0);
    const before = await Promise.all(
      (await walk(d.out)).map(async (p) => [
        p,
        (await stat(join(d.out, p))).mtimeMs,
      ]),
    );
    const lines: string[] = [];
    const second = await publish({ ...opts(d), log: (l) => lines.push(l) });
    expect(second.written).toEqual([]);
    expect(second.newObjects).toBe(0);
    expect(lines.join("\n")).toContain("0 objetos nuevos");
    const after = await Promise.all(
      (await walk(d.out)).map(async (p) => [
        p,
        (await stat(join(d.out, p))).mtimeMs,
      ]),
    );
    expect(after).toEqual(before);
  });

  it("publish keeps other platforms files and merges downloads.json", async () => {
    const d = await setup();
    await makeAssets(d.assets, { "a.json": "uno" });
    await makeDist(d.app, "1.0.0", "linux");
    await publish(opts(d));
    const winDist = await tempDir("win");
    await makeDist(winDist, "1.0.0", "win");
    await publish({ ...opts(d), app: winDist });
    const macDist = await tempDir("mac");
    await makeDist(macDist, "1.0.0", "mac");
    await publish({ ...opts(d), app: macDist });
    // La carpeta de Linux sigue intacta tras publicar las otras.
    const files = await walk(join(d.out, "app"));
    expect(files).toEqual(
      expect.arrayContaining([
        "Demonis-1.0.0-x86_64.AppImage",
        "demonis_1.0.0_amd64.deb",
        "latest-linux.yml",
        "latest.yml",
        "latest-mac.yml",
        "Demonis-Setup-1.0.0.exe",
        "Demonis-Setup-1.0.0.exe.blockmap",
        "Demonis-1.0.0-mac-x64.zip",
      ]),
    );
    expect(files).not.toContain("builder-debug.yml");
    expect(files.some((f) => f.includes("linux-unpacked"))).toBe(false);
    const downloads = JSON.parse(
      await readFile(join(d.out, "app", "downloads.json"), "utf8"),
    );
    expect(downloads).toEqual({
      files: {
        "darwin-arm64": "Demonis-1.0.0-arm64.dmg",
        "darwin-x64": "Demonis-1.0.0-x64.dmg",
        "linux-x64-appimage": "Demonis-1.0.0-x86_64.AppImage",
        "linux-x64-deb": "demonis_1.0.0_amd64.deb",
        "win32-x64": "Demonis-Setup-1.0.0.exe",
      },
      version: "1.0.0",
    });
  });

  it("publish fails when minApp is newer than a published app", async () => {
    const d = await setup();
    await makeAssets(d.assets, { "a.json": "uno" });
    await makeDist(d.app, "1.0.0", "linux");
    await publish(opts(d, "1.0.0"));
    const winDist = await tempDir("win");
    await makeDist(winDist, "1.1.0", "win");
    await mkdir(join(d.out, "app"), { recursive: true });
    // Windows 1.1.0 llega, pero Linux sigue en 1.0.0 y minApp 1.1.0 lo dejaría en appTooOld.
    await expect(
      publish({ ...opts(d, "1.1.0"), app: winDist }),
    ).rejects.toThrow(/latest-linux\.yml/);
    // Con minApp igual a la versión más baja publicada pasa.
    await expect(
      publish({ ...opts(d, "1.0.0"), app: winDist }),
    ).resolves.toBeDefined();
  });

  it("publish writes sizes.json", async () => {
    const d = await setup();
    const m = await makeAssets(d.assets, {
      "a.json": "uno",
      "dup.json": "uno",
      "b.webp": "cuatro",
    });
    const r = await publish(opts(d));
    const sizes = JSON.parse(
      await readFile(
        join(d.out, "assets", "manifests", `${m.version}.sizes.json`),
        "utf8",
      ),
    );
    expect(sizes).toEqual({
      [sha1OfString("uno")]: 3,
      [sha1OfString("cuatro")]: 6,
    });
    expect(r.totalObjects).toBe(2);
    const channel = JSON.parse(
      await readFile(join(d.out, "assets", "channels", "stable.json"), "utf8"),
    );
    expect(channel).toEqual({
      fileCount: 3,
      manifestSha1: sha1OfString(
        await readFile(join(d.assets, "manifest.json")),
      ),
      minApp: "0.1.0",
      pipelineVersion: "1.2.0",
      totalBytes: 12,
      version: m.version,
    });
    const copy = await readFile(
      join(d.out, "assets", "manifests", `${m.version}.json`),
    );
    expect(copy.equals(await readFile(join(d.assets, "manifest.json")))).toBe(
      true,
    );
  });
});
