import type { PlacementView } from "@dc/game-core";
import { type ReactElement, useRef, useState } from "react";

import { Button } from "../../components/Button";
import { Tooltip } from "../../components/Tooltip";
import { HudTip } from "../../hud/HudTip";
import { t } from "../../i18n";
import { FightClock, LeaveButton, useNow } from "../FightClock";
import styles from "./PlacementBar.module.css";

/** Datos de un reto para su tarjeta y su tooltip (lang `challenges`, lo resuelve la app). */
export interface FightChallengeInfo {
  name: string;
  objective: string;
  /** URL del icono; si falta, iniciales del nombre. */
  icon?: string | null;
}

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
 * Retos de la pelea (`Gd`): icono, nombre, objetivo y bonus; en verde o rojo según `GdOK`/`GdKO`.
 * Lo usan la colocación y, desde el sprint 47 (H70), el HUD del turno.
 */
export function ChallengeList({
  challenges,
  challengeInfo,
}: {
  challenges: PlacementView["challenges"];
  challengeInfo?:
    | ((type: number) => FightChallengeInfo | undefined)
    | undefined;
}): ReactElement | null {
  if (challenges.length === 0) return null;
  return (
    <ul
      className={styles.challenges}
      aria-label={t("fight.placement.challenges")}
    >
      {challenges.map((challenge) => {
        const info = challengeInfo?.(challenge.type);
        const name = info?.name ?? `#${challenge.type}`;
        return (
          <li key={challenge.type}>
            <Tooltip
              content={
                <HudTip
                  title={name}
                  detail={
                    <>
                      {info?.objective ?? ""}
                      <br />
                      {t("fight.placement.challengeBonus", {
                        xp: challenge.xpBonus,
                        drop: challenge.dropBonus,
                      })}
                    </>
                  }
                />
              }
            >
              <span
                className={styles.challenge}
                data-status={challenge.status}
                aria-label={name}
                role="img"
              >
                <ChallengeIcon icon={info?.icon} name={name} />
              </span>
            </Tooltip>
          </li>
        );
      })}
    </ul>
  );
}

function initials(name: string): string {
  const words = name.split(/\s+/).filter((w) => w !== "");
  return words
    .slice(0, 2)
    .map((w) => Array.from(w)[0] ?? "")
    .join("")
    .toUpperCase();
}

function ChallengeIcon({
  icon,
  name,
}: {
  icon: string | null | undefined;
  name: string;
}): ReactElement {
  const [failed, setFailed] = useState(false);
  if (icon === undefined || icon === null || failed) {
    return <span className={styles.challengeInitials}>{initials(name)}</span>;
  }
  return (
    <img
      className={styles.challengeIcon}
      src={icon}
      alt=""
      draggable={false}
      onError={() => setFailed(true)}
    />
  );
}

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
