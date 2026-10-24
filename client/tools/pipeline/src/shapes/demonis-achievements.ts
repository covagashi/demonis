import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

import { encodeWebp, WEBP_ARTWORK } from "../atlas/webp";
import type { PipelinePaths } from "../config";
import { ensureDir, toRel, walk } from "../util/fs";
import { exportTimeline } from "../vector/arakne";
import { fitSquare, renderIconPng } from "./icon-common";

/**
 * Etapa `demonis-achievements` (sprint 27, T5): iconos de logros y de categoría de
 * `RC/demonis/achievements/**` y `RC/demonis/commands/success/*.png`.
 *
 * `shapes-demonis` ya convierte todo eso con la misma regla de nombres (SWF a 128 px, PNG a WebP;
 * un SWF con un PNG homónimo sale como `<n>-icon.webp`). Esta etapa no lo duplica: comprueba cada
 * entrada de `RC` contra `OUT/demonis/`, convierte solo lo que falta (o está vacío) y añade los
 * iconos de categoría de 128 px (`achievements/category-icons/<slug>.webp`) que el cliente usa como
 * último recurso de `achievementIconPath` (los `succes_*.png` originales miden 1254 px).
 * Los SWF que fallan o dibujan un frame vacío se listan como fallos y no paran la etapa.
 */

/** Lado de los iconos (el de `shapes-demonis`: sprint 07 fija 128 px como los objetos). */
export const ACHIEVEMENT_ICON_SIZE = 128;

/** Orden de las categorías de `ZHA|L2` (0 Synthèse ... 7 Demonis) y su `succes_<slug>.png`. */
export const CATEGORY_SLUGS = [
  "tous",
  "progression",
  "donjonsboss",
  "montres",
  "meta-succes",
  "metiers",
  "exploration",
  "demonis",
] as const;

export type AchievementPlan = {
  /** SWF de `achievements/**` con su salida (`rel` y `out` relativos a `demonis/`) */
  swfs: { rel: string; out: string }[];
  /** PNG de `achievements/**` y `commands/success` con su salida */
  pngs: { rel: string; out: string }[];
  /** `commands/success/succes_<slug>.png` a icono de categoría */
  categories: { rel: string; out: string }[];
};

/** Clasifica los ficheros de `RC/demonis` (rutas relativas a `demonis/`) con la regla de `shapes-demonis`. */
export function planAchievements(files: string[]): AchievementPlan {
  const lower = new Set(files.map((f) => f.toLowerCase()));
  const plan: AchievementPlan = { swfs: [], pngs: [], categories: [] };
  for (const rel of [...files].sort()) {
    const l = rel.toLowerCase();
    if (/^achievements\/.+\.swf$/.test(l)) {
      let out = rel.replace(/\.swf$/i, ".webp");
      // un PNG con el mismo nombre ya ocupa esa salida (categories/N.png, artworks/N.png)
      if (lower.has(l.replace(/\.swf$/, ".png"))) {
        out = out.replace(/\.webp$/, "-icon.webp");
      }
      plan.swfs.push({ rel, out });
    } else if (
      /^achievements\/.+\.png$/.test(l) ||
      /^commands\/success\/[^/]+\.png$/.test(l)
    ) {
      plan.pngs.push({ rel, out: rel.replace(/\.png$/i, ".webp") });
      const m = /^commands\/success\/succes_([^/]+)\.png$/.exec(l);
      if (m && (CATEGORY_SLUGS as readonly string[]).includes(m[1] ?? "")) {
        plan.categories.push({
          rel,
          out: `achievements/category-icons/${m[1]}.webp`,
        });
      }
    }
  }
  return plan;
}

/** `true` si el WebP no tiene ningún píxel visible. */
export async function isBlankImage(buf: Buffer): Promise<boolean> {
  const stats = await sharp(buf).stats();
  const alpha = stats.channels[3];
  return alpha !== undefined && alpha.max === 0;
}

export type AchievementsResult = {
  code: number;
  icons: number;
  /** salidas escritas por esta ejecución (el resto ya estaba) */
  written: number;
  failures: string[];
};

export async function stageDemonisAchievements(
  paths: PipelinePaths,
): Promise<AchievementsResult> {
  const root = path.join(paths.rc, "demonis");
  const outRoot = path.join(paths.out, "demonis");
  const all = [...walk(root)]
    .map((a) => toRel(a, root))
    .filter((r) => /^(achievements\/|commands\/success\/)/i.test(r));
  const plan = planAchievements(all);
  const failures: string[] = [];
  const abs = (base: string, rel: string): string =>
    path.join(base, ...rel.split("/"));
  let icons = 0;
  let written = 0;

  const ok = async (out: string): Promise<boolean> => {
    const p = abs(outRoot, out);
    if (!fs.existsSync(p)) return false;
    return !(await isBlankImage(fs.readFileSync(p)));
  };
  const write = async (out: string, webp: Buffer): Promise<void> => {
    ensureDir(path.dirname(abs(outRoot, out)));
    fs.writeFileSync(abs(outRoot, out), webp);
    written++;
  };

  // 1) PNG a WebP (artworks, iconos de categoría pequeños, succes_*)
  for (const { rel, out } of plan.pngs) {
    if (await ok(out)) {
      icons++;
      continue;
    }
    try {
      await write(
        out,
        await encodeWebp(fs.readFileSync(abs(root, rel)), WEBP_ARTWORK),
      );
      icons++;
    } catch (e) {
      failures.push(`${rel}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // 2) SWF: frame 1 a 128 px; solo se exporta lo que falta o está vacío
  const todo: { rel: string; out: string }[] = [];
  for (const s of plan.swfs) {
    if (await ok(s.out)) icons++;
    else todo.push(s);
  }
  if (todo.length > 0) {
    const cache = path.join(paths.cache, "arakne");
    const errs = new Map<string, string>();
    const svgs = await exportTimeline(
      todo.map((s) => abs(root, s.rel)),
      cache,
      errs,
    );
    for (const { rel, out } of todo) {
      const file = abs(root, rel);
      const svg = svgs.get(file) ?? null;
      try {
        const png = svg ? await renderIconPng(svg) : null;
        if (!png) {
          failures.push(
            `${rel}: ${svg ? "el frame 1 no dibuja nada" : (errs.get(file) ?? "arakne no produjo SVG")}`,
          );
          continue;
        }
        await write(
          out,
          await encodeWebp(
            await fitSquare(png, ACHIEVEMENT_ICON_SIZE),
            WEBP_ARTWORK,
          ),
        );
        icons++;
      } catch (e) {
        failures.push(`${rel}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }

  // 3) iconos de categoría de 128 px
  for (const { rel, out } of plan.categories) {
    if (await ok(out)) {
      icons++;
      continue;
    }
    try {
      const png = await fitSquare(
        fs.readFileSync(abs(root, rel)),
        ACHIEVEMENT_ICON_SIZE,
      );
      await write(out, await encodeWebp(png, WEBP_ARTWORK));
      icons++;
    } catch (e) {
      failures.push(`${rel}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  console.log(
    `demonis-achievements: ${icons} iconos, ${failures.length} fallos`,
  );
  for (const f of failures) console.error(`  fallo ${f}`);
  return { code: 0, icons, written, failures };
}
