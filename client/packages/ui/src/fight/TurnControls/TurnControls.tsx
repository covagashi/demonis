import type { ReactElement } from "react";

import { Button } from "../../components/Button";
import { Tooltip } from "../../components/Tooltip";
import { HudTip } from "../../hud/HudTip";
import { t } from "../../i18n";
import { FightClock, useNow } from "../FightClock";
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
  /** Icono del arma equipada; `null` = puño. */
  weaponIcon?: string | null;
  /** El modo de interacción es `weapon`. */
  weaponActive: boolean;
  onPassTurn: () => void;
  /** Entra en modo `weapon` (o vuelve a `move` si ya lo estaba). */
  onWeapon: () => void;
}

function FistIcon(): ReactElement {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={styles.fist}>
      <path d="M5 8.5V6.2a1.4 1.4 0 0 1 2.8 0V8h.4V5.4a1.4 1.4 0 0 1 2.8 0V8h.4V5.9a1.4 1.4 0 0 1 2.8 0V8.6h.2a1.4 1.4 0 0 1 2.6.7v2.5a6 6 0 0 1-6 6H9.6A4.6 4.6 0 0 1 5 13.2Z" />
    </svg>
  );
}

/**
 * Turno (sprint 18, T5; maqueta v10 «Mi turno», abajo a la derecha del mundo): botón redondo
 * «Arma», reloj del turno con los segundos y «Pasar turno» (deshabilitado fuera de mi turno con el
 * tooltip «No es tu turno»; «Pasando…» con `passTurn` en cola).
 */
export function TurnControls({
  sessionId,
  myTurn,
  passing,
  turnStartedAt,
  turnDurationMs,
  now = Date.now,
  weaponIcon = null,
  weaponActive,
  onPassTurn,
  onWeapon,
}: TurnControlsProps): ReactElement {
  const running = turnStartedAt !== null && turnDurationMs !== null;
  const time = useNow(now, running);
  const remaining =
    turnStartedAt === null || turnDurationMs === null
      ? null
      : Math.max(0, turnStartedAt + turnDurationMs - time);
  const disabled = !myTurn || passing;
  const pass = (
    <Button
      variant="confirm"
      size="l"
      className={styles.pass}
      disabled={disabled}
      data-passing={passing || undefined}
      onClick={onPassTurn}
    >
      {passing ? t("fight.controls.passing") : t("fight.controls.passTurn")}
    </Button>
  );
  return (
    <div
      className={styles.controls}
      data-session={sessionId}
      data-fight="turn-controls"
      data-turn={myTurn ? "mine" : "other"}
    >
      <Tooltip
        content={
          <HudTip
            title={t("fight.controls.weapon")}
            detail={t("fight.controls.weaponHint")}
          />
        }
      >
        <button
          type="button"
          className={styles.weapon}
          aria-label={t("fight.controls.weapon")}
          aria-pressed={weaponActive}
          aria-disabled={!myTurn || undefined}
          onClick={() => {
            if (myTurn) onWeapon();
          }}
        >
          {weaponIcon === null ? (
            <FistIcon />
          ) : (
            <img className={styles.weaponIcon} src={weaponIcon} alt="" />
          )}
        </button>
      </Tooltip>
      <FightClock remainingMs={remaining} totalMs={turnDurationMs} />
      {myTurn ? (
        pass
      ) : (
        <Tooltip content={<HudTip title={t("fight.controls.notMyTurn")} />}>
          {pass}
        </Tooltip>
      )}
    </div>
  );
}
