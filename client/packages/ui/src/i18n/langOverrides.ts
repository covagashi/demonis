import es from "./lang-overrides/es.json";

const overrides: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  es,
};

/**
 * Textos de la familia `lang` que sustituyen a los del juego (`lang-overrides/<idioma>.json`):
 * el lang `es` de Ankama trae muchos textos en francés. Idioma sin fichero: vacío.
 */
export function getLangOverrides(
  locale: string,
): Readonly<Record<string, string>> {
  return overrides[locale] ?? {};
}
