/**
 * `window` de C2 en el navegador (sprint 36, T2). Sin ventana nativa: el título es el de la
 * pestaña y el parpadeo de la barra de tareas (`flashFrame`, aviso de turno de Héroes) se imita
 * alternando el título hasta que la pestaña recupera el foco o se apaga. `guardLeave` (sprint 39,
 * T1) cancela `beforeunload` con una partida abierta: el navegador pregunta antes de cerrar o
 * recargar con su propio diálogo (el texto ya no se puede elegir).
 */

import type { Clock, TimerHandle } from "@dc/game-core";
import type { DcBridge } from "../../desktop/src/preload/api";
import { MAX_TITLE_LENGTH } from "../../desktop/src/shared/ipc";

/** Lo que se usa de `document` y de `window`. */
export interface WindowHost {
  title: string;
  hasFocus(): boolean;
  addEventListener(type: "focus", cb: () => void): void;
}

/** Intervalo del parpadeo del título. */
export const FLASH_INTERVAL_MS = 1000;
/** Prefijo del título mientras parpadea. */
export const FLASH_PREFIX = "(!) ";

// biome-ignore lint/suspicious/noControlCharactersInRegex: se quitan justo los de control
const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f]/g;

/** Como `windowApi.ts` del `main`: sin caracteres de control y recortado. */
export function sanitizeTitle(title: string): string {
  return title.replace(CONTROL_RE, "").slice(0, MAX_TITLE_LENGTH);
}

/** Lo que se usa de `window` para `beforeunload`. */
export interface LeaveTarget {
  addEventListener(
    type: "beforeunload",
    cb: (e: BeforeUnloadEvent) => void,
  ): void;
}

export function createWebWindowApi(opts: {
  doc: WindowHost;
  focusTarget: Pick<WindowHost, "addEventListener">;
  clock: Clock;
  leaveTarget?: LeaveTarget;
}): DcBridge["window"] {
  const { doc, clock } = opts;
  let title = doc.title;
  let timer: TimerHandle | null = null;
  let lit = false;

  const paint = (): void => {
    doc.title = lit ? FLASH_PREFIX + title : title;
  };
  const stop = (): void => {
    if (timer !== null) clock.clearTimeout(timer);
    timer = null;
    lit = false;
    paint();
  };
  const step = (): void => {
    lit = !lit;
    paint();
    timer = clock.setTimeout(step, FLASH_INTERVAL_MS);
  };
  opts.focusTarget.addEventListener("focus", stop);

  return {
    setTitle(t) {
      if (typeof t !== "string") return;
      title = sanitizeTitle(t);
      paint();
    },
    flashFrame(on) {
      if (on !== true) {
        stop();
        return;
      }
      if (timer !== null || doc.hasFocus()) return;
      step();
    },
    isFocused: () => doc.hasFocus(),
    guardLeave(isPlaying) {
      opts.leaveTarget?.addEventListener("beforeunload", (e) => {
        if (!isPlaying()) return;
        e.preventDefault();
        // Chromium anterior a la 119 y Safari solo preguntan si `returnValue` no está vacío.
        e.returnValue = "1";
      });
    },
  };
}
