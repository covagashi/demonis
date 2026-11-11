/**
 * Capturas propias del sprint 53 (carril w2) en modo réplica, sin servidor. Mundo:
 * `fixtures/scenarios/sprint21-character.jsonl` (Dcuno, MJ, id 38, mapa 10298) tras `GDD`, con
 * líneas añadidas; los regalos salen de `ui-pregame.jsonl`.
 *
 * - Olvidar hechizo (`SF+`) con su segunda confirmación (diseño 6).
 * - Crear gremio (`gn`), invitación al gremio con «Ignorar a este jugador» (`gJr`).
 * - Regalos de la cuenta (`Ag1`, E8), libro y cartel (`dCK`), ventana de nivel (`AN`).
 * - Derechos de casa de gremio (mapa 7622 de `fixtures/golden/guild/house.jsonl`, `hG`).
 * - Menú del personaje propio con «Dar bofetada» (H80) y desplazable (E9).
 * - Opciones, sección Combate, con las cuatro opciones de «Confort de jeu».
 * - Cinemática sin HUD (diseño 4) y subtítulo en español (E13).
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { cellPoint, expectMapDrawn, requireAssets } from "../worldHarness";

const scenarios = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios",
);
const golden = resolve(import.meta.dirname, "../../../../fixtures/golden");
const shot = {
  maxDiffPixelRatio: 0.01,
  animations: "disabled",
  caret: "hide",
  timeout: 20000,
} as const;
const CLOCK = 1_000_000;
const temps: string[] = [];

// El arnés oculta la ventana de nivel (`DC_UI_LEVEL_POPUP`); estas capturas la quieren como en el juego.
test.beforeAll(() => {
  process.env.DC_UI_LEVEL_POPUP = "1";
});

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  temps.push(dir);
  return dir;
}

/**
 * `sprint21-character.jsonl` cortado en `GDD` con `extra` detrás (mismo reloj que `GDD`) y `late`
 * 3 s después, para lo que solo se ve si el estado ya existía (la subida de nivel).
 */
function variant(extra: string[], late: string[] = []): string {
  const out: string[] = [];
  let inserted = false;
  for (const raw of readFileSync(
    resolve(scenarios, "sprint21-character.jsonl"),
    "utf8",
  ).split("\n")) {
    if (raw.trim() === "") continue;
    const record = JSON.parse(raw) as { dir: string; line: string; t: number };
    out.push(raw);
    if (record.dir === "in" && record.line.startsWith("GDD")) {
      inserted = true;
      for (const line of extra) out.push(JSON.stringify({ ...record, line }));
      for (const line of late) {
        out.push(
          JSON.stringify({
            ...record,
            t: (record as { t: number }).t + 3000,
            line,
          }),
        );
      }
      break;
    }
  }
  expect(inserted).toBe(true);
  const file = join(tempDir("dc-s53w2-"), "scenario.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

/** Líneas `in` del cambio al mapa 7622 (casa) y de `hG` de `fixtures/golden/guild/house.jsonl`. */
function houseLines(): string[] {
  const lines = readFileSync(join(golden, "guild/house.jsonl"), "utf8")
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => JSON.parse(l) as { dir: string; line: string })
    .filter((r) => r.dir === "in")
    .map((r) => r.line);
  const from = lines.indexOf("GA;2;38;");
  const to = lines.indexOf("GDD129");
  expect(from).toBeGreaterThanOrEqual(0);
  expect(to).toBeGreaterThan(from);
  return [...lines.slice(from, to + 1), "hG641;Jajajaja;7,8w33x,b,0;0"];
}

async function size(page: Page): Promise<void> {
  await expect(async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const dims = await page.evaluate(() => [innerWidth, innerHeight]);
    expect(dims).toEqual([1280, 800]);
  }).toPass({ timeout: 10000 });
  await page.emulateMedia({ reducedMotion: "reduce" });
}

