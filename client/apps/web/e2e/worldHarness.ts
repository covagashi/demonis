/**
 * Ayudas de los tests de UI del mundo (sprint 12, T7): escenarios de réplica temporales, esperas
 * del estado del área de juego, la posición en pantalla de una celda y capturas para el informe.
 */

import { existsSync, readFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { cellToScreen } from "@dc/game-core/rules";
import { clientFrame, fitStage } from "@dc/world";
import { expect, type Page } from "@playwright/test";

const here = dirname(fileURLToPath(import.meta.url));
export const repoRoot = resolve(here, "../../..");
export const scenario7411 = resolve(
  repoRoot,
  "fixtures/scenarios/map-7411.jsonl",
);
/** Mapa 7411 con un actor de cada tipo (sprint 13, T6). */
export const scenarioActors = resolve(
  repoRoot,
  "fixtures/scenarios/actors-showcase.jsonl",
);
const tilesJson = resolve(repoRoot, "assets-out/tiles/tiles.json");

/** Los tests que dibujan mapas necesitan la pasada del pipeline en disco (`assets-out/` no está en git). */
export function requireAssets(): void {
  expect(
    existsSync(tilesJson),
    "falta assets-out/tiles/tiles.json: ejecuta la pasada del pipeline (sprint 07)",
  ).toBe(true);
}

const tempDirs: string[] = [];

export async function cleanTempDirs(): Promise<void> {
  for (const dir of tempDirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
}

export type ScenarioKind = "loading" | "error";

/**
 * Variante de `map-7411.jsonl`: `loading` se queda en el `GDM` corto (nunca llega la rejilla) y
 * `error` manda un `GDM` completo con un `mapData` que no se puede decodificar.
 */
export async function writeScenario(kind: ScenarioKind): Promise<string> {
  const lines = readFileSync(scenario7411, "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "");
  const isFullGdm = (line: string): boolean => {
    const record = JSON.parse(line) as { dir: string; line: string };
    return (
      record.dir === "in" &&
      record.line.startsWith("GDM|") &&
      record.line.split("|").length === 13
    );
  };
  const at = lines.findIndex(isFullGdm);
  if (at === -1) throw new Error("map-7411.jsonl no tiene un GDM completo");
  let out: string[];
  if (kind === "loading") {
    out = lines.slice(0, at);
  } else {
    const record = JSON.parse(lines[at] as string) as { line: string };
    const fields = record.line.split("|");
    fields[11] = "!!!!!!!!!!";
    out = [
      ...lines.slice(0, at),
      JSON.stringify({
        ...JSON.parse(lines[at] as string),
        line: fields.join("|"),
      }),
    ];
  }
  const dir = await mkdtemp(join(tmpdir(), "dc-world-"));
  tempDirs.push(dir);
  const file = join(dir, `${kind}.jsonl`);
  await writeFile(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

export type WorldStatusKind = "empty" | "loading" | "error" | "ready";

export async function expectStatus(
  page: Page,
  kind: WorldStatusKind,
): Promise<void> {
  await expect(page.locator(".world-host")).toHaveAttribute(
    "data-world-status",
    kind,
    { timeout: 20000 },
  );
}

/**
 * Oculta el HUD (`hud-left`, `hud-right`, `hud-bottom`) sin mover nada: las capturas del mundo de
 * los sprints 12 y 14 son del área de juego sin HUD y desde el sprint 16 el HUD se monta encima.
 * Va por CSSOM porque la CSP de la app no admite hojas de estilo inyectadas.
 */
export async function hideHud(page: Page): Promise<void> {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll<HTMLElement>(
      '[data-slot="hud-left"], [data-slot="hud-right"], [data-slot="hud-bottom"], [data-slot="hud-fight"]',
    )) {
      el.style.visibility = "hidden";
    }
  });
}

/** Mapa listo y escena construida (sin la rueda de construcción). */
export async function expectMapDrawn(page: Page): Promise<void> {
  await expectStatus(page, "ready");
  await expect(page.locator(".world-overlay")).toHaveCount(0, {
    timeout: 30000,
  });
  await expect(page.locator(".world-canvas canvas")).toHaveCount(1);
}

/**
 * Punto de la página sobre una celda del mapa 15x17 sin zoom ni paneo (misma cuenta que el arnés
 * `tools/world-review`: encuadre del Flash, ajuste al lienzo y cámara en reposo). `dy` sube desde
 * el centro del rombo (los objetos se dibujan hacia arriba).
 */
export async function cellPoint(
  page: Page,
  cell: number,
  width: number,
  height: number,
  groundLevel: number,
  dy: number,
): Promise<{ x: number; y: number }> {
  const box = await page.locator(".world-canvas").boundingBox();
  if (box === null) throw new Error("sin lienzo");
  const p = cellToScreen(cell, width, groundLevel);
  const fit = fitStage(box.width, box.height);
  const frame = clientFrame(width, height);
  return {
    x: box.x + fit.originX + (frame.offsetX + p.x * frame.zoom) * fit.scale,
    y:
      box.y +
      fit.originY +
      (frame.offsetY + (p.y - dy) * frame.zoom) * fit.scale,
  };
}

/** Luminancia media (0 a 255) de una captura PNG, calculada en la página. */
export function meanLuma(page: Page, png: Buffer): Promise<number> {
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d");
    if (ctx === null) throw new Error("sin 2d");
    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) {
      sum +=
        0.2126 * (data[i] as number) +
        0.7152 * (data[i + 1] as number) +
        0.0722 * (data[i + 2] as number);
    }
    return sum / (data.length / 4);
  }, png.toString("base64"));
}

/** Guarda una captura para el informe del sprint si `DC_CAPTURE=1`. */
export async function reportShot(
  page: Page,
  name: string,
  sprint = "sprint-12",
): Promise<void> {
  if (process.env.DC_CAPTURE !== "1") return;
  await page.screenshot({
    path: resolve(repoRoot, "sprints/reports", sprint, `${name}.png`),
  });
}

export function canvasCursor(page: Page): Promise<string> {
  return page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(
      ".world-canvas canvas",
    );
    return canvas === null ? "" : canvas.style.cursor;
  });
}

/**
 * Abre una entrada del menú «+» (Amigos `friends`, Gremio `guild`, Oficios `jobs`, Montura `mount`,
 * Héroes `heroes`), como hace un jugador desde el sprint 54: esos botones ya no están en la columna.
 */
export async function openPlusEntry(
  page: Page,
  entry: "friends" | "guild" | "jobs" | "mount" | "heroes",
): Promise<void> {
  await page.locator('[data-panel="plus"]').click();
  await page.locator(`[data-panel="${entry}"]`).click();
}
