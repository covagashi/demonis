/**
 * Banco y cofre (sprint 22, T9; maqueta aprobada v14 `22-banco`, `fuente/shop/comercio.js`).
 * Dos paneles, el almacén y la bolsa, con su rejilla y sus kamas; clic mueve uno, Mayús + clic
 * todos (`storeItem`/`takeItem`, `EMO+`/`EMO-`). Los botones «Transferir todo» planifican con
 * `planTransfer` (respetan la búsqueda y la categoría activas) y los ejecuta un `BatchRunner`
 * que crea la app (`createRunner`): un `EMO` confirmado tras otro, con progreso y «Detener».
 * «Ordenar» es orden local de las dos rejillas (`sortView`), sin paquetes.
 *
 * Presentacional: lee el `SessionState` y solo llama a `onIntent` y `createRunner`.
 */

import {
  type BatchProgress,
  type BatchRunner,
  type ExchangeSort,
  getExchangeSort,
  type Intent,
  type IntentResult,
  type ItemInstance,
  type LangData,
  planTransfer,
  rarityName,
  type SessionState,
  type SortKey,
  setExchangeSort,
  sortView,
  type TransferEntry,
  type TransferFilter,
  type TransferSource,
} from "@dc/game-core";
import {
  type ChangeEvent,
  type ReactElement,
  useEffect,
  useRef,
  useState,
} from "react";

import { Button } from "../../components/Button";
import { ItemSlot } from "../../components/ItemSlot";
import { Window } from "../../components/Window";
import { formatNumber } from "../../format";
import { type I18nKey, t } from "../../i18n";
import { itemName } from "../inventory/lookup";
import { showItemSheet } from "../item-sheet/store";
import styles from "./StorageWindow.module.css";

export interface StorageWindowProps {
  state: SessionState;
  lang: LangData;
  /** `session.do` de la sesión activa. */
  onIntent: (intent: Intent) => IntentResult;
  /** Crea el lote de la sesión activa (`createBatchRunner` con `target: "storage"`). */
  createRunner: (plan: readonly TransferEntry[]) => BatchRunner;
  /** «x» de la ventana: la app envía `leaveExchange`. */
  onClose: () => void;
  /** El `EL` del banco y el del cofre son iguales (tipo 5); la app decide el título. */
  kind?: "bank" | "chest" | "collector" | "mount";
  /** URL del icono de una plantilla; `null` mientras no ha cargado. */
  iconFor?: (templateId: number) => string | null;
}

type Category = "all" | "misc" | "resources" | "quest";
const CATEGORIES: readonly Category[] = ["all", "misc", "resources", "quest"];
/** Supertipos de las pestañas fijas del inventario (Varios 6, Recursos 9, Misión 14). */
const SUPERTYPE: Readonly<Record<Category, number | undefined>> = {
  all: undefined,
  misc: 6,
  resources: 9,
  quest: 14,
};
const SORT_KEYS: readonly SortKey[] = [
  "type",
  "level",
  "name",
  "rarity",
  "quantity",
];

function parseAmount(text: string): number {
  const n = Number(text.replace(/\D/gu, ""));
  return Number.isSafeInteger(n) ? n : 0;
}

