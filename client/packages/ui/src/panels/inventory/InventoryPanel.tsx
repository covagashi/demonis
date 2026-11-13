/**
 * Panel Inventario (sprint 21, T6). Maqueta v9 aprobada (`docs/maquetas/capturas/21-ficha-inventario.webp`,
 * `fuente/win/ventanas.js`): muñeco con las casillas de equipo y la fila de dofus, panoplias, rejilla
 * de la mochila con pestañas y búsqueda, barra de pods, kamas y panel de detalle del objeto.
 *
 * Presentacional: lee `SessionState` con los selectores de `@dc/game-core` y solo llama a
 * `onIntent` (`equipItem`, `unequipItem`, `useItem`, `dropItem`, `destroyItem`). El estado lo fija
 * el servidor (`OM`, `OR`, `OQ`...); si la intención se rechaza, se enseña el motivo.
 */

import {
  allowedPositionsOf,
  certificateMountId,
  checkEquip,
  describeItemEffects,
  feedCandidates,
  type Intent,
  type IntentResult,
  type ItemInstance,
  isLivingItem,
  itemLevelOf,
  itemSuperTypeOf,
  type LangData,
  livingItemInfo,
  type QuickSetBlock,
  quickSetBlocked,
  rarityName,
  type SessionState,
  selectBag,
  selectEquipped,
} from "@dc/game-core";
import {
  type DragEvent,
  type ReactElement,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { Button } from "../../components/Button";
import { type MenuEntry, useContextMenu } from "../../components/ContextMenu";
import { Dialog } from "../../components/Dialog";
import { Gauge } from "../../components/Gauge";
import {
  clearPick,
  ITEM_DRAG_TYPE,
  ItemSlot,
  type ItemSlotItem,
  setPick,
  usePick,
} from "../../components/ItemSlot";
import { NumberInput } from "../../components/NumberInput";
import { Tooltip } from "../../components/Tooltip";
import { Window } from "../../components/Window";
import { isTouchDevice, useDeviceMode } from "../../device";
import { formatNumber } from "../../format";
import { type I18nKey, t } from "../../i18n";
import { useSetting } from "../../settings/useSettings";
import { showItemSheet } from "../item-sheet/store";
import { QuickSetDialog } from "../quick-sets/QuickSetDialog";
import { blockedText, QuickSetStrip } from "../quick-sets/QuickSetStrip";
import { useQuickSetSlots } from "../quick-sets/useQuickSetSlots";
import styles from "./InventoryPanel.module.css";
import {
  itemDescription,
  itemName,
  itemPods,
  itemSetOf,
  itemTypeName,
} from "./lookup";
import {
  BAG_CATEGORIES,
  type BagCategory,
  CONSUMABLE_SUPERTYPE,
  EQUIPMENT_SLOTS,
  type EquipSlotDef,
  OWNER_EFFECT,
  SUPERTYPE_OF_CATEGORY,
} from "./slots";

export interface InventoryPanelProps {
  state: SessionState;
  lang: LangData;
  /** `session.do` de la sesión activa. */
  onIntent: (intent: Intent) => IntentResult;
  /** «Ver la montura» de un certificado (sprint 47, H67): pide `Rd` y abre su ficha. */
  onViewMount?: (mountId: number) => void;
  onClose: () => void;
  /** URL del icono de una plantilla (`@dc/assets-runtime`); `null` mientras no ha cargado. */
  iconFor?: (templateId: number) => string | null;
  /** Muñeco del personaje (canvas aparte montado por la app); sin él, el hueco queda vacío. */
  doll?: ReactNode;
  /** Sprint 28: URL del icono 1..30 de un conjunto (`quickSetIconUrl`); sin ella, el número. */
  quickSetIconFor?: (icon: number) => string | null;
  /** Reloj de la sesión (para caducar el estado pendiente de un conjunto a los 3 s). */
  now?: () => number;
}

const ERROR_MS = 4000;
const MIN_CELLS = 36;
const COLUMNS = 6;

function errorText(reason: string): string {
  const key = `inventory.error.${reason}` as I18nKey;
  const text = t(key);
  return text === key ? t("inventory.error.generic") : text;
}

function lastErrorText(code: string): string {
  if (code === "delete") return t("inventory.error.delete");
  if (code.startsWith("equip:")) {
    return t("inventory.error.equip", { code: code.slice(6) });
  }
  return t("inventory.error.generic");
}

function guidData(guid: number): string {
  return guid.toString(16);
}

interface QuantityRequest {
  kind: "drop" | "destroy";
  guid: number;
}

export function InventoryPanel({
  state,
  lang,
  onIntent,
  onClose,
  iconFor,
  doll,
  quickSetIconFor,
  now,
  onViewMount,
}: InventoryPanelProps): ReactElement {
  const menu = useContextMenu();
  // Sprint 55 (T4): en el móvil, hoja con equipo, mochila y franja de acciones; en táctil, el
  // objeto elegido con un toque hace de arrastre.
  const device = useDeviceMode();
  const phone = device === "phone";
  const touch = isTouchDevice(device);
  const pick = usePick();
  // Sprint 30 (T6a): `general.confirmDropItem` (`OPTION_CONFIRM_DROPITEM`).
  const confirmDropItem = useSetting("general.confirmDropItem");
  const inFight = state.fight != null;
  const loading = state.character === null || state.phase !== "world";
  const [category, setCategory] = useState<BagCategory>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [dragGuid, setDragGuid] = useState<number | null>(null);
  const [overGrid, setOverGrid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState<QuantityRequest | null>(null);
  // Sprint 47 (H38): alimentar o cambiar la apariencia de un objeto vivo.
  const [obvi, setObvi] = useState<{
    mode: "feed" | "skin";
    guid: number;
  } | null>(null);
  const [obviValue, setObviValue] = useState<number>(1);
  const [amount, setAmount] = useState(1);

  const [quickSetIndex, setQuickSetIndex] = useState<number | null>(null);
  const quickSlots = useQuickSetSlots(state, now);
  const blocked: QuickSetBlock | null = useMemo(
    () => quickSetBlocked(state),
    [state],
  );
  const quickSetError = state.inventory.quickSetError;

  const items = state.inventory.items;
  const equipped = useMemo(() => selectEquipped(state), [state]);
  const bag = useMemo(() => selectBag(state, {}, lang), [state, lang]);
  const level = state.character?.level ?? 0;

  // Un error se enseña 4 s; el del servidor (`lastError`) se enseña al cambiar.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showError = (text: string | null): void => {
    if (timer.current !== null) clearTimeout(timer.current);
    setError(text);
    if (text !== null) {
      timer.current = setTimeout(() => setError(null), ERROR_MS);
    }
  };
  const lastError = state.inventory.lastError;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `showError` solo toca estado propio
  useEffect(() => {
    if (lastError !== null) showError(lastErrorText(lastError));
  }, [lastError]);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  // El arrastre termina siempre con `dragend`: se apagan los resaltes.
  useEffect(() => {
    const end = (): void => {
      setDragGuid(null);
      setOverGrid(false);
    };
    window.addEventListener("dragend", end);
    window.addEventListener("drop", end);
    return () => {
      window.removeEventListener("dragend", end);
      window.removeEventListener("drop", end);
    };
  }, []);

  const run = (intent: Intent): boolean => {
    const result = onIntent(intent);
    if (result.ok) {
      showError(null);
      return true;
    }
    showError(errorText(result.reason));
    return false;
  };

  const equipQuickSet = (index: number): void => {
    const result = onIntent({ type: "quickSetEquip", index });
    if (result.ok) {
      showError(null);
      return;
    }
    showError(
      blocked !== null ? blockedText(blocked) : errorText(result.reason),
    );
  };

  const matches = (item: ItemInstance): boolean => {
    if (category === "equipment") {
      if ((allowedPositionsOf(lang, item.templateId) ?? []).length === 0) {
        return false;
      }
    } else if (category !== "all") {
      if (
        itemSuperTypeOf(lang, item.templateId) !==
        SUPERTYPE_OF_CATEGORY[category]
      ) {
        return false;
      }
    }
    const needle = query.trim().toLowerCase();
    return (
      needle === "" ||
      itemName(lang, item.templateId).toLowerCase().includes(needle)
    );
  };
  const visible = bag.filter(matches);
  const cells = Math.max(
    MIN_CELLS,
    Math.ceil(visible.length / COLUMNS) * COLUMNS,
  );

  const toSlotItem = (item: ItemInstance): ItemSlotItem => {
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

  const equip = (item: ItemInstance): void => {
    const allowed = allowedPositionsOf(lang, item.templateId) ?? [];
    if (allowed.length > 0) {
      const target = allowed.find((p) => !equipped.has(p)) ?? allowed[0];
      if (target !== undefined) {
        run({ type: "equipItem", guid: item.guid, position: target });
      }
      return;
    }
    if (itemSuperTypeOf(lang, item.templateId) === CONSUMABLE_SUPERTYPE) {
      run({ type: "useItem", guid: item.guid, quantity: 1 });
    }
  };
  const unequip = (item: ItemInstance): void => {
    run({ type: "unequipItem", guid: item.guid });
  };

  const dropOnSlot = (position: number, data: string): void => {
    const guid = Number.parseInt(data, 16);
    if (!items.has(guid)) return;
    run({ type: "equipItem", guid, position });
  };
  const dropOnGrid = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault();
    setOverGrid(false);
    const data = event.dataTransfer.getData(ITEM_DRAG_TYPE);
    const item = items.get(Number.parseInt(data, 16));
    if (item !== undefined && item.position >= 0) unequip(item);
  };

  const pickedGuid =
    touch && pick?.type === ITEM_DRAG_TYPE
      ? Number.parseInt(pick.data, 16)
      : null;
  const activeGuid = dragGuid ?? pickedGuid;
  const validTarget = (def: EquipSlotDef): boolean => {
    if (activeGuid === null) return false;
    const item = items.get(activeGuid);
    return (
      item !== undefined &&
      item.position !== def.position &&
      checkEquip(lang, item.templateId, def.position, level).ok
    );
  };

  const openMenu = (
    event: { clientX: number; clientY: number; preventDefault(): void },
    item: ItemInstance,
  ): void => {
    event.preventDefault();
    setSelected(item.guid);
    const allowed = allowedPositionsOf(lang, item.templateId) ?? [];
    const entries: MenuEntry[] = [];
    if (itemSuperTypeOf(lang, item.templateId) === CONSUMABLE_SUPERTYPE) {
      entries.push({
        id: "use",
        label: t("inventory.action.use"),
        onSelect: () => run({ type: "useItem", guid: item.guid, quantity: 1 }),
      });
    }
    if (allowed.length > 0) {
      entries.push(
        item.position >= 0
          ? {
              id: "unequip",
              label: t("inventory.action.unequip"),
              disabled: inFight,
              reason: t("inventory.fight"),
              onSelect: () => unequip(item),
            }
          : {
              id: "equip",
              label: t("inventory.action.equip"),
              disabled: inFight,
              reason: t("inventory.fight"),
              onSelect: () => equip(item),
            },
      );
    }
    if (isLivingItem(item)) {
      entries.push(
        {
          id: "obviFeed",
          label: t("inventory.action.obviFeed"),
          disabled: inFight,
          reason: t("inventory.fight"),
          onSelect: () => setObvi({ mode: "feed", guid: item.guid }),
        },
        {
          id: "obviSkin",
          label: t("inventory.action.obviSkin"),
          disabled: inFight,
          reason: t("inventory.fight"),
          onSelect: () => {
            setObviValue(1);
            setObvi({ mode: "skin", guid: item.guid });
          },
        },
        {
          id: "obviDissociate",
          label: t("inventory.action.obviDissociate"),
          disabled: inFight,
          reason: t("inventory.fight"),
          onSelect: () =>
            run({ type: "obvi", action: "dissociate", guid: item.guid }),
        },
      );
    }
    // `Ol<guid>` (sprint 53, H38): el servidor alterna el vínculo; el efecto 987 es «Lié à».
    const linked = item.effects.some((e) => e.id === OWNER_EFFECT);
    entries.push({
      id: linked ? "unlink" : "link",
      label: t(linked ? "inventory.action.unlink" : "inventory.action.link"),
      disabled: inFight,
      reason: t("inventory.fight"),
      onSelect: () => run({ type: "obvi", action: "link", guid: item.guid }),
    });
    const certificate = certificateMountId(item);
    if (certificate !== null && onViewMount !== undefined) {
      entries.push({
        id: "viewMount",
        label: t("inventory.action.viewMount"),
        onSelect: () => onViewMount(certificate),
      });
    }
    entries.push(
      {
        id: "drop",
        label: t("inventory.action.drop"),
        disabled: inFight,
        reason: t("inventory.fight"),
        onSelect: () => askQuantity("drop", item),
      },
      {
        id: "destroy",
        label: t("inventory.action.destroy"),
        disabled: inFight,
        reason: t("inventory.fight"),
        onSelect: () => askQuantity("destroy", item),
      },
      // Ficha completa (sprint 48, H48; AS2 `ItemViewer.as`).
      {
        id: "sheet",
        label: t("itemSheet.open"),
        onSelect: () =>
          showItemSheet({
            templateId: item.templateId,
            effects: item.effects,
            quantity: item.quantity,
            rarity: item.rarity.tier,
          }),
      },
    );
    menu.openAt(
      event.clientX,
      event.clientY,
      entries,
      itemName(lang, item.templateId),
    );
  };

  const askQuantity = (kind: QuantityRequest["kind"], item: ItemInstance) => {
    // Sin confirmación y con una sola unidad no hay nada que preguntar: `OD` directo.
    if (kind === "drop" && !confirmDropItem && item.quantity <= 1) {
      run({ type: "dropItem", guid: item.guid, quantity: 1 });
      return;
    }
    setAmount(1);
    setQuantity({ kind, guid: item.guid });
  };
  const quantityItem = quantity === null ? undefined : items.get(quantity.guid);
  const confirmQuantity = (): void => {
    if (quantity !== null && quantityItem !== undefined) {
      run({
        type: quantity.kind === "drop" ? "dropItem" : "destroyItem",
        guid: quantity.guid,
        quantity: amount,
      });
    }
    setQuantity(null);
  };

  const selectedItem = selected === null ? undefined : items.get(selected);
  const obviItem = obvi === null ? undefined : items.get(obvi.guid);

  const cellFor = (
    item: ItemInstance,
    dragOk: boolean,
    size?: "m",
  ): ReactElement => (
    <ItemSlot
      item={toSlotItem(item)}
      selected={selected === item.guid}
      {...(size === undefined ? {} : { size })}
      {...(dragOk && !inFight ? { dragData: guidData(item.guid) } : {})}
      pickable
      onDragStart={() => setDragGuid(item.guid)}
      onClick={() => setSelected(item.guid)}
      onDoubleClick={() => (item.position >= 0 ? unequip(item) : equip(item))}
      onContextMenu={(event) => openMenu(event, item)}
    />
  );

  // Panoplias de las piezas equipadas: nombre y piezas llevadas sobre el total.
  const sets = useMemo(() => {
    const found = new Map<
      number,
      { name: string; count: number; total: number }
    >();
    for (const item of equipped.values()) {
      const set = itemSetOf(lang, item.templateId);
      if (set === null) continue;
      const entry = found.get(set.id) ?? {
        name: set.name,
        count: 0,
        total: set.templates.length,
      };
      entry.count++;
      found.set(set.id, entry);
    }
    return [...found.values()];
  }, [equipped, lang]);

  const renderEquip = (def: EquipSlotDef, phoneSlot: boolean): ReactElement => {
    const item = equipped.get(def.position);
    const label = t(def.label);
    const valid = validTarget(def);
    // En táctil solo los huecos válidos reciben el soltado (y pulsan); con ratón, todos.
    const dropHere = !touch || valid;
    const wrapProps = phoneSlot
      ? { className: styles.eqCell }
      : {
          className: styles.equip,
          style: {
            left: `calc(${def.x} * var(--u))`,
            top: `calc(${def.y} * var(--u))`,
          },
        };
    return (
      <div
        key={def.position}
        {...wrapProps}
        data-dofus={def.dofus || undefined}
        data-valid={valid || undefined}
        data-slot={def.position}
      >
        {item === undefined ? (
          <>
            <ItemSlot
              ariaLabel={t("inventory.slot.empty", { slot: label })}
              {...(dropHere
                ? { onDrop: (data: string) => dropOnSlot(def.position, data) }
                : {})}
            />
            <span className={styles.slotLabel} aria-hidden="true">
              {label}
            </span>
          </>
        ) : (
          <Tooltip content={<ItemTip item={item} lang={lang} />}>
            <span className={styles.tipTarget}>
              <ItemSlot
                item={toSlotItem(item)}
                selected={selected === item.guid}
                {...(inFight ? {} : { dragData: guidData(item.guid) })}
                pickable
                onDragStart={() => setDragGuid(item.guid)}
                onClick={() => setSelected(item.guid)}
                onDoubleClick={() => unequip(item)}
                onContextMenu={(event) => openMenu(event, item)}
                {...(dropHere
                  ? { onDrop: (data: string) => dropOnSlot(def.position, data) }
                  : {})}
              />
            </span>
          </Tooltip>
        )}
      </div>
    );
  };

  // Tocar la mochila (fuera de un objeto) con un objeto equipado elegido lo quita (como soltarlo en
  // la rejilla con el ratón).
  const tapGrid = (): void => {
    if (pickedGuid === null) return;
    const item = items.get(pickedGuid);
    clearPick();
    if (item !== undefined && item.position >= 0) unequip(item);
  };

  const bagGrid = (
    // biome-ignore lint/a11y/useSemanticElements: la rejilla recibe soltados y no es un conjunto de campos
    // biome-ignore lint/a11y/useKeyWithClickEvents: toque táctil de «elegir y soltar»; el teclado usa Quitar
    // biome-ignore lint/a11y/noStaticElementInteractions: ídem
    <div
      className={styles.grid}
      onClick={(event) => {
        if ((event.target as Element).closest("button:not([data-empty])"))
          return;
        tapGrid();
      }}
      data-over={overGrid || undefined}
      data-valid={
        activeGuid !== null && (items.get(activeGuid)?.position ?? -1) >= 0
          ? true
          : undefined
      }
      role="group"
      aria-label={t("inventory.title")}
      data-testid="inventory-grid"
      aria-busy={loading || undefined}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes(ITEM_DRAG_TYPE)) return;
        event.preventDefault();
        setOverGrid(true);
      }}
      onDragLeave={() => setOverGrid(false)}
      onDrop={dropOnGrid}
    >
      {loading
        ? Array.from({ length: MIN_CELLS }, (_, i) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: esqueleto sin identidad
              key={i}
              className={styles.skeleton}
              aria-hidden="true"
            />
          ))
        : Array.from({ length: cells }, (_, i) => {
            const item = visible[i];
            if (item === undefined) {
              return (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: casilla vacía
                  key={`empty-${i}`}
                  className={styles.cell}
                >
                  <ItemSlot />
                </div>
              );
            }
            return (
              <Tooltip
                key={item.guid}
                content={<ItemTip item={item} lang={lang} />}
              >
                <span className={styles.cell}>{cellFor(item, true)}</span>
              </Tooltip>
            );
          })}
    </div>
  );

  // Acción principal de la franja del móvil: la misma que el botón del detalle del PC.
  const primaryOf = (
    item: ItemInstance,
  ): { label: string; run: () => void } | null => {
    if ((allowedPositionsOf(lang, item.templateId) ?? []).length > 0) {
      return item.position >= 0
        ? { label: t("inventory.action.unequip"), run: () => unequip(item) }
        : { label: t("inventory.action.equip"), run: () => equip(item) };
    }
    if (itemSuperTypeOf(lang, item.templateId) === CONSUMABLE_SUPERTYPE) {
      return { label: t("inventory.action.use"), run: () => equip(item) };
    }
    return null;
  };

  const phoneHead = phone ? (
    <div className={styles.phoneHead}>
      <span className={styles.phonePods}>
        {t("inventory.pods")}
        <PodsBar
          used={state.inventory.pods.used}
          max={state.inventory.pods.max}
        />
        {t("inventory.podsValue", {
          used: formatNumber(state.inventory.pods.used),
          max: formatNumber(state.inventory.pods.max),
        })}
      </span>
      <span>
        <b>{formatNumber(state.inventory.kamas)}</b> {t("inventory.kamas")}
      </span>
    </div>
  ) : undefined;

  const stripItem = selectedItem;
  const stripPrimary = stripItem === undefined ? null : primaryOf(stripItem);
  const phoneBody = (
    <div className={styles.phone} data-fight={inFight || undefined}>
      <div className={styles.phoneMain}>
        <div className={styles.eqg}>
          {EQUIPMENT_SLOTS.map((def) => renderEquip(def, true))}
        </div>
        <div className={styles.phoneBag}>
          <div
            className={styles.tabs}
            role="tablist"
            aria-label={t("inventory.tabs")}
          >
            {BAG_CATEGORIES.map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                className={styles.tab}
                aria-selected={category === id}
                onClick={() => setCategory(id)}
              >
                {t(`inventory.tab.${id}` as I18nKey)}
              </button>
            ))}
          </div>
          {(error !== null || quickSetError !== null || inFight) && (
            <div
              className={styles.band}
              role={
                error === null && quickSetError === null ? "status" : "alert"
              }
              data-tone={
                error === null && quickSetError === null ? "info" : "error"
              }
            >
              {error ?? quickSetError ?? t("inventory.fight")}
            </div>
          )}
          {bagGrid}
          {!loading && visible.length === 0 && (
            <p className={styles.empty}>{t("inventory.empty")}</p>
          )}
        </div>
      </div>
      <div className={styles.strip} data-testid="inventory-strip">
        {stripItem === undefined ? (
          <span className={styles.stripHint}>{t("inventory.phone.hint")}</span>
        ) : (
          <>
            <span className={styles.stripIcon}>
              <ItemSlot item={toSlotItem(stripItem)} />
            </span>
            <span className={styles.stripName}>
              <b>{itemName(lang, stripItem.templateId)}</b>
              <br />
              {itemTypeName(lang, stripItem.templateId)}
            </span>
            <button
              type="button"
              className={styles.stripBtn}
              disabled={inFight}
              onClick={() =>
                setPick({
                  type: ITEM_DRAG_TYPE,
                  data: guidData(stripItem.guid),
                  peek: true,
                })
              }
            >
              {t("inventory.phone.toBar")}
            </button>
            <button
              type="button"
              className={styles.stripBtn}
              disabled={inFight}
              onClick={() => askQuantity("drop", stripItem)}
            >
              {t("inventory.action.drop")}
            </button>
            <button
              type="button"
              className={styles.stripBtn}
              onClick={(event) => openMenu(event, stripItem)}
            >
              {t("inventory.phone.more")}
            </button>
            {stripPrimary !== null && (
              <button
                type="button"
                className={styles.stripBtn}
                data-primary
                disabled={inFight}
                onClick={() => {
                  clearPick();
                  stripPrimary.run();
                }}
              >
                {stripPrimary.label}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );

  return (
    <Window
      id="inventory"
      title={t("inventory.title")}
      shortcut="I"
      width={884}
      height={540}
      initialPosition={{ x: 388, y: 40 }}
      onClose={onClose}
      initialFocus='[role="tab"][aria-selected="true"]'
      {...(phoneHead === undefined ? {} : { headerActions: phoneHead })}
    >
      {phone ? (
        phoneBody
      ) : (
        <div className={styles.root} data-fight={inFight || undefined}>
          <div className={styles.doll} data-doll>
            <span className={styles.shadow} aria-hidden="true" />
            <div className={styles.dollCanvas}>{doll}</div>
            {EQUIPMENT_SLOTS.map((def) => renderEquip(def, false))}
            <div className={styles.sets}>
              {sets.length === 0 ? (
                <span className={styles.muted}>{t("inventory.sets")}</span>
              ) : (
                sets.map((set) => (
                  <div key={set.name}>
                    <b>{set.name}</b>{" "}
                    {t("inventory.setCount", {
                      count: set.count,
                      total: set.total,
                    })}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className={styles.mid}>
            <div
              className={styles.tabs}
              role="tablist"
              aria-label={t("inventory.tabs")}
            >
              {BAG_CATEGORIES.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  className={styles.tab}
                  aria-selected={category === id}
                  onClick={() => setCategory(id)}
                >
                  {t(`inventory.tab.${id}` as I18nKey)}
                </button>
              ))}
            </div>
            <input
              type="search"
              className={styles.search}
              placeholder={t("inventory.search")}
              aria-label={t("inventory.search")}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {(error !== null || quickSetError !== null || inFight) && (
              <div
                className={styles.band}
                role={
                  error === null && quickSetError === null ? "status" : "alert"
                }
                data-tone={
                  error === null && quickSetError === null ? "info" : "error"
                }
              >
                {error ?? quickSetError ?? t("inventory.fight")}
              </div>
            )}
            {bagGrid}
            {!loading && visible.length === 0 && (
              <p className={styles.empty}>{t("inventory.empty")}</p>
            )}
            <div className={styles.foot}>
              <div className={styles.pods}>
                <b>{t("inventory.pods")}</b>
                <PodsBar
                  used={state.inventory.pods.used}
                  max={state.inventory.pods.max}
                />
                <span>
                  {t("inventory.podsValue", {
                    used: formatNumber(state.inventory.pods.used),
                    max: formatNumber(state.inventory.pods.max),
                  })}
                </span>
              </div>
              <div className={styles.kamas}>
                <span>{t("inventory.kamas")}</span>
                <b>{formatNumber(state.inventory.kamas)}</b>
              </div>
            </div>
          </div>

          <div className={styles.quickSets}>
            <QuickSetStrip
              slots={quickSlots}
              blocked={blocked}
              onEquip={equipQuickSet}
              onOpen={setQuickSetIndex}
              {...(quickSetIconFor === undefined
                ? {}
                : { iconFor: quickSetIconFor })}
            />
          </div>

          <aside className={styles.detail} aria-live="polite">
            {selectedItem === undefined ? (
              <div className={styles.none}>
                {t("inventory.detail.empty")}
                <br />
                <br />
                {t("inventory.detail.hint")}
              </div>
            ) : (
              <ItemDetail
                item={selectedItem}
                lang={lang}
                icon={iconFor?.(selectedItem.templateId) ?? ""}
                level={level}
                action={
                  (allowedPositionsOf(lang, selectedItem.templateId) ?? [])
                    .length > 0 ? (
                    selectedItem.position >= 0 ? (
                      <Button
                        size="s"
                        variant="secondary"
                        onClick={() => unequip(selectedItem)}
                      >
                        {t("inventory.action.unequip")}
                      </Button>
                    ) : (
                      <Button size="s" onClick={() => equip(selectedItem)}>
                        {t("inventory.action.equip")}
                      </Button>
                    )
                  ) : itemSuperTypeOf(lang, selectedItem.templateId) ===
                    CONSUMABLE_SUPERTYPE ? (
                    <Button size="s" onClick={() => equip(selectedItem)}>
                      {t("inventory.action.use")}
                    </Button>
                  ) : null
                }
              />
            )}
          </aside>
        </div>
      )}
      <QuickSetDialog
        open={quickSetIndex !== null}
        index={quickSetIndex}
        set={
          quickSetIndex === null
            ? null
            : (quickSlots[quickSetIndex]?.set ?? null)
        }
        pending={
          quickSetIndex === null
            ? null
            : (quickSlots[quickSetIndex]?.pending ?? null)
        }
        blocked={blocked}
        onIntent={onIntent}
        onClose={() => setQuickSetIndex(null)}
        {...(quickSetIconFor === undefined ? {} : { iconFor: quickSetIconFor })}
      />
      {obvi !== null && (
        <Dialog
          open
          onCancel={() => setObvi(null)}
          onConfirm={() => {
            if (obvi.mode === "skin") {
              run({
                type: "obvi",
                action: "skin",
                guid: obvi.guid,
                skin: obviValue,
              });
            }
            setObvi(null);
          }}
          title={t(
            obvi.mode === "feed"
              ? "inventory.obvi.feedTitle"
              : "inventory.obvi.skinTitle",
          )}
          confirmLabel={t(
            obvi.mode === "feed"
              ? "inventory.obvi.close"
              : "inventory.obvi.apply",
          )}
        >
          {obvi.mode === "skin" ? (
            <NumberInput
              label={t("inventory.obvi.skin")}
              value={obviValue}
              min={1}
              max={
                obviItem === undefined
                  ? 20
                  : (livingItemInfo(obviItem)?.level ?? 20)
              }
              onValueChange={(value) => setObviValue(value ?? 1)}
            />
          ) : (
            <ul className={styles.obviList} data-testid="obvi-feed-list">
              {(obviItem === undefined
                ? []
                : feedCandidates(lang, items.values(), obviItem)
              ).map((i) => (
                <li key={i.guid}>
                  <Button
                    size="s"
                    onClick={() => {
                      run({
                        type: "obvi",
                        action: "feed",
                        guid: obvi.guid,
                        victimGuid: i.guid,
                      });
                      setObvi(null);
                    }}
                  >
                    {itemName(lang, i.templateId)}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Dialog>
      )}
      <Dialog
        open={quantity !== null}
        onCancel={() => setQuantity(null)}
        onConfirm={confirmQuantity}
        title={t(
          quantity?.kind === "drop"
            ? "inventory.quantity.drop"
            : "inventory.quantity.destroy",
          {
            name:
              quantityItem === undefined
                ? ""
                : itemName(lang, quantityItem.templateId),
          },
        )}
        description={t(
          quantity?.kind === "drop"
            ? "inventory.quantity.dropAsk"
            : "inventory.quantity.destroyAsk",
        )}
        confirmLabel={t(
          quantity?.kind === "drop"
            ? "inventory.action.drop"
            : "inventory.action.destroy",
        )}
        tone={quantity?.kind === "destroy" ? "danger" : "primary"}
      >
        <NumberInput
          label={t("inventory.quantity.label")}
          value={amount}
          min={1}
          max={quantityItem?.quantity ?? 1}
          onValueChange={(value) => setAmount(value ?? 1)}
        />
      </Dialog>
    </Window>
  );
}

function PodsBar({ used, max }: { used: number; max: number }): ReactElement {
  const ratio = max <= 0 ? 0 : used / max;
  const tone = ratio > 1 ? "over" : ratio > 0.8 ? "high" : "ok";
  return (
    <span className={styles.bar} data-tone={tone}>
      <i style={{ width: `${Math.min(100, ratio * 100)}%` }} />
    </span>
  );
}

function effectClass(kind: "normal" | "over" | "exo", text: string): string {
  if (kind === "over") return styles.over ?? "";
  if (kind === "exo") return styles.exo ?? "";
  return text.trim().startsWith("-") ? (styles.neg ?? "") : "";
}

function Effects({
  item,
  lang,
}: {
  item: ItemInstance;
  lang: LangData;
}): ReactElement | null {
  const effects = useMemo(() => {
    const seen = new Map<string, number>();
    return describeItemEffects(item, lang).map((effect) => {
      const base = `${effect.id}:${effect.text}`;
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      return { ...effect, key: `${base}:${n}` };
    });
  }, [item, lang]);
  if (effects.length === 0) return null;
  return (
    <ul className={styles.fx}>
      {effects.map((effect) => (
        <li key={effect.key} className={effectClass(effect.kind, effect.text)}>
          {effect.text}
        </li>
      ))}
    </ul>
  );
}

/** Estado, nivel y XP de un objeto vivo (sprint 53, H81; `LivingItemsViewer.as:47-70`). */
function LivingInfo({ item }: { item: ItemInstance }): ReactElement | null {
  const info = livingItemInfo(item);
  if (info === null) return null;
  const span = info.xpMax === null ? 1 : info.xpMax - info.xpMin;
  const done = info.xpMax === null ? 1 : info.xp - info.xpMin;
  return (
    <div className={styles.living} data-testid="living-info">
      <dl>
        <dt>{t("inventory.living.state")}</dt>
        <dd>{t(`inventory.living.mood${info.mood}` as I18nKey)}</dd>
        <dt>{t("inventory.living.level")}</dt>
        <dd>{`${info.level} / ${info.maxLevel}`}</dd>
      </dl>
      <Gauge
        kind="xp"
        value={done}
        max={span}
        ariaLabel={t("inventory.living.xp")}
        text={
          info.xpMax === null
            ? formatNumber(info.xp)
            : `${formatNumber(info.xp)} / ${formatNumber(info.xpMax)}`
        }
      />
    </div>
  );
}

function rarityClass(item: ItemInstance): string {
  return styles[`rarity${item.rarity.tier}`] ?? "";
}

function itemMeta(item: ItemInstance, lang: LangData): string {
  return t("inventory.itemMeta", {
    type: itemTypeName(lang, item.templateId),
    level: itemLevelOf(lang, item.templateId) ?? 1,
    pods: itemPods(lang, item.templateId),
  });
}

/** Globo del objeto (componente del sprint 15): nombre en color de rareza, nivel, tipo y efectos. */
function ItemTip({
  item,
  lang,
}: {
  item: ItemInstance;
  lang: LangData;
}): ReactElement {
  const set = itemSetOf(lang, item.templateId);
  return (
    <div className={styles.tip}>
      <b className={rarityClass(item)}>{itemName(lang, item.templateId)}</b>
      <small>{itemMeta(item, lang)}</small>
      <Effects item={item} lang={lang} />
      {set !== null && <small className={styles.setName}>{set.name}</small>}
    </div>
  );
}

function ItemDetail({
  item,
  lang,
  icon,
  level,
  action,
}: {
  item: ItemInstance;
  lang: LangData;
  icon: string;
  level: number;
  action: ReactNode;
}): ReactElement {
  const set = itemSetOf(lang, item.templateId);
  const required = itemLevelOf(lang, item.templateId) ?? 0;
  const description = itemDescription(lang, item.templateId);
  return (
    <>
      <div className={styles.top}>
        <div className={styles.bigIcon}>
          {icon !== "" && <img src={icon} alt="" draggable={false} />}
        </div>
        <div>
          <h4 className={rarityClass(item)}>
            {itemName(lang, item.templateId)}
          </h4>
          <small data-level-bad={required > level || undefined}>
            {itemMeta(item, lang)}
          </small>
          {item.quantity > 1 && (
            <small>
              {t("inventory.itemQuantity", {
                count: formatNumber(item.quantity),
              })}
            </small>
          )}
        </div>
      </div>
      <Effects item={item} lang={lang} />
      <LivingInfo item={item} />
      {set !== null && (
        <div className={styles.setBox} title={t("inventory.setPieces")}>
          <b>{set.name}</b> ({set.templates.length})
        </div>
      )}
      {description !== "" && <p className={styles.desc}>{description}</p>}
      {action !== null && <div className={styles.acts}>{action}</div>}
    </>
  );
}
