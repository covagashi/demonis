/**
 * Intenciones del diario de misiones (sprint 29 T2). El servidor no tiene antiflood para `QL`/`QS`
 * (`game/GameClient.java:9994-10006`, relativo a `02-game/src/`), así que `questsOpen` y
 * `questDetail` salen en el acto. `questsRefresh` (y el refresco automático de `autoReplies`)
 * pasa por `sendSpaced` con un hueco de 1 s por clave: como mucho un `QL` y un `QS` por segundo,
 * con el `Clock` de la sesión.
 *
 * El diario "abierto" es `QuestsState.open`: lo pone `questsOpen` y lo quita `questsClose`
 * (la UI la llama al cerrar la ventana). Con `open` y `stale` en `true`, el refresco es
 * automático.
 */

import { out } from "@dc/protocol";

import type { Effect } from "../session/autoReplies";
import type { QuestsState } from "../state/quests";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  IntentOutcome,
  QuestDetailIntent,
  QuestsCloseIntent,
  QuestsOpenIntent,
  QuestsRefreshIntent,
} from "./types";

/** Separación mínima entre dos refrescos del diario. */
export const QUEST_REFRESH_GAP_MS = 1000;
export const QUEST_REFRESH_KEYS = {
  list: "quest.list",
  detail: "quest.detail",
} as const;

/** Efectos de un refresco: `QL` y, con una misión abierta, su `QS`. */
export function questRefreshEffects(quests: QuestsState): Effect[] {
  const effects: Effect[] = [
    {
      type: "sendSpaced",
      key: QUEST_REFRESH_KEYS.list,
      line: out.quest.list(),
      gapMs: QUEST_REFRESH_GAP_MS,
    },
  ];
  if (quests.openId !== null) {
    effects.push({
      type: "sendSpaced",
      key: QUEST_REFRESH_KEYS.detail,
      line: out.quest.detail(quests.openId),
      gapMs: QUEST_REFRESH_GAP_MS,
    });
  }
  return effects;
}

const inWorld = (state: SessionState): boolean =>
  state.phase === "world" && state.character !== null;

function withQuests(
  state: SessionState,
  patch: Partial<QuestsState>,
): SessionState {
  return { ...state, quests: { ...state.quests, ...patch } };
}

/** `QL`: abre el diario y pide la lista. */
export function questsOpenIntent(
  state: SessionState,
  _intent: QuestsOpenIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  return {
    result: { ok: true },
    state: withQuests(state, { open: true }),
    effects: [{ type: "send", line: out.quest.list() }],
  };
}

/** Cierra el diario: se acaba el refresco automático y se olvida la misión abierta. */
export function questsCloseIntent(
  state: SessionState,
  _intent: QuestsCloseIntent,
  _now: number,
): IntentOutcome {
  if (!state.quests.open && state.quests.openId === null) {
    return { result: { ok: true }, state, effects: [] };
  }
  return {
    result: { ok: true },
    state: withQuests(state, { open: false, openId: null }),
    effects: [],
  };
}

/** `QS<id>`: solo ids de la lista (el servidor revienta con un id desconocido). */
export function questDetailIntent(
  state: SessionState,
  intent: QuestDetailIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  const { id } = intent;
  if (!Number.isSafeInteger(id)) return refuse(state, "invalid");
  if (state.quests.list?.some((q) => q.id === id) !== true) {
    return refuse(state, "notFound");
  }
  return {
    result: { ok: true },
    state: withQuests(state, { openId: id }),
    effects: [{ type: "send", line: out.quest.detail(id) }],
  };
}

/** `QL` y, si hay misión abierta, `QS<openId>`; como mucho una vez por segundo. */
export function questsRefreshIntent(
  state: SessionState,
  _intent: QuestsRefreshIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  return {
    result: { ok: true },
    state,
    effects: questRefreshEffects(state.quests),
  };
}
