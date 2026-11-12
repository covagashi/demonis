/**
 * Capturas del chat avanzado (sprint 23, T10) sobre el mundo real en modo réplica, sin servidor.
 * Parte de `fixtures/scenarios/hud-world.jsonl` (el chat de la maqueta v8, con un susurro de
 * `Dcdos` ya en la conversación privada) y le añade mensajes de grupo, gremio y comercio, un
 * enlace de objeto, una posición `[x,y]`, una segunda conversación privada (`Nelweyn`) con el
 * aviso de desconectado, y el `cs` con color que ya trae el escenario. Mismo reloj congelado y
 * misma ventana de 1280×800 que `hud.spec.ts`.
 *
 * Dos capturas: la pestaña General con contadores de no leídos y la conversación privada abierta.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/hud-world.jsonl",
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

/** Mensajes añadidos tras el susurro de `Dcdos` (ids y nombres de jugadores ficticios). */
const EXTRA = [
  "cMK|43|Kerubim|¿alguien para la mazmorra de los jalatós? Estoy en [4,-19]|",
  "cMK:|42|Bellatix|vendo °0 x100, 2 kamas cada uno|468!.",
  "cMK$|40|Erasmia|voy hacia el zaap|",
  "cMK%|44|Tozkadu|¡he subido a nivel 13!|",
  "cMKT|41|Nelweyn|¿me pasas una °0?|2411!76#b#0#0#0d0+11",
  "cMKF|41|Nelweyn|claro, te la dejo en el banco|",
  "cMEfNelweyn",
];

function variant(): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s23-chat-"));
  temps.push(dir);
  const out: string[] = [];
  let inserted = false;
  for (const raw of readFileSync(scenario, "utf8").split("\n")) {
    if (raw.trim() === "") continue;
    const record = JSON.parse(raw) as { t: number; dir: string; line: string };
    out.push(raw);
    if (
      !inserted &&
      record.dir === "in" &&
      record.line.startsWith("cMKF|39|")
    ) {
      inserted = true;
      for (const line of EXTRA) {
        out.push(JSON.stringify({ ...record, line }));
      }
    }
  }
  expect(inserted).toBe(true);
  const file = join(dir, "chat.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

async function open(): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s23-chat-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${variant()}`, `--dc-user-data=${userData}`],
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
  // El chat sale plegado (sprint 54): se abre con el botón de la columna, como haría un jugador.
  await launched.page.getByRole("button", { name: "Chat" }).click();
  return launched;
}

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

test("sprint23: chat tabs with unread counters", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    await expect(page.getByRole("tab", { name: /Nelweyn/ })).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByRole("tab", { name: /Dcdos/ })).toBeVisible();
    await expect(page.getByText("Navigation")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint23-chat.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint23: private conversation tab", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    await page.getByRole("tab", { name: /Nelweyn/ }).click({ timeout: 15000 });
    await expect(page.getByText("Nelweyn no está conectado")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint23-chat-private.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint23: chat links and colored server message", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    await expect(page.getByText("Navigation")).toBeVisible({ timeout: 15000 });
    // Sube el registro hasta el enlace de posición y el de objeto.
    await page.getByRole("log").evaluate((el) => {
      el.scrollTop -= 150;
    });
    await expect(page.getByText("[4,-19]")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint23-chat-links.png", shot);
  } finally {
    await closeApp(launched);
  }
});
