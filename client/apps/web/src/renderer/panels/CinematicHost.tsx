/**
 * Cinemática de la sesión activa (sprint 52, H29; `GA;2;<id>;<n>` y la introducción de `TB`,
 * sprint 53 H75). Desde el 11-nov-2026, por decisión del usuario, no se reproduce el vídeo: se
 * muestra la pantalla de carga de entrar al juego hasta que hay mapa cargado (el teleférico lo
 * cambia debajo, como en el Flash), al menos `MIN_MS` para que no parpadee y como mucho `MAX_MS`.
 * Después `cinematicEnd`, que en la introducción abre la ventana de bienvenida.
 */

import type { SessionState } from "@dc/game-core";
import { useActiveSession, useActiveSessionDo } from "@dc/ui";
import { type ReactElement, useEffect, useState } from "react";

import { LoadingScreen } from "../screens/LoadingScreen";
import styles from "./CinematicHost.module.css";

/** Tiempo mínimo en pantalla, en milisegundos. */
const MIN_MS = 800;
/** Plazo máximo, en milisegundos: si el mapa no llega, la pantalla se quita igual. */
const MAX_MS = 15_000;

const selectCinematic = (
  s: SessionState | null,
): SessionState["world"]["cinematic"] => s?.world.cinematic ?? null;

const selectMapReady = (s: SessionState | null): boolean =>
  s?.map?.loaded === true;

export function CinematicHost(): ReactElement | null {
  const cinematic = useActiveSession(selectCinematic);
  const mapReady = useActiveSession(selectMapReady);
  const send = useActiveSessionDo();
  const seq = cinematic?.seq ?? null;
  const [shownFor, setShownFor] = useState<number | null>(null);

  useEffect(() => {
    if (seq === null) return;
    setShownFor(null);
    const min = setTimeout(() => setShownFor(seq), MIN_MS);
    const max = setTimeout(() => void send({ type: "cinematicEnd" }), MAX_MS);
    return () => {
      clearTimeout(min);
      clearTimeout(max);
    };
  }, [seq, send]);

  useEffect(() => {
    if (seq !== null && shownFor === seq && mapReady) {
      void send({ type: "cinematicEnd" });
    }
  }, [seq, shownFor, mapReady, send]);

  if (cinematic === null) return null;
  return (
    <div
      className={styles.root}
      data-testid="cinematic"
      data-cinematic={cinematic.id}
    >
      <LoadingScreen />
    </div>
  );
}
