/**
 * T8 del sprint 12: compara la escena de los cinco mapas de referencia con las capturas del
 * cliente Flash (`fixtures/visual/flash/maps/<id>.png`, 1484x864, normalizadas según
 * `docs/visual-capture.md`).
 *
 *   pnpm --filter @dc/world-review compare                 # captura los 5 mapas y compara
 *   pnpm --filter @dc/world-review compare --no-capture    # reutiliza las capturas del arnés
 *   pnpm --filter @dc/world-review compare --refs <dir>    # referencias de otra carpeta
 *
 * Criterio (sprint 12, T8): `pixelmatch` con `threshold` 0.15 y como mucho un 4 % de píxeles
 * distintos por mapa, sin contar las zonas enmascaradas de `fixtures/visual/known-diffs.json`; un
 * mapa por encima solo pasa si su entrada sube `maxDiffRatio` con un motivo. Salida: tabla,
 * `assets-out/_build/review/sprint-12/t8/compare.json` y las imágenes de diferencias. Código 0 si
 * todo pasa, 1 si algún mapa falla y 2 si faltan capturas del Flash (T8 `BLOQUEADO`).
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { chromium } from "@playwright/test";

import { REPO, startReviewServer } from "./server";

export const T8_MAPS = [10000, 6, 4, 7411, 8954] as const;

interface MaskEntry {
  /** `[x, y, ancho, alto]` en px de la captura de 1484x864. */
  rect: [number, number, number, number];
  reason: string;
}

interface KnownMap {
  masks?: MaskEntry[];
  /** Sube el umbral de este mapa; obligatorio `reason`. */
  maxDiffRatio?: number;
  reason?: string;
}

interface KnownDiffs {
  schema: 1;
  threshold: number;
  maxDiffRatio: number;
  maps: Record<string, KnownMap>;
}

const KNOWN = join(REPO, "fixtures/visual/known-diffs.json");
const OURS = join(REPO, "assets-out/_build/review/sprint-12");
const OUT = join(OURS, "t8");
const NL = "\n";

function flag(name: string): string | undefined {
  const at = process.argv.indexOf(name);
  return at === -1 ? undefined : process.argv[at + 1];
}

async function main(): Promise<number> {
  const refs = resolve(
    flag("--refs") ?? join(REPO, "fixtures/visual/flash/maps"),
  );
  const missing = T8_MAPS.filter((id) => !existsSync(join(refs, `${id}.png`)));
  if (missing.length > 0) {
    process.stdout.write(
      `BLOQUEADO: faltan capturas del Flash en ${refs}: ${missing.map((id) => `${id}.png`).join(", ")}.${NL}` +
        `Guion: docs/visual-capture.md${NL}`,
    );
    return 2;
  }
  const known = JSON.parse(readFileSync(KNOWN, "utf8")) as KnownDiffs;
  for (const [id, entry] of Object.entries(known.maps)) {
    if (entry.maxDiffRatio !== undefined && (entry.reason ?? "") === "") {
      throw new Error(
        `known-diffs.json: el mapa ${id} sube el umbral sin motivo`,
      );
    }
  }

  if (!process.argv.includes("--no-capture")) {
    execFileSync(
      "pnpm",
      ["exec", "tsx", "capture.ts", "--exact", ...T8_MAPS.map(String)],
      {
        cwd: resolve(REPO, "tools/world-review"),
        stdio: "inherit",
        shell: true,
      },
    );
  }

  mkdirSync(OUT, { recursive: true });
  const { url, server } = await startReviewServer({ "/refs": refs });
  const browser = await chromium.launch({
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  const report: Record<string, unknown> = {};
  let failed = 0;
  try {
    for (const id of T8_MAPS) {
      const entry = known.maps[String(id)] ?? {};
      const masks = (entry.masks ?? []).map((m) => m.rect.join(",")).join(";");
      const limit = entry.maxDiffRatio ?? known.maxDiffRatio;
      const page = await browser.newPage();
      try {
        const query = new URLSearchParams({
          ref: `/refs/${id}.png`,
          ours: `/assets/_build/review/sprint-12/${id}.png`,
          masks,
          threshold: String(known.threshold),
        });
        await page.goto(`${url}compare.html?${query}`);
        await page.waitForFunction(
          () => window.__compare?.done === true,
          null,
          {
            timeout: 60_000,
          },
        );
        const r = await page.evaluate(() => window.__compare);
        if (r.error !== undefined) throw new Error(r.error);
        const ratio = (r.diffPixels ?? 0) / Math.max(1, r.comparedPixels ?? 1);
        const ok = ratio <= limit;
        if (!ok) failed++;
        const png = (r.diffDataUrl ?? "").replace(
          /^data:image\/png;base64,/,
          "",
        );
        writeFileSync(join(OUT, `${id}-diff.png`), Buffer.from(png, "base64"));
        report[id] = {
          ok,
          diffPixels: r.diffPixels,
          comparedPixels: r.comparedPixels,
          ratio: Number(ratio.toFixed(5)),
          limit,
          masks: entry.masks?.length ?? 0,
        };
        process.stdout.write(
          `${id}: ${ok ? "OK" : "FALLO"} ${(ratio * 100).toFixed(2)} % distinto (límite ${(limit * 100).toFixed(1)} %, ${entry.masks?.length ?? 0} máscaras)${NL}`,
        );
      } catch (error) {
        failed++;
        const message = error instanceof Error ? error.message : String(error);
        report[id] = { ok: false, error: message };
        process.stdout.write(`${id}: ERROR ${message}${NL}`);
      } finally {
        await page.close();
      }
    }
  } finally {
    writeFileSync(
      join(OUT, "compare.json"),
      `${JSON.stringify({ refs, threshold: known.threshold, report }, null, 2)}${NL}`,
    );
    await browser.close();
    await server.close();
  }
  return failed === 0 ? 0 : 1;
}

process.exitCode = await main();
