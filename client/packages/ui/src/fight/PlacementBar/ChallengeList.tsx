import type { PlacementView } from "@dc/game-core";
import { type ReactElement, useRef, useState } from "react";

import { Button } from "../../components/Button";
import { Tooltip } from "../../components/Tooltip";
import { HudTip } from "../../hud/HudTip";
import { t } from "../../i18n";
import styles from "./ChallengeList.module.css";

/** Datos de un reto para su tarjeta y su tooltip (lang `fightChallenge`, lo resuelve la app). */
export interface FightChallengeInfo {
  name: string;
  /** Objetivo con `%1` ya sustituido por el luchador objetivo («Nombre (Nv. 12)»). */
  objective: string;
  /** URL del icono (`icons/challenges/<g>.svg`); si falta, iniciales del nombre. */
  icon?: string | null;
}

type Challenge = PlacementView["challenges"][number];

/** Pausa del Flash entre dos «Ver el objetivo» (`FightChallengeViewer.as`, `_lastShowAsk`). */
export const SHOW_TARGET_COOLDOWN_MS = 1000;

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

const STATUS_KEY = {
  running: "fight.challenge.running",
  ok: "fight.challenge.statusOk",
  ko: "fight.challenge.statusKo",
} as const;

/**
 * Ficha de un reto (`FightChallengeViewer.as`): «Reto actual...», nombre, objetivo, bonus de XP y
 * de botín (base más grupo, con el desglose al pasar el ratón), estado y «Ver el objetivo del reto»
 * si el reto tiene objetivo (`showTarget`) y sigue en curso. Al pedir el objetivo se cierra.
 */
function ChallengeViewer({
  challenge,
  info,
  onShowTarget,
  onClose,
}: {
  challenge: Challenge;
  info: FightChallengeInfo | undefined;
  onShowTarget?: ((type: number) => void) | undefined;
  onClose: () => void;
}): ReactElement {
  const name = info?.name ?? `#${challenge.type}`;
  const lastAsk = useRef(Number.NEGATIVE_INFINITY);
  const canView =
    onShowTarget !== undefined &&
    challenge.targetId !== null &&
    challenge.status === "running";
  return (
    <section
      className={styles.viewer}
      data-fight="challenge-viewer"
      data-status={challenge.status}
      aria-label={t("fight.challenge.current")}
    >
      <header className={styles.viewerHead}>
        <span className={styles.viewerTitle}>
          {t("fight.challenge.current")}
        </span>
        <button
          type="button"
          className={styles.viewerClose}
          aria-label={t("fight.challenge.close")}
          onClick={onClose}
        >
          ×
        </button>
      </header>
      <b className={styles.viewerName}>{name}</b>
      {info?.objective ? (
        <p className={styles.viewerText}>{info.objective}</p>
      ) : null}
      <dl className={styles.viewerBonus}>
        <Tooltip
          content={
            <HudTip
              title={t("fight.challenge.xp")}
              detail={t("fight.challenge.bonusDetail", {
                base: challenge.xpBonus,
                group: 0,
              })}
            />
          }
        >
          <div data-bonus="xp">
            <dt>{t("fight.challenge.xp")}</dt>
            <dd>+{challenge.xpBonus} %</dd>
          </div>
        </Tooltip>
        <Tooltip
          content={
            <HudTip
              title={t("fight.challenge.drop")}
              detail={t("fight.challenge.bonusDetail", {
                base: challenge.dropBonus,
                group: 0,
              })}
            />
          }
        >
          <div data-bonus="drop">
            <dt>{t("fight.challenge.drop")}</dt>
            <dd>+{challenge.dropBonus} %</dd>
          </div>
        </Tooltip>
      </dl>
      <p className={styles.viewerStatus} data-status={challenge.status}>
        {t(STATUS_KEY[challenge.status])}
      </p>
      {canView && (
        <Button
          size="s"
          variant="secondary"
          data-fight="challenge-target"
          title={t("fight.challenge.viewTarget")}
          onClick={() => {
            const now = Date.now();
            if (now - lastAsk.current < SHOW_TARGET_COOLDOWN_MS) return;
            lastAsk.current = now;
            onShowTarget?.(challenge.type);
            onClose();
          }}
        >
          {t("fight.challenge.viewTargetShort")}
        </Button>
      )}
    </section>
  );
}

/**
 * Retos de la pelea (`Gd`): icono, nombre, objetivo y bonus; en verde o rojo según `GdOK`/`GdKO`.
 * Lo usan la colocación y, desde el sprint 47 (H70), el HUD del turno. Desde el sprint 50 (H43)
 * pulsar uno abre su ficha (`viewer` dice hacia dónde: debajo arriba a la izquierda, encima en la
 * barra de colocación). Desde el sprint 54 (T7) va como chips en la columna de estado (`FightStatus`).
 */
export function ChallengeList({
  challenges,
  challengeInfo,
  onShowTarget,
  viewer = "below",
  variant = "icon",
}: {
  challenges: PlacementView["challenges"];
  challengeInfo?:
    | ((type: number) => FightChallengeInfo | undefined)
    | undefined;
  onShowTarget?: ((type: number) => void) | undefined;
  viewer?: "below" | "above";
  /**
   * `icon` (por defecto): cuadrado con el icono. `chip` (sprint 54, maqueta v16b `.cards .chip`):
   * chip de la columna de estado con «Reto: <nombre>» y el bonus en una pastilla naranja.
   */
  variant?: "icon" | "chip";
}): ReactElement | null {
  const [open, setOpen] = useState<number | null>(null);
  if (challenges.length === 0) return null;
  const opened = challenges.find((c) => c.type === open);
  return (
    <div
      className={styles.challengeBox}
      data-viewer={viewer}
      data-variant={variant}
    >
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
                <button
                  type="button"
                  className={
                    variant === "chip" ? styles.chip : styles.challenge
                  }
                  data-status={challenge.status}
                  data-challenge={challenge.type}
                  aria-label={name}
                  aria-expanded={open === challenge.type}
                  onClick={() =>
                    setOpen((v) =>
                      v === challenge.type ? null : challenge.type,
                    )
                  }
                >
                  {variant === "chip" ? (
                    <>
                      <span className={styles.chipIcon}>
                        <ChallengeIcon icon={info?.icon} name={name} />
                      </span>
                      <span>{t("fight.challenge.chip", { name })}</span>
                      <span className={styles.chipBonus}>
                        {challenge.xpBonus === challenge.dropBonus
                          ? t("fight.challenge.chipBonus", {
                              bonus: challenge.xpBonus,
                            })
                          : t("fight.challenge.chipBonusSplit", {
                              xp: challenge.xpBonus,
                              drop: challenge.dropBonus,
                            })}
                      </span>
                    </>
                  ) : (
                    <ChallengeIcon icon={info?.icon} name={name} />
                  )}
                </button>
              </Tooltip>
            </li>
          );
        })}
      </ul>
      {opened !== undefined && (
        <ChallengeViewer
          challenge={opened}
          info={challengeInfo?.(opened.type)}
          onShowTarget={onShowTarget}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
