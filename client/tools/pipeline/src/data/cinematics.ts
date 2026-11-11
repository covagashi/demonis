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
 * Subtítulos (sprint 53, E13): la película 8 lleva el texto en francés dentro de campos de texto
 * (`_tfSubtitle`, `_tfCenterTitle`) que el Flash sustituye en cada llamada `onSubtitle(campo, n)`
 * con `lang.getSubtitle(<id>, n)` (`dofus/graphics/gapi/ui/Cinematic.as:166-179`). Aquí se vacía
 * el texto inicial de todos los campos de edición antes de sacar los fotogramas (ffdec
 * `-swf2xml`/`-xml2swf`) y el vídeo queda sin texto; `index.json` guarda cuándo vive cada campo
 * (`subtitles: [{ n, from, to }]`, fotogramas 1 a `frames`, ambos incluidos) y el cliente pinta
 * `SUB.<id>.<n>` de `subtitles.json` sobre el vídeo.
 *
 * Salida: `assets-out/cinematics/<n>.mp4` e `index.json` (`{ "<n>": { frames, fps, width, height,
 * sha1, subtitles? } }`). Necesita `java` (ffdec de `vendor/`) y `ffmpeg` en el PATH.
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
  /** Subtítulo `n` (`SUB.<id>.<n>`) visible de `from` a `to` (fotogramas, base 1, inclusivos). */
  subtitles?: SubtitleSpan[];
}

export interface SubtitleSpan {
  n: number;
  from: number;
  to: number;
  /** Campo `_tfCenterTitle` (a media altura) en vez de `_tfSubtitle` (al pie). */
  center?: true;
}

/** Llamadas `onSubtitle(<campo>, n)` de los `DoAction` de `-export script` (`frame_<k>/DoAction.as`). */
export function subtitleCalls(
  scripts: ReadonlyMap<number, string>,
): { frame: number; n: number }[] {
  const calls: { frame: number; n: number }[] = [];
  for (const [frame, code] of [...scripts].sort((a, b) => a[0] - b[0])) {
    for (const m of code.matchAll(/onSubtitle\(\s*\w+\s*,\s*(\d+)\s*\)/gu)) {
      calls.push({ frame, n: Number(m[1]) });
    }
  }
  return calls;
}

/** Vacía el texto inicial de todos los campos de edición del XML de `-swf2xml`. */
export function blankEditTexts(xml: string): string {
  return xml.replace(
    /(<item type="DefineEditTextTag"[^>]*?\sinitialText=")[^"]*(")/gu,
    "$1$2",
  );
}

/**
 * Cuándo vive cada campo de subtítulo de la línea de tiempo principal (`<item>` con cuatro
 * espacios de sangría en `-swf2xml`): desde el fotograma de su `PlaceObject` con nombre `_tf*`
 * hasta el anterior a su `RemoveObject` (o el último). Cada uno se une a la llamada
 * `onSubtitle` de su fotograma.
 */
export function subtitleSpans(
  xml: string,
  calls: readonly { frame: number; n: number }[],
  totalFrames: number,
): SubtitleSpan[] {
  let frame = 1;
  const open = new Map<string, { from: number; center: boolean }>();
  const spans: { from: number; to: number; center: boolean }[] = [];
  for (const line of xml.split("\n")) {
    const m = /^ {4}<item type="(\w+)"([^>]*)>/u.exec(line);
    if (m === null) continue;
    const [, type, attrs = ""] = m;
    const depth = /\sdepth="(\d+)"/u.exec(attrs)?.[1] ?? "";
    if (type === "ShowFrameTag") {
      frame += 1;
    } else if (
      type?.startsWith("PlaceObject") === true &&
      /\sname="_tf\w*"/u.test(attrs) &&
      !/placeFlagMove="true"/u.test(attrs)
    ) {
      open.set(depth, {
        from: frame,
        center: /\sname="_tfCenterTitle"/u.test(attrs),
      });
    } else if (type?.startsWith("RemoveObject") === true) {
      const started = open.get(depth);
      if (started !== undefined) {
        spans.push({ ...started, to: frame - 1 });
        open.delete(depth);
      }
    }
  }
  for (const started of open.values()) {
    spans.push({ ...started, to: totalFrames });
  }
  return spans
    .sort((a, b) => a.from - b.from)
    .map((span) => {
      const call = calls.find((c) => c.frame === span.from);
      if (call === undefined) {
        throw new Error(`subtítulo del fotograma ${span.from} sin onSubtitle`);
      }
      return {
        n: call.n,
        from: span.from,
        to: span.to,
        ...(span.center ? { center: true as const } : {}),
      };
    });
}

/** Lee los `DoAction` de `ffdec -export script` (`scripts/frame_<k>/DoAction.as`). */
function readFrameScripts(dir: string): Map<number, string> {
  const scripts = new Map<number, string>();
  const root = path.join(dir, "scripts");
  if (!fs.existsSync(root)) return scripts;
  for (const name of fs.readdirSync(root)) {
    const m = /^frame_(\d+)$/u.exec(name);
    const file = path.join(root, name, "DoAction.as");
    if (m !== null && fs.existsSync(file)) {
      scripts.set(Number(m[1]), fs.readFileSync(file, "utf8"));
    }
  }
  return scripts;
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
      let frameSrc = src;
      // E13: sin el texto horneado en francés si la película pide sus subtítulos al cliente.
      const scriptsDir = path.join(tmp, "..", `${id}-${entry.sha1}-scripts`);
      fs.rmSync(scriptsDir, { recursive: true, force: true });
      await execFileP(
        "java",
        javaArgs(["-jar", jar, "-export", "script", scriptsDir, src]),
        { maxBuffer: 1 << 26 },
      );
      const calls = subtitleCalls(readFrameScripts(scriptsDir));
      fs.rmSync(scriptsDir, { recursive: true, force: true });
      if (calls.length > 0) {
        const xmlFile = path.join(paths.cache, "cinematics", `${id}.xml`);
        const blank = path.join(paths.cache, "cinematics", `${id}-blank.swf`);
        await execFileP(
          "java",
          javaArgs(["-jar", jar, "-swf2xml", src, xmlFile]),
          { maxBuffer: 1 << 26 },
        );
        const xml = fs.readFileSync(xmlFile, "utf8");
        fs.writeFileSync(xmlFile, blankEditTexts(xml));
        await execFileP(
          "java",
          javaArgs(["-jar", jar, "-xml2swf", xmlFile, blank]),
          { maxBuffer: 1 << 26 },
        );
        fs.rmSync(xmlFile, { force: true });
        entry.subtitles = subtitleSpans(xml, calls, entry.frames);
        frameSrc = blank;
      }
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
          frameSrc,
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
      if (frameSrc !== src) fs.rmSync(frameSrc, { force: true });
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
