import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

// Lista de historias que escribe `ladle build` (sprint 15, T4).
const meta = JSON.parse(
  readFileSync(join(import.meta.dirname, "../build/meta.json"), "utf8"),
) as { stories: Record<string, { name: string }> };

for (const story of Object.keys(meta.stories).sort()) {
  test(story, async ({ page }) => {
    await page.goto(`/?story=${story}&mode=preview`);
    // La historia se carga perezosa: Ladle pinta un anillo (.ladle-ring-wrapper) mientras tanto.
    await page.waitForFunction(
      () =>
        (document.getElementById("ladle-root")?.childElementCount ?? 0) > 0 &&
        document.querySelector(".ladle-ring-wrapper") === null,
    );
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => document.fonts.ready);
    // Sin animaciones (reducedMotion en la config) y sin el cursor del ratón encima.
    await page.mouse.move(0, 0);
    await expect(page).toHaveScreenshot(`${story}.png`);
  });
}
