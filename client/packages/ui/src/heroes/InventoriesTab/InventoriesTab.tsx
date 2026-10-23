import type {
  SessionId,
  TransferProgress,
  TransferRequest,
  TransferStack,
  TransferStage,
} from "@dc/game-core";
import { type ReactElement, useEffect, useMemo, useState } from "react";

import { Button } from "../../components/Button";
import { type ItemRarity, ItemSlot } from "../../components/ItemSlot";
import { NumberInput } from "../../components/NumberInput";
import { Select } from "../../components/Select";
import { TextField } from "../../components/TextField";
import { t } from "../../i18n";
import styles from "./InventoriesTab.module.css";

/** Objeto de un inventario ya resuelto con el lang (nombre, nivel y categoría). */
export interface InventoriesTabItem {
  readonly guid: number;
  readonly templateId: number;
  readonly quantity: number;
  /** `-1` si no está equipado; los equipados no se pueden pasar. */
  readonly position: number;
  readonly name: string;
  readonly level: number;
  /** Clave estable de la categoría (tipo del lang). */
  readonly category: string;
  readonly categoryLabel: string;
  /** `ItemInstance.rarity.tier`. */
  readonly rarity: 0 | 1 | 2 | 3;
}

/** Héroe conectado con personaje y sus objetos. */
export interface InventoriesTabHero {
  readonly id: SessionId;
  readonly name: string;
  readonly mapId: number | null;
  readonly inFight: boolean;
  readonly items: readonly InventoriesTabItem[];
}

export interface InventoriesTabProps {
  /** Sesiones conectadas con personaje, en orden de hueco. */
  heroes: readonly InventoriesTabHero[];
  /** `InventoryTransfer.snapshot()` (T9); sin él, la pestaña no muestra progreso. */
  transfer?: TransferProgress | null;
  /**
   * `InventoryTransfer.run`. Con `null` (aún sin orquestador) el botón queda deshabilitado con
   * «Transferencia no disponible».
   */
  onSend: ((request: TransferRequest) => void) | null;
  /** URL del icono de una plantilla; sin ella (o `null`), un marcador con el id de plantilla. */
  iconUrl?: (templateId: number) => string | null;
  /** Copia el diagnóstico (JSON); por defecto, al portapapeles. */
  onCopyDiagnostic?: (text: string) => void;
  /** Casillas por página (42). */
  pageSize?: number;
  /** Guids de pilas ya marcadas (completas) del primer héroe; para historias y capturas. */
  initialMarks?: readonly number[];
}

const DEFAULT_PAGE = 42;
type SortKey = "name" | "level" | "quantity" | "rarity";
type SortValue = `${SortKey}.${"asc" | "desc"}`;
const SORTS: readonly SortValue[] = [
  "name.asc",
  "name.desc",
  "level.asc",
  "level.desc",
  "quantity.asc",
  "quantity.desc",
  "rarity.asc",
  "rarity.desc",
];
const RARITIES: readonly ItemRarity[] = ["common", "rare", "epic", "legendary"];
const ALL = "";
const EMPTY_MARKS: ReadonlyMap<number, number> = new Map();

/** Sin tildes ni mayúsculas, para la búsqueda. */
function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/** Marcador SVG con el id de plantilla mientras no haya iconos de objeto resueltos. */
export function itemMarker(templateId: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect x="4" y="4" width="32" height="32" rx="4" fill="#d9c9a3" stroke="#7a5c3a" stroke-width="1.5"/><text x="20" y="24" font-family="sans-serif" font-size="11" font-weight="700" text-anchor="middle" fill="#4a3620">${templateId}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function compare(
  a: InventoriesTabItem,
  b: InventoriesTabItem,
  key: SortKey,
): number {
  switch (key) {
    case "name":
      return a.name.localeCompare(b.name, "es");
    case "level":
      return a.level - b.level;
    case "quantity":
      return a.quantity - b.quantity;
    case "rarity":
      return a.rarity - b.rarity;
  }
}

function CheckIcon(): ReactElement {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <path d="M2.5 6.5l2.3 2.3L9.5 3.5" />
    </svg>
  );
}

function diagnosticText(transfer: TransferProgress): string {
  return JSON.stringify(
    transfer.diagnostic ?? { error: transfer.error },
    null,
    2,
  );
}

