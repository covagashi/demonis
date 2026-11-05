/**
 * Sprint 34 (revisión final): e2e de pelea con el modo táctico activado y desactivado desde el botón
 * de opciones de pelea (T3), en modo réplica y sin servidor. `fixtures/scenarios/fight-pvm.jsonl`
 * se corta en el `GTS38` (turno de Dcuno contra la Larva Azul, mapa 10000) para que la pelea siga
 * abierta. El estado de la vista se lee con `window.__dcTest.tactic()` (`WorldView.setTacticMode`).
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "./harness";
import { expectMapDrawn, repoRoot, requireAssets } from "./worldHarness";

const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** Copia de `fight-pvm.jsonl` hasta (e incluida) la primera línea `h1` entrante `GTS38|`. */
function cutFight(): string {
  const file = "fight-pvm.jsonl";
  const lines = readFileSync(
    resolve(repoRoot, "fixtures/scenarios", file),
    "utf8",
  )
    .split("\n")
    .filter((l) => l.trim() !== "");
  const at = lines.findIndex((l) => {
    const r = JSON.parse(l) as { s: string; dir: string; line: string };
    return r.s === "h1" && r.dir === "in" && /^GTS38\|/.test(r.line);
  });
  if (at < 0) throw new Error(`${file}: no hay GTS38`);
  const dir = mkdtempSync(join(tmpdir(), "dc-tactic-fight-"));
  temps.push(dir);
  const out = join(dir, file);
  writeFileSync(out, `${lines.slice(0, at + 1).join("\n")}\n`, "utf8");
  return out;
}

function state(page: Page) {
  return page.evaluate(() => {
    const t = window.__dcTest?.tactic();
    return t == null
      ? null
      : { on: t.on, drawn: t.drawn !== null, cells: t.drawn?.cells ?? 0 };
  });
}

test("sprint34: tactic mode on and off from the fight options button", async () => {
  test.setTimeout(90_000);
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-tactic-fight-user-"));
  temps.push(userData);
  let launched: Launched | undefined;
  try {
    launched = await launchApp(
      [`--replay=${cutFight()}`, `--dc-user-data=${userData}`],
      { DC_TEST_CLOCK: "1000000", NODE_ENV: "test" },
    );
    const { page } = launched;
    await expectMapDrawn(page);
    await page.waitForFunction(() => window.__dcTest !== undefined);
    const options = page.getByRole("button", { name: "Opciones del combate" });
    await expect(options).toBeVisible({ timeout: 30000 });
    expect(await state(page)).toEqual({ on: false, drawn: false, cells: 0 });

    // Activado: la vista pinta las baldosas tácticas en la pelea.
    await options.click();
    const box = page.getByRole("checkbox", { name: "Modo táctico" });
    await expect(box).toHaveAttribute("aria-checked", "false");
    await box.click();
    await expect(box).toHaveAttribute("aria-checked", "true");
    await expect
      .poll(async () => {
        const s = await state(page);
        return s?.on === true && s.drawn && s.cells > 200;
      })
      .toBe(true);

    // Desactivado: vuelve el decorado sin recargar el mapa.
    await box.click();
    await expect(box).toHaveAttribute("aria-checked", "false");
    await expect
      .poll(() => state(page))
      .toEqual({ on: false, drawn: false, cells: 0 });
  } finally {
    await closeApp(launched);
  }
});
