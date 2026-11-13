/**
 * Aro de la pulsación larga (sprint 55, T2; maqueta v17, estado `hold`): al apoyar un dedo en el
 * mundo aparece un aro que se cierra hasta cumplir el medio segundo de la pulsación larga (el clic
 * derecho táctil, `packages/world/src/input.ts`) y se queda fijo mientras el dedo sigue apoyado. Se
 * va al soltar, al mover el dedo o al cancelar. En px CSS del lienzo, como el resto de capas de
 * `WorldHost`. Con el ratón no sale nunca (`touchHold` solo lo emite un dedo).
 */

import type { WorldView } from "@dc/world";
import { type ReactElement, useEffect, useState } from "react";

import styles from "./TouchHoldLayer.module.css";

export function TouchHoldLayer({
  view,
}: {
  view: WorldView | null;
}): ReactElement | null {
  const [hold, setHold] = useState<{
    x: number;
    y: number;
    fired: boolean;
  } | null>(null);

  useEffect(() => {
    if (view === null) return;
    return view.on("touchHold", (e) => {
      if (e.hold === "end") setHold(null);
      else setHold({ x: e.screen.x, y: e.screen.y, fired: e.hold === "fire" });
    });
  }, [view]);

  if (hold === null) return null;
  return (
    <div
      className={styles.ring}
      data-world="touch-hold"
      data-fired={hold.fired || undefined}
      style={{ left: hold.x, top: hold.y }}
      aria-hidden="true"
    />
  );
}
