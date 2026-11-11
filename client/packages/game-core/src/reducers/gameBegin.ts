/**
 * `TB`: bienvenida tras crear personaje (sprint 53, H75). El Flash para todos los sonidos, abre la
 * cinemática de introducción `clips/cinematics/8.swf` y, al acabar, `AskGameBegin` con la música
 * 129 (`dofus/aks/Tutorial.as:43-54`, `DataProcessor.as:1145-1146`). Aquí `world.cinematic` lleva
 * la cinemática (el cliente web muestra una pantalla de carga en su lugar desde el 11-nov-2026) y
 * `world.gameBegin` recuerda que, al terminar, toca la ventana de bienvenida.
 */

import type { SessionState } from "../state/types";

/** Cinemática de introducción (`Tutorial.INTRO_CINEMATIC_PATH`, `Tutorial.as:6`). */
const INTRO_CINEMATIC_ID = 8;
/** Música de la zona de novatos (`Tutorial.NOOB_AREA_MUSIC_ID`, `Tutorial.as:10`). */
export const NOOB_AREA_MUSIC_ID = 129;

export function reduceGameBegin(state: SessionState): SessionState {
  return {
    ...state,
    world: {
      ...state.world,
      gameBegin: "cinematic",
      cinematic: {
        id: INTRO_CINEMATIC_ID,
        seq: (state.world.cinematic?.seq ?? 0) + 1,
      },
    },
  };
}
