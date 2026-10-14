/**
 * Capturas de la escena del mapa con WebGL real (Chromium de Playwright, SwiftShader) en
 * `assets-out/_build/review/sprint-12/` y un `report.json` con tiempos, avisos y errores.
 *
 *   pnpm --filter @dc/world-review capture            # todos los trabajos
 *   pnpm --filter @dc/world-review capture 10000 7411 # solo los que contengan esos textos
 *   pnpm --filter @dc/world-review capture --exact 10000 6 # solo esos nombres exactos
 *
 * No deja procesos: cierra el navegador y el servidor al terminar, también si falla.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { chromium } from "@playwright/test";

import { REPO, startReviewServer } from "./server";

interface Job {
  name: string;
  query: string;
  page?: string;
  width?: number;
  height?: number;
  onlyByName?: boolean;
  /** Pasa el ratón por `probe`, captura con hover, pulsa izquierdo y derecho y gira la rueda. */
  interact?: boolean;
  /** Carpeta de salida bajo `assets-out/_build/review/` (por defecto `sprint-12`). */
  dir?: string;
  /** Sprint 13: pasa el ratón por el actor con ese id, captura y pulsa encima. */
  hoverActor?: number;
  /** Sprint 13: recortes de 300x300 px centrados en estos actores (`<nombre>-a<id>.png`). */
  crops?: number[];
  /** Sprint 13: captura solo el lienzo `#single` con fondo transparente. */
  single?: boolean;
}

const S13 = { dir: "sprint-13", onlyByName: true } as const;
const SHOW = "map=7411&actors=showcase";

// Lienzo de T8 (1484x864 = 2 x 742x432) para los cinco mapas del sprint.
const JOBS: Job[] = [
  { name: "10000", query: "map=10000" },
  { name: "6", query: "map=6" },
  { name: "4", query: "map=4" },
  { name: "7411", query: "map=7411" },
  { name: "8954", query: "map=8954" },
  { name: "7787", query: "map=7787" },
  { name: "1", query: "map=1" },
  { name: "10000-grid", query: "map=10000&grid=1" },
  { name: "7411-zoom2", query: "map=7411&zoom=2" },
  { name: "4-gdf", query: "map=4&gdf=151;3;0,164;5;1" },
  { name: "21000-frigost", query: "file=21000_2609062100.json" },
  { name: "10000-1280x800", query: "map=10000", width: 1280, height: 800 },
  // Se cuelga con la CSP actual de la app (worker blob: bloqueado): solo si se pide por nombre.
  {
    name: "csp-app",
    query: "map=10000",
    page: "csp-app.html",
    onlyByName: true,
  },
  { name: "10000-csp-t7", query: "map=10000", page: "csp-t7.html" },
  { name: "10000-anim16", query: "map=10000&animate=1&anim=16&fps=5000" },
  { name: "7411-hover-zaap", query: "map=7411&probe=297", interact: true },
  { name: "4-hover-resource", query: "map=4&probe=151", interact: true },
  { name: "10000-fps-static", query: "map=10000&fps=5000", onlyByName: true },
  // Sprint 13, T6: actores (`capture s13-`).
  {
    name: "s13-7411-showcase",
    query: SHOW,
    crops: [38, 39, -1, -3, 77, -7, -5, -8],
    ...S13,
  },
  { name: "s13-7411-names", query: `${SHOW}&names=1`, ...S13 },
  { name: "s13-7411-zoom", query: `${SHOW}&names=1&zoom=2.5`, ...S13 },
  {
    name: "s13-7411-group",
    query: `${SHOW}&names=1&group=1`,
    crops: [-3],
    ...S13,
  },
  { name: "s13-7411-hover", query: SHOW, hoverActor: -3, ...S13 },
  { name: "s13-7411-animate", query: `${SHOW}&animate=1&fps=3000`, ...S13 },
  {
    name: "s13-10000-actors40",
    query: "map=10000&actors=40&animate=1&fps=5000",
    ...S13,
  },
  { name: "s13-10000-empty", query: "map=10000&animate=1&fps=5000", ...S13 },
  {
    name: "s13-10000-actors40-mip",
    query: "map=10000&actors=40&animate=1&fps=5000&mip=1",
    ...S13,
  },
  ...[1058, 1003].flatMap((gfx) =>
    [1, 2].flatMap((scale) =>
      [0, 1].map((mip) => ({
        name: `s13-sprite-${gfx}-x${scale}-mip${mip}`,
        query: `sprite=${gfx}&symbol=staticR&scale=${scale}&mip=${mip}`,
        single: true,
        ...S13,
      })),
    ),
  ),
];

const REVIEW = join(REPO, "assets-out/_build/review");
const NL = "\n";

function firstLine(text: string): string {
  return text.split(NL)[0] ?? "";
}

