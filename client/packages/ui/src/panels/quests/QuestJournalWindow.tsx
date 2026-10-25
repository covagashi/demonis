/**
 * Diario de misiones de Demonis (sprint 29, T4; maqueta v13 `29-misiones.webp`, comportamiento en
 * `maquetas/fuente/menu/menus.js`). Pestañas «En curso» y «Terminadas» con contador; lista con el
 * nombre, la etapa actual y una barra de progreso; detalle con barra «N de M objetivos», etapas en
 * pastillas, descripción, objetivos con casilla, enlace de posición y recompensa de la etapa.
 *
 * Presentacional: recibe `selectQuestJournal` y devuelve eventos. El host (`QuestsHost`) llama
 * `questsOpen` al abrir y `questsClose` al cerrar. Estados: cargando (sin `QL`), vacío, error (5 s
 * sin `QL`), normal y desactualizado (`stale`: icono de refresco girando hasta el siguiente `QL`).
 */

import type { QuestJournalView, QuestListItem, QuestView } from "@dc/game-core";
import {
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  useEffect,
  useState,
} from "react";

import { Button } from "../../components/Button";
import { Window } from "../../components/Window";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import styles from "./QuestJournalWindow.module.css";

/** Filas por página de la lista (la maqueta enseña siete). */
export const QUEST_PAGE_SIZE = 7;
/** Sin `QL` pasado este tiempo, el diario pasa a error. */
export const QUEST_TIMEOUT_MS = 5000;

type Tab = "running" | "done";

export interface QuestJournalWindowProps {
  /** `selectQuestJournal(state.quests, lang)`. */
  journal: QuestJournalView;
  /** `questDetail`: abre una misión de la lista (pide su `QS`). */
  onSelect: (id: number) => void;
  /** Enlace de posición de un objetivo: pone la bandera y abre el mapa del mundo. */
  onPosition: (x: number, y: number) => void;
  /** Vuelve a pedir `QL` tras un error. */
  onRetry: () => void;
  onClose: () => void;
  /** Icono de un objeto de recompensa (atlas del host) a `size` unidades; sin él, solo el nombre. */
  renderItemIcon?: ((itemId: number, size: number) => ReactNode) | undefined;
}

const fold = (text: string): string =>
  text.normalize("NFD").replace(/[̀-ͯ]/gu, "").toLowerCase();

/** Los marcadores `{tipo::texto}` del lang se muestran como su texto. */
const plain = (text: string): string =>
  text.replace(/\{[^:}]*::([^}]*)\}/gu, "$1");

function Bar({
  ratio,
  className,
}: {
  ratio: number;
  className?: string | undefined;
}): ReactElement {
  const style: CSSProperties = {
    width: `${Math.round(Math.min(1, Math.max(0, ratio)) * 100)}%`,
  };
  return (
    <span className={[styles.bar, className].filter(Boolean).join(" ")}>
      <i style={style} />
    </span>
  );
}

function rowRatio(item: QuestListItem): number {
  if (item.done) return 1;
  const p = item.progress;
  return p === null || p.total === 0 ? 0 : p.done / p.total;
}

