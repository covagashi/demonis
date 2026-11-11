import type { FightResultView } from "@dc/game-core";
import type { CSSProperties, ReactElement } from "react";

import { formatNumber } from "../../format";
import { t } from "../../i18n";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "../../scale";
import type { FightChallengeInfo } from "../PlacementBar/ChallengeList";
import {
  KamasIcon,
  LootSlot,
  lootKeys,
  ResultChallenges,
  XpIcon,
} from "../shared/resultParts";
import styles from "./FightResultCompact.module.css";

export interface FightResultCompactProps {
  sessionId: string;
  /** `selectFightResultView(result, state, lang)`; usa `title` y `me`. */
  view: FightResultView;
  itemIcon?: (templateId: number) => string | null;
  /** Nombre e icono de un reto (lang `fightChallenge`); sin él, `#<tipo>`. */
  challengeInfo?: (type: number) => FightChallengeInfo | undefined;
  /** Botón `+`: abre la completa. */
  onExpand: () => void;
  onClose: () => void;
}

/** Medidas del Flash (`GameResultLight`), en unidades lógicas 1:1. */
const WIDTH = 392;
const HEIGHT = 82;
/** Con retos, una fila más bajo las cajas para «Bonus de retos». */
const CHALLENGES_ROW = 28;
const LOOT_SLOTS = 4;

/** Con más de 10 caracteres el Flash baja el texto a 9 px. */
function amountStyle(text: string): CSSProperties | undefined {
  return text.length > 9 ? { fontSize: "calc(9 * var(--u))" } : undefined;
}

/**
 * Resultado compacto de Demonis (sprint 18, T6; 392 × 82): título, botones `+` y cerrar, cajas
 * de experiencia y kamas del propio y hasta cuatro objetos. Centrado en horizontal y a
 * `y = max(12, min(alto - 94, 280))`.
 */
export function FightResultCompact({
  sessionId,
  view,
  itemIcon,
  challengeInfo,
  onExpand,
  onClose,
}: FightResultCompactProps): ReactElement {
  const me = view.me;
  const xp = formatNumber(me?.xp ?? 0);
  const kamas = formatNumber(me?.kamas ?? 0);
  const drops = me?.drops.slice(0, LOOT_SLOTS) ?? [];
  const height = HEIGHT + (view.challenges.length > 0 ? CHALLENGES_ROW : 0);
  const top = Math.max(12, Math.min(CANVAS_HEIGHT - height - 12, 280));
  return (
    <section
      className={styles.panel}
      data-session={sessionId}
      data-fight="result-compact"
      aria-label={view.title}
      style={{
        left: `calc(${(CANVAS_WIDTH - WIDTH) / 2} * var(--u))`,
        top: `calc(${top} * var(--u))`,
        width: `calc(${WIDTH} * var(--u))`,
        height: `calc(${height} * var(--u))`,
      }}
    >
      <h2 className={styles.title}>{view.title}</h2>
      <button
        type="button"
        className={`${styles.button} ${styles.expand}`}
        aria-label={t("fight.result.expand")}
        onClick={onExpand}
      >
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <path d="M6 2v8M2 6h8" />
        </svg>
      </button>
      <button
        type="button"
        className={`${styles.button} ${styles.close}`}
        aria-label={t("fight.result.close")}
        onClick={onClose}
      >
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2.5 2.5 9.5 9.5M9.5 2.5 2.5 9.5" />
        </svg>
      </button>
      <div className={styles.content}>
        <div
          className={`${styles.box} ${styles.xp}`}
          data-box="xp"
          {...{ role: "group", "aria-label": t("fight.result.xpBox") }}
        >
          <span className={styles.amount} style={amountStyle(xp)}>
            {xp}
          </span>
          <span className={styles.boxIcon}>
            <XpIcon />
          </span>
        </div>
        <div
          className={`${styles.box} ${styles.kamas}`}
          data-box="kamas"
          {...{ role: "group", "aria-label": t("fight.result.kamasBox") }}
        >
          <span className={styles.amount} style={amountStyle(kamas)}>
            {kamas}
          </span>
          <span className={styles.boxIcon}>
            <KamasIcon />
          </span>
        </div>
        <div className={styles.loot} data-loot="">
          {drops.map((drop, i) => (
            <LootSlot
              key={lootKeys(drops)[i]}
              drop={drop}
              {...(itemIcon === undefined ? {} : { itemIcon })}
            />
          ))}
        </div>
        <div className={styles.challenges}>
          <ResultChallenges
            challenges={view.challenges}
            challengeInfo={challengeInfo}
            compact
          />
        </div>
      </div>
    </section>
  );
}