async function main(): Promise<void> {
  // `--exact`: los nombres tienen que coincidir enteros (la comparación de T8 pide solo los cinco mapas).
  const exact = process.argv.includes("--exact");
  const filters = process.argv.slice(2).filter((a) => a !== "--exact");
  const jobs =
    filters.length === 0
      ? JOBS.filter((j) => j.onlyByName !== true)
      : JOBS.filter((j) =>
          filters.some((f) => (exact ? j.name === f : j.name.includes(f))),
        );

  const { url, server } = await startReviewServer();
  // `DC_REVIEW_GPU=1`: Chromium completo en modo sin ventana con la GPU (D3D11) en lugar de
  // SwiftShader, para medir fotogramas por segundo.
  const gpu = process.env.DC_REVIEW_GPU === "1";
  const browser = await chromium.launch(
    gpu
      ? {
          channel: "chromium",
          args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"],
        }
      : {
          args: [
            "--use-angle=swiftshader",
            "--enable-unsafe-swiftshader",
            "--ignore-gpu-blocklist",
          ],
        },
  );
  const report: Record<string, unknown> = {};
  try {
    for (const job of jobs) {
      const OUT = join(REVIEW, job.dir ?? "sprint-12");
      mkdirSync(OUT, { recursive: true });
      const page = await browser.newPage({
        viewport: { width: job.width ?? 1484, height: job.height ?? 864 },
        deviceScaleFactor: 1,
      });
      const consoleLines: string[] = [];
      const atlasPages = new Set<string>();
      page.on("request", (r) => {
        if (r.url().includes("/tiles/atlas/") && r.url().endsWith(".webp")) {
          atlasPages.add(r.url());
        }
      });
      page.on("console", (m) => {
        if (m.type() === "error" || m.type() === "warning") {
          consoleLines.push(`${m.type()}: ${m.text()}`);
        }
      });
      page.on("pageerror", (e) => consoleLines.push(`pageerror: ${e.message}`));
      page.on("response", (r) => {
        if (r.status() >= 400)
          consoleLines.push(`http ${r.status()}: ${r.url()}`);
      });
      const t0 = Date.now();
      try {
        await page.goto(`${url}${job.page ?? ""}?${job.query}`);
        await page.waitForFunction(() => window.__review?.done === true, null, {
          timeout: 90_000,
        });
        if (job.interact === true) {
          const probe = await page.evaluate(() => window.__review.probe);
          if (probe !== undefined) {
            await page.mouse.move(probe.x - 40, probe.y + 60);
            await page.mouse.move(probe.x, probe.y, { steps: 4 });
            await page.waitForTimeout(150);
            await page.screenshot({ path: join(OUT, `${job.name}-hover.png`) });
            await page.mouse.click(probe.x, probe.y);
            await page.mouse.click(probe.x, probe.y, { button: "right" });
            await page.mouse.click(probe.x + 200, probe.y + 120);
            await page.mouse.wheel(0, -300);
            await page.waitForTimeout(150);
          }
        }
        if (job.hoverActor !== undefined) {
          const id = job.hoverActor;
          const p = await page.evaluate(
            (a) => window.__review.actorProbes?.[a],
            id,
          );
          if (p !== undefined) {
            await page.mouse.move(p.x - 60, p.y + 60);
            await page.mouse.move(p.x, p.y, { steps: 4 });
            await page.waitForTimeout(200);
            await page.screenshot({ path: join(OUT, `${job.name}-hover.png`) });
            await page.mouse.click(p.x, p.y);
            await page.mouse.click(p.x, p.y, { button: "right" });
            await page.mouse.move(p.x + 300, p.y + 150, { steps: 3 });
            await page.waitForTimeout(150);
          }
        }
        const result = await page.evaluate(() => window.__review);
        if (job.single === true) {
          await page.locator("#single").screenshot({
            path: join(OUT, `${job.name}.png`),
            omitBackground: true,
          });
        } else {
          await page.screenshot({ path: join(OUT, `${job.name}.png`) });
        }
        for (const id of job.crops ?? []) {
          const p = result.actorProbes?.[id];
          if (p === undefined) continue;
          await page.screenshot({
            path: join(OUT, `${job.name}-a${id}.png`),
            clip: {
              x: Math.max(0, p.x - 150),
              y: Math.max(0, p.y - 170),
              width: 300,
              height: 300,
            },
          });
        }
        if (job.hoverActor !== undefined) {
          process.stdout.write(
            `${job.name}: eventos ${JSON.stringify(result.events.filter(([n]) => n !== "cellHover"))}${NL}`,
          );
        }
        report[job.name] = {
          ...result,
          wallMs: Date.now() - t0,
          atlasPages: atlasPages.size,
          console: consoleLines.slice(0, 40),
        };
        if (job.interact === true) {
          process.stdout.write(
            `${job.name}: eventos ${JSON.stringify(result.events.filter(([n]) => n !== "cellHover"))}, hovers ${result.events.filter(([n]) => n === "cellHover").length}${NL}`,
          );
        }
        const first = result.stats[0];
        const s = result.stats.at(-1);
        process.stdout.write(
          `${job.name}: ${result.error ? `ERROR ${firstLine(result.error)}` : "ok"}` +
            (first && s
              ? ` carga ${first.loadMs.toFixed(0)} ms, construcción ${first.buildMs.toFixed(1)} ms en frío y ${s.buildMs.toFixed(1)} ms en caliente, ${s.animated} animados`
              : "") +
            (result.fps
              ? `, ${result.fps.toFixed(1)} fps (${result.gl})`
              : "") +
            `, ${atlasPages.size} páginas de atlas` +
            (result.actors !== undefined
              ? `, ${result.actors} actores, sprites ${((result.sprites?.bytes ?? 0) / 1048576).toFixed(1)} MiB (${result.sprites?.pages ?? 0} páginas), eventos de animación ${result.animEvents ?? 0}`
              : "") +
            `, avisos ${result.warnings.length}, consola ${consoleLines.length}${NL}`,
        );
      } catch (error) {
        const message = firstLine(
          error instanceof Error ? error.message : String(error),
        );
        report[job.name] = {
          error: message,
          console: consoleLines.slice(0, 40),
        };
        process.stdout.write(`${job.name}: FALLO ${message}${NL}`);
        for (const line of consoleLines.slice(0, 8)) {
          process.stdout.write(`  ${line}${NL}`);
        }
      } finally {
        await page.close();
      }
    }
  } finally {
    writeFileSync(
      join(
        REVIEW,
        filters.some((f) => f.startsWith("s13")) ? "sprint-13" : "sprint-12",
        "report.json",
      ),
      `${JSON.stringify(report, null, 2)}\n`,
    );
    await browser.close();
    await server.close();
  }
}

await main();
