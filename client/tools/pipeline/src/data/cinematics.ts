import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

import { javaArgs, type PipelinePaths } from "../config";
import { parseSwf } from "../swf/parse";
import { ensureDir } from "../util/fs";
import { sha1 } from "../util/hash";
import { stableStringify } from "../util/json";

const execFileP = promisify(execFile);

/**
 * Etapa `cinematics` (sprint 52, H29): cinemáticas que abre `GA;2;<id>;<n>`
 * (`dofus/aks/extend/GameActionsEx.as:184-201`: `Cinematic` con `clips/cinematics/<n>.swf`,
 * `frameToStart: 1`). El servidor solo manda la 3 y la 4, los dos sentidos del teleférico del
 * pueblo brigandino (`server/game/src/area/map/entity/InteractiveObject.kt:221-228`). Cada SWF es
 * una animación sin sonido; ffdec saca sus fotogramas en PNG y ffmpeg los codifica en MP4 H.264
 * (yuv420p, `faststart`), que reproducen Chromium, Firefox y Safari.
 *
 * Un SWF cargado se reproduce a la velocidad de la película que lo carga: `loader.swf` va a 20 fps
 * (cabecera del SWF), no los 60 de la cabecera de la cinemática.
 *
 * Salida: `assets-out/cinematics/<n>.mp4` e `index.json` (`{ "<n>": { frames, fps, width, height,
 * sha1 } }`). Necesita `java` (ffdec de `vendor/`) y `ffmpeg` en el PATH.
 */

/**
 * Cinemáticas que se usan: la 3 y la 4 las manda el servidor (`InteractiveObject.kt:222,226`); la 8
 * es la introducción tras crear personaje (`TB`, sprint 53 H75; `dofus/aks/Tutorial.as:6,43-54`,
 * hasta 120 s).
 */
export const SERVER_CINEMATICS: readonly number[] = [3, 4, 8];

/** Velocidad de `loader.swf` (`fps` de su cabecera). */
export const CINEMATIC_FPS = 20;

export interface CinematicEntry {
  frames: number;
  fps: number;
  width: number;
  height: number;
  /** sha1 del SWF de origen. */
  sha1: string;
}

export async function stageCinematics(
  paths: PipelinePaths,
  ids: readonly number[] = SERVER_CINEMATICS,
): Promise<{ entries: number; code: number }> {
  const dir = path.join(paths.rc, "clips", "cinematics");
  const outDir = path.join(paths.out, "cinematics");
  ensureDir(outDir);
  const jar = path.join(paths.vendor, "ffdec", "ffdec.jar");
  const index: Record<string, CinematicEntry> = {};
  const errors: string[] = [];
  for (const id of ids) {
    const src = path.join(dir, `${id}.swf`);
    if (!fs.existsSync(src)) {
      errors.push(`${id}.swf: no existe`);
      continue;
    }
    const raw = fs.readFileSync(src);
    const sw = parseSwf(raw, { wantActions: false });
    const [width, height] = sw.stagePx;
    const entry: CinematicEntry = {
      frames: sw.frameCount,
      fps: CINEMATIC_FPS,
      width,
      height,
      sha1: sha1(raw),
    };
    const out = path.join(outDir, `${id}.mp4`);
    const tmp = path.join(paths.cache, "cinematics", `${id}-${entry.sha1}`);
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
      ensureDir(tmp);
      await execFileP(
        "java",
        javaArgs([
          "-jar",
          jar,
          "-format",
          "frame:png",
          "-export",
          "frame",
          tmp,
          src,
        ]),
        { maxBuffer: 1 << 26 },
      );
      const pngs = fs.readdirSync(tmp).filter((f) => f.endsWith(".png"));
      if (pngs.length !== entry.frames) {
        throw new Error(
          `ffdec sacó ${pngs.length} fotogramas, el SWF tiene ${entry.frames}`,
        );
      }
      await execFileP(
        "ffmpeg",
        [
          "-y",
          "-loglevel",
          "error",
          "-framerate",
          String(CINEMATIC_FPS),
          "-start_number",
          "1",
          "-i",
          path.join(tmp, "%d.png"),
          "-c:v",
          "libx264",
          "-preset",
          "slow",
          "-crf",
          "22",
          "-pix_fmt",
          "yuv420p",
          "-threads",
          "1",
          "-movflags",
          "+faststart",
          "-an",
          out,
        ],
        { maxBuffer: 1 << 26 },
      );
      index[String(id)] = entry;
    } catch (e) {
      errors.push(`${id}.swf: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
  fs.writeFileSync(path.join(outDir, "index.json"), stableStringify(index));
  for (const e of errors) console.error(`cinematics: ${e}`);
  console.log(
    `cinematics: ${Object.keys(index).length} vídeos, ${errors.length} errores`,
  );
  return {
    entries: Object.keys(index).length,
    code: errors.length > 0 ? 1 : 0,
  };
}
