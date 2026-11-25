/**
 * Textos de los logros en español (sprint 63, T8). El servidor manda nombres, descripciones,
 * categorías y objetivos tal como vienen en su catálogo, en francés
 * (`feature/achievements/AchievementRuntime.java:177-242`). La etapa `demonis-achievements-texts`
 * del pipeline escribe su traducción en `demonis/achievements/texts.es.json`; este módulo la aplica al
 * estado de logros antes de pintarlo.
 *
 * El localizador conserva la identidad de cada trozo (`list`, `detail`, `rewards`, `pinned`): un trozo
 * que no cambia devuelve el mismo objeto traducido, y la ventana sigue sabiendo cuándo llega una
 * respuesta nueva (`useRequest` compara identidades).
 */

import type { ChatLine } from "../chat/types";
import type {
  AchievementDetail,
  AchievementList,
  AchievementPinned,
  AchievementRewards,
  AchievementsState,
} from "./achievements";

/** Salida de la etapa `demonis-achievements-texts`. */
export interface AchievementTexts {
  /** Categoría francesa -> española. */
  categories: Readonly<Record<string, string>>;
  /** Nombre, descripción o etiqueta francesa -> española. */
  texts: Readonly<Record<string, string>>;
  /** Términos de búsqueda francés -> español (`translateAchievementQuery`). */
  terms: Readonly<Record<string, string>>;
}

/** Valida el JSON descargado; `null` si no tiene la forma esperada. */
export function parseAchievementTexts(raw: unknown): AchievementTexts | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { categories, texts } = raw as Record<string, unknown>;
  const isDict = (v: unknown): v is Record<string, string> =>
    typeof v === "object" &&
    v !== null &&
    !Array.isArray(v) &&
    Object.values(v).every((x) => typeof x === "string");
  const { terms } = raw as Record<string, unknown>;
  if (!isDict(categories) || !isDict(texts)) return null;
  return { categories, texts, terms: isDict(terms) ? terms : {} };
}

/** Prefijos de las condiciones del detalle (`AchievementPresentation.kt`, `conditions`). */
const CONDITION_RE = /^(Validado|Por cumplir) : (.*)$/su;

export type AchievementLocalizer = (
  achievements: AchievementsState,
) => AchievementsState;

export function createAchievementLocalizer(
  texts: AchievementTexts,
): AchievementLocalizer {
  const t = (s: string): string => texts.texts[s.trim()] ?? s;
  const category = (s: string): string => texts.categories[s.trim()] ?? s;
  const condition = (s: string): string => {
    const m = CONDITION_RE.exec(s);
    return m === null ? s : `${m[1]}: ${t(m[2] ?? "")}`;
  };

  const lists = new WeakMap<AchievementList, AchievementList>();
  const details = new WeakMap<AchievementDetail, AchievementDetail>();
  const rewards = new WeakMap<AchievementRewards, AchievementRewards>();
  const pinned = new WeakMap<AchievementPinned, AchievementPinned>();
  const states = new WeakMap<AchievementsState, AchievementsState>();

  function memo<K extends object>(
    cache: WeakMap<K, K>,
    value: K | null,
    build: (v: K) => K,
  ): K | null {
    if (value === null) return null;
    let out = cache.get(value);
    if (out === undefined) {
      out = build(value);
      cache.set(value, out);
    }
    return out;
  }

  return (a) => {
    const cached = states.get(a);
    if (cached !== undefined) return cached;
    const out: AchievementsState = {
      ...a,
      list: memo(lists, a.list, (l) => ({
        ...l,
        categories: l.categories.map((c) => ({ ...c, name: category(c.name) })),
        entries: l.entries.map((e) => ({
          ...e,
          name: t(e.name),
          description: t(e.description),
        })),
      })),
      detail: memo(details, a.detail, (d) => ({
        ...d,
        name: t(d.name),
        description: t(d.description),
        objectives: d.objectives.map((o) => ({ ...o, label: t(o.label) })),
        conditions: d.conditions.map(condition),
      })),
      rewards: memo(rewards, a.rewards, (r) => ({
        ...r,
        entries: r.entries.map((e) => ({ ...e, name: t(e.name) })),
      })),
      pinned: memo(pinned, a.pinned, (p) => ({
        ...p,
        entries: p.entries.map((e) => ({
          ...e,
          name: t(e.name),
          lines: e.lines.map((o) => ({ ...o, label: t(o.label) })),
        })),
      })),
    };
    states.set(a, out);
    return out;
  };
}

