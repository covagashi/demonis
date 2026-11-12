/**
 * «Ronda N» de la línea de turnos (sprint 54, T7). El protocolo no manda la ronda (`GTS` solo trae
 * el actor y el tiempo): se cuenta en la app con los turnos que ve empezar. Cada vez que el turno
 * vuelve a un luchador que va antes en `turnOrder` que el anterior (o al mismo), empieza otra ronda.
 * Es estado de interfaz y aproximado: si la sesión no vio la pelea desde su primer turno (espectador
 * que entra tarde, reconexión) no se sabe y la línea dice «Combate»; si un héroe estuvo inactivo
 * varios turnos, se suman las vueltas de `turnOrder` que caben en los turnos que se saltó.
 */

export interface RoundInput {
  /** `${sessionId}|${fightKey}`. */
  scene: string;
  phase: "placement" | "active" | "ended";
  turnSerial: number;
  actorId: number | null;
  turnOrder: readonly number[];
}

interface Track {
  serial: number;
  index: number;
  round: number | null;
}

const tracks = new Map<string, Track>();

/** Ronda en curso para `input`; `null` si no se sabe. Actualiza la cuenta (idempotente por serie). */
export function observeRound(input: RoundInput): number | null {
  const { scene, phase, turnSerial, actorId, turnOrder } = input;
  if (phase === "placement") {
    tracks.set(scene, { serial: 0, index: -1, round: 0 });
    return null;
  }
  const index = actorId === null ? -1 : turnOrder.indexOf(actorId);
  const prev = tracks.get(scene);
  if (prev === undefined) {
    // Primer turno de la pelea visto desde el principio: ronda 1. Si no, no se sabe.
    const round = turnSerial <= 1 ? 1 : null;
    tracks.set(scene, { serial: turnSerial, index, round });
    return round;
  }
  if (turnSerial === prev.serial) return prev.round;
  let round = prev.round;
  if (round !== null) {
    if (round === 0) round = 1;
    else {
      const len = Math.max(1, turnOrder.length);
      const jump = turnSerial - prev.serial;
      // Vueltas enteras en los turnos saltados más la del último paso si vuelve atrás.
      const wraps =
        Math.floor((jump - 1) / len) + (index <= prev.index ? 1 : 0);
      round += wraps;
    }
  }
  tracks.set(scene, { serial: turnSerial, index, round });
  return round;
}

/** Olvida las peleas que ya no están (fin de pelea). */
export function forgetRound(scene: string): void {
  tracks.delete(scene);
}

/** Solo para tests. */
export function resetRounds(): void {
  tracks.clear();
}
