/**
 * Tarjeta del apuntado de dos toques (sprint 55, T3; maqueta v17, estados `move` y `spell`). Sale
 * solo con el dedo, tras el primer toque en una casilla (`fightUi.aim`, que pone `WorldInput`):
 *
 * - Moverse: «Ir aquí», los PM del camino y los que quedan; «Ir · o toca otra vez».
 * - Hechizo o arma: el nombre, el objetivo con sus PV, el coste, el alcance y los efectos del grado
 *   (los mismos textos del lang que el aviso del PC, `FightHintLayer`); «Lanzar · o toca otra vez»,
 *   apagado con el motivo si no se puede lanzar en esa casilla.
 *
 * ✕ cancela (con un hechizo, también sale de él). Panel de cristal (usuario 13-nov-2026). Px CSS
 * del lienzo, como el resto de capas de `WorldHost`; se pega a los bordes del área del juego.
 */

import {
  type LangData,
  type SessionState,
  selectPlayedFighter,
} from "@dc/game-core";
import { t } from "@dc/ui";
import { type ReactElement, useMemo } from "react";

import { fightReasonText } from "../world/WorldInput";
import { spellFacts } from "./FightHintLayer";
import { timelineRows } from "./fighterData";
import { fightCommands, useFightUi } from "./fightUi";
import styles from "./TouchAimCard.module.css";

export interface TouchAimCardProps {
  state: SessionState | null;
  lang: LangData;
  /** Tamaño del área del juego en px CSS (para no sacar la tarjeta de ella). */
  getSize: () => { width: number; height: number };
}

/** Medidas de la maqueta (`.p-card`): 236 de ancho, a 36 del dedo y 40 por encima. */
const CARD_WIDTH = 236;
const CARD_HEIGHT = 150;
const GAP_X = 36;
const LIFT_Y = 40;
const MARGIN = 8;
/** Holgura del lado derecho para decidir si la tarjeta pasa a la izquierda (zona segura incluida). */
const FLIP_SLACK = 72;
/** Franja de arriba con la línea de turnos (móvil, maqueta v17 `.pstage .tl`): la tarjeta no la tapa. */
const TOP_RESERVE = 96;
/** Si no cabe encima, debajo del dedo a esta distancia. */
const DROP_Y = 30;

export function TouchAimCard({
  state,
  lang,
  getSize,
}: TouchAimCardProps): ReactElement | null {
  const ui = useFightUi();
  const aim =
    state !== null && ui.sessionId === state.sessionId ? ui.aim : null;
  const rows = useMemo(
    () => (state === null || aim === null ? [] : timelineRows(state, lang)),
    [state, lang, aim],
  );
  if (state === null || state.fight === null || aim === null) return null;

  let title: string;
  let subtitle: string | null = null;
  let hpRatio: number | null = null;
  const chips: { text: string; tone?: "mp" | "ap" }[] = [];
  let details: readonly string[] = [];
  let go: string;
  if (aim.kind === "move") {
    const cost = ui.pathCost ?? 0;
    const mp = selectPlayedFighter(state)?.mp ?? null;
    title = t("fight.aim.moveTitle");
    chips.push({ text: t("fight.aim.mp", { mp: cost }), tone: "mp" });
    if (mp !== null) {
      chips.push({
        text: t("fight.aim.mpLeft", { mp: Math.max(0, mp - cost) }),
      });
    }
    go = t("fight.aim.go");
  } else {
    const facts =
      aim.kind === "spell" && ui.mode.kind === "spell"
        ? spellFacts(state, lang, ui.mode.spellId)
        : null;
    title = facts?.name ?? t("fight.controls.weapon");
    if (facts?.ap != null) {
      chips.push({ text: t("fight.aim.ap", { ap: facts.ap }), tone: "ap" });
    }
    if (facts?.range != null) chips.push({ text: facts.range });
    details = facts?.effects ?? [];
    const row =
      aim.targetId === null
        ? undefined
        : rows.find((r) => r.id === aim.targetId);
    if (row !== undefined) {
      const known = !row.hidden && row.hp !== null && row.hpMax !== null;
      subtitle = row.hidden
        ? t("fight.aim.on", { name: "?" })
        : known
          ? t("fight.aim.onHp", {
              name: row.name,
              hp: row.hp ?? 0,
              hpMax: row.hpMax ?? 0,
            })
          : t("fight.aim.on", { name: row.name });
      if (known && (row.hpMax ?? 0) > 0) {
        hpRatio = Math.max(0, Math.min(1, (row.hp ?? 0) / (row.hpMax ?? 1)));
      }
    }
    go = t("fight.aim.cast");
  }

  const { width, height } = getSize();
  let x = aim.screen.x + GAP_X;
  if (width > 0 && x + CARD_WIDTH > width - FLIP_SLACK) {
    x = Math.max(MARGIN, aim.screen.x - GAP_X - CARD_WIDTH);
  }
  let y = aim.screen.y - LIFT_Y;
  if (y < TOP_RESERVE) y = aim.screen.y + DROP_Y;
  if (height > 0) y = Math.min(y, height - CARD_HEIGHT - MARGIN);
  y = Math.max(MARGIN, y);

  return (
    <div
      className={styles.card}
      data-world="touch-aim"
      data-kind={aim.kind}
      // La zona segura (isla, barra de inicio) solo la sabe el CSS: `clamp` la respeta.
      style={{
        left: `clamp(calc(var(--safe-left) + ${MARGIN}px), ${x}px, calc(100% - ${CARD_WIDTH} * var(--u) - var(--safe-right) - ${MARGIN}px))`,
        top: y,
      }}
      role="dialog"
      aria-label={title}
    >
      <h4 className={styles.title}>{title}</h4>
      {subtitle === null ? null : <p className={styles.sub}>{subtitle}</p>}
      {hpRatio === null ? null : (
        <div className={styles.hpBar}>
          <i style={{ width: `${Math.round(hpRatio * 100)}%` }} />
        </div>
      )}
      <div className={styles.cost}>
        {chips.map((c) => (
          <b key={c.text} data-tone={c.tone}>
            {c.text}
          </b>
        ))}
      </div>
      {details.map((d) => (
        <p key={d} className={styles.detail}>
          {d}
        </p>
      ))}
      {aim.reason === null ? null : (
        <p className={styles.reason}>{fightReasonText(aim.reason)}</p>
      )}
      <div className={styles.buttons}>
        <button
          type="button"
          className={styles.cancel}
          aria-label={t("fight.hint.cancel")}
          onClick={() => fightCommands.cancelAim?.()}
        >
          ✕
        </button>
        <button
          type="button"
          className={styles.go}
          data-tone={aim.kind === "move" ? "ok" : undefined}
          disabled={aim.reason !== null}
          onClick={() => fightCommands.confirmAim?.()}
        >
          {go}
        </button>
      </div>
    </div>
  );
}
