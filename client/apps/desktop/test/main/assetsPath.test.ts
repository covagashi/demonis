import { resolve, sep } from "node:path";

import { describe, expect, it } from "vitest";

import { assetMime, resolveAssetPath } from "../../src/main/assetsPath";

const root = resolve("fake-root", "assets-out");
const inside = (...parts: string[]): string => [root, ...parts].join(sep);

describe("assets protocol", () => {
  it("dca resolves paths inside the assets folder", () => {
    expect(resolveAssetPath(root, "dca://assets/tiles/tiles.json")).toBe(
      inside("tiles", "tiles.json"),
    );
    expect(
      resolveAssetPath(root, "dca://assets/tiles/atlas/ground-0.json?v=1#x"),
    ).toBe(inside("tiles", "atlas", "ground-0.json"));
    expect(resolveAssetPath(root, "dca://assets/a%20b/c.webp")).toBe(
      inside("a b", "c.webp"),
    );
    expect(resolveAssetPath(root, "dca://assets//tiles///tiles.json")).toBe(
      inside("tiles", "tiles.json"),
    );
  });

  it("dca rejects traversal and foreign paths", () => {
    for (const bad of [
      "dca://assets/%2E%2E%2Fsecret.txt",
      "dca://assets/tiles\\..\\x",
      "dca://assets/%5c..%5cx",
      "dca://assets/C:/Windows/win.ini",
      "dca://assets/%43%3a/x",
      "dca://assets/x%00.json",
      "dca://assets/%zz",
      "dca://assets/",
      "dca://assets",
      "dca://other/tiles/tiles.json",
      "dca://user@assets/tiles.json",
      "dca://assets:80/tiles.json",
      "http://assets/tiles/tiles.json",
      "file:///C:/Windows/win.ini",
      "no es una url",
    ]) {
      expect(resolveAssetPath(root, bad), bad).toBeNull();
    }
  });

  it("dca never leaves the folder, even with dot segments", () => {
    // El parser de URL ya colapsa `..` (también como `%2e%2e`) antes de que llegue la petición:
    // lo que importa es que el resultado nunca salga de la raíz.
    for (const dotted of [
      "dca://assets/../secret.txt",
      "dca://assets/tiles/../../secret.txt",
      "dca://assets/%2e%2e/secret.txt",
      "dca://assets/tiles/%2e%2e/%2e%2e/x",
      "dca://assets/..%2f..%2fsecret.txt",
      "dca://assets/./tiles.json",
    ]) {
      const path = resolveAssetPath(root, dotted);
      expect(path === null || path.startsWith(root + sep), dotted).toBe(true);
    }
  });

  it("dca sets a content type by extension", () => {
    expect(assetMime("a/b.json")).toBe("application/json");
    expect(assetMime("a/b.WEBP")).toBe("image/webp");
    expect(assetMime("a/b")).toBe("application/octet-stream");
  });
});