async function openReplay(
  file: string,
  opts: { drawn?: boolean; interactive?: boolean } = {},
): Promise<Launched> {
  requireAssets();
  const launched = await launchApp(
    [
      `--replay=${file}`,
      ...(opts.interactive === true ? ["--replay-interactive"] : []),
      `--dc-user-data=${tempDir("dc-s53w2-ud-")}`,
    ],
    { DC_TEST_CLOCK: String(CLOCK), NODE_ENV: "test" },
  );
  await size(launched.page);
  if (opts.drawn !== false) await expectMapDrawn(launched.page);
  await launched.page.evaluate(() => document.fonts.ready);
  return launched;
}

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(2000);
}

async function withWorld(
  extra: string[],
  run: (page: Page) => Promise<void>,
  opts: { drawn?: boolean; late?: string[] } = {},
): Promise<void> {
  let launched: Launched | undefined;
  try {
    launched = await openReplay(variant(extra, opts.late), opts);
    await run(launched.page);
  } finally {
    await closeApp(launched);
  }
}

test("sprint53-w2: forget a spell asks twice", async () => {
  await withWorld(["SL142~3~3;143~2~1;144~1~_;", "SF+"], async (page) => {
    const dialog = page.getByRole("dialog", { name: "Olvidar un hechizo" });
    await expect(dialog).toBeVisible({ timeout: 20000 });
    await dialog.getByRole("radio").first().check();
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-w2-forget-1.png", shot);
    await dialog.getByRole("button", { name: "Olvidar" }).click();
    const sure = page.getByRole("dialog", { name: "¿Olvidar este hechizo?" });
    await expect(sure).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-w2-forget-2.png", shot);
  });
});

test("sprint53-w2: guild creation window", async () => {
  await withWorld(["gn"], async (page) => {
    await expect(page.getByRole("dialog").last()).toBeVisible({
      timeout: 20000,
    });
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-w2-guild-create.png", shot);
  });
});

test("sprint53-w2: guild invitation with Ignorar a este jugador", async () => {
  await withWorld(["gJr77|Dcdos|Pippoptest"], async (page) => {
    await expect(
      page.getByRole("button", { name: "Ignorar a este jugador" }),
    ).toBeVisible({ timeout: 20000 });
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-w2-guild-invite.png", shot);
  });
});

test("sprint53-w2: book and sign", async () => {
  await withWorld(["dCK102_0604261732"], async (page) => {
    await expect(page.getByRole("dialog").last()).toBeVisible({
      timeout: 20000,
    });
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-w2-document-book.png", shot);
  });
  await withWorld(["dCK139_0612131303"], async (page) => {
    await expect(page.getByRole("dialog").last()).toBeVisible({
      timeout: 20000,
    });
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-w2-document-sign.png", shot);
  });
});

test("sprint53-w2: level window", async () => {
  await withWorld(
    [],
    async (page) => {
      const dialog = page.getByRole("dialog", { name: /nivel 10/iu });
      await expect(dialog).toBeVisible({ timeout: 30000 });
      await still(page);
      await expect(page).toHaveScreenshot("sprint53-w2-level.png", shot);
    },
    { late: ["AN10"] },
  );
});

test("sprint53-w2: guild rights of the own house", async () => {
  await withWorld(
    ["gSJajajaja|7|8w33x|b|0|1", "hL+|641;3;0;0", ...houseLines()],
    async (page) => {
      await page.getByTestId("house-indoor").click({ timeout: 20000 });
      await expect(page.getByRole("dialog").last()).toBeVisible();
      await still(page);
      await expect(page).toHaveScreenshot("sprint53-w2-house-guild.png", shot);
    },
  );
});

test("sprint53-w2: own menu has the slap first and scrolls", async () => {
  await withWorld([], async (page) => {
    await still(page);
    const me = await cellPoint(page, 314, 15, 17, 7, 40);
    await page.mouse.click(me.x, me.y, { button: "right" });
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible({ timeout: 20000 });
    await expect(menu.getByRole("menuitem").first()).toHaveText("Dar bofetada");
    await page.mouse.move(0, 0);
    await expect(page).toHaveScreenshot("sprint53-w2-own-menu.png", shot);
  });
});

