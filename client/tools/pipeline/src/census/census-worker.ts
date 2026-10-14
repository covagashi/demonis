import fs from "node:fs";

import { allActions, callKey, calls } from "../avm1/calls";
import { iterOps, type Pushed } from "../avm1/iter";
import { parseSwf } from "../swf/parse";
import type { ImportEntry, SwfFile } from "../swf/types";
import { sha1 } from "../util/hash";
import { gfxSymbols } from "./classify-gfx";
import { classifySpell } from "./classify-spell";
import { exportStyleOf, hasMountLayers } from "./classify-sprite";
import type { Category, CensusFile } from "./types";

const SPECIAL_STR = new Set([
  "onEnterFrame",
  "attachMovie",
  "duplicateMovieClip",
  "createEmptyMovieClip",
  "setInterval",
]);

export interface CensusItem {
  abs: string;
  rel: string;
  sha1: string;
  bytes: number;
  category: Category;
  sub: string;
  /** parsear guardando bloques de acciones (categorías que los necesitan) */
  wantActions: boolean;
  /** familia de símbolos numéricos a clasificar, si aplica */
  symbolsFamily: "g" | "o" | null;
  needCalls: boolean;
  needSprite: boolean;
  needSpell: boolean;
}

function groupImports(im: ImportEntry[]): { url: string; names: string[] }[] {
  const out: { url: string; names: string[] }[] = [];
  const idx = new Map<string, number>();
  for (const e of im) {
    const i = idx.get(e.url);
    if (i === undefined) {
      idx.set(e.url, out.length);
      out.push({ url: e.url, names: [e.name] });
    } else {
      const entry = out[i];
      if (entry) entry.names.push(e.name);
    }
  }
  return out;
}

export interface CensusWorkerResult {
  file: CensusFile;
  /** sha1 de los bytes del tag por símbolo numérico (familia o) */
  dupHashes?: Record<string, string>;
}

/** Procesa un SWF del censo: cabecera, exports, llamadas y clasificación. */
export function run(item: CensusItem): CensusWorkerResult {
  const file: CensusFile = {
    path: item.rel,
    sha1: item.sha1,
    bytes: item.bytes,
    category: item.category,
    sub: item.sub,
    swf: null,
    flags: [],
    exports: 0,
    imports: [],
  };
  let sw: SwfFile;
  try {
    sw = parseSwf(fs.readFileSync(item.abs), {
      wantActions: item.wantActions,
    });
  } catch (e) {
    file.error = e instanceof Error ? e.message : String(e);
    return { file };
  }
  file.swf = {
    signature: sw.signature,
    version: sw.version,
    fps: sw.fps,
    frames: sw.frameCount,
    stagePx: sw.stagePx,
  };
  file.exports = sw.exports.size;
  file.imports = groupImports(sw.imports);

  if (!item.wantActions) return { file };

  const callMap: Record<string, number> = {};
  const strs = new Set<string>();
  const opnames = new Set<string>();
  for (const { body } of allActions(sw)) {
    try {
      for (const rec of calls(body)) {
        const k = callKey(rec);
        if (k) callMap[k] = (callMap[k] ?? 0) + 1;
      }
    } catch {
      // como spritecalls.py: el bloque se salta
    }
    try {
      for (const { name: op, args } of iterOps(body)) {
        opnames.add(op);
        if (op === "Push") {
          for (const a of args as Pushed[]) {
            if (a.t === "str") strs.add(a.v);
          }
        }
      }
    } catch {
      opnames.add("ERR");
    }
  }

  if (item.needCalls) file.calls = callMap;

  if (item.needSprite) {
    const usesColor = (callMap["GAC.applyColor"] ?? 0) > 0;
    const usesAccessory = (callMap["GAC.applyAccessory"] ?? 0) > 0;
    const ml = hasMountLayers(sw);
    const special =
      [...strs].some((s) => SPECIAL_STR.has(s)) ||
      opnames.has("RandomNumber") ||
      "Math.random" in callMap;
    file.sprite = {
      exportStyle: exportStyleOf(sw),
      usesColor,
      usesAccessory,
      hasMountLayers: ml,
      special,
      mode:
        usesColor || usesAccessory || ml || item.category === "rider"
          ? "parts"
          : "baked",
    };
    if (special) file.flags.push("special");
  }

  if (item.needSpell) {
    const sp = classifySpell(sw);
    file.spell = sp;
    if (sp.cls === "noAs") file.flags.push("noAs");
  }

  let dupHashes: Record<string, string> | undefined;
  if (item.symbolsFamily) {
    file.symbols = gfxSymbols(sw);
    if (Object.values(file.symbols).some((s) => s.cls === "procedural")) {
      file.flags.push("procedural");
    }
  }
  if (item.symbolsFamily === "o") {
    dupHashes = {};
    for (const [nm, cid] of sw.exports) {
      if (!/^\d+$/.test(nm)) continue;
      const ch = sw.characters.get(cid);
      if (!ch) continue;
      dupHashes[nm] = sha1(
        sw.body.subarray(ch.tagOffset, ch.tagOffset + ch.tagLength),
      );
    }
  }

  if (dupHashes) return { file, dupHashes };
  return { file };
}
