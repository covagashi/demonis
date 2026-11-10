/**
 * Filtro de palabras ofensivas del chat (sprint 51, H46; opción `chat.censorship`), el de
 * `ChatManager.applyInputCensorship` (`dofus/managers/ChatManager.as:141-157,210-290`): las palabras
 * de `lang.lang.CSR` (`c` palabra, `d` también dentro de otra) se sustituyen por símbolos.
 *
 * Como el Flash, solo filtra si el lang lo activa (`lang.C.CENSORSHIP_ENABLE_INPUT`): el francés
 * sí, el español no (su `CSR` tapa palabras normales como «con» o «pico»; decisión 51-1). Los
 * símbolos salen de un generador con semilla en la palabra (el Flash usa `Math.random`), para que
 * la línea no cambie en cada repintado.
 */

import type { LangData } from "../lang/types";

/** `ChatManager.CENSORSHIP_CHAR`. */
const CENSOR_CHARS = ["%", "&", "§", "#", "+", "?"] as const;

export interface CensorDictionary {
  /** Palabra en mayúsculas sin puntuación -> se busca también dentro de otras (`d`). */
  readonly words: ReadonlyMap<string, boolean>;
  /** Alguna palabra tiene `d` (`_bUseInWordCensor`). */
  readonly inWord: boolean;
}

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec | null =>
  typeof v === "object" && v !== null ? (v as Rec) : null;

const dictionaries = new WeakMap<LangData, CensorDictionary | null>();

/**
 * Diccionario de `lang.lang.CSR`; `null` si el lang no activa el filtro
 * (`lang.C.CENSORSHIP_ENABLE_INPUT`, `ChatManager.as:212`) o no trae palabras.
 */
export function censorDictionary(lang: LangData): CensorDictionary | null {
  if (dictionaries.has(lang)) return dictionaries.get(lang) ?? null;
  if (rec(rec(lang.lang)?.C)?.CENSORSHIP_ENABLE_INPUT !== true) {
    dictionaries.set(lang, null);
    return null;
  }
  const words = new Map<string, boolean>();
  let inWord = false;
  for (const entry of Object.values(rec(rec(lang.lang)?.CSR) ?? {})) {
    const e = rec(entry);
    if (e === null || typeof e.c !== "string" || e.c === "") continue;
    const parse = e.d === true;
    words.set(e.c.toUpperCase(), parse);
    if (parse) inWord = true;
  }
  const dict = words.size === 0 ? null : { words, inWord };
  dictionaries.set(lang, dict);
  return dict;
}

/** `avoidPonctuation`: solo cifras, `A`-`Z` y espacios (`ChatManager.as:250-264`). */
function avoidPunctuation(word: string): string {
  let out = "";
  for (const ch of word) {
    const c = ch.charCodeAt(0);
    if ((c > 47 && c < 58) || (c > 64 && c < 91) || c === 32) out += ch;
  }
  return out;
}

/** Semilla de 32 bits de la palabra (FNV-1a) para un generador determinista. */
function seedOf(word: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < word.length; i++) {
    h ^= word.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** `getCensoredWord`: cada letra o cifra, un símbolo distinto del anterior (`ChatManager.as:265-290`). */
function censoredWord(word: string): string {
  let state = seedOf(word) || 1;
  const next = (): number => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state % CENSOR_CHARS.length;
  };
  let out = "";
  let last = "";
  for (const ch of word) {
    const c = ch.charCodeAt(0);
    const alnum =
      (c > 47 && c < 58) || (c > 64 && c < 91) || (c > 96 && c < 123);
    if (!alnum) {
      out += ch;
      last = ch;
      continue;
    }
    let pick = CENSOR_CHARS[next()] as string;
    while (pick === last) pick = CENSOR_CHARS[next()] as string;
    out += pick;
    last = pick;
  }
  return out;
}

/** `applyInputCensorship` con `dict`: el texto con las palabras del diccionario tapadas. */
export function censorText(text: string, dict: CensorDictionary): string {
  const words = text.split(" ");
  const upper = avoidPunctuation(text.toUpperCase()).split(" ");
  return words
    .map((word, i) => {
      const key = upper[i] ?? "";
      if (key === "") return word;
      if (dict.words.has(key)) return censoredWord(key);
      if (dict.inWord) {
        for (const [w, parse] of dict.words) {
          if (parse && key.includes(w)) return censoredWord(key);
        }
      }
      return word;
    })
    .join(" ");
}
