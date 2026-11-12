import type { ReactElement } from "react";

import { t } from "../../i18n";
import { useNow } from "../FightClock";
import { TurnButton } from "../TurnButton";
import styles from "./TurnControls.module.css";

export interface TurnControlsProps {
  sessionId: string;
  /** `selectIsMyTurn(state)`. */
  myTurn: boolean;
  /** `passTurn` en cola (`PendingFightState.passQueued`): «Pasando…» y deshabilitado. */
  passing: boolean;
  turnStartedAt: number | null;
  turnDurationMs: number | null;
  /** Reloj de la sesión; por defecto `Date.now`. */
  now?: () => number;
  /**
   * Quien juega el turno, para la pastilla («Larva Azul · 18 s») y el color del anillo en el turno
   * ajeno; `side` es su lado respecto al jugado (`null` para el espectador).
   */
  current?: { name: string; side: "own" | "rival" | null } | null;
  /** Espectador: el botón sale gris y no hace nada. */
  spectator?: boolean;
  onPassTurn: () => void;
}

/**
 * Turno (sprint 54, maqueta v16b `.turn`; sustituye a los controles del sprint 18): botón redondo
 * de 92 abajo a la derecha con el tiempo como anillo y una pastilla encima. En mi turno, naranja
 * «Pasar turno» («Pasando…» con `passTurn` en cola); en el ajeno, gris «Esperando» y deshabilitado
 * (su nombre accesible sigue siendo «Pasar turno», con «No es tu turno» al pasar el ratón). El arma
 * es la primera casilla de la barra de hechizos (T3).
 */
export function TurnControls({
  sessionId,
  myTurn,
  passing,
  turnStartedAt,
  turnDurationMs,
  now = Date.now,
  current = null,
  spectator = false,
  onPassTurn,
}: TurnControlsProps): ReactElement {
  const running = turnStartedAt !== null && turnDurationMs !== null;
  const time = useNow(now, running);
  const remaining =
    turnStartedAt === null || turnDurationMs === null
      ? null
      : Math.max(0, turnStartedAt + turnDurationMs - time);
  const seconds = remaining === null ? null : Math.ceil(remaining / 1000);
  const mine = myTurn && !spectator;
  const who = mine ? t("fight.turn.mine") : (current?.name ?? null);
  const pill =
    who === null
      ? null
      : seconds === null
        ? who
        : t("fight.turn.pill", { who, seconds });
  return (
    <div
      className={styles.controls}
      data-session={sessionId}
      data-fight="turn-controls"
      data-turn={mine ? "mine" : "other"}
      title={mine ? undefined : t("fight.controls.notMyTurn")}
    >
      <TurnButton
        tone={mine ? "mine" : "off"}
        label={
          mine
            ? passing
              ? t("fight.controls.passing")
              : t("fight.controls.passTurn")
            : t("fight.turn.waiting")
        }
        {...(mine ? {} : { accessibleLabel: t("fight.controls.passTurn") })}
        pill={pill}
        icon="pass"
        remainingMs={remaining}
        totalMs={turnDurationMs}
        ring={mine || current?.side == null ? "white" : current.side}
        disabled={!mine || passing}
        onClick={onPassTurn}
        data={passing ? { "data-passing": "true" } : {}}
      />
    </div>
  );
}
