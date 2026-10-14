import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";

import { _electron as electron, expect, test } from "@playwright/test";

test("desktop window shows Demonis", async () => {
  const appDir = resolve(dirname(test.info().file), "..");
  const require = createRequire(resolve(appDir, "package.json"));
  const electronExecutable = require("electron") as string;
  const pkg = JSON.parse(
    readFileSync(resolve(appDir, "package.json"), "utf8"),
  ) as {
    version: string;
  };

  const app = await electron.launch({
    executablePath: electronExecutable,
    args: [resolve(appDir, "out/main/index.js")],
  });
  const page = await app.firstWindow();

  await expect(page.getByRole("heading", { name: "Demonis" })).toBeVisible();
  const version = await page.evaluate(() => window.dc?.version);
  expect(version).toBe(pkg.version);

  await app.close();
});
