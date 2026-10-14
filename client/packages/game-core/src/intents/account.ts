/**
 * Intenciones de personaje (sprint 04): `selectCharacter` y `createCharacter`. El sprint 15
 * añade aquí `deleteCharacter` y `requestRandomName`, y la regla completa del nombre.
 */

import { out } from "@dc/protocol";

import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  CreateCharacterIntent,
  IntentOutcome,
  SelectCharacterIntent,
} from "./types";

/** Personajes por cuenta y servidor (`SocketManager.java:165-189`, `AAEf`). */
const MAX_CHARACTERS = 5;

export function selectCharacterIntent(
  state: SessionState,
  intent: SelectCharacterIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "charPick" || state.account === null) {
    return refuse(state, "phase");
  }
  const character = state.account.characters?.find(
    (c) => c.id === intent.characterId,
  );
  if (character === undefined) return refuse(state, "notFound");
  if (character.dead) return refuse(state, "dead");
  return {
    result: { ok: true },
    state: {
      ...state,
      phase: "entering",
      account: { ...state.account, lastSelectError: false },
    },
    effects: [{ type: "send", line: out.game.selectCharacter(character.id) }],
  };
}

/** De 3 a 20 letras `a-zA-Z` y como mucho un guion (la regla completa la añade el sprint 15). */
function isValidName(name: unknown): name is string {
  if (typeof name !== "string" || !/^[a-zA-Z-]{3,20}$/.test(name)) return false;
  return name.split("-").length <= 2;
}

/** Clases de Dofus Retro: 1..12 y las de Frigost 21..27 (docs/research/04-reglas-cliente.md). */
function isValidClass(classId: unknown): boolean {
  return (
    typeof classId === "number" &&
    Number.isInteger(classId) &&
    ((classId >= 1 && classId <= 12) || (classId >= 21 && classId <= 27))
  );
}

function isValidColor(color: unknown): boolean {
  return (
    typeof color === "number" &&
    Number.isInteger(color) &&
    (color === -1 || (color >= 0 && color <= 0xffffff))
  );
}

export function createCharacterIntent(
  state: SessionState,
  intent: CreateCharacterIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "charPick" || state.account === null) {
    return refuse(state, "phase");
  }
  const { colors } = intent;
  if (
    !isValidName(intent.name) ||
    !isValidClass(intent.classId) ||
    (intent.sex !== 0 && intent.sex !== 1) ||
    !Array.isArray(colors) ||
    colors.length !== 3 ||
    !colors.every(isValidColor)
  ) {
    return refuse(state, "invalid");
  }
  if ((state.account.characters?.length ?? 0) >= MAX_CHARACTERS) {
    return refuse(state, "limit");
  }
  return {
    result: { ok: true },
    state: {
      ...state,
      account: { ...state.account, lastCreateError: null },
    },
    effects: [
      {
        type: "send",
        line: out.game.createCharacter({
          name: intent.name,
          classId: intent.classId,
          sex: intent.sex,
          colors: [colors[0], colors[1], colors[2]],
        }),
      },
    ],
  };
}
