/**
 * Ventana del mercadillo (HDV), modo compra (sprint 25, T6; maqueta aprobada v14
 * `25-mercadillo`, hecha sobre `Demonis/docs/screenshots/hdv-moderne.png`).
 *
 * Columna izquierda: «Objetos en venta» con nivel mínimo y máximo, «Categoría», lista de modelos
 * filtrada en el cliente (`selectHdvBuyView` con `filterModels`), búsqueda sin tildes con
 * «Restablecer» y «Plegar», secciones de filtros y «Monedero». Derecha: ficha del modelo
 * (`HdvSheet`). Pie: «Modo venta» y «Estadísticas».
 *
 * Presentacional: lee el `SessionState`, guarda en memoria el índice de modelos
 * (`buildModelIndex(lang, info.types)`) y los criterios, y solo llama a `onIntent` con
 * `hdvOpenType`, `hdvSelect`, `hdvBuy` y `hdvSearch` (búsqueda en las demás categorías). Cambiar filtros, nivel o búsqueda no manda nada.
 *
 * Modo venta (T7): con `info.mode === "sell"` el cuerpo es `SellPanel` (bolsa, formulario con la tasa
 * y «Tus objetos en venta») y el pie cambia a «Modo compra» y «Mis ventas».
 * - `onSellMode` / `onBuyMode`: cambiar de modo. El servidor cierra este intercambio y abre el otro
 *   (`ER10`/`ER11`, `GameClient.java:5644-5647, 5694-5699`); lo manda quien monta la ventana con
 *   `hdvSwitchMode`. Sin ellos, el botón sale deshabilitado.
 * - `onStats(templateId)`: «Estadísticas» del modelo seleccionado (`MarketStats`). Sin él, o sin
 *   modelo seleccionado, deshabilitado.
 * - `onHistory`: «Mis ventas» (`SalesHistory`). Sin él, deshabilitado.
 */

import {
  buildModelIndex,
  type HdvGroupId,
  type HdvModel,
  type HdvModelRow,
  type HdvOfferRow,
  type Intent,
  type IntentResult,
  type LangData,
  normalizeName,
  type SessionState,
  selectHdvBuyView,
  setsForTemplates,
} from "@dc/game-core";
import {
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { List } from "../../components/List";
import { NumberInput } from "../../components/NumberInput";
import { Select } from "../../components/Select";
import { Tooltip } from "../../components/Tooltip";
import { Window } from "../../components/Window";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import { HdvFilters } from "./HdvFilters";
import { HdvSheet } from "./HdvSheet";
import styles from "./HdvWindow.module.css";
import { categoryName, monsterName } from "./hdvText";
import { SellPanel } from "./SellPanel";
import { type CriteriaDraft, useHdvCriteria } from "./useHdvCriteria";

/**
 * Lo que el modo compra conserva al pasar por el modo venta (la ventana se desmonta entre el `EV` y
 * el `ECK` del otro modo): borrador de filtros, categoría y modelo seleccionados.
 */
export interface HdvSnapshot {
  draft: CriteriaDraft;
  category: number | null;
  model: number | null;
}

/** Tiempo que se ve el aviso «Compra hecha» (sprint 25, T6, estados). */
export const HDV_BOUGHT_NOTICE_MS = 2000;
/** Filas esqueleto mientras llega la `EHL` de la categoría. */
const SKELETON_ROWS = 6;
const ROW_HEIGHT = 32;

export interface HdvWindowProps {
  state: SessionState;
  lang: LangData;
  /** Reloj de la sesión (caducidad de la compra pendiente, `isHdvBuyPending`). */
  now: () => number;
  /** `session.do` de la sesión activa. */
  onIntent: (intent: Intent) => IntentResult;
  /** «x» de la ventana: la app envía `leaveExchange`. */
  onClose: () => void;
  /** URL del icono de una plantilla; `null` mientras no ha cargado. */
  iconFor?: (templateId: number) => string | null;
  /** Lugar del mercadillo para el título («Mercadillo de Astrub»); sin él, «Mercadillo». */
  place?: string;
  /** «Modo venta» (desde el modo compra). */
  onSellMode?: () => void;
  /** «Modo compra» (desde el modo venta). */
  onBuyMode?: () => void;
  /** «Estadísticas» del modelo seleccionado. */
  onStats?: (templateId: number) => void;
  /** «Mis ventas». */
  onHistory?: () => void;
  /** Filtros, categoría y modelo con los que arranca el modo compra (ver `HdvSnapshot`). */
  initial?: HdvSnapshot | undefined;
  /** Se llama en el modo compra cada vez que cambia el borrador, la categoría o el modelo. */
  onSnapshot?: (snapshot: HdvSnapshot) => void;
}

function modelName(
  lang: LangData,
  row: HdvModelRow,
  soulType: boolean,
): string {
  if (row.name !== null) return row.name;
  return soulType ? monsterName(lang, row.id) : `#${row.id}`;
}

function Skeleton(): ReactElement {
  return (
    <div
      className={styles.skeletonList}
      role="status"
      aria-busy="true"
      aria-label={t("panels.hdv.loadingModels")}
    >
      {Array.from({ length: SKELETON_ROWS }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: filas fijas sin identidad
        <div key={i} className={styles.skeletonRow}>
          <span className={styles.skeletonIcon} />
          <span className={styles.skeletonBar} />
        </div>
      ))}
    </div>
  );
}

