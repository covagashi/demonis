/**
 * Menú contextual de los actores del mundo (sprint 16, T6). El mundo emite `actorClick` con el
 * botón derecho; aquí se construyen las entradas con `buildActorMenu` y se abren con
 * `ContextMenu.openAt`. Ninguna entrada arma paquetes: las que actúan llaman a `session.do` y la
 * de mensaje privado pone `/w <nombre> ` en la entrada del chat.
 */

import {
  AVAILABLE_INTENTS,
  buildActorMenu,
  type Intent,
  type IntentResult,
  type LangData,
  type MenuItem,
  type SessionState,
} from "@dc/game-core";
import { chatPrefill, type MenuEntry, useContextMenu } from "@dc/ui";
import { useCallback, useEffect, useRef } from "react";

/** Entrada de `@dc/ui` para un `MenuItem` de `game-core`. */
export function toMenuEntry(
  item: MenuItem,
  sessionId: string,
  run: (intent: Intent) => IntentResult,
): MenuEntry {
  const entry: MenuEntry = { id: item.id, label: item.label };
  if (item.disabledReason !== undefined) {
    return { ...entry, disabled: true, reason: item.disabledReason };
  }
  return {
    ...entry,
    onSelect: () => {
      if (item.intent !== undefined) run(item.intent);
      else if (item.ui?.type === "whisperTo") {
        chatPrefill(sessionId, `/w ${item.ui.name} `);
      }
    },
  };
}

export interface ActorMenuDeps {
  getState(): SessionState | null;
  getLang(): LangData;
  run(intent: Intent): IntentResult;
}

/**
 * Devuelve `open(actorId, x, y)` con `x` e `y` en px de ventana (`clientX`, `clientY`). No abre
 * nada si el actor ya no está o su tipo no tiene menú (jugadores, PNJ y grupos de monstruos sí).
 * El menú se cierra al cambiar `scope` (mapa y sesión activos, como el `WorldPopupMenu`), y una
 * entrada elegida después de que la sesión activa cambiara no hace nada: `run` resuelve la sesión
 * activa al hacer clic, no la de apertura.
 */
export function useActorMenu(
  deps: ActorMenuDeps,
  scope: string,
): (actorId: number, x: number, y: number) => boolean {
  const menu = useContextMenu();
  const live = useRef(deps);
  live.current = deps;
  const { close } = menu;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `scope` es el disparador
  useEffect(() => {
    close();
  }, [scope, close]);
  return useCallback(
    (actorId, x, y) => {
      const { getState, getLang } = live.current;
      const state = getState();
      const actor = state?.actors.get(actorId);
      if (state === null || actor === undefined) return false;
      const items = buildActorMenu(actor, {
        selfId: state.character?.id ?? -1,
        lang: getLang(),
        availableIntents: AVAILABLE_INTENTS,
        inFight: state.fight != null,
      });
      if (items.length === 0) return false;
      const openedIn = state.sessionId;
      const run = (intent: Intent): IntentResult =>
        live.current.getState()?.sessionId === openedIn
          ? live.current.run(intent)
          : { ok: false, reason: "phase" };
      menu.openAt(
        x,
        y,
        items.map((item) => toMenuEntry(item, state.sessionId, run)),
        actor.wire.type === "player" ? actor.wire.name : undefined,
      );
      return true;
    },
    [menu],
  );
}

/**
 * Doble clic sobre un PNJ (sprint 22, T5): ejecuta su entrada «Hablar» si está habilitada. La
 * intención `talkTo` (T2) no existe hasta que el orquestador la integra: entonces devuelve `false`
 * y el clic abre el menú. Cierra el menú que abrió el primer clic.
 */
export function useActorTalk(
  deps: ActorMenuDeps,
): (actorId: number) => boolean {
  const { close } = useContextMenu();
  const live = useRef(deps);
  live.current = deps;
  return useCallback(
    (actorId) => {
      const { getState, getLang, run } = live.current;
      const state = getState();
      const actor = state?.actors.get(actorId);
      if (state === null || actor === undefined || actor.kind !== "npc") {
        return false;
      }
      const talk = buildActorMenu(actor, {
        selfId: state.character?.id ?? -1,
        lang: getLang(),
        availableIntents: AVAILABLE_INTENTS,
        inFight: state.fight != null,
      }).find((item) => item.id === "talk");
      if (talk?.intent === undefined) return false;
      close();
      return run(talk.intent).ok;
    },
    [close],
  );
}
