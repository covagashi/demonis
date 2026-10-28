/**
 * Entrada de la app con varias cuentas de test (sprint 32, T6), sin `expect` de Playwright para
 * que la use también `tools/bot/e2e/soak.e2e.ts` (Vitest): `dctest1` entra por la interfaz (como
 * `sprint19.spec.ts`) y `dctest2`..`dctest<n>` se añaden y conectan con `window.__dcHeroes`.
 * Devuelve los ids de sesión (`h1`..`h<n>`), todos en el mundo.
 */

import type { Page } from "@playwright/test";

const SHELL = "[data-active-session]";

async function waitPhase(page: Page, phase: string, ms: number): Promise<void> {
  await page.waitForFunction(
    ({ sel, want }) =>
      document.querySelector(sel)?.getAttribute("data-phase") === want,
    { sel: SHELL, want: phase },
    { timeout: ms, polling: 100 },
  );
}

export async function enterHeroes(
  page: Page,
  count: number,
  password: string,
): Promise<string[]> {
  await waitPhase(page, "idle", 20_000);
  await page.getByRole("textbox", { name: "Cuenta" }).fill("dctest1");
  await page.getByRole("textbox", { name: "Contraseña" }).fill(password);
  await page.getByRole("button", { name: "Conectar" }).click();
  await waitPhase(page, "serverPick", 20_000);
  await page.getByRole("button", { name: "Jugar" }).click();
  await waitPhase(page, "charPick", 20_000);
  await page.getByRole("radio", { name: /Dcuno/ }).dblclick();
  await waitPhase(page, "world", 30_000);
  await page.waitForFunction(() => window.__dcHeroes !== undefined);
  const accounts = Array.from(
    { length: count - 1 },
    (_, i) => `dctest${i + 2}`,
  );
  const ids = await page.evaluate(
    ({ accounts, password }) => {
      const heroes = window.__dcHeroes;
      if (heroes === undefined) throw new Error("sin __dcHeroes");
      heroes.enable();
      return accounts.map((a) => heroes.addAccount(a, password));
    },
    { accounts, password },
  );
  for (const id of ids) {
    const result = await page.evaluate(
      (i) => window.__dcHeroes?.connect(i, true),
      id,
    );
    if (result !== "ok") throw new Error(`connect ${id}: ${String(result)}`);
  }
  await page.waitForFunction(
    (n) =>
      (window.__dcHeroes?.snapshot().sessions ?? []).filter(
        (s) => s.state === "world",
      ).length === n,
    count,
    { timeout: 120_000, polling: 500 },
  );
  return ["h1", ...ids];
}
