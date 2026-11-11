/**
 * Intenciones del minijuego del PNJ de pago (sprint 52, H17): el guion cargado (`tutorialStart`),
 * el paso del reloj (`tutorialTick`, lo programa `attachTutorialDriver`), los clics en celdas y
 * actores mientras dura (`tutorialClick`) y el abandono (`tutorialCancel`). Todas pueden acabar con
 * `TV` (`dofus/managers/TutorialManager.as`, `dofus/aks/Tutorial.as:15-30`).
 */

import { pushInfoChatLine } from "../chat/reducer";
import type { SessionState } from "../state/types";
import {
  cancelTutorial,
  endTutorial,
  startTutorial,
  type TutorialOutcome,
  tickTutorial,
  tutorialEvent,
} from "../tutorial/engine";
import { refuse } from "./login";
import type {
  IntentOutcome,
  TutorialCancelIntent,
  TutorialClickIntent,
  TutorialStartIntent,
  TutorialTickIntent,
} from "./types";

function done(o: TutorialOutcome): IntentOutcome {
  return { result: { ok: true }, state: o.state, effects: o.effects };
}

export function tutorialStartIntent(
  state: SessionState,
  intent: TutorialStartIntent,
  now: number,
): IntentOutcome {
  const t = state.world.tutorial;
  if (t === null || t.phase !== "loading") return refuse(state, "phase");
  if (intent.key !== t.key) return refuse(state, "invalid");
  if (intent.script === null) {
    // `TutorialServersManager.onFailed`: aviso en el chat y `terminate(0)`.
    const warned =
      intent.errorText === undefined
        ? state
        : pushInfoChatLine(state, intent.errorText, now);
    return done(endTutorial(warned, 0));
  }
  return done(startTutorial(state, intent.script, now));
}

export function tutorialTickIntent(
  state: SessionState,
  _intent: TutorialTickIntent,
  now: number,
): IntentOutcome {
  if (state.world.tutorial === null) return refuse(state, "phase");
  return done(tickTutorial(state, now));
}

export function tutorialClickIntent(
  state: SessionState,
  intent: TutorialClickIntent,
  now: number,
): IntentOutcome {
  if (state.world.tutorial?.phase !== "running") return refuse(state, "phase");
  return done(tutorialEvent(state, intent.event, now));
}

export function tutorialCancelIntent(
  state: SessionState,
  _intent: TutorialCancelIntent,
  now: number,
): IntentOutcome {
  if (state.world.tutorial === null) return refuse(state, "phase");
  return done(cancelTutorial(state, now));
}
