/**
 * Pestañas de objetos de la Enciclopedia (sprint 27, T7): Equipos, Consumibles, Recursos y
 * Cosméticos. Lista paginada de 9 (icono 32, nombre, nivel), ficha con icono 64, efectos de plantilla
 * (`describeItemEffects`) y «Lo sueltan» desde `sources.json`; un clic en un monstruo abre su ficha.
 */

import {
  type BestiaryIndexEntry,
  describeItemEffects,
  foldBestiaryText,
  itemTemplateOf,
  type LangData,
  paginate,
} from "@dc/game-core";
import { type ReactElement, useEffect, useMemo, useState } from "react";

import { Button } from "../../components/Button";
import { t } from "../../i18n";
import { itemName, itemTypeName } from "../inventory/lookup";
import { PER_PAGE } from "./BestiaryTab";
import type { EncyclopediaData, ItemTab } from "./data";
import styles from "./EncyclopediaWindow.module.css";
import { fmtRate } from "./format";
import {
  Icon,
  LevelFilter,
  Notice,
  Pager,
  Skeleton,
  TextFilter,
} from "./parts";
import { type Async, useAsync } from "./useAsync";

interface ItemRow {
  id: number;
  name: string;
  fold: string;
  level: number | null;
}

export interface ItemsTabProps {
  tab: ItemTab;
  data: EncyclopediaData;
  lang: LangData;
  iconFor?: ((templateId: number) => string | null) | undefined;
  /** Índice del bestiario (nombres de monstruo de «Lo sueltan»); puede no estar cargado aún. */
  index: Async<BestiaryIndexEntry[]>;
  /** Objeto que debe quedar seleccionado (clic en un drop); `nonce` distingue peticiones iguales. */
  focus: { id: number; nonce: number } | null;
  onMonster: (monsterId: number) => void;
}

function levelOf(lang: LangData, id: number): number | null {
  const l = itemTemplateOf(lang, id)?.l;
  return typeof l === "number" ? l : null;
}

