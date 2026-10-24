/**
 * «Mis ventas» del mercadillo (sprint 25, T7): ventana aparte, como la de la maqueta aprobada v14
 * (`comercio.js`, `stats(null)`), con el historial `YHV` de Demonis
 * (`feature/hdv/HdvHistoryProtocol.java:15-33`, `HdvSaleStore.java:124-135`): 12 filas por página
 * con objeto, cantidad, kamas cobradas y fecha local, «Anterior» y «Siguiente» (este según `more`)
 * y la nota «Historial disponible desde <fecha>».
 *
 * Pide la página 0 al abrirse. Si la intención se rechaza por la ventana local de 400 ms (`busy`),
 * se reintenta una vez pasado el plazo; el `busy` del servidor lo reintenta `game-core`. El nombre
 * sale del lang del cliente (el servidor guarda el de su base de datos, en francés: «Blé »). Estados:
 * cargando, actualizando (`busy` o reintento), `unavailable`, sin ventas y normal.
 */

import {
  buildModelIndex,
  HDV_HISTORY_WINDOW_MS,
  type Intent,
  type IntentResult,
  type LangData,
  type SessionState,
  selectHdvHistory,
} from "@dc/game-core";
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from "react";

import { Button } from "../../components/Button";
import { Window } from "../../components/Window";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import styles from "./HdvStats.module.css";
import { formatDate, formatDateTime } from "./hdvFormat";

export interface SalesHistoryProps {
  state: SessionState;
  /** Nombre del objeto en el idioma del cliente; si el lang no lo conoce, el que guardó el servidor. */
  lang: LangData;
  onIntent: (intent: Intent) => IntentResult;
  onClose: () => void;
  iconFor?: ((templateId: number) => string | null) | undefined;
}

/**
 * Manda una lectura y, si la ventana local la rechaza con `busy`, la repite una vez al vencer.
 * Los temporizadores se cancelan al desmontar.
 */
export function useRetriedRead(
  onIntent: (intent: Intent) => IntentResult,
  windowMs: number,
): (intent: Intent) => void {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intentRef = useRef(onIntent);
  intentRef.current = onIntent;
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );
  return useCallback(
    (intent: Intent) => {
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
      const result = intentRef.current(intent);
      if (!result.ok && result.reason === "busy") {
        timer.current = setTimeout(() => {
          timer.current = null;
          intentRef.current(intent);
        }, windowMs + 50);
      }
    },
    [windowMs],
  );
}

export function SalesHistory({
  state,
  lang,
  onIntent,
  onClose,
  iconFor,
}: SalesHistoryProps): ReactElement {
  const view = selectHdvHistory(state);
  const index = useMemo(() => buildModelIndex(lang, []), [lang]);
  const read = useRetriedRead(onIntent, HDV_HISTORY_WINDOW_MS);
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    read({ type: "hdvHistoryPage", page: 0 });
  }, [read]);

  const data = view.data;
  const page = data?.page ?? 0;
  const updating = view.loading || view.status === "busy";
  const go = (next: number): void =>
    read({ type: "hdvHistoryPage", page: next });

  let body: ReactElement;
  if (view.status === "unavailable" && !view.loading) {
    body = (
      <p className={styles.state} role="alert">
        {t("panels.hdv.history.unavailable")}
      </p>
    );
  } else if (data === null) {
    body = (
      <p className={styles.state} role="status" aria-busy="true">
        {t("panels.hdv.history.loading")}
      </p>
    );
  } else if (data.rows.length === 0) {
    body = (
      <p className={styles.state}>
        {page === 0
          ? t("panels.hdv.history.empty")
          : t("panels.hdv.history.noMore")}
      </p>
    );
  } else {
    body = (
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">{t("panels.hdv.history.item")}</th>
            <th scope="col">{t("panels.hdv.history.quantity")}</th>
            <th scope="col">{t("panels.hdv.history.kamas")}</th>
            <th scope="col">{t("panels.hdv.history.date")}</th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row, i) => {
            const src = iconFor?.(row.templateId) ?? null;
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: una venta no tiene id propio en `YHV`
              <tr key={`${row.at}-${row.templateId}-${i}`}>
                <td>
                  <span className={styles.itemCell}>
                    {src ? (
                      <img
                        className={styles.icon24}
                        src={src}
                        alt=""
                        draggable={false}
                      />
                    ) : (
                      <span className={styles.icon24} aria-hidden="true" />
                    )}
                    <b>{index.get(row.templateId)?.name ?? row.name}</b>
                  </span>
                </td>
                <td className={styles.num}>{formatNumber(row.quantity)}</td>
                <td className={styles.kamas}>+{formatNumber(row.kamas)}</td>
                <td className={styles.date}>{formatDateTime(row.at)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  }

  const footer = (
    <div className={styles.foot}>
      <span className={styles.since}>
        {data === null
          ? ""
          : t("panels.hdv.history.since", { date: formatDate(data.since) })}
      </span>
      <Button
        variant="secondary"
        disabled={page === 0 || updating}
        onClick={() => go(page - 1)}
      >
        {t("panels.hdv.history.prev")}
      </Button>
      <Button
        variant="secondary"
        disabled={data?.more !== true || updating}
        onClick={() => go(page + 1)}
      >
        {t("panels.hdv.history.next")}
      </Button>
    </div>
  );

  return (
    <Window
      id="hdvHistory"
      title={t("panels.hdv.history.title")}
      width={560}
      height={520}
      onClose={onClose}
      footer={footer}
    >
      <div className={styles.root}>
        <div className={styles.titleBar}>
          <b>{t("panels.hdv.history.title")}</b>
          <span>
            {updating && data !== null && (
              <em className={styles.updating} role="status">
                {t("panels.hdv.updating")}
              </em>
            )}
            {t("panels.hdv.history.page", { n: page + 1 })}
          </span>
        </div>
        {body}
      </div>
    </Window>
  );
}
