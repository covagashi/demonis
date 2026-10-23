/**
 * Ventana de zaap y zaapi (sprint 24, T7; `WC`/`Wc`, `WU`/`Wu`, `WV`/`Wv`). Presentacional: recibe
 * la vista de `selectZaapView` y solo llama a `onTravel` (`useZaap`/`useZaapi`) y `onClose`
 * (`closeZaap`). La lista usa el `List` virtualizado del sistema de diseño (el mismo que el resto
 * de paneles, aunque aquí sea corta). El mapa actual y los destinos sin kamas no se pueden
 * activar; la fila del destino guardado lleva una casa.
 */

import type { ZaapRow, ZaapView } from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { Button } from "../../components/Button";
import { List, type ListKey } from "../../components/List";
import { Window } from "../../components/Window";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import styles from "./ZaapWindow.module.css";

export interface ZaapWindowProps {
  view: ZaapView;
  /** Viaja al mapa (la app manda `useZaap` o `useZaapi` según el tipo). */
  onTravel: (mapId: number) => void;
  /** «Cerrar», «x» y Esc: la app manda `closeZaap`. */
  onClose: () => void;
}

/** Minúsculas y sin tildes, para buscar «ecaflip» en «Ecaflipus». */
function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es");
}

function KamasIcon(): ReactElement {
  return (
    <svg viewBox="0 0 20 20" className={styles.kamasIcon} aria-hidden="true">
      <circle cx="10" cy="10" r="8.2" fill="currentColor" />
      <path
        d="M7.4 5.6v8.8M12.8 5.6 8 10l5 4.4"
        fill="none"
        stroke="var(--c-parch-100)"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function HouseIcon(): ReactElement {
  return (
    <svg viewBox="0 0 20 20" className={styles.house} aria-hidden="true">
      <path d="M10 2.6 2.4 9.4h2.2V17h4v-4.6h2.8V17h4V9.4h2.2Z" />
    </svg>
  );
}

export function ZaapWindow({
  view,
  onTravel,
  onClose,
}: ZaapWindowProps): ReactElement {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<ReadonlySet<ListKey>>(
    () => new Set(),
  );
  const blocked = view.pending !== null;
  const needle = fold(query.trim());
  const rows = view.rows.filter(
    (row) => needle === "" || fold(row.name).includes(needle),
  );
  const chosen = view.rows.find((row) => selected.has(row.mapId));
  const canTravel = (row: ZaapRow | undefined): row is ZaapRow =>
    row !== undefined && !blocked && !row.current && row.affordable;
  const noKamas = chosen !== undefined && !chosen.current && !chosen.affordable;
  const title = t(
    view.kind === "zaap" ? "panels.zaap.title" : "panels.zaap.titleZaapi",
  );
  const onlyCurrent = view.rows.every((row) => row.current);

  const travel = (row: ZaapRow | undefined): void => {
    if (canTravel(row)) onTravel(row.mapId);
  };

  return (
    <Window
      id="zaap"
      title={title}
      width={420}
      height={520}
      initialPosition={{ x: 430, y: 80 }}
      onClose={onClose}
      initialFocus='input[type="search"]'
    >
      <div className={styles.root}>
        {view.error !== null && (
          <p className={styles.error} role="alert">
            {view.error}
          </p>
        )}
        <input
          type="search"
          className={styles.search}
          placeholder={t("panels.zaap.search")}
          aria-label={t("panels.zaap.search")}
          value={query}
          disabled={blocked}
          onChange={(event) => setQuery(event.target.value)}
        />
        {onlyCurrent && rows.length > 0 && (
          <p className={styles.note} role="status">
            {t("panels.zaap.empty")}
          </p>
        )}
        <div
          className={styles.listBox}
          data-locked={blocked || undefined}
          aria-busy={blocked || undefined}
        >
          <List<ZaapRow>
            ariaLabel={t("panels.zaap.list")}
            items={rows}
            getKey={(row) => row.mapId}
            rowHeight={40}
            selectionMode="single"
            selected={selected}
            onSelectionChange={setSelected}
            onActivate={travel}
            emptyText={
              view.rows.length === 0
                ? t("panels.zaap.empty")
                : t("panels.zaap.noMatch")
            }
            renderRow={(row) => (
              <div
                className={styles.row}
                data-testid="zaap-row"
                data-disabled={row.current || !row.affordable || undefined}
              >
                <span className={styles.name}>
                  {row.isSave && (
                    <span title={t("panels.zaap.saved")}>
                      <HouseIcon />
                    </span>
                  )}
                  <span className={styles.nameText}>{row.name}</span>
                  {row.coords !== "" && (
                    <small className={styles.coords}>{row.coords}</small>
                  )}
                </span>
                {row.current ? (
                  <span className={styles.here}>{t("panels.zaap.here")}</span>
                ) : (
                  <span
                    className={styles.cost}
                    data-short={!row.affordable || undefined}
                  >
                    {formatNumber(row.cost)}
                    <KamasIcon />
                  </span>
                )}
              </div>
            )}
          />
        </div>
        <div className={styles.foot}>
          <span className={styles.kamas} role="status">
            {blocked ? (
              t("panels.zaap.traveling")
            ) : (
              <>
                {t("panels.zaap.kamas")} <b>{formatNumber(view.kamas)}</b>
              </>
            )}
          </span>
          <Button
            variant="primary"
            disabled={!canTravel(chosen)}
            title={noKamas ? t("panels.zaap.noKamas") : undefined}
            onClick={() => travel(chosen)}
          >
            {t("panels.zaap.travel")}
          </Button>
          <Button onClick={onClose}>{t("panels.zaap.close")}</Button>
        </div>
      </div>
    </Window>
  );
}