/**
 * Pestaña «Inventarios» del panel Héroes (sprint 20, T12): marca pilas del inventario de un héroe y
 * las pasa a otro con la transferencia automatizada (T9). Presentacional: recibe los héroes con sus
 * objetos ya resueltos con el lang y el progreso de la transferencia; no conoce el gestor ni la red.
 */
export function InventoriesTab({
  heroes,
  transfer = null,
  onSend,
  iconUrl,
  onCopyDiagnostic,
  pageSize = DEFAULT_PAGE,
  initialMarks,
}: InventoriesTabProps): ReactElement {
  const [giverId, setGiverId] = useState<string>(heroes[0]?.id ?? "");
  const [receiverId, setReceiverId] = useState<string>(heroes[1]?.id ?? "");
  const [inviter, setInviter] = useState<"source" | "target">("source");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(ALL);
  const [sort, setSort] = useState<SortValue>("name.asc");
  const [page, setPage] = useState(0);
  /** Marcas del que da; al cambiar de héroe se descartan. */
  const [marks, setMarks] = useState<{
    owner: string;
    stacks: ReadonlyMap<number, number>;
  }>(() => {
    const first = heroes[0];
    if (first === undefined || initialMarks === undefined)
      return { owner: "", stacks: EMPTY_MARKS };
    const initial = new Map<number, number>();
    for (const item of first.items)
      if (initialMarks.includes(item.guid))
        initial.set(item.guid, item.quantity);
    return { owner: first.id, stacks: initial };
  });
  const [asking, setAsking] = useState<{ guid: number; value: number } | null>(
    null,
  );
  const [started, setStarted] = useState(false);
  const [copied, setCopied] = useState(false);

  const ids: readonly string[] = heroes.map((h) => h.id);
  const effectiveGiver = ids.includes(giverId) ? giverId : (ids[0] ?? "");
  const effectiveReceiver =
    ids.includes(receiverId) && receiverId !== effectiveGiver
      ? receiverId
      : (ids.find((id) => id !== effectiveGiver) ?? "");
  const giver = heroes.find((h) => h.id === effectiveGiver) ?? null;
  const receiver = heroes.find((h) => h.id === effectiveReceiver) ?? null;
  const busy = transfer?.busy ?? false;

  const stacks = marks.owner === effectiveGiver ? marks.stacks : EMPTY_MARKS;

  const transferable = useMemo(
    () => (giver?.items ?? []).filter((item) => item.position === -1),
    [giver],
  );
  const categories = useMemo(() => {
    const seen = new Map<string, string>();
    for (const item of transferable)
      if (!seen.has(item.category)) seen.set(item.category, item.categoryLabel);
    return [...seen].sort((a, b) => a[1].localeCompare(b[1], "es"));
  }, [transferable]);
  const effectiveCategory = categories.some(([key]) => key === category)
    ? category
    : ALL;
  const filtered = useMemo(() => {
    const needle = fold(query.trim());
    const [key, dir] = sort.split(".") as [SortKey, "asc" | "desc"];
    return transferable
      .filter(
        (item) =>
          (effectiveCategory === ALL || item.category === effectiveCategory) &&
          (needle === "" || fold(item.name).includes(needle)),
      )
      .sort((a, b) => {
        const order = compare(a, b, key);
        return (dir === "asc" ? order : -order) || a.guid - b.guid;
      });
  }, [transferable, query, effectiveCategory, sort]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages - 1);
  const visible = filtered.slice(current * pageSize, (current + 1) * pageSize);

  useEffect(() => {
    if (page !== current) setPage(current);
  }, [page, current]);

  const setStacks = (next: ReadonlyMap<number, number>): void =>
    setMarks({ owner: effectiveGiver, stacks: next });
  const toggle = (item: InventoriesTabItem): void => {
    const next = new Map(stacks);
    if (next.has(item.guid)) next.delete(item.guid);
    else next.set(item.guid, item.quantity);
    setStacks(next);
  };
  const markedCount = stacks.size;

  const reason = (() => {
    if (onSend === null) return t("heroes.inv.reason.unavailable");
    if (busy) return t("heroes.inv.reason.busy");
    if (giver === null || receiver === null || giver.id === receiver.id)
      return t("heroes.inv.reason.same");
    if (giver.inFight || receiver.inFight) return t("heroes.inv.reason.fight");
    if (giver.mapId === null || giver.mapId !== receiver.mapId)
      return t("heroes.inv.reason.map");
    if (markedCount === 0) return t("heroes.inv.reason.none");
    return null;
  })();

  const send = (): void => {
    if (reason !== null || onSend === null) return;
    if (giver === null || receiver === null) return;
    const items: TransferStack[] = [...stacks].map(([guid, quantity]) => ({
      guid,
      quantity,
    }));
    setStarted(true);
    setCopied(false);
    onSend({ from: giver.id, to: receiver.id, items, inviter });
  };

  const copy = (): void => {
    if (transfer === null) return;
    const text = diagnosticText(transfer);
    if (onCopyDiagnostic !== undefined) onCopyDiagnostic(text);
    else void navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
  };

  if (heroes.length < 2) {
    return (
      <p className={styles.empty} data-heroes="inventories">
        {t("heroes.inv.needTwo")}
      </p>
    );
  }

  const heroOptions = heroes.map((h) => ({
    value: h.id as string,
    label: h.name,
  }));
  const askedItem =
    asking === null
      ? null
      : (transferable.find((i) => i.guid === asking.guid) ?? null);
  const showResult = started && !busy && transfer !== null;
  const stageLabel = (stage: TransferStage | null): string =>
    stage === null ? "" : t(`heroes.inv.stage.${stage}`);

  return (
    <div className={styles.root} data-heroes="inventories">
      <div className={styles.row3}>
        <Select
          label={t("heroes.inv.giver")}
          options={heroOptions}
          value={effectiveGiver}
          disabled={busy}
          onValueChange={(next) => {
            setGiverId(next);
            setAsking(null);
            setPage(0);
          }}
        />
        <Select
          label={t("heroes.inv.receiver")}
          options={heroOptions.filter((o) => o.value !== effectiveGiver)}
          value={effectiveReceiver}
          disabled={busy}
          onValueChange={setReceiverId}
        />
        <Select
          label={t("heroes.inv.inviter")}
          options={[
            { value: "source", label: t("heroes.inv.inviter.source") },
            { value: "target", label: t("heroes.inv.inviter.target") },
          ]}
          value={inviter}
          disabled={busy}
          onValueChange={setInviter}
        />
      </div>
      <div className={styles.filters}>
        <TextField
          className={styles.search ?? ""}
          type="search"
          label={t("heroes.inv.search")}
          value={query}
          disabled={busy}
          onChange={(event) => {
            setQuery(event.currentTarget.value);
            setPage(0);
          }}
        />
        <Select
          className={styles.narrow ?? ""}
          label={t("heroes.inv.category")}
          options={[
            { value: ALL, label: t("heroes.inv.categoryAll") },
            ...categories.map(([value, label]) => ({ value, label })),
          ]}
          value={effectiveCategory}
          disabled={busy}
          onValueChange={(next) => {
            setCategory(next);
            setPage(0);
          }}
        />
      </div>
      <div className={styles.filters}>
        <Select
          className={styles.sort ?? ""}
          label={t("heroes.inv.sort")}
          options={SORTS.map((value) => ({
            value,
            label: t(`heroes.inv.sort.${value}`),
          }))}
          value={sort}
          disabled={busy}
          onValueChange={setSort}
        />
        <div className={styles.markButtons}>
          <Button
            size="s"
            disabled={busy || filtered.length === 0}
            onClick={() => {
              const next = new Map(stacks);
              for (const item of filtered) next.set(item.guid, item.quantity);
              setStacks(next);
            }}
          >
            {t("heroes.inv.markAll")}
          </Button>
          <Button
            size="s"
            variant="ghost"
            disabled={busy || markedCount === 0}
            onClick={() => setStacks(EMPTY_MARKS)}
          >
            {t("heroes.inv.clearMarks")}
          </Button>
        </div>
      </div>

      {transferable.length === 0 ? (
        <p className={styles.empty}>{t("heroes.inv.empty")}</p>
      ) : filtered.length === 0 ? (
        <p className={styles.empty}>{t("heroes.inv.noMatch")}</p>
      ) : (
        <>
          <fieldset
            className={styles.grid}
            aria-label={t("heroes.inv.grid", { name: giver?.name ?? "" })}
            data-locked={busy || undefined}
          >
            {visible.map((item) => {
              const marked = stacks.get(item.guid);
              return (
                <div
                  key={item.guid}
                  className={styles.cell}
                  data-marked={marked !== undefined || undefined}
                  data-guid={item.guid}
                >
                  <ItemSlot
                    item={{
                      icon:
                        iconUrl?.(item.templateId) ??
                        itemMarker(item.templateId),
                      name: item.name,
                      quantity: item.quantity,
                      rarity: RARITIES[item.rarity] ?? "common",
                    }}
                    ariaLabel={t("heroes.inv.slot", {
                      name: item.name,
                      level: item.level,
                      quantity: item.quantity,
                    })}
                    selected={marked !== undefined}
                    disabled={busy}
                    onClick={(event) => {
                      if (event.shiftKey && item.quantity > 1) {
                        setAsking({
                          guid: item.guid,
                          value: marked ?? item.quantity,
                        });
                        return;
                      }
                      setAsking(null);
                      toggle(item);
                    }}
                  />
                  {marked !== undefined && (
                    <span className={styles.check}>
                      <CheckIcon />
                    </span>
                  )}
                  {marked !== undefined && marked < item.quantity && (
                    <span className={styles.partial}>{marked}</span>
                  )}
                </div>
              );
            })}
          </fieldset>
          {pages > 1 && (
            <div className={styles.pager}>
              <Button
                size="s"
                variant="ghost"
                disabled={busy || current === 0}
                onClick={() => setPage(current - 1)}
              >
                {t("heroes.inv.prev")}
              </Button>
              <span className={styles.muted}>
                {t("heroes.inv.page", { page: current + 1, pages })}
              </span>
              <Button
                size="s"
                variant="ghost"
                disabled={busy || current >= pages - 1}
                onClick={() => setPage(current + 1)}
              >
                {t("heroes.inv.next")}
              </Button>
            </div>
          )}
        </>
      )}

      {asking !== null && askedItem !== null && (
        <div className={styles.ask} data-heroes="inventories-quantity">
          <NumberInput
            label={t("heroes.inv.quantity", {
              name: askedItem.name,
              max: askedItem.quantity,
            })}
            min={1}
            max={askedItem.quantity}
            value={asking.value}
            onValueChange={(value) =>
              setAsking({ guid: asking.guid, value: value ?? 1 })
            }
          />
          <Button
            size="s"
            variant="confirm"
            onClick={() => {
              const next = new Map(stacks);
              next.set(
                askedItem.guid,
                Math.min(Math.max(1, asking.value), askedItem.quantity),
              );
              setStacks(next);
              setAsking(null);
            }}
          >
            {t("heroes.inv.quantity.ok")}
          </Button>
          <Button size="s" variant="ghost" onClick={() => setAsking(null)}>
            {t("heroes.inv.quantity.cancel")}
          </Button>
        </div>
      )}

      <footer className={styles.footer}>
        {busy && transfer !== null && (
          <div className={styles.progress} data-heroes="inventories-progress">
            <div className={styles.progressHead}>
              <span>{stageLabel(transfer.stage)}</span>
              <span>
                {t("heroes.inv.progress", {
                  done: transfer.done,
                  total: transfer.total,
                })}
              </span>
            </div>
            <div
              className={styles.track}
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={transfer.total}
              aria-valuenow={transfer.done}
            >
              <div
                className={styles.fill}
                style={{
                  width: `${transfer.total === 0 ? 0 : (100 * transfer.done) / transfer.total}%`,
                }}
              />
            </div>
          </div>
        )}
        {showResult && transfer.error === null && (
          <p className={styles.ok} role="status">
            {t(
              transfer.done === 1 ? "heroes.inv.done.one" : "heroes.inv.done",
              { count: transfer.done },
            )}
          </p>
        )}
        {showResult && transfer.error !== null && (
          <div className={styles.errorBox} role="alert">
            <span>{transfer.error}</span>
            <Button size="s" variant="secondary" onClick={copy}>
              {copied ? t("heroes.inv.copied") : t("heroes.inv.copyDiagnostic")}
            </Button>
          </div>
        )}
        <div className={styles.send}>
          <span className={styles.count}>
            {t(
              markedCount === 1 ? "heroes.inv.marked.one" : "heroes.inv.marked",
              { count: markedCount },
            )}
          </span>
          {reason !== null && !busy && (
            <span className={styles.muted} data-heroes="inventories-reason">
              {reason}
            </span>
          )}
          <Button
            variant="primary"
            disabled={reason !== null}
            aria-description={reason ?? undefined}
            onClick={send}
          >
            {t("heroes.inv.send")}
          </Button>
        </div>
      </footer>
    </div>
  );
}
