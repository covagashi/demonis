/**
 * Capturas del sprint 51 (HUD y chat) en modo réplica, sin servidor. Mundo:
 * `fixtures/scenarios/sprint21-character.jsonl` (Dcuno, id 38, mapa 10298) tras `GDD`, con accesos
 * de objeto (`OrA`) y las líneas de `fixtures/golden/chat/overheads.jsonl`. Pelea:
 * `fixtures/scenarios/fight-pvm.jsonl` cortado tras el `GTS38`.
 *
 * - `sprint51-banner.png`: barra rápida con iconos de objeto y el botón «Montura» tras «Gremio».
 * - `sprint51-movable-bar.png`: la barra móvil (`Mayús+4`) a la izquierda, centrada.
 * - `sprint51-chat.png`: chat grande con el selector de caritas abierto.
 * - `sprint51-chat-min.png`: chat plegado.
 * - `sprint51-bubble.png`: bocadillo, bocadillo de pensar y carita sobre Dcuno.
 * - `sprint51-turn.png`: ilustración de quien empieza turno.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenarios = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios",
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

/** Accesos de objeto: dos en la barra del banner y dos en la móvil (posiciones 15 y 16). */
const WORLD_EXTRA = [
  "OrA1;643;",
  "OrA2;6586;",
  "OrA15;643;",
  "OrA16;6586;",
  "cMK|38|Dcuno|Hola, sprint 51",
  "cS38|5",
];

function variant(
  name: string,
  stop: (line: string) => boolean,
  extra: string[],
): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s51-"));
  temps.push(dir);
  const out: string[] = [];
  let inserted = false;
  for (const raw of readFileSync(resolve(scenarios, name), "utf8").split(
    "\n",
  )) {
    if (raw.trim() === "") continue;
    const record = JSON.parse(raw) as { dir: string; line: string };
    out.push(raw);
    if (record.dir === "in" && stop(record.line)) {
      inserted = true;
      for (const line of extra) out.push(JSON.stringify({ ...record, line }));
      break;
    }
  }
  expect(inserted).toBe(true);
  const file = join(dir, "sprint51.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

async function open(file: string): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s51-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${file}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK), NODE_ENV: "test" },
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

const world = () =>
  variant("sprint21-character.jsonl", (l) => l.startsWith("GDD"), WORLD_EXTRA);

async function still(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

test("sprint51: banner, movable bar and chat", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(world());
    const { page } = launched;
    // Sprint 54: «Montura» vive en el menú «+»; se espera a la barra de accesos.
    await expect(
      page.getByRole("group", { name: "Accesos rápidos" }),
    ).toBeVisible({ timeout: 20000 });
    await page.getByRole("button", { name: "Objetos" }).click();
    const bar = page.getByRole("group", { name: "Accesos rápidos" });
    await expect(bar.locator('[data-kind="item"] img')).toHaveCount(2);
    await page.mouse.move(640, 300);
    await still(page);
    await expect(page).toHaveScreenshot("sprint51-banner.png", shot);

    await page.mouse.click(640, 300);
    await page.keyboard.press("Shift+Digit4");
    const movable = page.locator('[data-hud="movable-bar"]');
    await expect(movable).toBeVisible();
    await expect(movable.locator('[data-kind="item"] img')).toHaveCount(2);
    await page.mouse.move(640, 300);
    await still(page);
    await expect(page).toHaveScreenshot("sprint51-movable-bar.png", shot);
    await page.keyboard.press("Shift+Digit4");
    await expect(movable).toBeHidden();

    // El chat empieza plegado (sprint 54): se abre con el botón de la columna.
    await page.getByRole("button", { name: "Chat" }).click();
    await page.getByRole("button", { name: "Agrandar el chat" }).click();
    await page.getByRole("button", { name: "Caritas" }).click();
    await expect(page.getByRole("menuitem", { name: /^Carita / })).toHaveCount(
      15,
    );
    await page.mouse.move(640, 300);
    await still(page);
    await expect(page).toHaveScreenshot("sprint51-chat.png", shot);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Volver al tamaño normal" }).click();
    await page.getByRole("button", { name: "Plegar el chat" }).click();
    await page.mouse.move(640, 300);
    await still(page);
    await expect(page).toHaveScreenshot("sprint51-chat-min.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint51: speech bubble, thought and smiley over the head", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(world());
    const { page } = launched;
    await expect(page.getByText("Hola, sprint 51")).toBeVisible({
      timeout: 20000,
    });
    // Los de la réplica ya se fueron (4 s): se vuelven a pintar con el reloj de efectos parado.
    await page.evaluate(() => {
      window.__dcTest?.freezeFx(true);
      window.__dcTest?.showOverheads([
        {
          seq: 1,
          actorId: 38,
          kind: "say",
          text: "Hola, sprint 51",
          durationMs: 4750,
        },
        {
          seq: 2,
          actorId: 38,
          kind: "smiley",
          smiley: 5,
          durationMs: 3000,
        },
      ]);
      window.__dcTest?.stepFx(1);
    });
    await page.mouse.move(0, 0);
    await still(page);
    await expect(page).toHaveScreenshot("sprint51-bubble.png", shot);
    await page.evaluate(() => {
      window.__dcTest?.showOverheads([
        {
          seq: 3,
          actorId: 38,
          kind: "think",
          text: "Tengo hambre",
          durationMs: 4600,
        },
      ]);
      window.__dcTest?.stepFx(1);
    });
    await still(page);
    await expect(page).toHaveScreenshot("sprint51-think.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint51: turn illustration", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(
      variant("fight-pvm.jsonl", (l) => l.startsWith("GTS38|"), []),
    );
    const { page } = launched;
    // La ilustración dura 2,4 s (`TURN_ILLUSTRATION_MS`) y con la máquina cargada dos capturas
    // estables seguidas tardan más (sprint 55): su temporizador pasa a 20 s antes de que llegue `GTS`.
    await page.evaluate(() => {
      const original = window.setTimeout;
      window.setTimeout = ((
        fn: TimerHandler,
        ms?: number,
        ...rest: unknown[]
      ) =>
        original(fn, ms === 2400 ? 20_000 : ms, ...rest)) as typeof setTimeout;
    });
    const illustration = page.locator('[data-hud="turn-illustration"]');
    await expect(illustration).toBeVisible({ timeout: 20000 });
    await expect(illustration).toContainText("Dcuno");
    await page.mouse.move(640, 700);
    await expect(page).toHaveScreenshot("sprint51-turn.png", shot);
    await expect(illustration).toBeHidden({ timeout: 25000 });
  } finally {
    await closeApp(launched);
  }
});
