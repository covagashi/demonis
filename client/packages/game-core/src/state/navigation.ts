/**
 * Navegación de Demonis (sprint 29 T3): salidas de borde (`YEM`), archimonstruos (`YAM`) y el
 * Autopilot (`YAP`, `YED`, `YAC`). Fuentes relativas a `02-game/src/`: `game/GameClient.java:396-479`
 * y `540-565`, `feature/navigation/{AutopilotManager,WorldNavigation}.java`,
 * `feature/archimonster/ArchimonsterMarkerManager.java:34-48`. Formatos reales en
 * `sprints/reports/sprint-29-t1.md`.
 *
 * - `edges`: se descarta si el `mapId` del `YEM` no es el del mapa actual (respuesta tardía) y se
 *   vacía al cambiar de mapa y al entrar en pelea.
 * - `archimonsters`: ids negativos de grupo; el `YAM` siempre trae la lista completa. Se vacía al
 *   cambiar de mapa.
 * - `autopilot`: `active` pasa a `true` al enviar `YAP` o `YED` (intenciones) y vuelve a `false` al
 *   enviar `YAC` o `GA001` (intenciones), al entrar en pelea, con un `cs` de parada
 *   (`AUTOPILOT_STOP_RULES`) o tras `AUTOPILOT_IDLE_MS` sin ningún `GA` propio del servidor desde la
 *   activación o el último cambio de mapa (`since`; lo vigila `movement/scheduler.ts`).
 *
 * El movimiento propio sin petición (los `GA<contador>;1;<propio>;...` del Autopilot) ya lo anima y
 * lo acusa con `GKK<id>` el reducer del sprint 14 (`movement/reducer.ts`, `reduceMove`).
 */

import type { EdgeExit, ServerPacket } from "@dc/protocol";

import type { SessionState } from "./types";

/** Sin ningún `GA` propio del servidor durante este tiempo, el Autopilot se da por parado (ms). */
export const AUTOPILOT_IDLE_MS = 15_000;

/**
 * Textos del servidor que paran el Autopilot, **todos en este único sitio**. El servidor mezcla
 * español y francés («Autopilot activo : ...», «Autopilot : destination atteinte.», «Navegación :
 * ninguna salida accesible...»). Se compara el texto sin etiquetas, sin tildes y en minúsculas:
 * debe empezar por uno de `prefixes` (seguido de un no-letra) y contener alguna `keywords`
 * (expresiones regulares ya plegadas, con el inicio de palabra implícito).
 */
export const AUTOPILOT_STOP_RULES: {
  readonly prefixes: readonly string[];
  readonly keywords: readonly string[];
} = Object.freeze({
  prefixes: ["autopilot", "navegacion", "navigation"],
  keywords: [
    "annul",
    "cancel",
    "anulad",
    "aucun",
    "ningun",
    "impossible",
    "imposible",
    "indisponible",
    "no disponible",
    "deja\\b",
    "ya estas",
    "invalid",
    "inaccesible",
    "introuvable",
    "atteinte",
    "llegada",
    "llegado",
    // Revisión final del sprint 29: el resto de paradas del Kotlin (`AutopilotManager.kt:104,
    // 233, 317-463`; `removeSession` con aviso siempre termina la ruta).
    "inaccessible",
    "interromp",
    "interrump",
    "inattendu",
    "desynchronis",
    "no recibido",
    "no confirmada",
    "no ha cambiado",
    "ya hay",
    "combate",
  ],
});

const PREFIX_RE = new RegExp(
  `^(?:${AUTOPILOT_STOP_RULES.prefixes.join("|")})(?![a-z])`,
);
const KEYWORD_RE = new RegExp(
  `(?<![a-z])(?:${AUTOPILOT_STOP_RULES.keywords.join("|")})`,
);