function Detail({
  view,
  done,
  onPosition,
  renderItemIcon,
}: {
  view: QuestView;
  done: boolean;
  onPosition: (x: number, y: number) => void;
  renderItemIcon: QuestJournalWindowProps["renderItemIcon"];
}): ReactElement {
  const total = view.objectives.length;
  const hecho = view.objectives.filter((o) => o.done).length;
  const ratio = done ? 1 : total === 0 ? 0 : hecho / total;
  const stepName = view.step.name === "" ? view.name : view.step.name;
  const pills: { key: string; text: string; tone: "ok" | "now" | "next" }[] =
    [];
  if (view.previousName !== null) {
    pills.push({
      key: "prev",
      text:
        view.previousName === ""
          ? t("panels.quests.stepFallback")
          : view.previousName,
      tone: "ok",
    });
  }
  pills.push({ key: "now", text: stepName, tone: done ? "ok" : "now" });
  if (view.nextName !== null) {
    pills.push({
      key: "next",
      text:
        view.nextName === "" ? t("panels.quests.stepFallback") : view.nextName,
      tone: "next",
    });
  }
  const current = done ? -1 : view.objectives.findIndex((o) => !o.done);
  const { xp, kamas, items } = view.step.rewards;
  const description = plain(view.step.description);
  return (
    <div className={styles.detail} data-testid="quest-detail">
      <h4 className={styles.title}>{view.name}</h4>
      <div
        className={styles.progress}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(ratio * 100)}
      >
        <i style={{ width: `${Math.round(ratio * 100)}%` }} />
        <span>
          {done
            ? t("panels.quests.done")
            : total === 0
              ? t("panels.quests.noObjectives")
              : t("panels.quests.progress", { done: hecho, total })}
        </span>
      </div>
      {pills.length > 1 && (
        <div className={styles.steps}>
          {pills.map((p) => (
            <span key={p.key} className={styles.step} data-tone={p.tone}>
              {p.text}
            </span>
          ))}
        </div>
      )}
      <h5 className={styles.heading}>
        {`${t(done ? "panels.quests.lastStep" : "panels.quests.currentStep")}: ${stepName}`}
      </h5>
      {description !== "" && (
        <p className={styles.description}>{description}</p>
      )}
      <h5 className={styles.heading}>{t("panels.quests.objectives")}</h5>
      <ul className={styles.objectives}>
        {view.objectives.map((o, i) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: los objetivos no tienen otra identidad estable
            key={i}
            className={styles.objective}
            data-state={o.done ? "done" : i === current ? "now" : undefined}
            data-testid="quest-objective"
          >
            <i className={styles.check} aria-hidden="true">
              {o.done ? "✓" : ""}
            </i>
            <span className={styles.objectiveText}>{o.text}</span>
            {o.position !== undefined && !o.done && (
              <button
                type="button"
                className={styles.pin}
                data-testid="quest-pin"
                title={t("panels.quests.seeOnMap")}
                aria-label={`${t("panels.quests.seeOnMap")}: ${t("panels.quests.position", { x: o.position.x, y: o.position.y })}`}
                onClick={() => {
                  if (o.position !== undefined)
                    onPosition(o.position.x, o.position.y);
                }}
              >
                {`${o.position.x}, ${o.position.y}`}
              </button>
            )}
          </li>
        ))}
      </ul>
      <h5 className={styles.heading}>{t("panels.quests.reward")}</h5>
      <div className={styles.rewards}>
        {xp > 0 && (
          <span className={styles.reward}>
            <b>{formatNumber(xp)}</b> {t("panels.quests.xp")}
          </span>
        )}
        {kamas > 0 && (
          <span className={styles.reward}>
            <b>{formatNumber(kamas)}</b> {t("panels.quests.kamas")}
          </span>
        )}
        {items.map((item) => (
          <span
            key={item.id}
            className={styles.reward}
            data-testid="quest-reward-item"
            title={item.name}
          >
            {renderItemIcon !== undefined && (
              <span className={styles.rewardIcon}>
                {renderItemIcon(item.id, 32)}
              </span>
            )}
            <b>{item.quantity}</b> {item.name}
          </span>
        ))}
        {xp <= 0 && kamas <= 0 && items.length === 0 && (
          <span className={styles.reward}>
            {t("panels.quests.rewardOther")}
          </span>
        )}
      </div>
    </div>
  );
}

