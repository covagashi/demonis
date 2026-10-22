/**
 * Única conversión entre el JSON de efectos que publica el sprint 09 (`spells/<gfx>/meta.json` y
 * `program.json`) y la vista de runtime de `spellFxTypes.ts` (sprint 18, T3). Si el pipeline
 * cambia de formato, solo cambia este fichero. Firma congelada por T1.
 */

import type { SpellFxMeta } from "../spellFxTypes";

/**
 * `meta` (JSON de `meta.json`) y `program` (JSON de `program.json`, o `null` si no hay) a
 * `SpellFxMeta`. Lanza `Error` si el `schema` no es el esperado o falta un campo obligatorio (la
 * biblioteca lo convierte en aviso y `null`).
 */
export function adaptSpellFxMeta(
  _meta: unknown,
  _program: unknown,
): SpellFxMeta {
  throw new Error("sprint 18 T3: sin implementar");
}