/** Texto sin etiquetas, sin tildes, en minúsculas y recortado. */
function fold(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

/** `true` si el `cs` (con etiquetas) es uno de los textos que paran el Autopilot. */
export function autopilotStopsOn(html: string): boolean {
  const text = fold(html);
  return PREFIX_RE.test(text) && KEYWORD_RE.test(text);
}

export interface EdgesState {
  mapId: number;
  exits: readonly EdgeExit[];
}

export interface AutopilotState {
  active: boolean;
  /** Coordenadas pedidas con `YAP`; `null` con `YED` o sin Autopilot. */
  target: { x: number; y: number } | null;
  /** `now` de la activación o del último `GA` propio / cambio de mapa; marca la espera de 15 s. */
  since: number;
}

export const NO_ARCHIMONSTERS: ReadonlySet<number> = new Set();

export const IDLE_AUTOPILOT: AutopilotState = Object.freeze({
  active: false,
  target: null,
  since: 0,
});

function patch(
  state: SessionState,
  changes: Partial<
    Pick<SessionState["demonis"], "edges" | "archimonsters" | "autopilot">
  >,
): SessionState {
  return { ...state, demonis: { ...state.demonis, ...changes } };
}

/** Autopilot parado (conserva `since` para no ensuciar el estado). */
export function stopAutopilot(state: SessionState): SessionState {
  const { autopilot } = state.demonis;
  if (!autopilot.active) return state;
  return patch(state, { autopilot: { ...autopilot, active: false } });
}

/** Autopilot activo hacia `target` desde `now`. */
export function startAutopilot(
  state: SessionState,
  target: { x: number; y: number } | null,
  now: number,
): SessionState {
  return patch(state, { autopilot: { active: true, target, since: now } });
}

/** Vence la espera de 15 s abierta en `since`; ignora una espera ya superada. */
export function reduceAutopilotIdle(
  state: SessionState,
  since: number,
): SessionState {
  const { autopilot } = state.demonis;
  return autopilot.active && autopilot.since === since
    ? stopAutopilot(state)
    : state;
}

/** Reducer de `YEM`, `YAM` y de lo que cambia o para el Autopilot. Se aplica tras el principal. */
export function reduceNavigation(
  state: SessionState,
  packet: ServerPacket,
  now: number,
): SessionState {
  let next = state;
  // En pelea no hay barras de borde ni Autopilot (`sendDemonisEdgeState`, `GameClient.java:542-545`).
  if (
    next.fight !== null &&
    (next.demonis.edges !== null || next.demonis.autopilot.active)
  ) {
    next = stopAutopilot(patch(next, { edges: null }));
  }
  const { demonis } = next;
  switch (packet.kind) {
    case "map.data":
      if (
        demonis.edges === null &&
        demonis.archimonsters.size === 0 &&
        !demonis.autopilot.active
      ) {
        return next;
      }
      return patch(next, {
        edges: null,
        archimonsters:
          demonis.archimonsters.size === 0
            ? demonis.archimonsters
            : NO_ARCHIMONSTERS,
        autopilot: demonis.autopilot.active
          ? { ...demonis.autopilot, since: now }
          : demonis.autopilot,
      });
    case "demonis.edgeExits":
      // Respuesta tardía de otro mapa (changelog 1.8.26) o en pelea: se descarta.
      if (next.fight !== null || next.map?.id !== packet.mapId) return next;
      return patch(next, {
        edges: { mapId: packet.mapId, exits: packet.exits },
      });
    case "demonis.archimonsters":
      return patch(next, { archimonsters: new Set(packet.groupIds) });
    case "move.action":
      if (
        packet.type === 1 &&
        demonis.autopilot.active &&
        next.fight === null &&
        packet.actorId !== null &&
        packet.actorId === next.character?.id
      ) {
        return patch(next, {
          autopilot: { ...demonis.autopilot, since: now },
        });
      }
      return next;
    case "chat.server":
      return demonis.autopilot.active && autopilotStopsOn(packet.html)
        ? stopAutopilot(next)
        : next;
    default:
      return next;
  }
}
