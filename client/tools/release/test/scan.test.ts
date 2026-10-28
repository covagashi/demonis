import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createPackage } from "@electron/asar";
import { describe, expect, it } from "vitest";
import { findPackages, scanPackage } from "../src/scan";
import { tempDir } from "./support";

async function makeAsar(
  resources: string,
  entries: Record<string, string>,
): Promise<void> {
  const src = await tempDir("asar-src");
  for (const [path, content] of Object.entries(entries)) {
    await mkdir(join(src, path, ".."), { recursive: true });
    await writeFile(join(src, path), content);
  }
  await mkdir(resources, { recursive: true });
  await createPackage(src, join(resources, "app.asar"));
}

describe("release scan-package", () => {
  it("scan-package fails with a planted .swf", async () => {
    const dir = await tempDir("scan-swf");
    await makeAsar(join(dir, "resources"), { "out/main.js": "x" });
    await writeFile(join(dir, "demonis"), "bin");
    await expect(scanPackage(dir)).resolves.toMatchObject({ violations: [] });

    await writeFile(join(dir, "resources", "intro.swf"), "CWS");
    const planted = await scanPackage(dir);
    expect(planted.violations).toEqual(["resources/intro.swf (SWF)"]);

    const inAsar = await tempDir("scan-swf-asar");
    await makeAsar(join(inAsar, "resources"), {
      "out/main.js": "x",
      "out/assets/ruffle.js": "r",
      "node_modules/pkg/index.js.map": "{}",
    });
    const result = await scanPackage(inAsar);
    expect(result.violations.sort()).toEqual([
      "app.asar:node_modules/pkg/index.js.map (mapa de código fuente)",
      "app.asar:out/assets/ruffle.js (Ruffle)",
    ]);
  });

  it("scan-package rejects flash plugins, assets, fixtures and secrets", async () => {
    const dir = await tempDir("scan-bad");
    await makeAsar(join(dir, "resources"), { "out/main.js": "x" });
    for (const rel of [
      "libpepflashplayer.so",
      "Flash32.dll",
      "assets-out/manifest.json",
      "fixtures/golden/a.txt",
      ".env",
      "secrets.json",
    ]) {
      await mkdir(join(dir, rel, ".."), { recursive: true });
      await writeFile(join(dir, rel), "x");
    }
    const result = await scanPackage(dir);
    expect(result.violations.sort()).toEqual(
      [
        ".env (secreto)",
        "Flash32.dll (Flash)",
        "assets-out/manifest.json (assets-out)",
        "fixtures/golden/a.txt (fixtures)",
        "libpepflashplayer.so (PepperFlash)",
        "secrets.json (secreto)",
      ].sort(),
    );
  });

  it("scan-package finds app.asar in a mac bundle layout", async () => {
    const dist = await tempDir("scan-mac");
    const app = join(dist, "mac-arm64", "Demonis.app");
    await makeAsar(join(app, "Contents", "Resources"), { "out/main.js": "x" });
    await writeFile(join(app, "Contents", "Info.plist"), "<plist/>");
    const result = await scanPackage(app);
    expect(result.asar).toBe(join(app, "Contents", "Resources", "app.asar"));
    expect(result.violations).toEqual([]);
    expect(result.files).toBe(2);
    expect(await findPackages(dist)).toEqual([app]);
  });

  it("scan-package reports a folder without app.asar", async () => {
    const dir = await tempDir("scan-empty");
    await expect(scanPackage(dir)).rejects.toThrow(/no hay app\.asar/);
  });
});
