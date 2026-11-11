import type {
  FightResultBar,
  FightResultRow,
  FightResultView,
} from "@dc/game-core";
import type { ReactElement } from "react";

import { Button } from "../../components/Button";
import { Tooltip } from "../../components/Tooltip";
import { Window } from "../../components/Window";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import type { FightChallengeInfo } from "../PlacementBar/ChallengeList";
import {
  formatDuration,
  LootSlot,
  lootKeys,
  ResultChallenges,
} from "../shared/resultParts";
import styles from "./FightResultWindow.module.css";

export interface FightResultWindowProps {
  sessionId: string;
  /** `selectFightResultView(result, state, lang)`. */
  view: FightResultView;
  /** URL del icono de un objeto; `null` = sin icono. */
  itemIcon?: (templateId: number) => string | null;
  /** Nombre e icono de un reto (lang `fightChallenge`); sin él, `#<tipo>`. */
  challengeInfo?: (type: number) => FightChallengeInfo | undefined;
  /** Botón `-`: vuelve a la compacta. */
  onCompact: () => void;
  onClose: () => void;
  /**
   * «Repetir combate» de la maqueta v10. El protocolo no tiene esa acción: sin él, el botón sale
   * deshabilitado con su motivo.
   */
  onReplay?: () => void;
}

/** Hasta este número de objetos se pintan sueltos; el resto va en «+N». */
const MAX_LOOT = 8;

function Bar({
  bar,
  kind,
}: {
  bar: FightResultBar;
  kind: "xp" | "honour";
}): ReactElement {
  const span = Math.max(1, bar.max - bar.min);
  const pct = (v: number): number =>
    Math.min(100, Math.max(0, ((v - bar.min) / span) * 100));
  const end = pct(bar.value);
  const start = pct(bar.value - bar.gained);
  return (
    <div
      className={styles.bar}
      data-kind={kind}
      {...{
        role: "meter",
        "aria-valuenow": bar.value,
        "aria-valuemin": bar.min,
        "aria-valuemax": bar.max,
        "aria-label": t(
          kind === "xp" ? "fight.result.colXp" : "fight.result.colHonour",
        ),
      }}
    >
      <span className={styles.base} style={{ width: `${start}%` }} />
      <span
        className={styles.gain}
        style={{ left: `${start}%`, width: `${Math.max(0, end - start)}%` }}
      />
    </div>
  );
}

