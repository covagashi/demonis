/**
 * Biblioteca de efectos de hechizo (sprint 18, T3; ampliación de C6). Firma congelada por T1.
 *
 * Stub de T1: `load` resuelve siempre `null` (la vista pinta el efecto genérico) y `texture`
 * devuelve `undefined`, para que la app y el render de T4 funcionen antes de T3.
 */

import type { SpellFxLibrary } from "./spellFxTypes";

export function createSpellFxLibrary(_baseUrl: string): SpellFxLibrary {
  return {
    load: () => Promise.resolve(null),
    texture: () => undefined,
  };
}
