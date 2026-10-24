/** Pestaña Bestiario (sprint 27, T7): filtros, lista paginada de 9 y ficha del monstruo elegido. */

import {
  type BestiaryIndexEntry,
  type BestiaryType,
  filterBestiary,
  type LangData,
  paginate,
} from "@dc/game-core";
import { type ReactElement, useMemo } from "react";

import { Button } from "../../components/Button";
import { t } from "../../i18n";
import type { EncyclopediaData } from "./data";
import styles from "./EncyclopediaWindow.module.css";
import { MonsterSheet } from "./MonsterSheet";
import { LevelFilter, Notice, Pager, Skeleton, TextFilter } from "./parts";
import type { Async } from "./useAsync";

export const PER_PAGE = 9;

export interface BestiaryView {
  text: string;
  place: string;
  min: number | null;
  max: number | null;
  type: "all" | BestiaryType;
  page: number;
  selectedId: number | null;
}

export const EMPTY_BESTIARY_VIEW: BestiaryView = {
  text: "",
  place: "",
  min: null,
  max: null,
  type: "all",
  page: 0,
  selectedId: null,
};

const TYPES: readonly ("all" | BestiaryType)[] = [
  "all",
  "boss",
  "archi",
  "other",
];

export interface BestiaryTabProps {
  index: Async<BestiaryIndexEntry[]>;
  onRetry: () => void;
  view: BestiaryView;
  onView: (patch: Partial<BestiaryView>) => void;
  data: EncyclopediaData;
  lang: LangData;
  assetsBaseUrl: string;
  iconFor?: ((templateId: number) => string | null) | undefined;
  onItem: (templateId: number) => void;
}

export function BestiaryTab({
  index,
  onRetry,
  view,
  onView,
  data,
  lang,
  assetsBaseUrl,
  iconFor,
  onItem,
}: BestiaryTabProps): ReactElement {
  const all = index.status === "ok" ? index.value : null;
  const filtered = useMemo(
    () =>
      all === null
        ? []
        : filterBestiary(all, {
            text: view.text,
            place: view.place,
            min: view.min,
            max: view.max,
            type: view.type,
          }),
    [all, view.text, view.place, view.min, view.max, view.type],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const page = Math.min(view.page, pages - 1);
  const rows = paginate(filtered, page, PER_PAGE);
  // Cualquier cambio de filtro vuelve a la primera página.
  const filter = (patch: Partial<BestiaryView>): void =>
    onView({ ...patch, page: 0 });

  if (index.status === "error") {
    return (
      <Notice
        tone="error"
        text={t("panels.encyclopedia.errorBestiary")}
        onRetry={onRetry}
      />
    );
  }

  return (
    <div className={styles.tabBody}>
      <div className={styles.filters}>
        <TextFilter
          label={t("panels.encyclopedia.searchMonster")}
          value={view.text}
          onChange={(text) => filter({ text })}
          className={styles.fSearch}
        />
        <TextFilter
          label={t("panels.encyclopedia.place")}
          value={view.place}
          onChange={(place) => filter({ place })}
          className={styles.fPlace}
        />
        <LevelFilter
          label={t("panels.encyclopedia.levelMin")}
          value={view.min}
          onChange={(min) => filter({ min })}
        />
        <LevelFilter
          label={t("panels.encyclopedia.levelMax")}
          value={view.max}
          onChange={(max) => filter({ max })}
        />
        <Button
          variant="secondary"
          className={styles.clear}
          onClick={() =>
            onView({ ...EMPTY_BESTIARY_VIEW, selectedId: view.selectedId })
          }
        >
          {t("panels.encyclopedia.clear")}
        </Button>
      </div>
      <div className={styles.typeRow}>
        {TYPES.map((type) => (
          <button
            key={type}
            type="button"
            className={styles.typeButton}
            aria-pressed={view.type === type}
            onClick={() => filter({ type })}
          >
            {t(`panels.encyclopedia.type.${type}`)}
          </button>
        ))}
      </div>
      <div className={styles.split}>
        <div className={styles.listCol}>
          {all === null ? (
            <Skeleton rows={10} />
          ) : (
            <>
              <p className={styles.counter} data-testid="monster-count">
                {t("panels.encyclopedia.count", {
                  n: filtered.length,
                  total: all.length,
                })}
              </p>
              {rows.length === 0 ? (
                <Notice text={t("panels.encyclopedia.emptyMonsters")} />
              ) : (
                <ul
                  className={styles.rows}
                  aria-label={t("panels.encyclopedia.monstersList")}
                >
                  {rows.map((m) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        className={styles.row}
                        aria-current={view.selectedId === m.id || undefined}
                        onClick={() => onView({ selectedId: m.id })}
                      >
                        <span className={styles.rowName}>{m.name}</span>
                        <span className={styles.rowRange}>
                          {m.min === m.max ? m.min : `${m.min}–${m.max}`}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className={styles.pagerSlot}>
                <Pager
                  page={page}
                  pages={pages}
                  onPage={(p) => onView({ page: p })}
                />
              </div>
            </>
          )}
        </div>
        {view.selectedId === null ? (
          <div className={styles.sheet}>
            <Notice text={t("panels.encyclopedia.pickMonster")} />
          </div>
        ) : (
          <MonsterSheet
            monsterId={view.selectedId}
            data={data}
            lang={lang}
            assetsBaseUrl={assetsBaseUrl}
            iconFor={iconFor}
            onItem={onItem}
          />
        )}
      </div>
    </div>
  );
}
