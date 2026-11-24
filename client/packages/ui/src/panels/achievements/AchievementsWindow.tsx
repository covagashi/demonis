/**
 * Ventana Logros de Demonis (sprint 27, T6; estilo W12 desde el sprint 63; referencia `Demonis/docs/screenshots/succes.png`,
 * comportamiento en `AchievementRuntime.java:177-242`).
 *
 * Columna izquierda: insignia de puntos y categorías con su porcentaje. Columna derecha: búsqueda,
 * menú de estado (los 8 filtros del servidor) y, en Síntesis sin filtro, el resumen con una tarjeta
 * por categoría; en el resto, la lista paginada de 7 filas con «Reclamar», estrella de seguidos y
 * detalle. El cofre de la cabecera abre la lista de recompensas por recuperar.
 *
 * Presentacional: recibe el trozo de estado y los selectores de `game-core` y manda intenciones
 * `achievement*` por `onIntent` (`session.do`). Los textos del servidor se muestran tal cual. Toda
 * petición queda «cargando» hasta que llega un paquete nuevo y pasa a error a los 5 s.
 */

import type {
  AchievementCategoryView,
  AchievementPageView,
  AchievementsState,
  ClaimableBadge,
  Intent,
  IntentResult,
} from "@dc/game-core";
import {
  type CSSProperties,
  type ReactElement,
  useEffect,
  useRef,
  useState,
} from "react";

import { Button } from "../../components/Button";
import { Tooltip } from "../../components/Tooltip";
import { Window } from "../../components/Window";
import { t } from "../../i18n";
import {
  AchievementDetailDialog,
  AchievementRewardsDialog,
} from "./AchievementDialogs";
import styles from "./AchievementsWindow.module.css";
import {
  type AchievementArt,
  artworkUrl,
  categoryIconUrl,
  chestUrl,
  entryIconUrl,
  medalUrl,
} from "./art";
import { useRequest } from "./useRequest";

type Entry = AchievementPageView["entries"][number];

/** Filtros del servidor (`AchievementPresentation.java:13-19`), en el orden de su número. */
export const ACHIEVEMENT_FILTERS: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7];

/** Máximo de seguidos (`AchievementPresentation.java:21-26`). */
const PINNED_MAX = 3;
const SKELETON_ROWS = 7;
const SKELETON_CARDS = 7;

export interface AchievementsWindowProps extends AchievementArt {
  characterName: string;
  /** `selectAchievements(state)`. */
  achievements: AchievementsState;
  /** `selectAchievementCategories(state)`. */
  categories: readonly AchievementCategoryView[];
  /** `selectAchievementPage(state)`. */
  page: AchievementPageView | null;
  /** `selectClaimableBadge(state)`. */
  claimable: ClaimableBadge | null;
  /** Reclamar no está disponible en combate (ni en intercambio, `AchievementRuntime.java:164`). */
  fighting: boolean;
  /** Seguidos del personaje (hasta 3). */
  pinnedIds: readonly number[];
  /** El panel flotante de seguidos está visible. */
  pinnedVisible: boolean;
  onTogglePin: (id: number) => void;
  onTogglePinnedVisible: () => void;
  /** `session.do` de la sesión. */
  onIntent: (intent: Intent) => IntentResult;
  onClose: () => void;
}

function Skeleton(): ReactElement {
  return <span className={styles.skeleton} aria-hidden="true" />;
}

function Pill({
  percent,
  tone,
}: {
  percent: number;
  tone?: "dark";
}): ReactElement {
  return (
    <span className={styles.pill} data-tone={tone}>
      {percent}%
    </span>
  );
}

function Progress({
  percent,
  className,
}: {
  percent: number;
  className?: string | undefined;
}): ReactElement {
  const style: CSSProperties = { width: `${percent}%` };
  return (
    <span
      className={[styles.progress, className].filter(Boolean).join(" ")}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <span className={styles.progressFill} style={style} />
    </span>
  );
}

