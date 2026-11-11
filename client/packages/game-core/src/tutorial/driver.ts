/**
 * Reloj del minijuego (sprint 52, H17): programa `tutorialTick` para cuando vence la espera o deja
 * de estar ocupada la secuencia (`tutorialWakeAt`). Lo enganchan el cliente y el bot, uno por
 * sesión, como el conductor de la forjamagia.
 */

import type { Clock, TimerHandle } from "../clock";
import type { Session } from "../session/createSession";
import { tutorialWakeAt } from "./engine";

export interface TutorialDriver {
  detach(): void;
}

export function attachTutorialDriver(
  session: Session,
  clock: Clock,
): TutorialDriver {
  let timer: TimerHandle | null = null;
  let armedFor: number | null = null;
  let detached = false;

  const clear = (): void => {
    if (timer !== null) clock.clearTimeout(timer);
    timer = null;
    armedFor = null;
  };

  const sync = (): void => {
    if (detached) return;
    const at = tutorialWakeAt(session.getState().world.tutorial);
    if (at === armedFor) return;
    clear();
    if (at === null) return;
    armedFor = at;
    timer = clock.setTimeout(
      () => {
        timer = null;
        armedFor = null;
        if (detached) return;
        session.do({ type: "tutorialTick" });
        sync();
      },
      Math.max(0, at - clock.now()),
    );
  };

  const off = session.subscribe(sync);
  sync();
  return {
    detach(): void {
      detached = true;
      off();
      clear();
    },
  };
}