test("sprint53-w2: options, Combate section", async () => {
  await withWorld([], async (page) => {
    await page.getByRole("button", { name: "Opciones" }).click({
      timeout: 20000,
    });
    const win = page.getByRole("dialog", { name: "Opciones" });
    await expect(win).toBeVisible();
    await win.getByRole("tab", { name: "Combate" }).click();
    await expect(win.getByRole("heading", { name: "Combate" })).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-w2-options-combat.png", shot);
    await win
      .getByText("Tecla para lanzarse un hechizo")
      .scrollIntoViewIfNeeded();
    await still(page);
    await expect(page).toHaveScreenshot(
      "sprint53-w2-options-combat-end.png",
      shot,
    );
  });
});

test("sprint53-w2: intro cinematic hides the HUD and shows the subtitle", async () => {
  await withWorld(
    ["TB"],
    async (page) => {
      const cinematic = page.getByTestId("cinematic");
      await expect(cinematic.locator("video")).toBeVisible({ timeout: 20000 });
      // Chromium sin códecs propietarios no decodifica H.264: se fija el reloj del vídeo en el
      // segundo 3 (fotograma 61, subtítulo 1) para ver el texto sobre el negro.
      await page.evaluate(() => {
        const video = document.querySelector("video");
        if (video !== null) {
          Object.defineProperty(video, "currentTime", {
            value: 3,
            configurable: true,
          });
        }
      });
      await expect(page.getByTestId("cinematic-subtitle")).toContainText(
        "En este Mundo",
        { timeout: 10000 },
      );
      await still(page);
      await expect(page).toHaveScreenshot("sprint53-w2-cinematic.png", shot);
      // Segundo 150 (fotograma 3001): el subtítulo 7 al pie y el título 8 en el centro a la vez.
      await page.evaluate(() => {
        const video = document.querySelector("video");
        if (video !== null) {
          Object.defineProperty(video, "currentTime", {
            value: 150,
            configurable: true,
          });
        }
      });
      await expect(page.getByTestId("cinematic-title")).toContainText(
        "Encuentra los Dofus",
        { timeout: 10000 },
      );
      await still(page);
      await expect(page).toHaveScreenshot(
        "sprint53-w2-cinematic-end.png",
        shot,
      );
    },
    { drawn: false },
  );
});

test("sprint53-w2: account gifts in their own window", async () => {
  requireAssets();
  const file = join(tempDir("dc-s53w2-"), "pregame.jsonl");
  const out: string[] = [];
  for (const raw of readFileSync(
    join(scenarios, "ui-pregame.jsonl"),
    "utf8",
  ).split("\n")) {
    if (raw.trim() === "") continue;
    out.push(raw);
    const record = JSON.parse(raw) as { line: string };
    if (record.line.startsWith("ALK")) {
      out.push(
        JSON.stringify({
          ...JSON.parse(raw),
          line: "Ag1|2475|Regalo de bienvenida| Para ti |DOFUS|1~9ab~1~~;1~1d4~a~~",
        }),
      );
    }
  }
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  let launched: Launched | undefined;
  try {
    launched = await openReplay(file, { drawn: false, interactive: true });
    const { page } = launched;
    await page.locator('[data-screen="login"]').waitFor();
    await page.getByRole("textbox", { name: "Cuenta" }).fill("dctest1");
    await page.getByRole("textbox", { name: "Contraseña" }).fill("dctest");
    await page.getByRole("button", { name: "Conectar" }).click();
    await page.locator('[data-screen="servers"]').waitFor();
    await page.getByRole("button", { name: "Jugar" }).click();
    const gifts = page.getByRole("dialog", { name: /Regalo/u });
    await expect(gifts).toBeVisible({ timeout: 20000 });
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-w2-gifts.png", shot);
  } finally {
    await closeApp(launched);
  }
});
