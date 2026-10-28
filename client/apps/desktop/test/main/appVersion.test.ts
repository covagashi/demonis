import { describe, expect, it } from "vitest";

import {
  APP_VERSION_ARG,
  appVersionArguments,
  parseAppVersion,
} from "../../src/shared/ipc";

describe("appVersionArguments", () => {
  it("passes the package version only when packaged", () => {
    expect(
      appVersionArguments({ isPackaged: true, version: "0.31.1" }),
    ).toEqual([`${APP_VERSION_ARG}0.31.1`]);
    // Sin empaquetar `app.getVersion()` puede ser la de Electron (lanzado con un script).
    expect(
      appVersionArguments({ isPackaged: false, version: "44.4.5" }),
    ).toEqual([]);
  });
});

describe("parseAppVersion", () => {
  it("prefers the version the main process passes over the compiled one", () => {
    expect(
      parseAppVersion(["electron", `${APP_VERSION_ARG}0.31.1`], "0.0.0"),
    ).toBe("0.31.1");
  });

  it("falls back to the compiled version without the argument", () => {
    expect(parseAppVersion(["electron", "--other"], "0.0.0")).toBe("0.0.0");
  });

  it("ignores values that are not a version", () => {
    expect(
      parseAppVersion(
        [`${APP_VERSION_ARG}../../x`, `${APP_VERSION_ARG}`],
        "1.2.3",
      ),
    ).toBe("1.2.3");
  });
});
