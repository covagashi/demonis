import fs from "node:fs";
import path from "node:path";

import type { PipelinePaths } from "../config";
import { parseSwf } from "../swf/parse";
import type { SwfFile } from "../swf/types";
import { ensureDir } from "../util/fs";
import { sha1 } from "../util/hash";
import { stableStringify } from "../util/json";
import { dirBytes, mb, reportStage } from "./warnings";

/** Formato 2 de `DefineSound` = MP3. */
const SOUND_FORMAT_MP3 = 2;

/**
 * Cuerpo MP3 de un `DefineSound`: `SeekSamples` (int16 con las muestras de retardo del
 * decodificador) seguido de los frames MP3. Quitar esos 2 bytes deja un `.mp3` válido sin
 * recodificar.
 */
export function mp3FromSoundData(data: Uint8Array): Buffer {
  if (data.length <= 2) throw new Error("DefineSound MP3 sin datos");
  return Buffer.from(data.subarray(2));
}

/** ¿Empieza por sincronía de frame MPEG (`FF Ex`) o por una etiqueta ID3? */
export function startsWithMp3Sync(b: Uint8Array): boolean {
  if (b.length >= 3 && b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33)
    return true;
  return b.length >= 2 && b[0] === 0xff && ((b[1] as number) & 0xe0) === 0xe0;
}

export interface ExtractedSound {
  /** nombre de export tal cual */
  name: string;
  /** nombre del fichero (con `.mp3`) */
  file: string;
  bytes: number;
}

/** Extrae los `DefineSound` de un SWF de audio a `outDir`. Devuelve los ficheros y los errores. */
export function extractSounds(
  sw: SwfFile,
  outDir: string,
): { sounds: ExtractedSound[]; errors: string[] } {
  ensureDir(outDir);
  const errors: string[] = [];
  const sounds: ExtractedSound[] = [];
  const names = new Map<number, string>();
  for (const [name, id] of sw.exports) {
    if (sw.sounds.has(id)) names.set(id, name);
  }
  const used = new Set<string>();
  for (const id of [...sw.sounds.keys()].sort((a, b) => a - b)) {
    const s = sw.sounds.get(id);
    const name = names.get(id);
    if (!s) continue;
    if (name === undefined) {
      errors.push(`DefineSound ${id}: sin nombre de export`);
      continue;
    }
    if (s.format !== SOUND_FORMAT_MP3) {
      errors.push(
        `${name}: formato de sonido ${s.format} (solo se admite MP3)`,
      );
      continue;
    }
    const file = name.toLowerCase().endsWith(".mp3") ? name : `${name}.mp3`;
    if (used.has(file)) {
      errors.push(`${name}: el fichero ${file} ya existe`);
      continue;
    }
    used.add(file);
    const mp3 = mp3FromSoundData(
      sw.body.subarray(s.dataOffset, s.dataOffset + s.dataLength),
    );
    if (!startsWithMp3Sync(mp3)) {
      errors.push(`${name}: el MP3 no empieza por sincronía de frame`);
      continue;
    }
    fs.writeFileSync(path.join(outDir, file), mp3);
    sounds.push({ name, file, bytes: mp3.length });
  }
  return { sounds, errors };
}

export interface AudioLang {
  AUE: Record<string, { f: string; v: number; l: boolean }>;
  AUEC: Record<string, number>;
  AUM: Record<string, { f: string; l: boolean }>;
  AUA: Record<
    string,
    { n: number[]; bg: number[]; mind: number; maxd: number }
  >;
}

export interface AudioIndex {
  effects: Record<string, { file: string; volume: number; loop: boolean }>;
  effectNames: Record<string, number>;
  musics: Record<string, { file: string; loop: boolean }>;
  ambiances: Record<
    string,
    {
      noises: number[];
      background: number[];
      minDelay: number;
      maxDelay: number;
    }
  >;
  missing: string[];
}

const byNumber = (a: string, b: string): number => Number(a) - Number(b);

