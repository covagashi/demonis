/**
 * Capturas del sprint 49 (gremio, casas y monturas) en modo réplica, sin servidor. Escenario base
 * `fixtures/scenarios/sprint21-character.jsonl` (Dcuno, id 38) cortado tras `GDD`, como
 * `sprint23-guild.spec.ts`, con las líneas reales de `fixtures/golden/guild/{farm,house,
 * collector-defense,boosts-points}.jsonl`:
 *
 * - `sprint49-farms.png`: `gUF` abre el gremio en Cercados (`gIF` con una montura criando).
 * - `sprint49-houses.png`: `gUT` abre Casas (`gIH`, la casa con teletransporte lleva «Ir»).
 * - `sprint49-collectors.png`: el aviso de ataque (`gAA`) en el chat abre Recaudadores con la
 *   cuenta atrás (enmascarada), defensores y «Defender».
 * - `sprint49-member.png`: ficha del miembro (rango, % de XP y derechos).
 * - `sprint49-spell.png`: ficha de un hechizo del recaudador desde Mejoras.
 * - `sprint49-ancestors.png`: árbol genealógico desde la lupa de la montura.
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

const STATS = "gSJajajaja|7|8w33x|b|0|1";
const INFO = "gIG0|10|0|0|1100|1792746385906|Dcuno|";
const MEMBERS =
  "gIM+38;Dcuno;9;80;1;0;0;1;1;0;0|39;Dcdos;1;80;2;0;10;29694;1;0;0";
const FARMS = "gIF1|4216;3;3;9,Trotapavo,Dcuno";
const HOUSES = "gIH+641;Dctest1;6,-18;0;426|651;Sl1;-1,-17;0;2";
const COLLECTORS =
  "gITM+1;1;1100|-10000;o,5,Dcuno,1794322576502,,-1,1794328576502;7y2,-1,2;1;45000;45000;7;";
const ATTACKERS = "gITp+-10000|13;Dcdos;12;0;";
const DEFENDERS = "gITP+-10000|12;Dcuno;83;200;-1;-1;-1;";
const BOOSTS =
  "gIB1000|10|1000|101|100|1|4|451;0|452;1|453;0|454;0|455;0|456;0|457;0|458;0|459;0|460;0|461;0|462;0";
/** Montura con padres y abuelos conocidos (`Mount.java:1136-1138`, como `sprint24-mount.spec.ts`). */
const MOUNT = [
  -6481,
  9,
  "3,18,1,6,10,12,?,?,?,?,?,?,?,?",
  ",,4,2",
  "Trotapavo",
  0,
  "4000,4000,5500",
  34,
  1,
  524,
  0,
  "10000,10000",
  "1000,1000",
  "6420,8000",
  "1800,-10000,10000",
  "3400,10000",
  -1,
  0,
  "7d#5#0#0",
  "120,240",
  "0,20",
  "",
].join(":");

function variant(extra: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s49-"));
  temps.push(dir);
  const out: string[] = [];
  let inserted = false;
  for (const raw of readFileSync(scenario, "utf8").split("\n")) {
    if (raw.trim() === "") continue;
    const record = JSON.parse(raw) as { t: number; dir: string; line: string };
    out.push(raw);
    if (!inserted && record.dir === "in" && record.line.startsWith("GDD")) {
      inserted = true;
      for (const line of extra) out.push(JSON.stringify({ ...record, line }));
      break;
    }
  }
  expect(inserted).toBe(true);
  const file = join(dir, "sprint49.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

async function open(extra: string[]): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s49-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${variant(extra)}`, `--dc-user-data=${userData}`],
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
  await page.waitForTimeout(1500);
}

const guild = (page: Page) => page.getByRole("dialog", { name: "Gremio" });

test("sprint49: guild farms opened by gUF", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open([STATS, INFO, MEMBERS, FARMS, "gUF"]);
    const { page } = launched;
    await expect(guild(page)).toBeVisible({ timeout: 15000 });
    const farm = page.getByTestId("guild-farm");
    await expect(farm).toContainText("Trotapavo");
    await expect(farm.getByRole("button", { name: "Ir" })).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint49-farms.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint49: guild houses opened by gUT", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open([STATS, INFO, MEMBERS, HOUSES, "gUT"]);
    const { page } = launched;
    await expect(guild(page)).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("guild-house")).toHaveCount(2);
    await expect(
      page
        .getByTestId("guild-house")
        .first()
        .getByRole("button", { name: "Ir" }),
    ).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint49-houses.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint49: collector attack link and defense", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open([
      STATS,
      INFO,
      MEMBERS,
      COLLECTORS,
      ATTACKERS,
      DEFENDERS,
      "gAAo,5|.|-1|2",
    ]);
    const { page } = launched;
    const link = page.getByRole("button", { name: /está siendo atacado/ });
    await expect(link).toBeVisible({ timeout: 15000 });
    await link.click();
    await expect(guild(page)).toBeVisible();
    const card = page.getByTestId("guild-collector");
    await expect(card).toContainText("Dcdos");
    await expect(
      card.getByRole("button", { name: "Dejar la defensa" }),
    ).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint49-collectors.png", {
      ...shot,
      mask: [page.getByTestId("guild-collector-timer")],
    });
  } finally {
    await closeApp(launched);
  }
});

test("sprint49: member sheet", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open([STATS, INFO, MEMBERS]);
    const { page } = launched;
    await page
      .getByRole("navigation", { name: "Menú del juego" })
      .getByRole("button", { name: "Gremio" })
      .click();
    await expect(guild(page)).toBeVisible({ timeout: 15000 });
    await guild(page).getByRole("tab", { name: "Rangos y derechos" }).click();
    await guild(page).getByRole("listbox").getByRole("option").nth(1).click();
    await expect(page.getByTestId("guild-member-sheet")).toContainText("Dcdos");
    await still(page);
    await expect(page).toHaveScreenshot("sprint49-member.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint49: collector spell sheet", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open([STATS, INFO, MEMBERS, BOOSTS]);
    const { page } = launched;
    await page
      .getByRole("navigation", { name: "Menú del juego" })
      .getByRole("button", { name: "Gremio" })
      .click();
    await expect(guild(page)).toBeVisible({ timeout: 15000 });
    await guild(page).getByRole("tab", { name: "Mejoras" }).click();
    await page.getByTestId("guild-boost-spell-sheet").nth(1).click();
    await expect(page.getByTestId("spell-sheet")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint49-spell.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint49: mount ancestors", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open([`Re+${MOUNT}`, "Rx40"]);
    const { page } = launched;
    await page.keyboard.press("d");
    await expect(page.getByTestId("mount-panel")).toBeVisible({
      timeout: 15000,
    });
    await page.getByTestId("mount-ancestors-open").click();
    await expect(page.getByTestId("mount-ancestor")).toHaveCount(15);
    await still(page);
    await expect(page).toHaveScreenshot("sprint49-ancestors.png", shot);
  } finally {
    await closeApp(launched);
  }
});
