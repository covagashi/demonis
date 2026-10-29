/**
 * Capturas de la ventana de montura y del establo y cercado (sprint 24, T9) sobre el mundo en modo
 * réplica, sin servidor. Mismo reloj congelado y ventana de 1280×800 que `sprint24-house.spec.ts`.
 *
 * Escenario en memoria: `fixtures/scenarios/sprint21-character.jsonl` (personaje 38, Dcuno) cortado
 * tras `GDD` con las líneas de montura añadidas. El formato de la cadena de montura es el de T1
 * (`fixtures/golden/mount/equipped.jsonl`, `Re+`); solo cambian el nombre, el color, el sexo, el nivel
 * y las capacidades para que la captura enseñe algo más que una montura recién nacida.
 *
 * - `sprint24-mount.png`: ventana de montura abierta con la tecla D.
 * - `sprint24-park.png`: establo y cercado abiertos con `ECK16`, un certificado en el inventario.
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

interface MountSpec {
  id: number;
  color: number;
  name: string;
  sex: 0 | 1;
  level: number;
  caps?: string;
  fecund?: 0 | 1;
  serenity?: number;
  energy?: [number, number];
}

/** Cadena de `entity/mount/Mount.java:1136-1138` (ver `fixtures/golden/mount/equipped.jsonl`). */
function mountString(m: MountSpec): string {
  const [e, eMax] = m.energy ?? [1109, 1109];
  return [
    m.id,
    m.color,
    "?,?,?,?,?,?,?,?,?,?,?,?,?,?",
    `,,${m.caps ?? "0"}`,
    m.name,
    m.sex,
    "4000,4000,5500",
    m.level,
    1,
    524,
    0,
    "10000,10000",
    "1000,1000",
    `${e},${eMax}`,
    `${m.serenity ?? 0},-10000,10000`,
    "3400,10000",
    -1,
    m.fecund ?? 0,
    "7d#5#0#0",
    "120,240",
    "0,20",
    "",
  ].join(":");
}

const EQUIPPED = mountString({
  id: -6481,
  color: 9,
  name: "Trotapavo",
  sex: 0,
  level: 34,
  caps: "4,2",
  serenity: 1800,
  energy: [6420, 8000],
});
const STABLE = [
  mountString({
    id: -6482,
    color: 18,
    name: "Doradilla",
    sex: 1,
    level: 61,
    fecund: 1,
  }),
  mountString({ id: -6483, color: 3, name: "Bribón", sex: 0, level: 1 }),
];
const PADDOCK = [
  mountString({ id: -6484, color: 38, name: "Canela", sex: 1, level: 12 }),
  mountString({
    id: -6485,
    color: 15,
    name: "Turquesín",
    sex: 0,
    level: 5,
    fecund: 1,
  }),
];

// Sprint 33, T4a (E4): montura equipada y fecundable, fila con dos insignias.
const EQUIPPED_FECUND = mountString({
  id: -6481,
  color: 9,
  name: "Trotapavo",
  sex: 1,
  level: 34,
  caps: "4,2",
  fecund: 1,
});
const PARK_LINES_FECUND = [
  "Rp10298|38;785000;10;5;;;0",
  `Re+${EQUIPPED_FECUND}`,
  `ECK16|${STABLE.join(";")}~${PADDOCK.join(";")}`,
];

const MOUNT_LINES = [`Re+${EQUIPPED}`, "Rx40"];
const PARK_LINES = [
  "Rp10298|38;785000;10;5;;;0",
  `Re+${EQUIPPED}`,
  // Certificado de dragopavo pelirrojo (plantilla 7811 = 0x1e83), guid 0xa0001.
  "OAKOa0001~1e83~1~~~100;",
  `ECK16|${STABLE.join(";")}~${PADDOCK.join(";")}`,
];

function variant(lines: readonly string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s24-mount-"));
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
  const file = join(dir, "mount.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

async function open(lines: readonly string[]): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s24-mount-ud-"));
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

test("sprint24: mount window", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(MOUNT_LINES);
    const { page } = launched;
    await page.keyboard.press("d");
    const panel = page.getByTestId("mount-panel");
    await expect(panel).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("mount-name")).toHaveText("Trotapavo");
    await expect(panel).toContainText("Dragopavo ébano y marfil");
    await expect(panel).toContainText("Le das el 40 % de tu XP");
    await still(page);
    await expect(page).toHaveScreenshot("sprint24-mount.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint24: park window", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(PARK_LINES);
    const { page } = launched;
    const park = page.getByTestId("park-window");
    await expect(park).toBeVisible({ timeout: 15000 });
    await expect(park).toContainText("Doradilla");
    await expect(park).toContainText("Dragopavo pelirrojo");
    await park.getByText("Doradilla").click();
    await still(page);
    await expect(page).toHaveScreenshot("sprint24-park.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("ParkWindow shows the mount name with equipped and fecund badges", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(PARK_LINES_FECUND);
    const { page } = launched;
    const park = page.getByTestId("park-window");
    await expect(park).toBeVisible({ timeout: 15000 });
    const row = park
      .getByTestId("park-row")
      .filter({ hasText: "Trotapavo" })
      .first();
    await expect(row).toBeVisible();
    await expect(row).toContainText("equipada");
    await expect(row).toContainText("fecundable");
    const name = await row.locator("b").boundingBox();
    const sub = await row.locator("small").boundingBox();
    // El nombre debe tener ancho visible y «♀ · nivel 34» ir en una sola línea.
    expect(name?.width ?? 0).toBeGreaterThan(40);
    expect(sub?.height ?? 99).toBeLessThan(18);
    // El nombre no se recorta a una elipsis vacía.
    const clipped = await row
      .locator("b")
      .evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(clipped).toBe(false);
    await still(page);
    await expect(row).toHaveScreenshot("sprint33-park-row-badges.png", shot);
  } finally {
    await closeApp(launched);
  }
});