/** Índice de audio a partir de la familia `audio` de `lang/es` (sprint 06). */
export function buildAudioIndex(
  lang: AudioLang,
  effectFiles: Map<string, string>,
  musicFiles: Map<string, string>,
): AudioIndex {
  const index: AudioIndex = {
    effects: {},
    effectNames: { ...lang.AUEC },
    musics: {},
    ambiances: {},
    missing: [],
  };
  for (const id of Object.keys(lang.AUE).sort(byNumber)) {
    const e = lang.AUE[id] as { f: string; v: number; l: boolean };
    const file = effectFiles.get(e.f);
    if (file === undefined) {
      index.missing.push(e.f);
      continue;
    }
    index.effects[id] = { file: `audio/fx/${file}`, volume: e.v, loop: e.l };
  }
  for (const id of Object.keys(lang.AUM).sort(byNumber)) {
    const m = lang.AUM[id] as { f: string; l: boolean };
    const file = musicFiles.get(m.f);
    if (file === undefined) {
      index.missing.push(m.f);
      continue;
    }
    index.musics[id] = { file: `audio/music/${file}`, loop: m.l };
  }
  index.missing.sort();
  for (const id of Object.keys(lang.AUA).sort(byNumber)) {
    const a = lang.AUA[id] as AudioLang["AUA"][string];
    index.ambiances[id] = {
      noises: a.n,
      background: a.bg,
      minDelay: a.mind,
      maxDelay: a.maxd,
    };
  }
  return index;
}

export interface AudioStageResult {
  code: number;
  effects: number;
  musics: number;
  errors: string[];
  missing: string[];
}

/** Etapa `shapes-audio`: MP3 sin recodificar y `audio/index.json`. */
export async function stageShapesAudio(
  paths: PipelinePaths,
): Promise<AudioStageResult> {
  const errors: string[] = [];
  const t0 = Date.now();
  const fxDir = path.join(paths.out, "audio", "fx");
  const musicDir = path.join(paths.out, "audio", "music");
  for (const d of [fxDir, musicDir]) {
    fs.rmSync(d, { recursive: true, force: true });
  }
  const sources: Record<string, string> = {};
  const run = (rel: string, dir: string): ExtractedSound[] => {
    const abs = path.join(paths.rc, ...rel.split("/"));
    const raw = fs.readFileSync(abs);
    sources[rel] = sha1(raw);
    const sw = parseSwf(raw, { wantActions: false });
    const r = extractSounds(sw, dir);
    errors.push(...r.errors.map((e) => `${rel}: ${e}`));
    return r.sounds;
  };
  const fx = run("audio/effects.swf", fxDir);
  const music = run("audio/musics.swf", musicDir);

  const langPath = path.join(paths.out, "lang", "es", "audio.json");
  if (!fs.existsSync(langPath)) {
    throw new Error(
      `falta ${langPath}: ejecuta antes \`pnpm pipeline data-lang\``,
    );
  }
  const lang = JSON.parse(fs.readFileSync(langPath, "utf8")) as AudioLang;
  const index = buildAudioIndex(
    lang,
    new Map(fx.map((s) => [s.name, s.file])),
    new Map(music.map((s) => [s.name, s.file])),
  );
  ensureDir(path.join(paths.out, "audio"));
  fs.writeFileSync(
    path.join(paths.out, "audio", "index.json"),
    stableStringify(index),
  );
  const cacheDir = path.join(paths.cache, "shapes-audio");
  ensureDir(cacheDir);
  fs.writeFileSync(
    path.join(cacheDir, "sources.json"),
    stableStringify(sources),
  );
  reportStage(
    paths,
    "shapes-audio",
    `shapes-audio: ${fx.length} efectos y ${music.length} músicas, ${index.missing.length} sin fichero, ${errors.length} errores, ${((Date.now() - t0) / 1000).toFixed(0)} s`,
    [
      `ficheros: ${fx.length + music.length} MP3, ${mb(dirBytes(path.join(paths.out, "audio")))}`,
    ],
  );
  for (const e of errors.slice(0, 10)) console.error(`  ${e}`);
  return {
    code: errors.length > 0 ? 1 : 0,
    effects: fx.length,
    musics: music.length,
    errors,
    missing: index.missing,
  };
}
