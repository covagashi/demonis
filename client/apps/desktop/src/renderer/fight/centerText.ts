/**
 * Texto central de la pelea (sprint 18, T5; separado del HUD en la revisión final): «¡Que empiece el
 * combate!» al pasar de la colocación a la pelea y «¡Te toca!» al empezar un turno del jugado.
 */

import { type SessionState, selectIsMyTurn } from "@dc/game-core";
import { t } from "@dc/ui";
import { useCallback, useEffect, useRef, useState } from "react";

/** Duración del texto central al empezar el combate y al empezar mi turno (sprint 18). */
const CENTER_START_MS = 2000;
const CENTER_MY_TURN_MS = 1200;

export interface Center {
  text: string;
  tone: "mine" | "neutral";
}

/**
 * Texto central efímero: «¡Que empiece el combate!» al pasar a `active` y «¡Te toca!» al empezar
 * un turno del jugado. Solo reacciona a cambios dentro de la misma sesión y pelea (cambiar de
 * héroe no lo dispara).
 */
export function useCenterText(state: SessionState | null): Center | null {
  const [center, setCenter] = useState<Center | null>(null);
  const prev = useRef<{
    scene: string;
    phase: string;
    serial: number;
  } | null>(null);
  const fight = state?.fight ?? null;
  const scene =
    state === null || fight === null
      ? null
      : `${state.sessionId}|${fight.fightKey}`;
  const phase = fight?.phase ?? null;
  const serial = fight?.turnSerial ?? 0;
  const mine = state === null ? false : selectIsMyTurn(state);
  // El temporizador y la cola viven aparte de los efectos: un cambio que no trae texto nuevo no los
  // corta. Los textos se encolan: `GS` y `GTS` del jugado llegan en el mismo ms
  // (`fight-duel.jsonl:272-278`) y «¡Te toca!» no debe pisar a «¡Que empiece el combate!».
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = useRef<Array<{ center: Center; ms: number }>>([]);
  const clear = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    queue.current = [];
  }, []);
  const showNext = useCallback(() => {
    const item = queue.current.shift();
    if (item === undefined) {
      timer.current = null;
      setCenter(null);
      return;
    }
    setCenter(item.center);
    timer.current = setTimeout(showNext, item.ms);
  }, []);
  useEffect(() => clear, [clear]);
  useEffect(() => {
    if (scene === null || phase === null) {
      prev.current = null;
      clear();
      setCenter(null);
      return;
    }
    const before = prev.current;
    prev.current = { scene, phase, serial };
    if (before === null || before.scene !== scene) {
      clear();
      setCenter(null);
      return;
    }
    const next: Array<{ center: Center; ms: number }> = [];
    if (before.phase === "placement" && phase === "active") {
      next.push({
        center: { text: t("fight.center.start"), tone: "neutral" },
        ms: CENTER_START_MS,
      });
    }
    if (serial !== before.serial && mine && phase === "active") {
      next.push({
        center: { text: t("fight.center.myTurn"), tone: "mine" },
        ms: CENTER_MY_TURN_MS,
      });
    }
    if (next.length === 0) return;
    queue.current.push(...next);
    if (timer.current === null) showNext();
  }, [scene, phase, serial, mine, clear, showNext]);
  return center;
}
