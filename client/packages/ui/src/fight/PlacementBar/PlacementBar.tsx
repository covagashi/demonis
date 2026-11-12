import type { PlacementView } from "@dc/game-core";
import { type ReactElement, type ReactNode, useRef } from "react";

import { t } from "../../i18n";
import {
  FightActionRow,
  type FightIconName,
  FightSquareButton,
} from "../FightActions";
import { LeaveButton, useNow } from "../FightClock";
import { TurnButton } from "../TurnButton";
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
  /** `fightReady` con el nuevo valor. */
  onReady: (ready: boolean) => void;
  /** Tras confirmar el `Dialog` «¿Abandonar el combate?»: `leaveFight`. */
  onLeave: () => void;
  /**
   * Opciones de la pelea (sprint 47, H20; `FightOptionButtons` del Flash): bloquear, solo grupo,
   * pedir ayuda y espectadores. Sin ella no salen los botones.
   */
  options?: PlacementOptions;
  /** Botones cuadrados de la app al final de la fila (modo táctico, rejilla...; `FightOptionsButton`). */
  extra?: ReactNode;
}

export type PlacementOptionId = "lock" | "partyOnly" | "help" | "spectators";

export interface PlacementOptions {
  state: Readonly<Record<PlacementOptionId, boolean>>;
  /** «Solo grupo» exige estar en un grupo. */
  inParty: boolean;
  onToggle: (option: PlacementOptionId) => void;
}

const OPTIONS: readonly { id: PlacementOptionId; icon: FightIconName }[] = [
  { id: "lock", icon: "lock" },
  { id: "partyOnly", icon: "party" },
  { id: "help", icon: "help" },
  { id: "spectators", icon: "eye" },
];

/**
 * Colocación (sprint 54, maqueta v16b «Colocación»): abajo a la izquierda, sobre la barra, la
 * pastilla «Abandonar» y los botones cuadrados de Bloquear, Solo grupo, Pedir ayuda y Espectadores
 * (naranjas si están activos) más los de la app; abajo a la derecha, el botón redondo verde «Listo»
 * («No listo» si ya lo está) con la cuenta atrás como anillo y la pastilla «Colocación · 28 s» (sin
 * segundos en duelo; «Esperando a los demás…» si ya está listo y faltan otros). El espectador solo
 * ve el reloj. Los retos van en la columna de estado (`FightStatus`).
 */
export function PlacementBar({
  sessionId,
  view,
  duel,
  spectator,
  ready,
  waiting,
  now = Date.now,
  onReady,
  onLeave,
  options,
  extra,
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
  const seconds = remaining === null ? null : Math.ceil(remaining / 1000);
  const pill =
    waiting && !spectator
      ? t("fight.placement.waiting")
      : seconds === null
        ? t("fight.turn.placement")
        : t("fight.turn.pill", { who: t("fight.turn.placement"), seconds });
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
      {(!spectator || extra !== undefined) && (
        <FightActionRow>
          {!spectator && <LeaveButton onLeave={onLeave} />}
          {!spectator &&
            options !== undefined &&
            OPTIONS.map(({ id, icon }) => (
              <FightSquareButton
                key={id}
                icon={icon}
                label={t(`fight.placement.option.${id}`)}
                pressed={options.state[id]}
                disabled={id === "partyOnly" && !options.inParty}
                onClick={() => options.onToggle(id)}
                data={{ "data-fight-option": id }}
              />
            ))}
          {extra}
        </FightActionRow>
      )}
      <div className={styles.turn}>
        {spectator ? (
          <TurnButton
            tone="off"
            label={t("fight.turn.spectator")}
            pill={pill}
            icon="check"
            remainingMs={remaining}
            totalMs={total.current > 0 ? total.current : null}
            clock={!duel}
            disabled
          />
        ) : (
          <TurnButton
            tone={ready ? "off" : "ready"}
            label={
              ready ? t("fight.placement.notReady") : t("fight.placement.ready")
            }
            pill={pill}
            pillStatus={waiting}
            icon="check"
            remainingMs={remaining}
            totalMs={total.current > 0 ? total.current : null}
            clock={!duel}
            disabled={!view.canReady}
            pressed={ready}
            onClick={() => onReady(!ready)}
          />
        )}
      </div>
    </div>
  );
}
