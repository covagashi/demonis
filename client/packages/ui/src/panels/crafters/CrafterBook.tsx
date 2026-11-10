/**
 * Libro de artesanos (sprint 48, H39). AS2 `graphics/gapi/ui/CrafterList.as` y `CrafterCard.as`:
 * desplegable de oficios (el primero se pide al abrir), tabla con nombre, nivel, territorio,
 * coordenadas, en taller, de pago y casillas mínimas, y ficha del artesano con «Mensaje privado» y
 * «Localizar» (pone la bandera en sus coordenadas; solo si el mapa es conocido). Presentacional:
 * recibe `selectCrafterBook` y llama a `onPickJob` (`findCrafters`), `onWhisper`, `onLocate` y
 * `onClose` (`leaveExchange`).
 */

import type { CrafterBookView, CrafterRow } from "@dc/game-core";
import { type ReactElement, useEffect, useState } from "react";

import { Button } from "../../components/Button";
import { Select } from "../../components/Select";
import { Window } from "../../components/Window";
import { t } from "../../i18n";
import styles from "./CrafterBook.module.css";

export interface CrafterBookProps {
  view: CrafterBookView;
  onPickJob: (jobId: number) => void;
  onWhisper: (name: string) => void;
  onLocate: (coords: { x: number; y: number }) => void;
  onClose: () => void;
}

const yesNo = (value: boolean): string =>
  t(value ? "panels.crafters.yes" : "panels.crafters.no");

function CrafterCard({
  row,
  onWhisper,
  onLocate,
  onClose,
}: {
  row: CrafterRow;
  onWhisper: (name: string) => void;
  onLocate: (coords: { x: number; y: number }) => void;
  onClose: () => void;
}): ReactElement {
  const coords = row.coords;
  return (
    <Window
      id="crafter-card"
      title={t("panels.crafters.card.title")}
      width={320}
      initialPosition={{ x: 760, y: 110 }}
      onClose={onClose}
    >
      <div className={styles.card} data-testid="crafter-card">
        <h4>{row.name}</h4>
        <p className={styles.cardJob}>
          {row.jobName} ·{" "}
          {t("panels.crafters.card.level", { level: row.level })}
        </p>
        <dl className={styles.facts}>
          <dt>{t("panels.crafters.card.zone")}</dt>
          <dd>{row.zone ?? t("panels.crafters.card.noZone")}</dd>
          <dt>{t("panels.crafters.col.coords")}</dt>
          <dd>{coords === null ? "-" : `${coords.x},${coords.y}`}</dd>
          <dt>{t("panels.crafters.col.workshop")}</dt>
          <dd>{yesNo(row.inWorkshop)}</dd>
        </dl>
        <h5>{t("panels.crafters.card.options")}</h5>
        <dl className={styles.facts}>
          <dt>{t("panels.crafters.col.notFree")}</dt>
          <dd>{yesNo(row.notFree)}</dd>
          <dt>{t("panels.crafters.card.freeIfFailed")}</dt>
          <dd>{yesNo(row.freeIfFailed)}</dd>
          <dt>{t("panels.crafters.card.noResources")}</dt>
          <dd>{yesNo(row.resourcesNeeded)}</dd>
          <dt>{t("panels.crafters.col.minSlots")}</dt>
          <dd>{row.minSlots}</dd>
        </dl>
        <div className={styles.actions}>
          <Button size="s" onClick={() => onWhisper(row.name)}>
            {t("panels.crafters.card.whisper")}
          </Button>
          {coords !== null && (
            <Button size="s" onClick={() => onLocate(coords)}>
              {t("panels.crafters.card.locate")}
            </Button>
          )}
          <Button size="s" variant="ghost" onClick={onClose}>
            {t("panels.crafters.close")}
          </Button>
        </div>
      </div>
    </Window>
  );
}

export function CrafterBook({
  view,
  onPickJob,
  onWhisper,
  onLocate,
  onClose,
}: CrafterBookProps): ReactElement {
  const [cardId, setCardId] = useState<number | null>(null);
  const first = view.jobs[0]?.id;
  // El Flash pide el primer oficio al abrir (`CrafterList.updateJobs`).
  useEffect(() => {
    if (view.jobId === null && first !== undefined) onPickJob(first);
  }, [view.jobId, first, onPickJob]);
  const card = view.rows.find((r) => r.playerId === cardId) ?? null;
  return (
    <>
      <Window
        id="crafter-book"
        title={t("panels.crafters.title")}
        width={640}
        height={460}
        initialPosition={{ x: 110, y: 90 }}
        onClose={onClose}
      >
        <div className={styles.root}>
          <Select
            label={t("panels.crafters.job")}
            inline
            options={view.jobs.map((j) => ({
              value: String(j.id),
              label: j.name,
            }))}
            value={
              view.jobId === null
                ? (first ?? "").toString()
                : String(view.jobId)
            }
            onValueChange={(value) => {
              setCardId(null);
              onPickJob(Number(value));
            }}
          />
          <div className={styles.tableBox}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{t("panels.crafters.col.name")}</th>
                  <th>{t("panels.crafters.col.level")}</th>
                  <th>{t("panels.crafters.col.zone")}</th>
                  <th>{t("panels.crafters.col.coords")}</th>
                  <th>{t("panels.crafters.col.workshop")}</th>
                  <th>{t("panels.crafters.col.notFree")}</th>
                  <th>{t("panels.crafters.col.minSlots")}</th>
                </tr>
              </thead>
              <tbody>
                {view.rows.map((row) => (
                  <tr
                    key={row.playerId}
                    data-testid="crafter-row"
                    data-selected={row.playerId === cardId || undefined}
                    tabIndex={0}
                    onClick={() => setCardId(row.playerId)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") setCardId(row.playerId);
                    }}
                  >
                    <td>{row.name}</td>
                    <td>{row.level}</td>
                    <td>{row.zone ?? "-"}</td>
                    <td>
                      {row.coords === null
                        ? "-"
                        : `${row.coords.x},${row.coords.y}`}
                    </td>
                    <td>{yesNo(row.inWorkshop)}</td>
                    <td>{yesNo(row.notFree)}</td>
                    <td>{row.minSlots}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {view.rows.length === 0 && (
              <p className={styles.empty} role="status">
                {t("panels.crafters.empty")}
              </p>
            )}
          </div>
          <div className={styles.footer}>
            <Button size="s" onClick={onClose}>
              {t("panels.crafters.close")}
            </Button>
          </div>
        </div>
      </Window>
      {card !== null && (
        <CrafterCard
          row={card}
          onWhisper={onWhisper}
          onLocate={onLocate}
          onClose={() => setCardId(null)}
        />
      )}
    </>
  );
}
