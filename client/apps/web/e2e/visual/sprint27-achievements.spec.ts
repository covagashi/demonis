/**
 * Capturas de la ventana Logros (sprint 27, T6) sobre el mundo en modo réplica, sin servidor. Mismo
 * reloj congelado y misma ventana de 1280×800 que `sprint26-fm.spec.ts`.
 *
 * La réplica reproduce `fixtures/scenarios/sprint27-achievements.jsonl` (T1) por su cuenta: los
 * `BM*|.succes ...|` que manda el cliente no cambian nada, y como el arranque de la página tarda más
 * que todo el escenario (8,7 s), la ventana siempre vería el último estado. Cada captura reproduce
 * por eso una copia recortada del escenario, que acaba justo en el paquete que se quiere ver
 * (`derive`); los paquetes y sus tiempos son los grabados:
 *
 * - `synthesis`: hasta el `ZHA|L2` de Síntesis (3150 ms): resumen y siete tarjetas de categoría.
 * - `category`: hasta el `ZHA|L2` de la categoría 1, Progression (4339 ms): siete filas.
 * - `rewards`: lo mismo más el `ZHA|R` de las once recompensas (8653 ms, movido tras la categoría):
 *   el cofre abierto sobre la lista.
 * - `pinned`: la categoría 1 más un `ZHA|P` del logro 3 (añadido): se sigue con la estrella y se
 *   ve el panel flotante de seguidos.
 * - Sprint 63 (T8): `without French`, la categoría 1 con el `ZHA|D` del logro 3 y el `ZHA|R` traídos
 *   detrás: ni la lista, ni el detalle, ni el cofre enseñan texto francés del catálogo (los textos
 *   salen de `demonis/achievements/texts.es.json`, etapa `demonis-achievements-texts`).
 */

/** Palabras del catálogo francés que no pueden quedar en la ventana. */
const FRENCH =
  /\b(Atteindre|niveau|Vaincre|Donjons|Monstres|Métiers|Méta-succès|Progression|Exploration|Débutant|Novice|Initié|Poussin|Succès|Validé)\b/u;

import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/sprint27-achievements.jsonl",
);
const shot = {
  maxDiffPixelRatio: 0.01,
  animations: "disabled",
  caret: "hide",
} as const;
const CLOCK = 1_000_000;
const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

interface Rec {
  t: number;
  dir: string;
  line: string;
}

/**
 * Copia del escenario con los registros hasta `until` ms; `move` trae del final los registros
 * `in` cuyo `line` empieza por esos prefijos y los coloca a `until + 50` ms; `extra` añade líneas
 * `in` a `until + 100` ms.
 */
function derive(
  until: number,
  options: { move?: readonly string[]; extra?: readonly string[] } = {},
): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s27-ach-sc-"));
  temps.push(dir);
  mkdirSync(dir, { recursive: true });
  const records = readFileSync(scenario, "utf8")
    .trimEnd()
    .split("\n")
    .map((raw) => JSON.parse(raw) as Rec & { s: string; ch: string });
  const out = records.filter((r) => r.t <= until);
  for (const prefix of options.move ?? []) {
    for (const r of records) {
      if (r.t > until && r.dir === "in" && r.line.startsWith(prefix))
        out.push({ ...r, t: until + 50 });
    }
  }
  for (const line of options.extra ?? [])
    out.push({ t: until + 100, dir: "in", s: "h1", ch: "game", line });
  const file = join(dir, "scenario.jsonl");
  writeFileSync(file, `${out.map((r) => JSON.stringify(r)).join("\n")}\n`);
  return file;
}

async function open(file: string): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s27-ach-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${file}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK) },
  );
  await expect(async () => {
    await launched.page.setViewportSize({ width: 1280, height: 800 });
    const size = await launched.page.evaluate(() => [innerWidth, innerHeight]);
    expect(size).toEqual([1280, 800]);
  }).toPass({ timeout: 10000 });
  await launched.page.emulateMedia({ reducedMotion: "reduce" });
  await expectMapDrawn(launched.page);
  await launched.page.evaluate(() => document.fonts.ready);
  return launched;
}

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1200);
}

/** Abre «Logros» desde el menú «+» del banner. */
async function openWindow(page: Page) {
  await page.getByRole("button", { name: "Más funciones" }).click({
    timeout: 20000,
  });
  await page.getByRole("menuitem", { name: /Logros/u }).click();
  const win = page.getByRole("dialog", { name: "Logros · Dcuno" });
  await expect(win).toBeVisible();
  return win;
}

test("sprint27: achievements synthesis", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await open(derive(3150));
    const { page } = launched;
    const win = await openWindow(page);
    await expect(win.getByTestId("ach-card")).toHaveCount(7);
    await expect(win.getByTestId("ach-points")).toHaveText("31");
    await still(page);
    await expect(page).toHaveScreenshot(
      "sprint27-achievements-synthesis.png",
      shot,
    );
  } finally {
    await closeApp(launched);
  }
});