function ProgressCell({
  row,
  aggression,
}: {
  row: FightResultRow;
  aggression: boolean;
}): ReactElement {
  const bar = aggression ? row.honour : row.xp;
  const gained = bar?.gained ?? 0;
  if (
    bar === null ||
    (!aggression && gained <= 0 && row.guildXp <= 0 && row.mountXp <= 0)
  ) {
    return <span className={styles.none}>{t("fight.result.noXp")}</span>;
  }
  return (
    <div className={styles.progress}>
      <span className={styles.gainText}>
        {t(aggression ? "fight.result.honourGained" : "fight.result.xpGained", {
          amount: `${gained < 0 ? "−" : "+"}${formatNumber(Math.abs(gained))}`,
        })}
      </span>
      <Bar bar={bar} kind={aggression ? "honour" : "xp"} />
      {aggression && row.dishonour !== null && row.dishonour.gained !== 0 && (
        <span className={styles.extra}>
          {t("fight.result.dishonour", {
            amount: formatNumber(row.dishonour.gained),
          })}
        </span>
      )}
      {!aggression && (row.guildXp > 0 || row.mountXp > 0) && (
        <span className={styles.extra}>
          {[
            row.guildXp > 0 &&
              t("fight.result.guildXp", { amount: formatNumber(row.guildXp) }),
            row.mountXp > 0 &&
              t("fight.result.mountXp", { amount: formatNumber(row.mountXp) }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      )}
    </div>
  );
}

function Table({
  heading,
  rows,
  aggression,
  itemIcon,
}: {
  heading: string;
  rows: readonly FightResultRow[];
  aggression: boolean;
  itemIcon: FightResultWindowProps["itemIcon"];
}): ReactElement {
  return (
    <section className={styles.team} aria-label={heading} data-team={heading}>
      <h3 className={styles.heading}>{heading}</h3>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">{t("fight.result.colName")}</th>
            <th scope="col">
              {t(aggression ? "fight.result.colHonour" : "fight.result.colXp")}
            </th>
            <th scope="col">{t("fight.result.colKamas")}</th>
            <th scope="col">{t("fight.result.colLoot")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const shown = row.drops.slice(0, MAX_LOOT);
            const more = row.drops.length - shown.length;
            return (
              <tr
                key={row.id}
                className={styles.row}
                data-own={row.isMe || undefined}
                data-dead={row.dead || undefined}
              >
                <td>
                  <span className={styles.name}>{row.name}</span>
                  <span className={styles.sub}>
                    {t("fight.result.level", { level: row.level })}
                    {row.dead && ` · ${t("fight.result.dead")}`}
                  </span>
                </td>
                <td>
                  <ProgressCell row={row} aggression={aggression} />
                </td>
                <td className={styles.kamas}>
                  {row.kamas > 0
                    ? t("fight.result.kamas", {
                        amount: formatNumber(row.kamas),
                      })
                    : ""}
                </td>
                <td>
                  <div className={styles.loot}>
                    {shown.map((drop, i) => (
                      <LootSlot
                        key={lootKeys(shown)[i]}
                        drop={drop}
                        {...(itemIcon === undefined ? {} : { itemIcon })}
                      />
                    ))}
                    {more > 0 && (
                      <span className={styles.more}>
                        {t("fight.result.lootMore", { count: more })}
                      </span>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/** Resultado completo de la pelea (sprint 18, T6; `Window` de 640 × 420; `GameResult` del Flash). */
export function FightResultWindow({
  sessionId,
  view,
  itemIcon,
  challengeInfo,
  onCompact,
  onClose,
  onReplay,
}: FightResultWindowProps): ReactElement {
  const time = formatDuration(view.durationMs);
  const summary = view.aggression
    ? t("fight.result.aggression", { time })
    : !view.won && view.me !== null && view.energyLost !== null
      ? // `Im034;<energía>` antes del `GE` (maqueta v10).
        t("fight.result.lostEnergy", { time, energy: view.energyLost })
      : t(
          view.won
            ? "fight.result.won"
            : view.me === null
              ? "fight.result.over"
              : "fight.result.lost",
          { time },
        );
  return (
    <Window
      id="fight-result"
      title={t(view.won ? "fight.result.victory" : "fight.result.defeat")}
      {...(view.won ? {} : { tone: "danger" as const })}
      width={640}
      height={420}
      onClose={onClose}
      initialFocus="[data-initial-focus]"
      footer={
        <>
          <span className={styles.compact}>
            <Button
              variant="secondary"
              size="s"
              aria-label={t("fight.result.compact")}
              title={t("fight.result.compact")}
              onClick={onCompact}
              icon={
                <svg
                  viewBox="0 0 12 12"
                  width="12"
                  height="12"
                  aria-hidden="true"
                >
                  <path
                    d="M2 6h8"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              }
            />
          </span>
          <Tooltip
            content={t("fight.result.replayDisabled")}
            disabled={onReplay !== undefined}
          >
            <span className={styles.replay}>
              <Button
                variant="secondary"
                disabled={onReplay === undefined}
                {...(onReplay === undefined ? {} : { onClick: onReplay })}
              >
                {t("fight.result.replay")}
              </Button>
            </span>
          </Tooltip>
          <Button variant="primary" onClick={onClose} data-initial-focus="">
            {t("fight.result.close")}
          </Button>
        </>
      }
    >
      <div
        className={styles.content}
        data-session={sessionId}
        data-fight="result-window"
        data-won={view.won || undefined}
      >
        <p className={styles.summary}>
          {summary}
          {view.stars !== null && view.stars > 0 && (
            <span className={styles.stars}>
              {" "}
              {t("fight.result.stars", { stars: formatNumber(view.stars) })}
            </span>
          )}
        </p>
        <ResultChallenges
          challenges={view.challenges}
          challengeInfo={challengeInfo}
        />
        {view.winners.length > 0 && (
          <Table
            heading={t("fight.result.winners")}
            rows={view.winners}
            aggression={view.aggression}
            itemIcon={itemIcon}
          />
        )}
        {view.losers.length > 0 && (
          <Table
            heading={t("fight.result.losers")}
            rows={view.losers}
            aggression={view.aggression}
            itemIcon={itemIcon}
          />
        )}
      </div>
    </Window>
  );
}
