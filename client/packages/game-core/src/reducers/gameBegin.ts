/**
 * `TB`: bienvenida tras crear personaje (sprint 53, H75). El Flash para todos los sonidos, abre la
 * cinemática de introducción `clips/cinematics/8.swf` y, al acabar, `AskGameBegin` con la música
 * 129 (`dofus/aks/Tutorial.as:43-54`, `DataProcessor.as:1145-1146`). Aquí `world.cinematic` lleva
 * el vídeo y `world.gameBegin` recuerda que, al terminar, toca la ventana de bienvenida.
 */

import type { SessionState } from "../state/types";

/** Cinemática de introducción (`Tutorial.INTRO_CINEMATIC_PATH`, `Tutorial.as:6`). */
export const INTRO_CINEMATIC_ID = 8;
/** Plazo máximo de la introducción, en segundos (`Tutorial.INTRO_CINEMATIC_MAX_LEN`, `Tutorial.as:7`). */
export const INTRO_CINEMATIC_MAX_LEN = 120;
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