test("sprint27: achievements category", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await open(derive(4339));
    const { page } = launched;
    const win = await openWindow(page);
    await expect(win.getByTestId("ach-row")).toHaveCount(7);
    await expect(win.getByTestId("ach-category").nth(1)).toHaveAttribute(
      "aria-current",
      "true",
    );
    await still(page);
    await expect(page).toHaveScreenshot(
      "sprint27-achievements-category.png",
      shot,
    );
  } finally {
    await closeApp(launched);
  }
});

test("sprint27: achievements rewards chest", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await open(derive(4339, { move: ["ZHA|R|"] }));
    const { page } = launched;
    const win = await openWindow(page);
    await expect(win.getByTestId("ach-row")).toHaveCount(7);
    await win
      .getByRole("button", { name: "Recompensas por recuperar" })
      .click();
    const rewards = page.getByTestId("ach-rewards");
    await expect(rewards.getByTestId("ach-reward-row")).toHaveCount(11);
    await still(page);
    await expect(page).toHaveScreenshot(
      "sprint27-achievements-rewards.png",
      shot,
    );
  } finally {
    await closeApp(launched);
  }
});

test("sprint27: achievements pinned panel", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    const pinned =
      "ZHA|P|38|3;D%C3%A9butant;2;Atteindre%20le%20niveau%2010.%20%3A%2010%20%2F%2010%0AAtteindre%20le%20niveau%2020.%20%3A%2012%20%2F%2020";
    launched = await open(derive(4339, { extra: [pinned] }));
    const { page } = launched;
    const win = await openWindow(page);
    await expect(win.getByTestId("ach-row")).toHaveCount(7);
    await win.getByRole("button", { name: "Seguir: Principiante" }).click();
    await expect(page.getByTestId("ach-pinned-entry")).toHaveCount(1);
    // Con la ventana cerrada el panel flotante queda a la vista sobre el mundo.
    await win.getByRole("button", { name: "Cerrar" }).click();
    await expect(win).toHaveCount(0);
    await expect(page.getByTestId("ach-pinned-entry")).toHaveCount(1);
    await still(page);
    await expect(page).toHaveScreenshot(
      "sprint27-achievements-pinned.png",
      shot,
    );
  } finally {
    await closeApp(launched);
  }
});

test("sprint63: achievements without French", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await open(derive(4339, { move: ["ZHA|D|", "ZHA|R|"] }));
    const { page } = launched;
    const win = await openWindow(page);
    await expect(win.getByTestId("ach-row")).toHaveCount(7);
    await expect(win.getByTestId("ach-category").nth(1)).toContainText(
      "Progresión",
    );
    await expect(win.getByTestId("ach-row").first()).toContainText(
      "Principiante",
    );
    expect(await win.innerText()).not.toMatch(FRENCH);

    await win
      .getByRole("button", { name: "Ver el detalle de Principiante" })
      .click();
    const detail = page.getByTestId("ach-detail");
    await expect(detail).toContainText("Alcanzar el nivel 10.");
    expect(await detail.innerText()).not.toMatch(FRENCH);
    await still(page);
    await expect(page).toHaveScreenshot(
      "sprint63-achievements-detail.png",
      shot,
    );
    await detail.getByRole("button", { name: "Cerrar" }).click();

    await win
      .getByRole("button", { name: "Recompensas por recuperar" })
      .click();
    const rewards = page.getByTestId("ach-rewards");
    await expect(rewards.getByTestId("ach-reward-row")).toHaveCount(11);
    expect(await rewards.innerText()).not.toMatch(FRENCH);
  } finally {
    await closeApp(launched);
  }
});

test("sprint63: achievement unlock notice and Spanish search", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    const unlock =
      "cs<font color='#009900'><b>Logro desbloqueado :</b> Chasseur de Bouftou Royal \u2014 10 puntos. Abre .succes para la recompensa.</font>";
    launched = await open(derive(4339, { extra: [unlock] }));
    const { page } = launched;
    const feed = page.locator('[data-hud="chat-feed"]');
    await expect(feed).toContainText(
      "Logro desbloqueado: Cazador de Jalató Real (10 puntos).",
    );
    expect(await feed.innerText()).not.toMatch(/Chasseur|Bouftou|\.succes/u);

    await page.evaluate(() => {
      const w = window as unknown as { __sent: string[] };
      w.__sent = [];
      const net = window.dc.net;
      const orig = net.send.bind(net);
      net.send = (sessionId: string, line: string) => {
        w.__sent.push(line);
        return orig(sessionId, line);
      };
    });
    const win = await openWindow(page);
    await expect(win.getByTestId("ach-row")).toHaveCount(7);
    const search = win.locator("[data-ach-search]");
    await search.fill("Jalató");
    await win.getByRole("button", { name: "OK" }).click();
    await expect
      .poll(async () =>
        page.evaluate(() => (window as unknown as { __sent: string[] }).__sent),
      )
      .toEqual(
        expect.arrayContaining([
          expect.stringMatching(/^BM\*|\.succes 0 1 0 bouf\|/u),
        ]),
      );
  } finally {
    await closeApp(launched);
  }
});
