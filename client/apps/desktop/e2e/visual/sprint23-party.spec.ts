/**
 * Capturas de los marcos del grupo (sprint 23, T7) montados sobre el mundo en modo réplica, sin
 * servidor. Mismo reloj congelado y ventana de 1280×800 que `sprint22-trade.spec.ts`.
 *
 * Escenario en memoria: `fixtures/scenarios/sprint21-character.jsonl` (una sesión, personaje 38,
 * Dcuno) cortado tras `GDD` con las líneas del grupo añadidas (`PCK`, `PL`, `PM+`, `PF+`, `IH`).
 * Grupo de cuatro: Dcuno es el jefe, Vevolan es el seguido, Tozkadu está en otro mapa y Nelweyn
 * tiene poca vida. Una segunda captura recibe solo una invitación (`PIK`) sin grupo.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/sprint21-character.jsonl",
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

const member = (
  id: number,
  name: string,
  gfx: number,
  hp: number,
  level: number,
): string => `${id};${name};${gfx};-1;-1;-1;,,,,;${hp},1000;${level};300;100;0`;

const PARTY_LINES = [
  "PCKDcuno",
  "PL38",
  `PM+${[
    member(38, "Dcuno", 41, 1000, 87),
    member(101, "Vevolan", 20, 760, 84),
    member(102, "Tozkadu", 31, 520, 79),
    member(103, "Nelweyn-Larguísimo", 10, 190, 90),
  ].join("|")}`,
  "PF+101",
  "IH5;-12;10298;2;101;Vevolan|4;-19;10299;2;102;Tozkadu|5;-12;10298;2;103;Nelweyn-Larguísimo",
];
const INVITE_LINES = ["PIKErasmia|Dcuno"];

function variant(lines: readonly string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s23-party-"));
  temps.push(dir);
  const out: string[] = [];
  let inserted = false;
  for (const raw of readFileSync(scenario, "utf8").split("\n")) {
    if (raw.trim() === "") continue;
    const record = JSON.parse(raw) as { t: number; dir: string; line: string };
    out.push(raw);
    if (!inserted && record.dir === "in" && record.line.startsWith("GDD")) {
      inserted = true;
      for (const line of lines) out.push(JSON.stringify({ ...record, line }));
      // Se corta aquí: las líneas posteriores llegan con el reloj y harían la captura inestable.
      break;
    }
  }
  expect(inserted).toBe(true);
  const file = join(dir, "party.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

async function open(lines: readonly string[]): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s23-party-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${variant(lines)}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK) },
  );
  await expect(async () => {
    await launched.app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      win?.unmaximize();
      win?.setContentSize(1280, 800);
    });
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
  await page.waitForTimeout(1500);
}

test("sprint23: party frames", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(PARTY_LINES);
    const { page } = launched;
    const frames = page.locator('[data-hud="party"]');
    await expect(frames).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("party-member-101")).toBeVisible();
    await expect(page.getByTestId("party-member-102")).toHaveAttribute(
      "data-away",
      "",
    );
    // Las imágenes de los retratos deben haber cargado antes de la captura.
    await expect(async () => {
      const loaded = await frames
        .locator("img")
        .evaluateAll((imgs) =>
          imgs.every((i) => (i as HTMLImageElement).complete),
        );
      expect(loaded).toBe(true);
    }).toPass({ timeout: 8000 });
    await still(page);
    await expect(page).toHaveScreenshot("sprint23-party.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint23: party invite card", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(INVITE_LINES);
    const { page } = launched;
    const card = page.getByTestId("party-invite");
    await expect(card).toBeVisible({ timeout: 15000 });
    await expect(card).toContainText("Erasmia te invita a unirte a su grupo.");
    await still(page);
    await expect(page).toHaveScreenshot("sprint23-party-invite.png", shot);
  } finally {
    await closeApp(launched);
  }
});
