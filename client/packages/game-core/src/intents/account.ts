/**
 * Intenciones de personaje: `selectCharacter` y `createCharacter` (sprint 04) y, desde el
 * sprint 15 T5, `deleteCharacter`, `requestRandomName` y la regla completa del nombre.
 */

import { out } from "@dc/protocol";

import { validateCharacterName } from "../rules/characterName";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  AttributeGiftIntent,
  CreateCharacterIntent,
  DeleteCharacterIntent,
  IntentOutcome,
  RequestRandomNameIntent,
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
    typeof intent.name !== "string" ||
    !validateCharacterName(intent.name).ok ||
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

/**
 * `AD<id>|<respuesta>` (`GameClient.java:1991-2005`). El servidor exige la respuesta secreta solo
 * si el personaje tiene nivel 20 o más; el cliente la manda siempre y el emisor limpia `|`, `\r`,
 * `\n`, `\0` y codifica los espacios como `%20`. El éxito llega como `ALK` y el fallo como `ADE`.
 */
export function deleteCharacterIntent(
  state: SessionState,
  intent: DeleteCharacterIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "charPick" || state.account === null) {
    return refuse(state, "phase");
  }
  if (typeof intent.secretAnswer !== "string") return refuse(state, "invalid");
  const known = state.account.characters?.some(
    (c) => c.id === intent.characterId,
  );
  if (known !== true) return refuse(state, "notFound");
  return {
    result: { ok: true },
    state: {
      ...state,
      account: { ...state.account, lastDeleteError: false },
    },
    effects: [
      {
        type: "send",
        line: out.game.deleteCharacter(intent.characterId, intent.secretAnswer),
      },
    ],
  };
}

/** `AP` (`GameClient.java:1875-1881`); la respuesta `APK<nombre>` rellena `randomName`. */
export function requestRandomNameIntent(
  state: SessionState,
  _intent: RequestRandomNameIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "charPick" || state.account === null) {
    return refuse(state, "phase");
  }
  return {
    result: { ok: true },
    state: { ...state, account: { ...state.account, randomName: null } },
    effects: [{ type: "send", line: out.game.requestRandomName() }],
  };
}

/**
 * `AG<plantilla>|<personaje>` (sprint 47, H12): en la elección de personaje, con un regalo de
 * `Ag1` y un personaje de la lista. El regalo sale ya de la lista; si quedan, el servidor manda otro
 * `Ag1` antes del `AG` (`game/GameClient.java:2053-2114`).
 */
export function attributeGiftIntent(
  state: SessionState,
  intent: AttributeGiftIntent,
  _now: number,
): IntentOutcome {
  const account = state.account;
  if (state.phase !== "charPick" || account === null) {
    return refuse(state, "phase");
  }
  const gift = account.gifts?.items.find(
    (g) => g.templateId === intent.templateId,
  );
  const character = account.characters?.find(
    (c) => c.id === intent.characterId,
  );
  if (gift === undefined || character === undefined) {
    return refuse(state, "invalid");
  }
  const items = (account.gifts?.items ?? []).filter((g) => g !== gift);
  return {
    result: { ok: true },
    state: {
      ...state,
      account: {
        ...account,
        gifts:
          items.length === 0 || account.gifts === null
            ? null
            : { ...account.gifts, items },
      },
    },
    effects: [
      {
        type: "send",
        line: out.game.attributeGift(intent.templateId, intent.characterId),
      },
    ],
  };
}