export function ItemsTab({
  tab,
  data,
  lang,
  iconFor,
  index,
  focus,
  onMonster,
}: ItemsTabProps): ReactElement {
  const [items, retry] = useAsync(() => data.loadItems(), [data]);
  const [text, setText] = useState("");
  const [min, setMin] = useState<number | null>(null);
  const [max, setMax] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);

  const entries = useMemo<ItemRow[]>(() => {
    if (items.status !== "ok") return [];
    return items.value
      .filter((i) => i.tab === tab)
      .map((i) => {
        const name = itemName(lang, i.id);
        return {
          id: i.id,
          name,
          fold: foldBestiaryText(name),
          level: levelOf(lang, i.id),
        };
      })
      .sort((a, b) =>
        a.fold < b.fold ? -1 : a.fold > b.fold ? 1 : a.id - b.id,
      );
  }, [items, tab, lang]);

  const filtered = useMemo(() => {
    const q = foldBestiaryText(text.trim());
    return entries.filter((e) => {
      if (q !== "" && !e.fold.includes(q)) return false;
      if (min !== null && (e.level === null || e.level < min)) return false;
      if (max !== null && (e.level === null || e.level > max)) return false;
      return true;
    });
  }, [entries, text, min, max]);

  // Clic en un drop: se limpian los filtros y la lista salta a la página del objeto.
  const focusId = focus?.id ?? null;
  const focusNonce = focus?.nonce ?? null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo reacciona a una petición nueva (`nonce`) o a que lleguen las entradas
  useEffect(() => {
    if (focusId === null || entries.length === 0) return;
    const at = entries.findIndex((e) => e.id === focusId);
    setText("");
    setMin(null);
    setMax(null);
    setSelected(focusId);
    setPage(at < 0 ? 0 : Math.floor(at / PER_PAGE));
  }, [focusNonce, entries]);

  if (items.status === "error") {
    return (
      <Notice
        tone="error"
        text={t("panels.encyclopedia.errorItems")}
        onRetry={retry}
      />
    );
  }

  const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const current = Math.min(page, pages - 1);
  const rows = paginate(filtered, current, PER_PAGE);
  const filter = (apply: () => void): void => {
    apply();
    setPage(0);
  };

  return (
    <div className={styles.tabBody}>
      <div className={styles.filters}>
        <TextFilter
          label={t("panels.encyclopedia.searchItem")}
          value={text}
          onChange={(v) => filter(() => setText(v))}
          className={styles.fSearch}
        />
        <LevelFilter
          label={t("panels.encyclopedia.levelMin")}
          value={min}
          onChange={(v) => filter(() => setMin(v))}
        />
        <LevelFilter
          label={t("panels.encyclopedia.levelMax")}
          value={max}
          onChange={(v) => filter(() => setMax(v))}
        />
        <Button
          variant="secondary"
          className={styles.clear}
          onClick={() =>
            filter(() => {
              setText("");
              setMin(null);
              setMax(null);
            })
          }
        >
          {t("panels.encyclopedia.clear")}
        </Button>
      </div>
      <div className={styles.split}>
        <div className={styles.listCol}>
          {items.status === "loading" ? (
            <Skeleton rows={10} />
          ) : (
            <>
              <p className={styles.counter} data-testid="item-count">
                {t("panels.encyclopedia.itemCount", {
                  n: filtered.length,
                  total: entries.length,
                })}
              </p>
              {rows.length === 0 ? (
                <Notice text={t("panels.encyclopedia.emptyItems")} />
              ) : (
                <ul
                  className={styles.rows}
                  aria-label={t("panels.encyclopedia.itemsList")}
                >
                  {rows.map((e) => (
                    <li key={e.id}>
                      <button
                        type="button"
                        className={[styles.row, styles.itemRow].join(" ")}
                        aria-current={selected === e.id || undefined}
                        onClick={() => setSelected(e.id)}
                      >
                        <Icon
                          src={iconFor?.(e.id)}
                          className={styles.rowIcon}
                        />
                        <span className={styles.rowName}>{e.name}</span>
                        <span className={styles.rowRange}>
                          {e.level ?? "?"}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className={styles.pagerSlot}>
                <Pager page={current} pages={pages} onPage={setPage} />
              </div>
            </>
          )}
        </div>
        {selected === null ? (
          <div className={styles.sheet}>
            <Notice text={t("panels.encyclopedia.pickItem")} />
          </div>
        ) : (
          <ItemSheet
            key={selected}
            templateId={selected}
            data={data}
            lang={lang}
            iconFor={iconFor}
            index={index}
            onMonster={onMonster}
          />
        )}
      </div>
    </div>
  );
}

function ItemSheet({
  templateId,
  data,
  lang,
  iconFor,
  index,
  onMonster,
}: {
  templateId: number;
  data: EncyclopediaData;
  lang: LangData;
  iconFor: ((templateId: number) => string | null) | undefined;
  index: Async<BestiaryIndexEntry[]>;
  onMonster: (monsterId: number) => void;
}): ReactElement {
  const [sources] = useAsync(() => data.loadSources(), [data]);
  const effects = useMemo(
    () => describeItemEffects({ templateId, effects: [] }, lang, "template"),
    [lang, templateId],
  );
  const names = useMemo(() => {
    const map = new Map<number, string>();
    if (index.status === "ok")
      for (const m of index.value) map.set(m.id, m.name);
    return map;
  }, [index]);
  const level = levelOf(lang, templateId);
  const droppers = useMemo(() => {
    if (sources.status !== "ok") return [];
    return [...(sources.value[String(templateId)] ?? [])].sort(
      (a, b) => b[2] - a[2] || a[0] - b[0],
    );
  }, [sources, templateId]);
  return (
    <div className={styles.sheet} data-testid="item-sheet">
      <div className={styles.sheetHead}>
        <div className={styles.itemArt}>
          <Icon src={iconFor?.(templateId)} className={styles.itemArtImg} />
        </div>
        <div className={styles.sheetTitle}>
          <h3 className={styles.monsterName}>{itemName(lang, templateId)}</h3>
          <p className={styles.monsterLine}>
            {[
              itemTypeName(lang, templateId),
              level === null
                ? null
                : t("panels.encyclopedia.itemLevel", { level }),
            ]
              .filter((x): x is string => x !== null && x !== "")
              .join(" · ")}
          </p>
        </div>
      </div>
      <div className={styles.itemBody}>
        <h4 className={styles.sectionHead}>
          {t("panels.encyclopedia.itemEffects")}
        </h4>
        {effects.length === 0 ? (
          <p className={styles.muted}>{t("panels.encyclopedia.noEffects")}</p>
        ) : (
          <ul className={styles.effects}>
            {effects.map((e, i) => (
              <li
                // biome-ignore lint/suspicious/noArrayIndexKey: un mismo efecto puede repetirse
                key={`${e.id}:${i}`}
                className={/^\s*-/.test(e.text) ? styles.fxNeg : undefined}
              >
                {e.text}
              </li>
            ))}
          </ul>
        )}
        <h4 className={styles.sectionHead}>
          {t("panels.encyclopedia.itemSources")}
        </h4>
        {sources.status === "loading" ? (
          <Skeleton rows={3} />
        ) : sources.status === "error" || droppers.length === 0 ? (
          <p className={styles.muted}>{t("panels.encyclopedia.noSources")}</p>
        ) : (
          <ul className={styles.dropList}>
            {droppers.map(([monsterId, source, rate]) => (
              <li key={`${monsterId}:${source}`}>
                <button
                  type="button"
                  className={styles.dropRow}
                  onClick={() => onMonster(monsterId)}
                >
                  <span className={styles.srcName}>
                    {names.get(monsterId) ?? `#${monsterId}`}
                  </span>
                  <span className={styles.dropPp}>
                    {t(
                      source === "classic"
                        ? "panels.encyclopedia.sourceClassic"
                        : "panels.encyclopedia.sourceSmartloot",
                    )}
                  </span>
                  <span className={styles.dropRate}>{fmtRate(rate)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
