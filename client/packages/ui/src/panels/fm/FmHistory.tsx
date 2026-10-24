/**
 * Historial del taller moderno (sprint 26, T6). `selectFmView` da las entradas en orden
 * cronológico; aquí se invierten para que la más reciente quede arriba. Título en el color del
 * resultado (SC `--c-ok`, SN `--c-text`, EC `--c-danger`, rechazo `--c-text-muted`), deltas en
 * verde o rojo y la línea del pozo en `--c-text-muted`.
 */

import type { FmViewHistoryEntry } from "@dc/game-core";
import type { ReactElement } from "react";

import { t } from "../../i18n";
import styles from "./FmWindow.module.css";

export interface FmHistoryProps {
  /** En orden cronológico (como lo da el selector). */
  history: readonly FmViewHistoryEntry[];
  iconFor?: ((templateId: number) => string | null) | undefined;
}

type LineTone = "gain" | "loss" | "muted";

function lineTone(
  entry: FmViewHistoryEntry,
  line: string,
  index: number,
): LineTone {
  // La última línea de un intento es la del pozo; un rechazo solo trae el aviso.
  if (entry.tone === "refused" || index === entry.lines.length - 1)
    return "muted";
  return line.startsWith("-") ? "loss" : "gain";
}

export function FmHistory({ history, iconFor }: FmHistoryProps): ReactElement {
  const newestFirst = [...history].reverse();
  return (
    <ol
      className={styles.history}
      aria-label={t("panels.fm.historyList")}
      data-testid="fm-history"
    >
      {newestFirst.length === 0 && (
        <li className={styles.historyEmpty}>{t("panels.fm.historyEmpty")}</li>
      )}
      {newestFirst.map((entry) => {
        const url =
          entry.runeTemplate === null
            ? ""
            : (iconFor?.(entry.runeTemplate) ?? "");
        return (
          <li
            key={entry.id}
            className={styles.entry}
            data-tone={entry.tone}
            data-testid="fm-history-entry"
          >
            <div className={styles.entryHead}>
              <span className={styles.entryIcon}>
                {url !== "" && <img src={url} alt="" draggable={false} />}
              </span>
              <b className={styles.entryTitle}>{entry.title}</b>
            </div>
            {entry.lines.map((line, i) => (
              <p
                // biome-ignore lint/suspicious/noArrayIndexKey: líneas fijas de una entrada
                key={i}
                className={styles.entryLine}
                data-tone={lineTone(entry, line, i)}
              >
                {line}
              </p>
            ))}
          </li>
        );
      })}
    </ol>
  );
}
