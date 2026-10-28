import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import { appMenuTemplate } from "../../src/main/appMenu";
import {
  type FocusableWindow,
  focusExistingWindow,
} from "../../src/main/singleInstance";

const desktopDir = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

interface Target {
  target: string;
  arch: string[];
}
interface BuilderConfig {
  appId: string;
  asar: boolean;
  afterPack: string;
  files: string[];
  publish: { provider: string; url: string };
  win: { target: Target[] };
  nsis: Record<string, unknown>;
  mac: { target: Target[]; artifactName: string };
  dmg: { artifactName: string };
  linux: { target: Target[]; executableName: string };
  appImage: { artifactName: string };
  deb: { artifactName: string };
}

const config = parse(
  readFileSync(resolve(desktopDir, "electron-builder.yml"), "utf8"),
) as BuilderConfig;

describe("electron-builder config", () => {
  it("package.json productName gives userData the folder name Demonis", () => {
    const pkg = JSON.parse(
      readFileSync(resolve(desktopDir, "package.json"), "utf8"),
    ) as { productName?: string };
    // Electron deriva `userData` de `productName`: sin él sería `@dc/desktop`.
    expect(pkg.productName).toBe("Demonis");
  });

  it("electron-builder config covers three platforms", () => {
    expect(config.appId).toBe("es.demonis.cliente");
    expect(config.asar).toBe(true);
    expect(config.afterPack).toBe("scripts/afterPack.cjs");
    expect(config.publish).toEqual({
      provider: "generic",
      url: "${env.DC_UPDATE_BASE_URL}/app",
    });
    // Nunca assets, fixtures, herramientas ni mapas de fuentes dentro del paquete.
    expect(config.files).toContain("out/**");
    expect(config.files).toContain("package.json");
    for (const entry of config.files) {
      expect(entry).not.toMatch(/assets-out|fixtures|tools|Demonis\//);
    }
    expect(config.win.target).toEqual([{ target: "nsis", arch: ["x64"] }]);
    expect(config.nsis).toMatchObject({
      oneClick: false,
      perMachine: false,
      artifactName: "Demonis-Setup-${version}.${ext}",
    });
    expect(config.mac.target).toEqual([
      { target: "zip", arch: ["x64", "arm64"] },
      { target: "dmg", arch: ["x64", "arm64"] },
    ]);
    expect(config.mac.artifactName).toBe(
      "Demonis-${version}-mac-${arch}.${ext}",
    );
    expect(config.dmg.artifactName).toBe("Demonis-${version}-${arch}.${ext}");
    expect(config.linux.target).toEqual([
      { target: "AppImage", arch: ["x64"] },
      { target: "deb", arch: ["x64"] },
    ]);
    expect(config.linux.executableName).toBe("demonis");
    expect(config.appImage.artifactName).toBe(
      "Demonis-${version}-${arch}.${ext}",
    );
    expect(config.deb.artifactName).toBe("demonis_${version}_${arch}.${ext}");
  });
});

describe("appMenu", () => {
  it("appMenuTemplate has edit roles on darwin and is null elsewhere", () => {
    const roles = appMenuTemplate("darwin")?.map((item) => item.role);
    expect(roles).toEqual(["appMenu", "editMenu", "windowMenu"]);
    expect(appMenuTemplate("win32")).toBeNull();
    expect(appMenuTemplate("linux")).toBeNull();
  });
});

describe("single instance", () => {
  const fake = (minimized: boolean, destroyed = false) => {
    const calls: string[] = [];
    const win: FocusableWindow = {
      isDestroyed: () => destroyed,
      isMinimized: () => minimized,
      restore: () => calls.push("restore"),
      show: () => calls.push("show"),
      focus: () => calls.push("focus"),
    };
    return { win, calls };
  };

  it("focusExistingWindow restores a minimized window and focuses it", () => {
    const { win, calls } = fake(true);
    expect(focusExistingWindow(win)).toBe(true);
    expect(calls).toEqual(["restore", "show", "focus"]);
  });

  it("focusExistingWindow ignores a missing or destroyed window", () => {
    expect(focusExistingWindow(null)).toBe(false);
    const { win, calls } = fake(false, true);
    expect(focusExistingWindow(win)).toBe(false);
    expect(calls).toEqual([]);
  });
});
