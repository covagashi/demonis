/**
 * Sprint 31, T1: instancia única. Una segunda ejecución con el mismo directorio de datos termina
 * sola y la primera restaura y enfoca su ventana.
 */

import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { closeApp, type ElectronLaunched, launchElectron } from "./harness";

test("second instance focuses existing window", async () => {
  const appDir = resolve(dirname(test.info().file), "..");
  const userData = mkdtempSync(join(tmpdir(), "dc-single-"));
  const args = [`--dc-user-data=${userData}`];
  let launched: ElectronLaunched | undefined;
  try {
    launched = await launchElectron(args);
    const { app } = launched;
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.minimize();
    });
    await expect
      .poll(() =>
        app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0]?.isMinimized(),
        ),
      )
      .toBe(true);

    const require = createRequire(resolve(appDir, "package.json"));
    const electronPath = require("electron") as string;
    const exitCode = await new Promise<number | null>((done) => {
      const child = spawn(
        electronPath,
        [resolve(appDir, "out/main/index.js"), ...args],
        { stdio: "ignore" },
      );
      child.on("exit", done);
    });
    expect(exitCode).toBe(0);

    await expect
      .poll(() =>
        app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0]?.isMinimized(),
        ),
      )
      .toBe(false);
    expect(
      await app.evaluate(
        ({ BrowserWindow }) => BrowserWindow.getAllWindows().length,
      ),
    ).toBe(1);
  } finally {
    await closeApp(launched);
    rmSync(userData, { recursive: true, force: true });
  }
});
