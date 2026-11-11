/**
 * Acciones menores del mundo (sprint 52, H51): orientación (`eD`), liberar el alma (`GF`), la
 * respuesta a la boda (`GA618`/`GA619`) y reiniciar un personaje muerto (`AR`). De H30: `whois`
 * (`BW`), ausente e invisible (`BYA`, `BYI`) y el teletransporte de MJ (`BaM`).
 */

import { out } from "@dc/protocol";

import { selectCanMoveAllDirections } from "../state/selectors";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  AnswerMarriageIntent,
  CinematicEndIntent,
  FreeSoulIntent,
  GameBeginOkIntent,
  GmMoveIntent,
  IntentOutcome,
  PlayerStateIntent,
  ResetCharacterIntent,
  SetDirectionIntent,
  WhoIsIntent,
} from "./types";

const ok = (state: SessionState, line: string): IntentOutcome => ({
  result: { ok: true },
  state,
  effects: [{ type: "send", line }],
});

/**
 * `eD<dir>` (`DirectionChooser.as:84-116`): fuera de pelea y, sin «moverse en todas las
 * direcciones», solo las diagonales (los botones rectos se ocultan, `DirectionChooser.as:40-50`).
 * El servidor ignora la petición en pelea o muerto (`game/GameClient.java:6083-6084`).
 */
export function setDirectionIntent(
  state: SessionState,
  intent: SetDirectionIntent,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (state.fight !== null) return refuse(state, "fight");
  const { dir } = intent;
  if (!Number.isInteger(dir) || dir < 0 || dir > 7) {
    return refuse(state, "invalid");
  }
  if (dir % 2 === 0 && !selectCanMoveAllDirections(state)) {
    return refuse(state, "invalid");
  }
  return ok(state, out.basic.direction(dir));
}

/** `GF`: solo desde la tumba (`GameManager.as:1336-1339`, `data.isTomb`). */
export function freeSoulIntent(
  state: SessionState,
  _intent: FreeSoulIntent,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  const me = state.actors.get(state.character.id);
  if (me?.wire.type !== "player" || !me.wire.dead)
    return refuse(state, "invalid");
  return ok(state, out.basic.freeSoul());
}

/** Sí o no a la boda (`GameActions.as:805-830`): `GA618<ref>` o `GA619<ref>` y la pregunta se cierra. */
export function answerMarriageIntent(
  state: SessionState,
  intent: AnswerMarriageIntent,
): IntentOutcome {
  const asked = state.world.marriage;
  if (asked === null) return refuse(state, "invalid");
  const next = { ...state, world: { ...state.world, marriage: null } };
  return ok(
    next,
    intent.accept
      ? out.basic.acceptMarriage(asked.refId)
      : out.basic.refuseMarriage(asked.refId),
  );
}

/** `AR<id>` (`ChooseCharacter.as:249-254,305-310`): solo un personaje muerto de la lista. */
export function resetCharacterIntent(
  state: SessionState,
  intent: ResetCharacterIntent,
): IntentOutcome {
  if (state.phase !== "charPick" || state.account === null) {
    return refuse(state, "phase");
  }
  const character = state.account.characters?.find(
    (c) => c.id === intent.characterId,
  );
  if (character === undefined) return refuse(state, "notFound");
  if (!character.dead) return refuse(state, "invalid");
  return ok(state, out.game.resetCharacter(character.id));
}

/** `BW<nombre>` (`/whois`, «¿Quién es?»); sin nombre, uno mismo (`/whoami`, `Basics.as:27-34`). */
export function whoIsIntent(
  state: SessionState,
  intent: WhoIsIntent,
): IntentOutcome {
  if (state.phase !== "world") return refuse(state, "phase");
  const name = intent.name.trim();
  if (/[|\n\r\0]/u.test(name) || name.length > 40) {
    return refuse(state, "invalid");
  }
  return ok(state, out.basic.whoIs(name));
}

/** `BYA` / `BYI` (`/away`, `/invisible`, `ChatConsoleParser.as:355-360`). */
export function playerStateIntent(
  state: SessionState,
  intent: PlayerStateIntent,
): IntentOutcome {
  if (state.phase !== "world") return refuse(state, "phase");
  return ok(
    state,
    intent.state === "away" ? out.basic.away() : out.basic.invisible(),
  );
}

/** `BaM<x>,<y>`: solo una cuenta de MJ y fuera de pelea (`MapExplorer.as:736-745`). */
export function gmMoveIntent(
  state: SessionState,
  intent: GmMoveIntent,
): IntentOutcome {
  if (state.phase !== "world" || state.account === null) {
    return refuse(state, "phase");
  }
  if (!state.account.isGm) return refuse(state, "notGm");
  if (state.fight !== null) return refuse(state, "fight");
  if (!Number.isSafeInteger(intent.x) || !Number.isSafeInteger(intent.y)) {
    return refuse(state, "invalid");
  }
  return ok(state, out.basic.gmMove(intent.x, intent.y));
}

/** La cinemática terminó o se saltó (`Cinematic.onCinematicFinished`): solo cierra la capa. */
export function cinematicEndIntent(
  state: SessionState,
  _intent: CinematicEndIntent,
): IntentOutcome {
  if (state.world.cinematic === null) return refuse(state, "invalid");
  return {
    result: { ok: true },
    state: {
      ...state,
      world: {
        ...state.world,
        cinematic: null,
        // La cinemática de `TB` da paso a la ventana de bienvenida (`Tutorial.as:50-53`).
        gameBegin:
          state.world.gameBegin === "cinematic"
            ? "welcome"
            : state.world.gameBegin,
      },
    },
    effects: [],
  };
}

/** Aceptar la ventana de bienvenida (`AskGameBegin.click`): solo la cierra, no manda nada. */
export function gameBeginOkIntent(
  state: SessionState,
  _intent: GameBeginOkIntent,
): IntentOutcome {
  if (state.world.gameBegin !== "welcome") return refuse(state, "invalid");
  return {
    result: { ok: true },
    state: { ...state, world: { ...state.world, gameBegin: null } },
    effects: [],
  };
}
