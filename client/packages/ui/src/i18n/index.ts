import { useSyncExternalStore } from "react";
import es from "./es.json";
import fr from "./fr.json";

export type I18nKey = keyof typeof es;
export type I18nParams = Readonly<Record<string, string | number>>;

/** Idiomas de la interfaz: `es` es la referencia y `fr` la traducción. */
export type Language = "es" | "fr";
export const LANGUAGES: readonly Language[] = ["es", "fr"];

type Dictionary = Readonly<Record<string, string>>;

const dictionaries: Readonly<Record<Language, Dictionary>> = { es, fr };

let current: Language = "es";
const listeners = new Set<() => void>();
const warned = new Set<string>();
const pluralRules = new Map<Language, Intl.PluralRules>();

/** Idioma activo de la interfaz. */
export function getLanguage(): Language {
  return current;
}

/** Cambia el idioma y avisa a los suscriptores (`useLanguage` vuelve a pintar). */
export function setLanguage(lang: Language): void {
  if (lang === current) return;
  current = lang;
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Idioma activo como estado de React. Los componentes llaman a `t()` al renderizar, así que
 * basta con que la raíz de la app use este hook para que todo se repinte al cambiar de idioma.
 */
export function useLanguage(): Language {
  return useSyncExternalStore(subscribe, getLanguage, getLanguage);
}

function isDev(): boolean {
  const meta = import.meta as { env?: { DEV?: boolean } };
  return meta.env?.DEV === true;
}

function warnOnce(key: string): void {
  if (!isDev() || warned.has(key)) return;
  warned.add(key);
  console.warn(`i18n: falta la clave «${key}»`);
}

/** Categoría plural (`one` u `other`) de `count` en el idioma. */
function pluralCategory(lang: Language, count: number): "one" | "other" {
  let rules = pluralRules.get(lang);
  if (rules === undefined) {
    rules = new Intl.PluralRules(lang);
    pluralRules.set(lang, rules);
  }
  return rules.select(count) === "one" ? "one" : "other";
}

function lookup(
  dictionary: Dictionary,
  key: string,
  category: "one" | "other" | null,
): string | undefined {
  if (category !== null) {
    const plural = dictionary[`${key}_${category}`];
    if (plural !== undefined) return plural;
    const other = dictionary[`${key}_other`];
    if (other !== undefined) return other;
  }
  return dictionary[key];
}

/**
 * Texto de la interfaz por clave (C8). Sustituye `{nombre}` por `params.nombre`. Con
 * `params.count` numérico elige la variante `<clave>_one` o `<clave>_other` según
 * `Intl.PluralRules` del idioma. Respaldo: idioma activo, luego `es`, luego la propia clave
 * (con aviso en desarrollo, una vez por clave).
 */
export function t(key: I18nKey | (string & {}), params?: I18nParams): string {
  const count = params?.count;
  const category =
    typeof count === "number" ? pluralCategory(current, count) : null;
  let text = lookup(dictionaries[current], key, category);
  if (text === undefined && current !== "es") {
    text = lookup(dictionaries.es, key, category);
  }
  if (text === undefined) {
    warnOnce(key);
    text = key;
  }
  if (params === undefined) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = params[name];
    return value === undefined ? whole : String(value);
  });
}
