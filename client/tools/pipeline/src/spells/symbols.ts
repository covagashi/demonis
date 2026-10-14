/** Símbolos de un efecto de hechizo que el cliente pide por `displayType` (sprint 09). */

import { ROOT_ANIM } from "../sprites/types";
import type { SwfFile } from "../swf/types";
import { ROOT_SYMBOL, SPELL_EXPORTS, type SpellWarning } from "./types";

export interface SpellSymbolDef {
  /** clave en `meta.symbols` */
  name: string;
  /** nombre para `buildAnim`: `_root` o el export */
  anim: string;
  /** id del sprite exportado (0 para la raíz) */
  charId: number;
}

/**
 * La raíz del SWF y cada export de `SPELL_EXPORTS` que sea un sprite, en orden de `ExportAssets`.
 * El resto de exports (partes de un procedural, animaciones de personaje...) no los pide el
 * cliente: aviso `ignoredExport`.
 */
export function listSpellSymbols(
  swf: SwfFile,
  rel: string,
  warnings: SpellWarning[],
): SpellSymbolDef[] {
  const out: SpellSymbolDef[] = [
    { name: ROOT_SYMBOL, anim: ROOT_ANIM, charId: 0 },
  ];
  const ignored: string[] = [];
  for (const [name, charId] of swf.exports) {
    if (SPELL_EXPORTS.includes(name)) {
      if (swf.characters.get(charId)?.kind === "sprite") {
        out.push({ name, anim: name, charId });
        continue;
      }
    }
    ignored.push(name);
  }
  if (ignored.length > 0) {
    warnings.push({
      code: "ignoredExport",
      file: rel,
      detail: `${ignored.length}: ${ignored.slice(0, 40).join(", ")}${ignored.length > 40 ? ", ..." : ""}`,
    });
  }
  return out;
}
