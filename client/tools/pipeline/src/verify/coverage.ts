/**
 * Test 9.1 (sprint 10): cobertura sobre las salidas. El censo (sprint 05) ya garantiza que cada SWF
 * tiene categoría; aquí se comprueba que cada SWF no excluido de las categorías con salida directa
 * produjo su resultado en `assets-out`. Las categorías sin una correspondencia exacta entre SWF y
 * salida (iconos de UI, contenido de Demonis, cartas de los fondos de la biblioteca) se cuentan
 * como `unchecked`.
 */
import fs from "node:fs";
import path from "node:path";

import type { Census } from "../census/types";
import type { PipelinePaths } from "../config";
import { loadCensus } from "../shapes/icon-common";

export interface CoverageReport {
  checked: number;
  missing: string[];
  /** SWF no excluidos de categorías sin correspondencia exacta, por categoría */
  unchecked: Record<string, number>;
  byCategory: Record<string, { checked: number; missing: number }>;
  ok: boolean;
}

const exists = (paths: PipelinePaths, ...p: string[]): boolean =>
  fs.existsSync(path.join(paths.out, ...p));

export function checkCoverage(
  paths: PipelinePaths,
  census: Census = loadCensus(paths),
): CoverageReport {
  const missing: string[] = [];
  const unchecked: Record<string, number> = {};
  const byCategory: CoverageReport["byCategory"] = {};
  let checked = 0;
  const check = (cat: string, ok: boolean, what: string): void => {
    let s = byCategory[cat];
    if (!s) {
      s = { checked: 0, missing: 0 };
      byCategory[cat] = s;
    }
    s.checked++;
    checked++;
    if (!ok) {
      s.missing++;
      missing.push(`${cat}: ${what}`);
    }
  };
  const skip = (cat: string): void => {
    unchecked[cat] = (unchecked[cat] ?? 0) + 1;
  };

  const readJson = <T>(...p: string[]): T | undefined => {
    try {
      return JSON.parse(
        fs.readFileSync(path.join(paths.out, ...p), "utf8"),
      ) as T;
    } catch {
      return undefined;
    }
  };
  const tiles = readJson<{
    ground: Record<string, unknown>;
    object: Record<string, unknown>;
    duplicates: { id: string; chosen: string }[];
  }>("tiles", "tiles.json");
  const chosen = new Map(
    (tiles?.duplicates ?? []).map((d) => [d.id, d.chosen]),
  );
  const langs = fs.existsSync(path.join(paths.out, "lang"))
    ? fs.readdirSync(path.join(paths.out, "lang"))
    : [];
  const bgIndex = readJson<Record<string, { file: string }>>(
    "backgrounds",
    "index.json",
  );
  // un id puede estar en `frigost_backgrounds` (clave `<id>`) y en la biblioteca (clave `ground/<id>`)
  const bgFile = (id: string): string | undefined => {
    const e = bgIndex?.[id];
    return e?.file.includes("frigost/") || e?.file === `backgrounds/${id}.webp`
      ? e.file
      : undefined;
  };
  const sheetFrames = new Map<string, Set<string>>();
  const frames = (sheet: string): Set<string> => {
    let s = sheetFrames.get(sheet);
    if (!s) {
      const j = readJson<{ frames: Record<string, unknown> }>(
        ...sheet.split("/"),
      );
      s = new Set(Object.keys(j?.frames ?? {}));
      sheetFrames.set(sheet, s);
    }
    return s;
  };

  for (const f of census.files) {
    if (f.excluded !== undefined) continue;
    const base = path.posix.basename(f.path, ".swf");
    switch (f.category) {
      case "sprite": {
        const dir =
          f.sub === "creature"
            ? "creatures"
            : f.sub === "aura"
              ? "auras"
              : "sprites";
        check(
          "sprite",
          exists(paths, dir, base, "meta.json.gz"),
          `${dir}/${base}/meta.json.gz (${f.path})`,
        );
        break;
      }
      case "rider":
        check(
          "rider",
          exists(paths, "riders", base, "meta.json.gz"),
          `riders/${base} (${f.path})`,
        );
        break;
      case "spell":
        check(
          "spell",
          exists(paths, "spells", base, "meta.json"),
          `spells/${base}/meta.json (${f.path})`,
        );
        break;
      case "map":
        check(
          "map",
          exists(paths, "maps", `${base}.json`),
          `maps/${base}.json`,
        );
        break;
      case "lang": {
        const m = /^(.+)_([a-z]{2})_\d+$/.exec(base);
        if (m && langs.includes(m[2] as string)) {
          check(
            "lang",
            exists(paths, "lang", m[2] as string, `${m[1]}.json`),
            `lang/${m[2]}/${m[1]}.json`,
          );
        } else skip("lang (idioma no convertido)");
        break;
      }
      case "ground":
      case "object": {
        for (const id of Object.keys(f.symbols ?? {})) {
          if (
            f.category === "object" &&
            (chosen.get(id) ?? path.posix.basename(f.path)) !==
              path.posix.basename(f.path)
          )
            continue;
          const t = f.category === "ground" ? tiles?.ground : tiles?.object;
          check(
            f.category,
            t !== undefined && id in t,
            `${f.category === "ground" ? "g" : "o"}${id} (${f.path}) en tiles.json`,
          );
        }
        break;
      }
      case "artwork": {
        const rel = f.path.replace(/^clips\//, "").replace(/\.swf$/, ".webp");
        check("artwork", exists(paths, ...rel.split("/")), rel);
        break;
      }
      case "background": {
        if (f.path.startsWith("clips/gfx/frigost_backgrounds/")) {
          check(
            "background",
            bgFile(base) !== undefined &&
              exists(paths, ...(bgFile(base) as string).split("/")),
            `backgrounds/index.json[${base}] y su fichero`,
          );
        } else skip("background (biblioteca)");
        break;
      }
      case "item": {
        const m = /^clips\/items\/([^/]+)\/(.+)\.swf$/.exec(f.path);
        check(
          "item",
          m !== null && frames(`items/${m[1]}-64.json`).has(m[2] as string),
          `${f.path} en items/<tipo>-64.json`,
        );
        break;
      }
      case "spellIcon": {
        const m = /^clips\/spells\/icons\/(up|back)\/(.+)\.swf$/.exec(f.path);
        check(
          "spellIcon",
          m !== null &&
            frames(`spellicons/${m[1]}-64.json`).has(m[2] as string),
          `${f.path} en spellicons/`,
        );
        break;
      }
      case "sound":
        check(
          "sound",
          exists(paths, "audio", "index.json"),
          "audio/index.json",
        );
        break;
      case "accessory":
        check(
          "accessory",
          exists(paths, "accessories") &&
            fs.readdirSync(path.join(paths.out, "accessories")).length > 0,
          "accessories/ vacío",
        );
        break;
      default:
        skip(f.category);
    }
  }
  return { checked, missing, unchecked, byCategory, ok: missing.length === 0 };
}