export function HdvWindow({
  state,
  lang,
  now,
  onIntent,
  onClose,
  iconFor,
  place,
  onSellMode,
  onBuyMode,
  onStats,
  onHistory,
  initial,
  onSnapshot,
}: HdvWindowProps): ReactElement {
  const hdv = state.exchange?.hdv;
  const types = hdv?.info.types;
  const index = useMemo(
    () => buildModelIndex(lang, types ?? []),
    [lang, types],
  );
  const { draft, setDraft, check, applied, reset } = useHdvCriteria(
    initial?.draft,
  );
  const [open, setOpen] = useState<Readonly<Record<string, boolean>>>({
    main: true,
  });
  const [confirm, setConfirm] = useState<HdvOfferRow | null>(null);
  /** La oferta confirmada cambió de precio (`EHm+`) y el diálogo enseña el nuevo. */
  const [priceChanged, setPriceChanged] = useState(false);
  const view = selectHdvBuyView(state, index, applied, now());
  const lastMessage = view?.lastMessage ?? null;

  // Restauración tras volver del modo venta: pide la categoría (`EHT`), y cuando llega la `EHL`
  // selecciona el modelo si sigue en ella. Mientras queda algo por restaurar no se guarda nada.
  const restore = useRef<{ category: number | null; model: number | null }>({
    category: initial?.category ?? null,
    model: initial?.model ?? null,
  });
  const viewType = view?.type;
  const loadingModels = view?.loadingModels === true;
  const selectedId = view?.selected?.templateId ?? null;
  const [restoring, setRestoring] = useState(
    restore.current.category !== null || restore.current.model !== null,
  );
  const hasView = view !== null;
  useEffect(() => {
    if (!hasView) return;
    const r = restore.current;
    if (r.category !== null) {
      const category = r.category;
      r.category = null;
      if (viewType !== null) {
        r.model = null;
      } else if (!onIntent({ type: "hdvOpenType", category }).ok) {
        r.model = null;
      }
      if (r.model === null) setRestoring(false);
      return;
    }
    if (r.model !== null && viewType !== null && !loadingModels) {
      if (hdv?.templates.includes(r.model) === true) {
        onIntent({ type: "hdvSelect", templateId: r.model });
      }
      r.model = null;
    }
    if (r.category === null && r.model === null) setRestoring(false);
  });
  useEffect(() => {
    if (!hasView || restoring) return;
    onSnapshot?.({ draft, category: viewType ?? null, model: selectedId });
  }, [hasView, restoring, onSnapshot, draft, viewType, selectedId]);
  const [bought, setBought] = useState(false);

  // «Compra hecha» durante 2 s cada vez que llega un `Im068` (la compra deja `lastMessage` a `null`).
  useEffect(() => {
    if (lastMessage !== "bought") return;
    setBought(true);
    const timer = setTimeout(() => setBought(false), HDV_BOUGHT_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [lastMessage]);

  // Una compra sin respuesta caduca sola (`isHdvBuyPending`): se repinta cada segundo mientras
  // dure para desbloquear los botones aunque el servidor solo conteste con un `cs`.
  const [, setTick] = useState(0);
  const pending = view?.buyPending === true;
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [pending]);

  const categoryModels = useMemo(
    () => (view?.type == null ? [] : index.forType(view.type)),
    [index, view?.type],
  );
  const sets = useMemo(
    () => setsForTemplates(lang, categoryModels),
    [lang, categoryModels],
  );

  const title = t(place ? "panels.hdv.titleOf" : "panels.hdv.title", {
    place: place ?? "",
    level: hdv?.info.levelMax ?? 0,
  });

  const sellFooter = (
    <div className={styles.foot}>
      <Button
        variant="primary"
        disabled={onBuyMode === undefined}
        onClick={() => onBuyMode?.()}
      >
        {t("panels.hdv.buyMode")}
      </Button>
      <Button
        variant="secondary"
        disabled={onHistory === undefined}
        onClick={() => onHistory?.()}
      >
        {t("panels.hdv.history.title")}
      </Button>
      {/* H53: «Cerrar» en el pie, como el Flash. */}
      <Button variant="secondary" onClick={onClose}>
        {t("panels.hdv.close")}
      </Button>
    </div>
  );

  const footer = (
    <div className={styles.foot}>
      <Button
        variant="primary"
        disabled={onSellMode === undefined}
        onClick={() => onSellMode?.()}
      >
        {t("panels.hdv.sellMode")}
      </Button>
      <Button
        variant="secondary"
        disabled={onStats === undefined || view?.selected == null}
        onClick={() => {
          const id = view?.selected?.templateId;
          if (id !== undefined) onStats?.(id);
        }}
      >
        {t("panels.hdv.stats")}
      </Button>
      {/* H53: «Cerrar» en el pie, como el Flash. */}
      <Button variant="secondary" onClick={onClose}>
        {t("panels.hdv.close")}
      </Button>
    </div>
  );

  if (hdv === undefined || view === null) {
    return (
      <Window
        id="hdv"
        title={title}
        width={1040}
        height={620}
        onClose={onClose}
        footer={hdv?.info.mode === "sell" ? sellFooter : footer}
      >
        {hdv?.info.mode === "sell" ? (
          <SellPanel
            state={state}
            index={index}
            onIntent={onIntent}
            iconFor={iconFor}
          />
        ) : (
          <p className={styles.placeholder}>{t("panels.hdv.closed")}</p>
        )}
      </Window>
    );
  }

  const select = (templateId: number): void => {
    if (view.selected?.templateId === templateId) return;
    onIntent({ type: "hdvSelect", templateId });
  };

  const categories = [...view.categories]
    .map((type) => ({ value: String(type), label: categoryName(lang, type) }))
    .sort((a, b) => a.label.localeCompare(b.label, "es"));
  const categoryOptions =
    view.type === null
      ? [{ value: "", label: t("panels.hdv.chooseCategory") }, ...categories]
      : categories;

  const filtered = view.totalModels > 0 && view.models.length === 0;
  // Búsqueda en todas las categorías (`EHS<categoría>|<id>`, `BigStoreSearch` del Flash): con
  // tres letras o más y nada en la categoría abierta, se ofrecen los modelos de las demás.
  const searchText = normalizeName(applied.text.trim());
  const elsewhere: HdvModel[] =
    searchText.length >= 3 && view.models.length === 0
      ? index.types
          .filter((type) => type !== view.type)
          .flatMap((type) =>
            index.forType(type).filter((m) => m.nameKey.includes(searchText)),
          )
          .slice(0, 20)
      : [];
  const doReset = (): void => reset();
  const elsewhereBlock =
    elsewhere.length > 0 ? (
      <span className={styles.emptyFiltered}>
        {t("panels.hdv.searchElsewhere")}
        {elsewhere.map((m) => (
          <Button
            key={m.id}
            size="s"
            variant="secondary"
            onClick={() =>
              onIntent({
                type: "hdvSearch",
                category: m.type,
                templateId: m.id,
              })
            }
          >
            {m.name} · {categoryName(lang, m.type)}
          </Button>
        ))}
      </span>
    ) : null;
  let list: ReactNode;
  if (view.type === null && elsewhereBlock !== null) {
    list = elsewhereBlock;
  } else if (view.type === null) {
    list = (
      <p className={styles.listNote}>{t("panels.hdv.chooseCategoryHint")}</p>
    );
  } else if (view.loadingModels) {
    list = <Skeleton />;
  } else {
    list = (
      <List<HdvModelRow>
        className={styles.list ?? ""}
        ariaLabel={t("panels.hdv.models")}
        items={view.models}
        getKey={(row) => row.id}
        rowHeight={ROW_HEIGHT}
        selected={
          new Set(view.selected === null ? [] : [view.selected.templateId])
        }
        onSelectionChange={(next) => {
          const [id] = [...next];
          if (typeof id === "number") select(id);
        }}
        emptyText={
          elsewhereBlock !== null ? (
            elsewhereBlock
          ) : filtered ? (
            <span className={styles.emptyFiltered}>
              {t("panels.hdv.noMatch")}
              <Button size="s" variant="secondary" onClick={doReset}>
                {t("panels.hdv.reset")}
              </Button>
            </span>
          ) : (
            t("panels.hdv.emptyCategory")
          )
        }
        renderRow={(row) => (
          <span className={styles.model}>
            {iconFor?.(row.id) ? (
              <img
                className={styles.icon28}
                src={iconFor(row.id) ?? ""}
                alt=""
                draggable={false}
              />
            ) : (
              <span className={styles.icon28} aria-hidden="true" />
            )}
            <b>{modelName(lang, row, view.soulType)}</b>
            {row.level !== null && <small>{row.level}</small>}
          </span>
        )}
      />
    );
  }

  const onSearchKey = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const first = view.models[0];
    if (first !== undefined) select(first.id);
  };

  const levelError =
    !check.ok && (check.field === "levelMin" || check.field === "levelMax")
      ? check.reason
      : null;
  const anyOpen = Object.values(open).some(Boolean);

  return (
    <Window
      id="hdv"
      title={title}
      width={1040}
      height={620}
      onClose={onClose}
      footer={footer}
      initialFocus='input[type="search"]'
    >
      <div className={styles.root}>
        <div className={styles.left}>
          <div className={styles.head}>
            <b>{t("panels.hdv.forSale")}</b>
            <span>{t("panels.hdv.levelShort")}</span>
            <NumberInput
              className={styles.levelInput ?? ""}
              label={
                <span className={styles.srOnly}>
                  {t("panels.hdv.levelMin")}
                </span>
              }
              value={draft.levelMin}
              min={1}
              max={200}
              onValueChange={(levelMin) =>
                setDraft((d) => ({ ...d, levelMin }))
              }
            />
            <span>{t("panels.hdv.levelTo")}</span>
            <NumberInput
              className={styles.levelInput ?? ""}
              label={
                <span className={styles.srOnly}>
                  {t("panels.hdv.levelMax")}
                </span>
              }
              value={draft.levelMax}
              min={1}
              max={200}
              onValueChange={(levelMax) =>
                setDraft((d) => ({ ...d, levelMax }))
              }
            />
          </div>
          {levelError !== null && (
            <p className={styles.critError} role="alert">
              {levelError}
            </p>
          )}
          <Select
            className={styles.category ?? ""}
            label={t("panels.hdv.category")}
            options={categoryOptions}
            value={view.type === null ? "" : String(view.type)}
            onValueChange={(value) => {
              const type = Number(value);
              if (value !== "" && type !== view.type) {
                onIntent({ type: "hdvOpenType", category: type });
              }
            }}
          />
          <div className={styles.listBox}>{list}</div>
          <div className={styles.search}>
            <input
              type="search"
              className={styles.searchInput}
              placeholder={t("panels.hdv.search")}
              aria-label={t("panels.hdv.search")}
              value={draft.text}
              maxLength={64}
              onChange={(event) => {
                const text = event.target.value;
                setDraft((d) => ({ ...d, text }));
              }}
              onKeyDown={onSearchKey}
            />
            <Tooltip content={t("panels.hdv.resetHint")}>
              <button
                type="button"
                className={styles.iconButton}
                aria-label={t("panels.hdv.reset")}
                onClick={doReset}
              >
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3.5 8a4.5 4.5 0 1 0 1.4-3.3" />
                  <path d="M3 2.5v3h3" />
                </svg>
              </button>
            </Tooltip>
            <Tooltip content={t("panels.hdv.foldHint")}>
              <button
                type="button"
                className={styles.iconButton}
                aria-label={t("panels.hdv.fold")}
                aria-pressed={!anyOpen}
                disabled={!anyOpen}
                onClick={() => setOpen({})}
              >
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3.5 10 8 5.5 12.5 10" />
                </svg>
              </button>
            </Tooltip>
          </div>
          <HdvFilters
            lang={lang}
            draft={draft}
            check={check}
            sets={sets}
            open={open}
            onOpenChange={(group: HdvGroupId, next) =>
              setOpen((prev) => ({ ...prev, [group]: next }))
            }
            onChange={setDraft}
          />
          <p className={styles.purse}>
            {t("panels.hdv.purse")} <b>{formatNumber(view.kamas)}</b>{" "}
            {t("panels.hdv.kamas")}
          </p>
        </div>
        <div className={styles.right}>
          {lastMessage === "buyError" && (
            <p className={styles.error} role="alert">
              {t("panels.hdv.buyError")}
            </p>
          )}
          {bought && (
            <p className={styles.notice} role="status">
              {t("panels.hdv.bought")}
            </p>
          )}
          {view.selected === null ? (
            <p className={styles.sheetEmpty}>
              {view.type === null
                ? t("panels.hdv.chooseCategoryHint")
                : t("panels.hdv.chooseModel")}
            </p>
          ) : (
            <HdvSheet
              key={view.selected.templateId}
              view={view}
              selected={view.selected}
              lang={lang}
              iconFor={iconFor}
              onBuy={(row) => {
                setPriceChanged(false);
                setConfirm(row);
              }}
            />
          )}
        </div>
      </div>
      {confirm !== null && view.selected !== null && (
        <Dialog
          open
          title={t(
            confirm.lot > 1 ? "panels.hdv.confirmLot" : "panels.hdv.confirm",
            {
              lot: confirm.lot,
              name:
                view.selected.model?.name ??
                monsterName(lang, view.selected.templateId),
            },
          )}
          description={`${priceChanged ? `${t("panels.hdv.priceChanged")} ` : ""}${t(
            "panels.hdv.confirmText",
            {
              price: formatNumber(confirm.price),
              left: formatNumber(view.kamas - confirm.price),
            },
          )}`}
          confirmLabel={t("panels.hdv.buy")}
          confirmDisabled={view.kamas < confirm.price || view.buyPending}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            const result = onIntent({
              type: "hdvBuy",
              lineId: confirm.lineId,
              lot: confirm.lot,
              price: confirm.price,
            });
            if (!result.ok && result.reason === "changed") {
              // Llegó un `EHm+` tras abrir el diálogo: se enseña el precio nuevo y se vuelve a pedir.
              const fresh = view.selected?.groups
                .find((g) => g.lot === confirm.lot)
                ?.rows.find((r) => r.lineId === confirm.lineId);
              if (fresh !== undefined) {
                setPriceChanged(true);
                setConfirm(fresh);
                return;
              }
            }
            setConfirm(null);
          }}
        />
      )}
    </Window>
  );
}
