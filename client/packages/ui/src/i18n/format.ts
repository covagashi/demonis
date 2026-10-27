import { getLanguage, type Language } from "./index";

/** Localización de los números: espacio fino (U+202F) como separador de miles en todos los idiomas. */
export const NUMBER_LOCALE = "fr-FR";

const integer = new Intl.NumberFormat(NUMBER_LOCALE, {
  maximumFractionDigits: 0,
});

/** Formatea un entero con espacio fino como separador de miles: `1176` → `1 176`. */
export function formatNumber(value: number): string {
  return integer.format(value);
}

/** Fecha según el idioma activo (`Intl.DateTimeFormat(lang)`). */
export function formatDate(
  value: Date | number,
  options?: Intl.DateTimeFormatOptions,
  lang: Language = getLanguage(),
): string {
  return new Intl.DateTimeFormat(lang, options).format(value);
}
