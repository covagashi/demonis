/**
 * Capturas de la ventana del gremio (sprint 23, T9) montada sobre el mundo en modo réplica, sin
 * servidor. Mismo reloj congelado y misma ventana de 1280×800 que `sprint23-friends.spec.ts`.
 *
 * Escenario compuesto: `fixtures/scenarios/sprint21-character.jsonl` (una sesión, personaje 38,
 * «Dcuno») con un `gS`, un `gIG`, un `gII` y un `gIM+` de nueve miembros (cinco conectados), como
 * la maqueta v13; y, en la segunda captura, un `gJr` sin gremio. Los formatos son los de
 * `fixtures/golden/guild/` (ids y derechos de `gIM` en decimal; `gS` en base 36). El escenario se
 * corta tras `GDD` para que las capturas no dependan del reloj.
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

/** Derechos propios: todos menos la nota del gremio (la maqueta es «Mano derecha»), en base 36. */
const STATS = "gSLos Jalatós|1|1umcw|5|9caw7|5n26";
const INFO = "gIG1|12|0|41250|60000|0||";
const ANNOUNCE =
  "gII1760000000|Kerubim|Domingo a las 21:00, mazmorra de los Jalatós. ¡Traed pan!";
/** `id;nombre;nivel;gfx;rango;xpDada;%xp;derechos;conectado;alineación;horas`. */
const MEMBERS = `gIM+${[
  "1;Kerubim;103;40;1;1820400;10;1;1;0;0",
  "38;Dcuno;87;81;2;412800;5;263166;1;0;0",
  "2;Erasmia;92;71;3;388120;5;0;1;0;0",
  "3;Barbanegra;112;31;4;254300;3;0;0;0;48",
  "4;Nelweyn;61;91;5;90410;8;0;1;0;0",
  "5;Kwakito;74;61;20;61200;2;0;0;0;24",
  "6;Tozkadu;13;121;17;5120;20;0;1;0;0",
  "7;Ledelune;77;51;6;33880;1;0;0;0;72",
  "8;Pimpollo;45;101;0;0;0;0;0;0;120",
].join("|")}`;
const INVITE = "gJr9|Kerubim|Los Jalatós";

function variant(extra: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s23-guild-"));
  temps.push(dir);
  const out: string[] = [];
  let inserted = false;
  for (const raw of readFileSync(scenario, "utf8").split("\n")) {
    if (raw.trim() === "") continue;
    const record = JSON.parse(raw) as { t: number; dir: string; line: string };
    out.push(raw);
    if (!inserted && record.dir === "in" && record.line.startsWith("GDD")) {
      inserted = true;
      for (const line of extra) {
        out.push(JSON.stringify({ ...record, line }));
      }
      break;
    }
  }
  expect(inserted).toBe(true);
  const file = join(dir, "guild.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

async function open(extra: string[]): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s23-guild-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${variant(extra)}`, `--dc-user-data=${userData}`],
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

test("sprint23: guild members", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open([STATS, INFO, ANNOUNCE, MEMBERS]);
    const { page } = launched;
    await page
      .getByRole("navigation", { name: "Menú del juego" })
      .getByRole("button", { name: "Gremio" })
      .click();
    const win = page.getByRole("dialog", { name: "Gremio" });
    await expect(win).toBeVisible({ timeout: 15000 });
    await expect(win.getByTestId("guild-row")).toHaveCount(9);
    await expect(win.getByText("9 miembros · 5 conectados")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint23-guild.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint23: guild invite", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open([INVITE]);
    const { page } = launched;
    const dialog = page.getByTestId("guild-invite");
    await expect(dialog).toBeVisible({ timeout: 15000 });
    await expect(dialog.getByRole("button", { name: "Aceptar" })).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint23-guild-invite.png", shot);
  } finally {
    await closeApp(launched);
  }
});
