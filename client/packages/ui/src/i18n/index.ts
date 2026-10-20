import es from "./es.json";

export type I18nKey = keyof typeof es;
export type I18nParams = Readonly<Record<string, string | number>>;

const dictionary: Readonly<Record<string, string>> = es;

/**
 * Texto de la interfaz por clave (C8). Sustituye `{nombre}` por `params.nombre`; una clave
 * desconocida devuelve la propia clave para que se vea en pantalla. El sprint 30 añade idiomas.
 */
export function t(key: I18nKey | (string & {}), params?: I18nParams): string {
  const text = dictionary[key] ?? key;
  if (params === undefined) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = params[name];
    return value === undefined ? whole : String(value);
  });
}