export function QuestJournalWindow({
  journal,
  onSelect,
  onPosition,
  onRetry,
  onClose,
  renderItemIcon,
}: QuestJournalWindowProps): ReactElement {
  const [tab, setTab] = useState<Tab>("running");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [timedOut, setTimedOut] = useState(false);

  const running = journal.items.filter((i) => !i.done);
  const finished = journal.items.filter((i) => i.done);
  const inTab = tab === "running" ? running : finished;
  const needle = fold(query.trim());
  const filtered =
    needle === "" ? inTab : inTab.filter((i) => fold(i.name).includes(needle));
  const pages = Math.max(1, Math.ceil(filtered.length / QUEST_PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const rows = filtered.slice(
    current * QUEST_PAGE_SIZE,
    (current + 1) * QUEST_PAGE_SIZE,
  );
  const openItem = journal.items.find((i) => i.open);

  // Sin `QL` tras 5 s, error; cualquier `QL` lo borra.
  useEffect(() => {
    if (!journal.loading) {
      setTimedOut(false);
      return;
    }
    const id = setTimeout(() => setTimedOut(true), QUEST_TIMEOUT_MS);
    return () => clearTimeout(id);
  }, [journal.loading]);

  // La misión abierta debe ser de la pestaña visible: si no, se abre la primera.
  const firstId = inTab[0]?.id;
  const openId = openItem?.id;
  const openInTab =
    openItem !== undefined && openItem.done === (tab === "done");
  // biome-ignore lint/correctness/useExhaustiveDependencies: `onSelect` es estable en el host y solo importan estos cambios
  useEffect(() => {
    if (journal.loading || openInTab || firstId === undefined) return;
    onSelect(firstId);
  }, [journal.loading, openInTab, openId, firstId, tab]);

  const retry = (): void => {
    setTimedOut(false);
    onRetry();
  };

  const left = ((): ReactElement => {
    if (journal.loading) {
      if (timedOut) {
        return (
          <div className={styles.notice} role="alert">
            <span>{t("panels.quests.error")}</span>
            <Button variant="primary" onClick={retry}>
              {t("panels.quests.retry")}
            </Button>
          </div>
        );
      }
      return (
        <div
          className={styles.skeletonList}
          role="status"
          aria-busy="true"
          aria-label={t("panels.quests.loading")}
        >
          {Array.from({ length: QUEST_PAGE_SIZE }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: esqueleto fijo sin identidad
            <span key={i} className={styles.skeleton} />
          ))}
        </div>
      );
    }
    if (rows.length === 0) {
      return (
        <p className={styles.empty} role="status">
          {t(
            needle !== ""
              ? "panels.quests.emptySearch"
              : tab === "running"
                ? "panels.quests.emptyRunning"
                : "panels.quests.emptyDone",
          )}
        </p>
      );
    }
    return (
      <div
        className={styles.list}
        role="listbox"
        aria-label={t("panels.quests.list")}
      >
        {rows.map((item) => (
          <div key={item.id} role="none">
            <button
              type="button"
              role="option"
              aria-selected={item.open}
              className={styles.row}
              data-testid="quest-row"
              onClick={() => onSelect(item.id)}
            >
              <b className={styles.rowName}>{item.name}</b>
              <small className={styles.rowStep}>
                {item.done ? t("panels.quests.done") : (item.stepName ?? " ")}
              </small>
              <Bar ratio={rowRatio(item)} />
            </button>
          </div>
        ))}
      </div>
    );
  })();

  const right = ((): ReactElement => {
    if (journal.loading) {
      return (
        <div className={styles.detail} aria-busy="true">
          <span className={`${styles.skeleton} ${styles.skeletonTitle}`} />
          <span className={`${styles.skeleton} ${styles.skeletonBlock}`} />
        </div>
      );
    }
    if (openItem === undefined || !openInTab) {
      return (
        <p className={styles.pick} role="status">
          {inTab.length === 0 ? "" : t("panels.quests.pickOne")}
        </p>
      );
    }
    if (journal.selected === null || journal.selected.id !== openItem.id) {
      return (
        <div className={styles.detail} aria-busy="true">
          <span className={`${styles.skeleton} ${styles.skeletonTitle}`} />
          <span className={`${styles.skeleton} ${styles.skeletonBlock}`} />
        </div>
      );
    }
    return (
      <Detail
        view={journal.selected}
        done={openItem.done}
        onPosition={onPosition}
        renderItemIcon={renderItemIcon}
      />
    );
  })();

  const tabButton = (value: Tab, count: number): ReactElement => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === value}
      className={styles.tab}
      data-testid={`quest-tab-${value}`}
      onClick={() => {
        setTab(value);
        setPage(0);
      }}
    >
      {t(
        value === "running"
          ? "panels.quests.tabRunning"
          : "panels.quests.tabDone",
      )}
      <small className={styles.count}>{journal.loading ? "" : count}</small>
    </button>
  );

  return (
    <Window
      id="quests"
      title={t("panels.quests.title")}
      shortcut="Q"
      width={820}
      height={580}
      initialPosition={{ x: 200, y: 30 }}
      initialFocus="[role='tab'][aria-selected='true']"
      headerActions={
        journal.stale && !journal.loading ? (
          <span
            className={styles.refresh}
            role="status"
            aria-label={t("panels.quests.refreshing")}
            title={t("panels.quests.refreshing")}
            data-testid="quest-refreshing"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 12a8 8 0 1 1-2.5-5.8" />
              <path d="M20 4v5h-5" />
            </svg>
          </span>
        ) : undefined
      }
      onClose={onClose}
    >
      <div
        className={styles.root}
        data-state={
          journal.loading
            ? timedOut
              ? "error"
              : "loading"
            : journal.stale
              ? "stale"
              : "ready"
        }
      >
        <div className={styles.tabs} role="tablist">
          {tabButton("running", running.length)}
          {tabButton("done", finished.length)}
        </div>
        <div className={styles.columns}>
          <section className={styles.left}>
            {!journal.loading && inTab.length > QUEST_PAGE_SIZE && (
              <input
                className={styles.search}
                type="search"
                aria-label={t("panels.quests.search")}
                placeholder={t("panels.quests.search")}
                value={query}
                onChange={(event) => {
                  setQuery(event.currentTarget.value);
                  setPage(0);
                }}
              />
            )}
            {left}
            {!journal.loading && pages > 1 && (
              <nav
                className={styles.pager}
                aria-label={t("panels.quests.page", {
                  page: current + 1,
                  pages,
                })}
              >
                <Button
                  size="s"
                  variant="primary"
                  aria-label={t("panels.quests.prev")}
                  disabled={current <= 0}
                  onClick={() => setPage(current - 1)}
                >
                  {"‹"}
                </Button>
                <span className={styles.pageText}>
                  {t("panels.quests.page", { page: current + 1, pages })}
                </span>
                <Button
                  size="s"
                  variant="primary"
                  aria-label={t("panels.quests.next")}
                  disabled={current + 1 >= pages}
                  onClick={() => setPage(current + 1)}
                >
                  {"›"}
                </Button>
              </nav>
            )}
          </section>
          <section className={styles.right}>{right}</section>
        </div>
      </div>
    </Window>
  );
}