/** Plegado del servidor (`AchievementPresentation.fold`): sin tildes y en minúsculas. */
function foldAchievementText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase();
}

/** Subcadena común más larga de `items` (ya plegados). */
function commonSubstring(items: readonly string[]): string {
  const [first, ...rest] = [...items].sort((a, b) => a.length - b.length);
  if (first === undefined) return "";
  for (let len = first.length; len > 0; len--) {
    for (let i = 0; i + len <= first.length; i++) {
      const cut = first.slice(i, i + len);
      if (rest.every((s) => s.includes(cut))) return cut;
    }
  }
  return "";
}

/** Una subcadena común más corta que esto no sirve de consulta (« de », «la »...). */
const MIN_COMMON = 4;
/** Coincidencias que se tienen en cuenta (las más cortas). */
const MAX_MATCHES = 40;

/**
 * Consulta en francés para `.succes <p> <c> <f> <query>` (sprint 63, T8). El servidor busca con
 * `fold(texto francés).contains(fold(query))` (`AchievementPresentation.kt`, `matches`), así que una
 * consulta en español no encuentra nada. Con los términos del pipeline (español -> francés):
 *
 * - un término igual a la consulta da su francés («leñador» -> «bûcheron»);
 * - si la consulta está dentro de varios términos, la subcadena común más larga de sus franceses
 *   («jala» -> «Jalató Real», «Jalacools»... -> «bouf»), si tiene al menos 4 letras; si no, el
 *   francés del término más corto;
 * - sin términos, la consulta tal cual (nombres propios iguales en los dos idiomas).
 */
export function translateAchievementQuery(
  query: string,
  texts: AchievementTexts,
): string {
  const q = foldAchievementText(query.trim());
  if (q === "") return query;
  const exact: string[] = [];
  const matches: { es: string; fr: string }[] = [];
  for (const [fr, es] of Object.entries(texts.terms)) {
    const e = foldAchievementText(es);
    const f = foldAchievementText(fr);
    if (e === q) exact.push(f);
    else if (e.includes(q)) matches.push({ es: e, fr: f });
  }
  if (exact.length > 0) {
    exact.sort((a, b) => a.length - b.length);
    return exact[0] ?? query;
  }
  if (matches.length === 0) return query;
  matches.sort((a, b) => a.es.length - b.es.length);
  const best = matches.slice(0, MAX_MATCHES);
  const common = commonSubstring(best.map((m) => m.fr)).trim();
  return common.length >= MIN_COMMON ? common : (best[0]?.fr ?? query);
}

/**
 * Aviso del servidor al desbloquear un logro (`AchievementRuntime.kt`, `deliver`):
 * `<b>Logro desbloqueado :</b> <nombre> — <n> puntos. Abre .succes para la recompensa.`. El nombre
 * viene del catálogo, en francés.
 */
const UNLOCK_RE =
  /^Logro desbloqueado :\s*(.+?) — (\d+) puntos\. Abre \.succes para la recompensa\.$/su;

export type AchievementChatLocalizer = (line: ChatLine) => ChatLine;

/**
 * Traduce el aviso de logro desbloqueado del chat: el nombre con los textos del pipeline (el aviso
 * solo trae el nombre, que es la clave de `texts`) y el texto fijo en español. Las demás líneas no
 * cambian. Conserva la identidad de cada línea traducida.
 */
export function createAchievementChatLocalizer(
  texts: AchievementTexts,
): AchievementChatLocalizer {
  const cache = new WeakMap<ChatLine, ChatLine>();
  return (line) => {
    if (line.kind !== "server") return line;
    const hit = cache.get(line);
    if (hit !== undefined) return hit;
    const plain = line.parts
      .map((p) => (p.t === "text" ? p.v : ""))
      .join("")
      .trim();
    const m = UNLOCK_RE.exec(plain);
    if (m === null) {
      cache.set(line, line);
      return line;
    }
    const fr = (m[1] ?? "").trim();
    const name = texts.texts[fr] ?? fr;
    const points = Number(m[2]);
    const first = line.parts[0];
    const color = first?.t === "text" ? first.color : undefined;
    const colorProp = color === undefined ? {} : { color };
    const out: ChatLine = {
      ...line,
      parts: [
        { t: "text", v: "Logro desbloqueado: ", bold: true, ...colorProp },
        {
          t: "text",
          v: `${name} (${points} ${points === 1 ? "punto" : "puntos"}). Abre la ventana de logros para recoger la recompensa.`,
          ...colorProp,
        },
      ],
    };
    cache.set(line, out);
    return out;
  };
}
