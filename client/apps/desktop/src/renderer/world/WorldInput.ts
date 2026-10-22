/**
 * Enrutado de los clics del mundo a intenciones de la sesión (sprint 14, T5). Los eventos de
 * `WorldView` (`cellClick`, `objectClick`, `actorClick`) y la tecla `A` se convierten en
 * `moveTo`, `useObject`, `attackGroup` y `showTriggers`; el renderer del mundo no sabe nada de
 * sesiones ni de paquetes.
 *
 * - `cellClick` botón 0 mueve al personaje.
 * - `objectClick`: `selectObjectMenu` decide entre menú de habilidades, habilidad directa
 *   (`Mayús` o clic derecho) o un clic en la celda (`moveTo`). Puertas, cofres y cercados
 *   (`later`) se atienden en el sprint 24.
 * - `actorClick` botón 0 sobre un grupo de monstruos ataca; el resto de actores no hace nada con el
 *   izquierdo. El botón derecho abre el menú contextual del actor (sprint 16, `openActorMenu`).
 * - Tecla `A`: celdas de salida y destello.
 */

import {
  type Intent,
  type IntentResult,
  type LangData,
  type ObjectMenuEntry,
  type SessionState,
  selectObjectMenu,
} from "@dc/game-core";
import type { WorldEvent, WorldEventName, WorldView } from "@dc/world";

/** Menú de habilidades que hay que enseñar. */
export interface WorldMenuRequest {
  /** Px CSS relativos al área del juego (donde se hizo clic). */
  x: number;
  y: number;
  title: string;
  /** Celda del objeto: la recibe `useObject` al elegir una entrada. */
  cell: number;
  entries: readonly ObjectMenuEntry[];
}

export interface WorldInputDeps {
  view: Pick<WorldView, "on" | "flashCells">;
  getState(): SessionState | null;
  getLang(): LangData;
  /** `session.do`. */
  run(intent: Intent): IntentResult;
  openMenu(menu: WorldMenuRequest): void;
  /** Clic derecho sobre un actor (sprint 16): `screen` en px relativos al lienzo. */
  openActorMenu?(actorId: number, screen: { x: number; y: number }): void;
  /** Aviso de un fallo del selector (estado «error» del menú: no se abre y se registra). */
  warn(message: string): void;
}

export interface WorldInputHandle {
  /** Tecla pulsada con el mundo enfocado (`A` = salidas). Devuelve `true` si la atendió. */
  keyDown(
    e: Pick<
      KeyboardEvent,
      "key" | "ctrlKey" | "altKey" | "metaKey" | "shiftKey"
    >,
  ): boolean;
  dispose(): void;
}

export function attachWorldInput(deps: WorldInputDeps): WorldInputHandle {
  const { view } = deps;

  const onCell = (e: WorldEvent): void => {
    if (e.button !== 0 || e.cellId === null) return;
    deps.run({ type: "moveTo", cell: e.cellId });
  };

  const onObject = (e: WorldEvent): void => {
    const cell = e.cellId;
    const state = deps.getState();
    if (cell === null || state === null) return;
    if (e.button === 1) return;
    let menu: ReturnType<typeof selectObjectMenu>;
    try {
      menu = selectObjectMenu(state, deps.getLang(), cell, {
        shift: e.shift,
        rightClick: e.button === 2,
      });
    } catch (error) {
      // Estado «error»: el menú no se abre y se registra.
      deps.warn(
        `world: fallo al preparar el menú del objeto de la celda ${cell}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return;
    }
    switch (menu.kind) {
      case "menu":
        // Estado «vacío»: sin entradas no se abre.
        if (menu.entries.length === 0) return;
        deps.openMenu({
          x: e.screen.x,
          y: e.screen.y,
          title: menu.title,
          cell,
          entries: menu.entries,
        });
        return;
      case "direct":
        deps.run({ type: "useObject", cell, skillId: menu.skillId });
        return;
      case "cell":
        // Lang sin cargar o sin skills: el objeto cuenta como una celda más.
        if (e.button === 0) deps.run({ type: "moveTo", cell });
        return;
      case "later":
        return;
    }
  };

  const onActor = (e: WorldEvent): void => {
    if (e.actorId === undefined) return;
    if (e.button === 2) {
      deps.openActorMenu?.(e.actorId, e.screen);
      return;
    }
    if (e.button !== 0) return;
    const actor = deps.getState()?.actors.get(e.actorId);
    if (actor?.kind !== "monsterGroup") return;
    deps.run({ type: "attackGroup", groupId: actor.id });
  };

  const subscriptions: Array<[WorldEventName, (e: WorldEvent) => void]> = [
    ["cellClick", onCell],
    ["objectClick", onObject],
    ["actorClick", onActor],
  ];
  const offs = subscriptions.map(([name, cb]) => view.on(name, cb));

  return {
    keyDown(e) {
      if (e.key.toLowerCase() !== "a") return false;
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return false;
      const result = deps.run({ type: "showTriggers" });
      if (result.ok && result.cells !== undefined && result.cells.length > 0) {
        view.flashCells([...result.cells], "trigger");
      }
      return true;
    },
    dispose() {
      for (const off of offs) off();
    },
  };
}
