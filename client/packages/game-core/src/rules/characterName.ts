/**
 * Validación del nombre de personaje, idéntica a la del servidor (sprint 15 T5).
 * `02-game/src/game/GameClient.java:1893-1932` (`addCharacter`): el nombre se pasa a minúsculas y
 * el servidor responde `AAEa` (el mismo código que «nombre en uso») si no cumple.
 */

export type CharacterNameFailure =
  | "length"
  | "forbiddenWord"
  | "charset"
  | "hyphens"
  | "tripleLetter";

export type CharacterNameResult =
  | { ok: true }
  | { ok: false; reason: CharacterNameFailure };

// GameClient.java:1901-1903
const FORBIDDEN_WORDS = [
  "modo",
  "admin",
  "putain",
  "administrateur",
  "puta",
] as const;

const MIN_LENGTH = 3;
const MAX_LENGTH = 20;

/**
 * Devuelve el primer motivo que falla, en este orden: `length`, `forbiddenWord`, `charset`,
 * `hyphens`, `tripleLetter`. Solo `a-z` y `-`; como mucho un `-`; sin tres letras iguales
 * seguidas contando solo letras (el guion no corta la racha: `aa-a` es inválido,
 * `GameClient.java:1910-1930`).
 */
export function validateCharacterName(name: string): CharacterNameResult {
  if (typeof name !== "string") return { ok: false, reason: "length" };
  const lower = name.toLowerCase();
  if (lower.length < MIN_LENGTH || lower.length > MAX_LENGTH) {
    return { ok: false, reason: "length" };
  }
  if (FORBIDDEN_WORDS.some((word) => lower.includes(word))) {
    return { ok: false, reason: "forbiddenWord" };
  }
  if (!/^[a-z-]+$/.test(lower)) return { ok: false, reason: "charset" };
  if (lower.split("-").length > 2) return { ok: false, reason: "hyphens" };
  if (/([a-z])(?:-*)\1(?:-*)\1/.test(lower)) {
    return { ok: false, reason: "tripleLetter" };
  }
  return { ok: true };
}
