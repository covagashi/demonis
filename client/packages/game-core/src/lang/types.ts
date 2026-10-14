/**
 * Datos de idioma que recibe `createSession` (C4). Provisional: lo define el sprint 06
 * (`tools/pipeline` publica `assets-out/lang`); aquí solo hace falta el tipo para que la sesión
 * lo guarde.
 */
export interface LangData {
  readonly [family: string]: unknown;
}

/** Idioma vacío para tests y para el bot, que no necesita textos. */
export const EMPTY_LANG: LangData = Object.freeze({});