export function StorageWindow({
  state,
  lang,
  onIntent,
  createRunner,
  onClose,
  kind = "bank",
  iconFor,
}: StorageWindowProps): ReactElement {
  const chest = kind === "chest";
  // Recaudador (sprint 47, H22; `TaxCollectorStorage`): solo se retira, no se deposita.
  const collector = kind === "collector";
  // Montura (sprint 47, H64; `ER15`): guardar y sacar objetos, sin kamas; pods en el título.
  const mount = kind === "mount";
  const exchange = state.exchange;
  const storage = exchange?.storage;
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category>("all");
  const [sort, setSort] = useState<ExchangeSort>(() =>
    getExchangeSort(state.sessionId),
  );
  const [pendingKey, setPendingKey] = useState<SortKey>(sort.key);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<BatchProgress | null>(null);
  const runnerRef = useRef<BatchRunner | null>(null);

  // Al cerrar la ventana en mitad de un lote se corta limpio.
  useEffect(
    () => () => {
      runnerRef.current?.abort();
    },
    [],
  );

  const running = progress?.state === "running";
  const loading = storage === undefined;
  const locked = running || loading;

  const filter: TransferFilter = { query };
  const supertype = SUPERTYPE[category];
  if (supertype !== undefined) filter.category = supertype;

  const view = (source: TransferSource): ItemInstance[] => {
    const all =
      source === "bag"
        ? [...state.inventory.items.values()]
        : [...(storage?.items.values() ?? [])];
    const keep = new Set(
      planTransfer(source, all, filter, lang).map((e) => e.guid),
    );
    return sortView(
      all.filter((i) => keep.has(i.guid)),
      sort.key,
      sort.dir,
      lang,
    );
  };
  const bagView = view("bag");
  const storageView = view("storage");
  const bagCount = [...state.inventory.items.values()].filter(
    (i) => i.position === -1,
  ).length;
  const storageCount = storage?.items.size ?? 0;

  const run = (intent: Intent): void => {
    const result = onIntent(intent);
    setError(result.ok ? null : t("panels.storage.error"));
  };

  const move = (source: TransferSource, item: ItemInstance, all: boolean) => {
    if (collector && source === "bag") return;
    run({
      type: source === "bag" ? "storeItem" : "takeItem",
      guid: item.guid,
      quantity: all ? item.quantity : 1,
    });
  };

  const transferAll = (source: TransferSource): void => {
    if (collector && source === "bag") return;
    const items =
      source === "bag"
        ? [...state.inventory.items.values()]
        : [...(storage?.items.values() ?? [])];
    const plan = planTransfer(source, items, filter, lang);
    if (plan.length === 0) {
      setError(t("panels.storage.nothing"));
      return;
    }
    setError(null);
    const next = createRunner(plan);
    runnerRef.current = next;
    next.subscribe((p) => setProgress(p));
    setProgress(next.progress());
    next.start();
  };

  const moveKamas = (sign: 1 | -1): void => {
    const typed = parseAmount(amount);
    const available =
      sign === 1 ? state.inventory.kamas : (storage?.kamas ?? 0);
    const n = Math.min(typed === 0 ? available : typed, available);
    if (n <= 0) return;
    run({ type: "storeKamas", amount: sign * n });
    setAmount("");
  };

  const applySort = (): void => {
    const next: ExchangeSort = {
      key: pendingKey,
      dir: pendingKey === sort.key && sort.dir === "asc" ? "desc" : "asc",
    };
    setExchangeSort(state.sessionId, next);
    setSort(next);
  };

  const slotItem = (item: ItemInstance) => {
    const name = itemName(lang, item.templateId);
    const rarity = rarityName(item.rarity.tier);
    return {
      icon: iconFor?.(item.templateId) ?? "",
      marker: name.slice(0, 2),
      name,
      quantity: item.quantity,
      ...(rarity === undefined ? {} : { rarity }),
    };
  };

  const grid = (
    source: TransferSource,
    items: ItemInstance[],
    total: number,
    label: string,
    emptyText: string,
  ): ReactElement => (
    // biome-ignore lint/a11y/useSemanticElements: rejilla de botones, no un conjunto de campos
    <div
      className={styles.grid}
      role="group"
      aria-label={label}
      aria-busy={locked || undefined}
      data-locked={locked || undefined}
      data-testid={`storage-grid-${source}`}
    >
      {items.map((item) => (
        <ItemSlot
          key={item.guid}
          size="m"
          disabled={locked}
          item={slotItem(item)}
          onClick={(event) => move(source, item, event.shiftKey)}
          onContextMenu={(event) => {
            event.preventDefault();
            showItemSheet({
              templateId: item.templateId,
              effects: item.effects,
              quantity: item.quantity,
              rarity: item.rarity.tier,
            });
          }}
        />
      ))}
      {items.length === 0 && (
        <p className={styles.empty} role="status">
          {source === "storage" && loading
            ? t(
                chest
                  ? "panels.storage.loadingChest"
                  : "panels.storage.loading",
              )
            : total === 0
              ? emptyText
              : t("panels.storage.noMatch")}
        </p>
      )}
    </div>
  );

  const pods = exchange?.mountPods;
  const storeTitle = mount
    ? t("panels.storage.titleMount", {
        pods: pods?.pods ?? 0,
        max: pods?.max ?? 0,
      })
    : t(
        collector
          ? "panels.storage.titleCollector"
          : chest
            ? "panels.storage.titleChest"
            : "panels.storage.titleBank",
      );
  const shownError =
    error ??
    (exchange?.lastError != null ? t("panels.storage.errorServer") : null);

  const finishedText =
    progress === null || progress.state === "running"
      ? null
      : progress.state === "aborted"
        ? t("panels.storage.aborted", {
            done: progress.done,
            total: progress.total,
          })
        : progress.skipped > 0
          ? t("panels.storage.finishedSkipped", {
              done: progress.done,
              total: progress.total,
              skipped: progress.skipped,
            })
          : t("panels.storage.finished", {
              done: progress.done,
              total: progress.total,
            });

  return (
    <Window
      id="storage"
      title={storeTitle}
      width={820}
      height={560}
      initialPosition={{ x: 230, y: 40 }}
      onClose={onClose}
      initialFocus='input[type="search"]'
    >
      <div className={styles.root}>
        {shownError !== null && (
          <p className={styles.error} role="alert">
            {shownError}
          </p>
        )}
        <div className={styles.toolbar}>
          <input
            type="search"
            className={styles.search}
            placeholder={t("panels.storage.search")}
            aria-label={t("panels.storage.search")}
            value={query}
            disabled={running}
            onChange={(event) => setQuery(event.target.value)}
          />
          <select
            className={styles.select}
            aria-label={t("panels.storage.category")}
            value={category}
            disabled={running}
            onChange={(event: ChangeEvent<HTMLSelectElement>) =>
              setCategory(event.target.value as Category)
            }
          >
            {CATEGORIES.map((id) => (
              <option key={id} value={id}>
                {t(`panels.storage.category.${id}` as I18nKey)}
              </option>
            ))}
          </select>
          <select
            className={styles.select}
            aria-label={t("panels.storage.sortBy")}
            value={pendingKey}
            disabled={running}
            onChange={(event: ChangeEvent<HTMLSelectElement>) =>
              setPendingKey(event.target.value as SortKey)
            }
          >
            {SORT_KEYS.map((key) => (
              <option key={key} value={key}>
                {t(`panels.storage.sort.${key}` as I18nKey)}
              </option>
            ))}
          </select>
          <Button
            size="s"
            disabled={locked}
            title={t(
              sort.dir === "asc"
                ? "panels.storage.sortAsc"
                : "panels.storage.sortDesc",
            )}
            onClick={applySort}
          >
            {t("panels.storage.sortAction")}
          </Button>
        </div>

        <div className={styles.panels}>
          <section className={styles.panel} aria-label={storeTitle}>
            <h5>
              {storeTitle}{" "}
              {!loading && (
                <small>
                  {t("panels.storage.distinct", { n: storageCount })}
                </small>
              )}
            </h5>
            {grid(
              "storage",
              storageView,
              storageCount,
              storeTitle,
              t(
                chest
                  ? "panels.storage.emptyChest"
                  : "panels.storage.emptyBank",
              ),
            )}
            <div className={styles.kamas}>
              <span>
                {t(
                  chest
                    ? "panels.storage.kamasChest"
                    : collector
                      ? "panels.storage.kamasCollector"
                      : mount
                        ? "panels.storage.kamasMount"
                        : "panels.storage.kamasBank",
                )}
              </span>
              <b>{formatNumber(storage?.kamas ?? 0)}</b>
              <input
                className={styles.amount}
                inputMode="numeric"
                placeholder={t("panels.storage.amount")}
                aria-label={t("panels.storage.amountLabel")}
                value={amount}
                disabled={locked}
                onChange={(event) => setAmount(event.target.value)}
              />
              <Button
                size="s"
                variant="primary"
                disabled={locked || mount || (storage?.kamas ?? 0) === 0}
                onClick={() => moveKamas(-1)}
              >
                {t("panels.storage.take")}
              </Button>
            </div>
          </section>
          <section
            className={styles.panel}
            aria-label={t("panels.storage.bag")}
          >
            <h5>{t("panels.storage.bag")}</h5>
            {grid(
              "bag",
              bagView,
              bagCount,
              t("panels.storage.bag"),
              t("panels.storage.emptyBag"),
            )}
            <div className={styles.kamas}>
              <span>{t("panels.storage.kamasBag")}</span>
              <b>{formatNumber(state.inventory.kamas)}</b>
              <Button
                size="s"
                variant="primary"
                disabled={
                  locked || collector || mount || state.inventory.kamas === 0
                }
                onClick={() => moveKamas(1)}
              >
                {t("panels.storage.put")}
              </Button>
            </div>
          </section>
        </div>

        {progress !== null && running ? (
          <div className={styles.batch}>
            <progress
              className={styles.bar}
              max={Math.max(1, progress.total)}
              value={progress.done + progress.skipped}
              aria-label={t("panels.storage.progress")}
            />
            <b className={styles.count}>
              {progress.done}/{progress.total}
            </b>
            <span className={styles.skipped}>
              {t("panels.storage.skipped", { n: progress.skipped })}
            </span>
            <Button
              size="s"
              variant="danger"
              onClick={() => runnerRef.current?.abort()}
            >
              {t("panels.storage.stop")}
            </Button>
          </div>
        ) : (
          <div className={styles.foot}>
            <small className={styles.note} role="status">
              {finishedText ??
                (kind === "bank"
                  ? t("panels.storage.cost", { n: storageCount })
                  : "")}
            </small>
            <Button
              size="s"
              disabled={loading}
              onClick={() => transferAll("storage")}
            >
              {t("panels.storage.transferToBag")}
            </Button>
            <Button
              size="s"
              variant="primary"
              disabled={loading || collector}
              onClick={() => transferAll("bag")}
            >
              {t("panels.storage.transferToStorage")}
            </Button>
          </div>
        )}
      </div>
    </Window>
  );
}
