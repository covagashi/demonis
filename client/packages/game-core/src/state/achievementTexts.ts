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
  if (!isDict(categories) || !isDict(texts)) return null;
  return { categories, texts };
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