/** Menú «Estado» con los 8 filtros del servidor. */
function FilterMenu({
  filter,
  disabled,
  onPick,
}: {
  filter: number;
  disabled: boolean;
  onPick: (filter: number) => void;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent): void => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);
  return (
    <div className={styles.filterRoot} ref={rootRef}>
      <Button
        size="s"
        className={styles.filterButton}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        data-active={filter !== 0 || undefined}
        title={t(`panels.achievements.filter.${filter}`)}
        onClick={() => setOpen((o) => !o)}
      >
        {t("panels.achievements.state")}
      </Button>
      {open && (
        <div
          className={styles.filterMenu}
          role="menu"
          aria-label={t("panels.achievements.state")}
        >
          {ACHIEVEMENT_FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              role="menuitemradio"
              aria-checked={f === filter}
              className={styles.filterItem}
              onClick={() => {
                setOpen(false);
                onPick(f);
              }}
            >
              {t(`panels.achievements.filter.${f}`)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function AchievementsWindow({
  characterName,
  achievements,
  categories,
  page,
  claimable,
  fighting,
  pinnedIds,
  pinnedVisible,
  onTogglePin,
  onTogglePinnedVisible,
  onIntent,
  onClose,
  assetsBaseUrl,
  iconFiles,
}: AchievementsWindowProps): ReactElement {
  const art: AchievementArt = { assetsBaseUrl, iconFiles };
  const listRequest = useRequest(achievements.list);
  const detailRequest = useRequest(achievements.detail);
  const rewardsRequest = useRequest(achievements.rewards);
  const [detailId, setDetailId] = useState<{ id: number; name: string } | null>(
    null,
  );
  const [chestOpen, setChestOpen] = useState(false);
  const [draft, setDraft] = useState(page?.query ?? "");
  const serverQuery = page?.query ?? "";
  useEffect(() => setDraft(serverQuery), [serverQuery]);

  // Al abrir la ventana se pide la vista por defecto (`.succes`). Con datos previos se enseñan
  // mientras llega la respuesta, sin esqueleto.
  const listAtOpen = useRef(achievements.list);
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo al montar
  useEffect(() => {
    if (
      onIntent({ type: "achievementsOpen" }).ok &&
      listAtOpen.current === null
    )
      listRequest.start(null);
  }, []);

  const view = {
    page: page?.page ?? 0,
    category: page?.category ?? 0,
    filter: page?.filter ?? 0,
    query: page?.query ?? "",
  };
  const requestList = (next: Partial<typeof view>): void => {
    if (onIntent({ type: "achievementsList", ...view, ...next }).ok)
      listRequest.start(achievements.list);
  };
  const retry = (): void => {
    const r = achievements.requested;
    const result =
      r === null
        ? onIntent({ type: "achievementsOpen" })
        : onIntent({ type: "achievementsList", ...r });
    if (result.ok) listRequest.start(achievements.list);
  };
  const search = (): void => requestList({ page: 0, query: draft.trim() });

  const loading = listRequest.loading;
  const failed = listRequest.error;
  const pages = Math.max(1, page?.pages ?? 1);
  const cardsView =
    page !== null &&
    page.category === 0 &&
    page.filter === 0 &&
    page.query === "";
  const top = categories
    .slice(1)
    .reduce<AchievementCategoryView | null>(
      (best, c) => (best === null || c.percent > best.percent ? c : best),
      null,
    );
  const points = page?.points ?? 0;
  const claimTip = fighting ? t("panels.achievements.claimFight") : "";

  const claim = (id: number): void => {
    if (onIntent({ type: "achievementClaim", id }).ok)
      listRequest.start(achievements.list);
  };
  const openDetail = (entry: Entry): void => {
    setDetailId({ id: entry.id, name: entry.name });
    if (onIntent({ type: "achievementDetail", id: entry.id }).ok)
      detailRequest.start(achievements.detail);
  };
  const openChest = (): void => {
    setChestOpen(true);
    if (onIntent({ type: "achievementRewards" }).ok)
      rewardsRequest.start(achievements.rewards);
  };

  const headerActions = (
    <>
      <Tooltip content={t("panels.achievements.pinnedTip")} side="bottom">
        <Button
          size="s"
          className={styles.pinnedButton}
          aria-pressed={pinnedVisible}
          onClick={onTogglePinnedVisible}
        >
          {t("panels.achievements.pinned", { n: pinnedIds.length })}
        </Button>
      </Tooltip>
      <Button
        size="s"
        className={styles.chestButton}
        aria-label={t("panels.achievements.chest")}
        title={
          claimable === null
            ? t("panels.achievements.chest")
            : t("panels.achievements.chestCount", { n: claimable.count })
        }
        onClick={openChest}
      >
        <img
          className={styles.chestIcon}
          src={chestUrl(art) ?? undefined}
          alt=""
          hidden={chestUrl(art) === null}
          draggable={false}
        />
        {claimable !== null && (
          <span className={styles.chestCount} data-part="claimable">
            {claimable.label}
          </span>
        )}
      </Button>
    </>
  );

  const rightBody = ((): ReactElement => {
    if (achievements.disabled) {
      return (
        <p className={styles.notice} role="status">
          {t("panels.achievements.disabled")}
        </p>
      );
    }
    if (failed) {
      return (
        <div className={styles.notice} role="alert">
          <span>{t("panels.achievements.error")}</span>
          <Button variant="primary" onClick={retry}>
            {t("panels.achievements.retry")}
          </Button>
        </div>
      );
    }
    if (page === null || loading) {
      return cardsView || page === null ? (
        <div className={styles.skeletonCards} aria-busy="true">
          <span
            className={`${styles.skeleton} ${styles.skeletonWide}`}
            aria-hidden="true"
          />
          {Array.from({ length: SKELETON_CARDS }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: esqueleto fijo sin identidad
            <Skeleton key={i} />
          ))}
        </div>
      ) : (
        <div className={styles.skeletonRows} aria-busy="true">
          {Array.from({ length: SKELETON_ROWS }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: esqueleto fijo sin identidad
            <Skeleton key={i} />
          ))}
        </div>
      );
    }
    if (cardsView) {
      const wide = artworkUrl(art, 0);
      return (
        <div className={styles.cards}>
          <div
            className={styles.wideCard}
            style={
              wide === null
                ? undefined
                : ({ "--art": `url(${wide})` } as CSSProperties)
            }
          >
            <b>{top?.name ?? ""}</b>
            <span>
              {page.summary}
              {` · ${page.points} `}
              {t("panels.achievements.points").toLowerCase()}
            </span>
          </div>
          <div className={styles.cardGrid}>
            {categories.slice(1).map((c) => {
              const src = artworkUrl(art, c.index);
              return (
                <button
                  key={c.index}
                  type="button"
                  className={styles.card}
                  data-testid="ach-card"
                  style={
                    src === null
                      ? undefined
                      : ({ "--art": `url(${src})` } as CSSProperties)
                  }
                  onClick={() => requestList({ page: 0, category: c.index })}
                >
                  <span className={styles.cardName}>{c.name}</span>
                  <span className={styles.cardBar}>
                    <Progress percent={c.percent} />
                    <Pill percent={c.percent} tone="dark" />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      );
    }
    return (
      <>
        {page.entries.length === 0 ? (
          <p className={styles.notice} role="status">
            {t("panels.achievements.empty")}
          </p>
        ) : (
          <ul className={styles.rows}>
            {page.entries.map((entry) => {
              const icon = entryIconUrl(art, entry, page.category);
              const pinned = pinnedIds.includes(entry.id);
              const full = !pinned && pinnedIds.length >= PINNED_MAX;
              return (
                <li
                  key={entry.id}
                  className={styles.row}
                  data-state={entry.state}
                  data-testid="ach-row"
                >
                  <button
                    type="button"
                    className={styles.rowMain}
                    aria-label={t("panels.achievements.details", {
                      name: entry.name,
                    })}
                    onClick={() => openDetail(entry)}
                  >
                    <span className={styles.icon}>
                      {icon !== null && (
                        <img src={icon} alt="" draggable={false} />
                      )}
                    </span>
                    <span className={styles.rowText}>
                      <b>{entry.name}</b>
                      <span className={styles.rowDesc}>
                        {entry.description}
                      </span>
                    </span>
                  </button>
                  <span className={styles.rowProgress}>
                    <Progress
                      percent={entry.percent}
                      className={styles.rowBar}
                    />
                    <span className={styles.rowPercent}>{entry.percent}%</span>
                  </span>
                  <span className={styles.rowPoints}>
                    {t("panels.achievements.pointsShort", { n: entry.points })}
                  </span>
                  <span className={styles.rowState}>
                    <span className={styles.status} data-state={entry.state}>
                      {t(`panels.achievements.status.${entry.state}`)}
                    </span>
                    {entry.state === 2 && (
                      <Tooltip
                        content={claimTip}
                        disabled={!fighting}
                        side="left"
                      >
                        <Button
                          size="s"
                          variant="primary"
                          className={styles.claim}
                          disabled={fighting}
                          onClick={() => claim(entry.id)}
                        >
                          {t("panels.achievements.claim")}
                        </Button>
                      </Tooltip>
                    )}
                  </span>
                  <Tooltip
                    content={
                      full
                        ? t("panels.achievements.pinMax")
                        : pinned
                          ? t("panels.achievements.unpin")
                          : t("panels.achievements.pin")
                    }
                    side="left"
                  >
                    <button
                      type="button"
                      className={styles.star}
                      aria-pressed={pinned}
                      aria-disabled={full || undefined}
                      aria-label={`${
                        pinned
                          ? t("panels.achievements.unpin")
                          : t("panels.achievements.pin")
                      }: ${entry.name}`}
                      onClick={() => {
                        if (!full) onTogglePin(entry.id);
                      }}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="m12 2.5 2.9 6.2 6.6.8-4.9 4.6 1.3 6.7L12 17.5l-5.9 3.3 1.3-6.7L2.5 9.5l6.6-.8z" />
                      </svg>
                    </button>
                  </Tooltip>
                </li>
              );
            })}
          </ul>
        )}
        <nav
          className={styles.pager}
          aria-label={t("panels.achievements.page", {
            page: view.page + 1,
            pages,
          })}
        >
          <Button
            size="s"
            aria-label={t("panels.achievements.prev")}
            disabled={view.page <= 0 || loading}
            onClick={() => requestList({ page: view.page - 1 })}
          >
            {"‹"}
          </Button>
          <span className={styles.pageText}>
            {t("panels.achievements.page", { page: view.page + 1, pages })}
          </span>
          <Button
            size="s"
            aria-label={t("panels.achievements.next")}
            disabled={view.page + 1 >= pages || loading}
            onClick={() => requestList({ page: view.page + 1 })}
          >
            {"›"}
          </Button>
        </nav>
      </>
    );
  })();

  const interactive = !loading && !achievements.disabled;
  const medal = medalUrl(art);
  return (
    <Window
      id="achievements"
      title={t("panels.achievements.title", { name: characterName })}
      width={880}
      height={660}
      initialFocus="[data-ach-search]"
      headerActions={headerActions}
      onClose={onClose}
    >
      <div className={styles.root} data-state={loading ? "loading" : "ready"}>
        <aside className={styles.left}>
          <div className={styles.badge} title={t("panels.achievements.points")}>
            {medal !== null && (
              <img
                className={styles.medal}
                src={medal}
                alt=""
                draggable={false}
              />
            )}
            <span className={styles.badgeText}>
              <span className={styles.badgeValue} data-testid="ach-points">
                {points}
              </span>
              <span className={styles.badgeLabel}>
                {t("panels.achievements.points")}
              </span>
            </span>
          </div>
          <h3 className={styles.categoriesTitle}>
            {t("panels.achievements.categories")}
          </h3>
          <ul className={styles.categories} aria-busy={loading || undefined}>
            {categories.length === 0
              ? Array.from({ length: 8 }, (_, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: esqueleto fijo sin identidad
                  <li key={i} className={styles.categorySkeleton} />
                ))
              : categories.map((c) => {
                  const icon = categoryIconUrl(art, c.index);
                  const active = (page?.category ?? 0) === c.index;
                  return (
                    <li key={c.index}>
                      <button
                        type="button"
                        className={styles.category}
                        data-active={active || undefined}
                        data-testid="ach-category"
                        aria-current={active || undefined}
                        disabled={!interactive}
                        onClick={() =>
                          requestList({ page: 0, category: c.index })
                        }
                      >
                        <span className={styles.categoryIcon}>
                          {icon !== null && (
                            <img src={icon} alt="" draggable={false} />
                          )}
                        </span>
                        <span className={styles.categoryName}>{c.name}</span>
                        <span className={styles.categoryPercent}>
                          {c.percent}%
                        </span>
                      </button>
                    </li>
                  );
                })}
          </ul>
        </aside>

        <section className={styles.right}>
          <form
            className={styles.searchBar}
            onSubmit={(event) => {
              event.preventDefault();
              if (interactive) search();
            }}
          >
            <svg className={styles.lens} viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="10" cy="10" r="6" />
              <path d="m15 15 6 6" />
            </svg>
            <input
              data-ach-search=""
              className={styles.searchInput}
              type="search"
              aria-label={t("panels.achievements.search")}
              placeholder={t("panels.achievements.search")}
              value={draft}
              disabled={achievements.disabled}
              onChange={(event) => setDraft(event.currentTarget.value)}
            />
            <Button
              type="submit"
              size="s"
              className={styles.ok}
              disabled={!interactive}
            >
              {t("panels.achievements.searchOk")}
            </Button>
            <Button
              size="s"
              className={styles.clear}
              aria-label={t("panels.achievements.searchClear")}
              disabled={!interactive || (draft === "" && serverQuery === "")}
              onClick={() => {
                setDraft("");
                if (serverQuery !== "") requestList({ page: 0, query: "" });
              }}
            >
              {"×"}
            </Button>
            <FilterMenu
              filter={view.filter}
              disabled={!interactive}
              onPick={(filter) => requestList({ page: 0, filter })}
            />
          </form>
          <div className={styles.body} data-testid="ach-body">
            {rightBody}
          </div>
        </section>
      </div>

      {detailId !== null && (
        <AchievementDetailDialog
          id={detailId.id}
          name={detailId.name}
          detail={achievements.detail}
          loading={detailRequest.loading}
          error={detailRequest.error}
          onRetry={() => {
            if (onIntent({ type: "achievementDetail", id: detailId.id }).ok)
              detailRequest.start(achievements.detail);
          }}
          onClose={() => setDetailId(null)}
        />
      )}
      {chestOpen && (
        <AchievementRewardsDialog
          rewards={achievements.rewards}
          lastSummary={achievements.lastSummary}
          loading={rewardsRequest.loading && achievements.rewards === null}
          error={rewardsRequest.error && achievements.rewards === null}
          disabled={fighting}
          onRetry={() => {
            if (onIntent({ type: "achievementRewards" }).ok)
              rewardsRequest.start(achievements.rewards);
          }}
          onClaim={(id) => {
            // `.succes recuperer` contesta con la lista (`ZHA|L2`), no con el cofre: detrás se
            // pide `.succes recompenses` para quitar la fila recuperada (sprint 63, T9).
            if (
              onIntent({ type: "achievementClaim", id }).ok &&
              onIntent({ type: "achievementRewards" }).ok
            )
              rewardsRequest.start(achievements.rewards);
          }}
          onClaimAll={(ids) => {
            if (onIntent({ type: "achievementClaimAll", ids }).ok)
              rewardsRequest.start(achievements.rewards);
          }}
          onClose={() => setChestOpen(false)}
        />
      )}
    </Window>
  );
}
