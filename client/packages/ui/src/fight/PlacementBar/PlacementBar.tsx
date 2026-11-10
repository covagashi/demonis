import type { PlacementView } from "@dc/game-core";
import { type ReactElement, useRef } from "react";

import { Button } from "../../components/Button";
import { t } from "../../i18n";
import { FightClock, LeaveButton, useNow } from "../FightClock";
import { ChallengeList, type FightChallengeInfo } from "./ChallengeList";
import styles from "./PlacementBar.module.css";

export interface PlacementBarProps {
  sessionId: string;
  /** `selectPlacementView(state)`. */
  view: PlacementView;
  /** Duelo: sin cuenta atrás. */
  duel: boolean;
  /** Espectador: solo el reloj (estado deshabilitado). */
  spectator: boolean;
  /** El jugado ya está listo: el botón pasa a «No listo». */
  ready: boolean;
  /** Listo y faltan otros: «Esperando a los demás…». */
  waiting: boolean;
  /** Reloj de la sesión para la cuenta atrás; por defecto `Date.now`. */
  now?: () => number;
  challengeInfo?: (type: number) => FightChallengeInfo | undefined;
  /** «Ver el objetivo del reto» (`Gdi`, sprint 50 H43). */
  onShowChallengeTarget?: (type: number) => void;
  /** `fightReady` con el nuevo valor. */
  onReady: (ready: boolean) => void;
  /** Tras confirmar el `Dialog` «¿Abandonar el combate?»: `leaveFight`. */
  onLeave: () => void;
  /**
   * Opciones de la pelea (sprint 47, H20; `FightOptionButtons` del Flash): bloquear, solo grupo,
   * pedir ayuda y espectadores. Sin ella no salen los botones.
   */
  options?: PlacementOptions;
}

export type PlacementOptionId = "lock" | "partyOnly" | "help" | "spectators";

export interface PlacementOptions {
  state: Readonly<Record<PlacementOptionId, boolean>>;
  /** «Solo grupo» exige estar en un grupo. */
  inParty: boolean;
  onToggle: (option: PlacementOptionId) => void;
}

const OPTION_IDS: readonly PlacementOptionId[] = [
  "lock",
  "partyOnly",
  "help",
  "spectators",
];

/**
 * Colocación (sprint 18, T5; maqueta v10 «Colocación», que manda sobre el texto del sprint): abajo a
 * la derecha del mundo, la fila de retos, la bandera «Abandonar», el aviso «Esperando a los
 * demás…», la cuenta atrás redonda (oculta en duelo) y el botón «Listo» («No listo» si ya lo
 * está). El espectador solo ve el reloj.
 */
export function PlacementBar({
  sessionId,
  view,
  duel,
  spectator,
  ready,
  waiting,
  now = Date.now,
  challengeInfo,
  onShowChallengeTarget,
  onReady,
  onLeave,
  options,
}: PlacementBarProps): ReactElement {
  const counting = !duel && view.endsAt !== null;
  const time = useNow(now, counting);
  const remaining =
    counting && view.endsAt !== null ? Math.max(0, view.endsAt - time) : null;
  // Duración total para el anillo: la mayor que se ha visto (el `GJK` no llega a la UI).
  const total = useRef(0);
  if (remaining !== null && remaining > total.current) {
    total.current = remaining;
  }
  return (
    <div
      className={styles.bar}
      data-session={sessionId}
      data-fight="placement-bar"
      data-state={
        spectator
          ? "disabled"
          : waiting
            ? "waiting"
            : ready
              ? "ready"
              : "normal"
      }
    >
      <ChallengeList
        challenges={view.challenges}
        challengeInfo={challengeInfo}
        onShowTarget={onShowChallengeTarget}
        viewer="above"
      />
      {!spectator && (
        <div className={styles.flags}>
          {options !== undefined &&
            OPTION_IDS.map((id) => (
              <Button
                key={id}
                size="s"
                variant={options.state[id] ? "primary" : "secondary"}
                aria-pressed={options.state[id]}
                disabled={id === "partyOnly" && !options.inParty}
                data-fight-option={id}
                onClick={() => options.onToggle(id)}
              >
                {t(`fight.placement.option.${id}`)}
              </Button>
            ))}
          <LeaveButton onLeave={onLeave} />
        </div>
      )}
      {waiting && !spectator && (
        <p className={styles.waiting} role="status">
          {t("fight.placement.waiting")}
        </p>
      )}
      <div className={styles.row}>
        {!duel && (
          <FightClock
            remainingMs={remaining}
            totalMs={total.current > 0 ? total.current : null}
          />
        )}
        {!spectator && (
          <Button
            variant={ready ? "secondary" : "confirm"}
            size="l"
            className={ready ? styles.notReady : styles.ready}
            disabled={!view.canReady}
            aria-pressed={ready}
            onClick={() => onReady(!ready)}
          >
            {ready ? t("fight.placement.notReady") : t("fight.placement.ready")}
          </Button>
        )}
      </div>
    </div>
  );
}
