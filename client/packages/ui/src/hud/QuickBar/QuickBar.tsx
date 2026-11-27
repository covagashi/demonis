import type {
  Intent,
  IntentResult,
  QuickBarSlot,
  QuickBarTab,
  QuickSetBlock,
  SpellBarEntry,
} from "@dc/game-core";
import {
  type CSSProperties,
  type DragEvent,
  type MouseEvent,
  type ReactElement,
  useEffect,
  useRef,
  useState,
} from "react";
import { clearPick, ITEM_DRAG_TYPE, usePick } from "../../components/ItemSlot";
import { Tooltip } from "../../components/Tooltip";
import { isTouchDevice, useDeviceMode } from "../../device";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import { useKeyHints } from "../../shortcuts/keyHints";
import { HudTip } from "../HudTip";
import styles from "./QuickBar.module.css";

/** Casillas que se pintan como mínimo en pelea con arma (maqueta v16b: arma y 17 hechizos). */
const FIGHT_MIN_SLOTS = 17;

/** Plazo para que el servidor confirme (`SM`/`OrA`/`OrR`) antes de revertir el hueco pendiente. */
export const QUICK_BAR_PENDING_MS = 3000;

/** Hechizo arrastrado (desde un hueco o desde el libro): el dato es el id del hechizo. */
export const SPELL_DRAG_TYPE = "application/x-dc-spell";
/** Acceso de objeto arrastrado de un hueco a otro: el dato es la posición de origen. */
export const QUICK_ITEM_DRAG_TYPE = "application/x-dc-quick-item";
/** Conjunto rápido arrastrado desde la tira del Inventario (sprint 28): el dato es su hueco 0..9. */
export const QUICK_SET_DRAG_TYPE = "application/x-dc-quickset";

/** Recorte de un atlas de iconos (hechizos clásicos de `spellicons/up-64`), en píxeles del atlas. */
export interface QuickBarAtlasIcon {
  image: string;
  atlasWidth: number;
  x: number;
  y: number;
  size: number;
  /** Colores del fondo (`i.bc` del lang: exterior e interior), como el panel de Hechizos. */
  colors?: readonly [number, number] | null;
}

const hexColor = (rgb: number): string =>
  `#${rgb.toString(16).padStart(6, "0")}`;

export interface QuickBarSpellInfo {
  name: string;
  /**
   * URL del icono (`@dc/assets-runtime`) o recorte del atlas de hechizos clásicos; si falta o
   * falla, iniciales del nombre.
   */
  icon?: string | QuickBarAtlasIcon | null;
  /** Coste en PA del hechizo a su nivel (pastilla azul de la casilla); ausente = sin pastilla. */
  ap?: number | null;
}

/** Arma de la primera casilla en pelea (sprint 54, T3): la misma acción que el botón «Arma». */
export interface QuickBarWeapon {
  /** El modo de interacción es `weapon`. */
  active: boolean;
  myTurn: boolean;
  /** Icono del arma equipada; `null` o ausente = el dibujo de la espada. */
  icon?: string | null;
  onActivate: () => void;
}

/**
 * Disponibilidad de un hechizo en pelea (sprint 18, ampliación de C8): `availability` y
 * `cooldownTurns` de `selectSpellBar` (`SpellBarEntry`).
 */
export type QuickBarAvailability = Pick<
  SpellBarEntry,
  "availability" | "cooldownTurns"
>;

export interface QuickBarItemInfo {
  name: string;
  icon?: string | null;
  quantity?: number;
}

/** Intenciones que la barra emite (las de T3). */
export type QuickBarIntent = Extract<
  Intent,
  {
    type:
      | "moveSpellShortcut"
      | "removeSpellShortcut"
      | "setItemShortcut"
      | "moveItemShortcut"
      | "removeItemShortcut"
      | "setQuickSetShortcut"
      | "quickSetEquip";
  }
>;

export interface QuickBarProps {
  /** Sesión a la que pertenece (se refleja en `data-session`). */
  sessionId: string;
  tab: QuickBarTab;
  page: 1 | 2;
  /** Resultado de `selectQuickBar(state, tab, page)`: 20 huecos. */
  slots: readonly QuickBarSlot[];
  onTabChange: (tab: QuickBarTab) => void;
  onPageChange: (page: 1 | 2) => void;
  /** Recibe cada intención de arrastrar y soltar; si devuelve `ok: false` no hay estado pendiente. */
  onIntent: (intent: QuickBarIntent) => IntentResult | undefined;
  /** Clic en un hueco de hechizo (lo usará el combate del sprint 18). */
  onSpellActivate?: (spellId: number) => void;
  spellInfo?: (
    spellId: number,
    level?: number,
  ) => QuickBarSpellInfo | undefined;
  itemInfo?: (templateId: number) => QuickBarItemInfo | undefined;
  /** Sprint 28: URL del icono 1..30 de un conjunto; sin ella, las siglas «QS». */
  quickSetIcon?: (icon: number) => string | null;
  /** Sprint 28: motivo por el que no se puede equipar un conjunto ahora (`quickSetBlocked`). */
  quickSetBlock?: QuickSetBlock | null;
  /**
   * Sprint 18: `"fight"` = barra de hechizos en pelea (pestaña «Hechizos» fija, disponibilidad por
   * hueco). Por defecto `"world"`.
   */
  mode?: "world" | "fight";
  /** Sprint 18: disponibilidad por hechizo en modo `"fight"`; `undefined` = `"ok"`. */
  availability?: (spellId: number) => QuickBarAvailability | undefined;
  /**
   * Sprint 18: nombre de la entidad controlada (`controlledInfo.name`, `AI`/`Aa`): cabecera
   * «Juegas: <nombre>» en modo `"fight"`. `null` o ausente = el propio personaje.
   */
  controlledName?: string | null;
  /** Sprint 18: tecla que, pulsada al hacer clic en un hechizo, lo lanza en la celda propia. */
  selfCastKey?: "Alt" | "Control" | "Shift";
  /** Sprint 18: clic con `selfCastKey` pulsada en modo `"fight"` (sin ella, `onSpellActivate`). */
  onSpellSelfCast?: (spellId: number) => void;
  /** Sprint 54 (T3): primera casilla fija del arma en modo `"fight"`; sin ella no se pinta. */
  weapon?: QuickBarWeapon;
  /** Sprint 54 (T3): hechizo elegido en pelea (anillo naranja en su casilla). */
  selectedSpellId?: number | null;
  /**
   * Sprint 54 (T3): texto de la tecla de acceso de cada casilla de la página (`quickSlot1`..`10`
   * del registro de atajos), en el orden de las casillas; `null` o ausente = sin tecla.
   */
  slotKeys?: readonly (string | null)[];
  /** Posiciones de la pestaña activa que se pintan pendientes desde fuera (historias). */
  forcePending?: readonly number[];
  /**
   * Sprint 51 (H31): `"row"` o `"column"` pintan solo los huecos (los de la barra móvil, sin
   * páginas ni pestañas). Sprint 65 (T3): `"island"` pinta la isla plegable de 10 objetos rápidos.
   * Por defecto `"banner"`: barra principal (en combate se parte en dos islas con hueco central).
   */
  layout?: "banner" | "row" | "column" | "island";
  className?: string;
}

const signature = (slot: QuickBarSlot | undefined): string =>
  JSON.stringify(slot?.content ?? null);

function initials(name: string): string {
  const words = name.split(/\s+/).filter((w) => w !== "");
  const letters = words.slice(0, 2).map((w) => Array.from(w)[0] ?? "");
  return letters.join("").toUpperCase();
}

/** `selfCastKey` pulsada en el clic. */
function selfCastPressed(
  event: MouseEvent,
  key: "Alt" | "Control" | "Shift",
): boolean {
  switch (key) {
    case "Alt":
      return event.altKey;
    case "Control":
      return event.ctrlKey;
    case "Shift":
      return event.shiftKey;
  }
}

/** Motivo de un hueco no disponible (tooltip); `null` si se puede usar. */
function reasonOf(entry: QuickBarAvailability | undefined): string | null {
  switch (entry?.availability ?? "ok") {
    case "ok":
      return null;
    case "ap":
      return t("hud.quickBar.reason.ap");
    case "state":
      return t("hud.quickBar.reason.state");
    case "perTurn":
      return t("hud.quickBar.reason.perTurn");
    case "cooldown":
      return t("hud.quickBar.reason.cooldown", {
        turns: entry?.cooldownTurns ?? 0,
      });
    case "notMyTurn":
      return t("hud.quickBar.reason.notMyTurn");
  }
}

function hasType(event: DragEvent, type: string): boolean {
  return Array.from(event.dataTransfer.types).includes(type);
}

/** Lo que se suelta en una casilla: un arrastre del ratón o el objeto elegido con un toque. */
interface DropPayload {
  has(type: string): boolean;
  get(type: string): string;
  /** Marca el soltado como aceptado (`preventDefault` en un arrastre). */
  accept(): void;
}

function dragPayload(event: DragEvent): DropPayload {
  return {
    has: (type) => hasType(event, type),
    get: (type) => event.dataTransfer.getData(type),
    accept: () => event.preventDefault(),
  };
}

/** Lado del icono dentro de la casilla de 48, en unidades lógicas. */
const ICON_SIZE = 42;

/** Icono de una casilla (también lo usa la rueda de hechizos, con su propio `size`). */
export function SlotIcon({
  icon,
  name,
  size = ICON_SIZE,
}: {
  icon?: string | QuickBarAtlasIcon | null | undefined;
  name: string;
  size?: number;
}): ReactElement {
  const box: CSSProperties = {
    width: `calc(${size} * var(--u))`,
    height: `calc(${size} * var(--u))`,
  };
  const [failed, setFailed] = useState(false);
  if (icon === undefined || icon === null || failed) {
    return <span className={styles.initials}>{initials(name)}</span>;
  }
  if (typeof icon !== "string") {
    const scale = size / icon.size;
    const crop = {
      image: `url(${icon.image})`,
      size: `calc(${icon.atlasWidth * scale} * var(--u)) auto`,
      position: `calc(${-icon.x * scale} * var(--u)) calc(${-icon.y * scale} * var(--u))`,
    };
    const colors = icon.colors ?? null;
    // El dibujo del atlas es blanco: va sobre el degradado de `i.bc` (maqueta v9).
    const layers =
      colors === null
        ? crop
        : {
            image: `${crop.image}, radial-gradient(circle at 40% 35%, ${hexColor(colors[1])}, ${hexColor(colors[0])})`,
            size: `${crop.size}, 100% 100%`,
            position: `${crop.position}, 0 0`,
          };
    return (
      <span
        className={styles.icon}
        data-atlas-icon=""
        aria-hidden="true"
        style={{
          ...box,
          backgroundImage: layers.image,
          backgroundRepeat: "no-repeat",
          backgroundSize: layers.size,
          backgroundPosition: layers.position,
        }}
      />
    );
  }
  return (
    <img
      className={styles.icon}
      src={icon}
      alt=""
      style={box}
      draggable={false}
      onError={() => setFailed(true)}
    />
  );
}

/**
 * Barra de accesos rápidos (sprint 16, T4; sprint 54, T3): una fila de 20 casillas de 48 (las
 * posiciones 1 a 10 y 11 a 20 de la página, seguidas), pestañas «Hechizos» y «Objetos» y páginas
 * al final, arrastrar y soltar con estado pendiente que revierte a los 3 s. Tecla de acceso en las
 * 10 primeras, coste en PA, recarga y cantidad sobre la casilla.
 *
 * En pelea (`mode="fight"`, sprint 18 T5) la pestaña «Hechizos» queda fija y cada hueco de hechizo
 * pinta su disponibilidad: `ap`, `state` y `perTurn` al 45 % con el motivo en el tooltip,
 * `cooldown` al 45 % con los turnos en grande y `notMyTurn` al 70 %. Con `controlledName`, la
 * cabecera «Juegas: <nombre>». El clic con `selfCastKey` pulsada llama a `onSpellSelfCast`. Con
 * `weapon`, la primera casilla es el arma.
 */
export function QuickBar({
  sessionId,
  tab: tabProp,
  page,
  slots,
  onTabChange,
  onPageChange,
  onIntent,
  onSpellActivate,
  spellInfo,
  itemInfo,
  quickSetIcon,
  quickSetBlock = null,
  mode = "world",
  availability,
  controlledName = null,
  selfCastKey = "Alt",
  onSpellSelfCast,
  weapon,
  selectedSpellId = null,
  slotKeys,
  forcePending = [],
  layout = "banner",
  className,
}: QuickBarProps): ReactElement {
  const banner = layout === "banner";
  // Sprint 55 (T1): en el móvil, la barra compacta; sin ratón, sin teclas ni nombres al pasar por encima.
  const device = useDeviceMode();
  const touch = isTouchDevice(device);
  // Sprint 63 (T4): la tecla de la casilla, solo con `Alt` mantenida o el ajuste fijo; el aviso de
  // la casilla la dice siempre.
  const showKeys = useKeyHints();
  const compact = banner && device === "phone";
  const fight = mode === "fight";
  const tab: QuickBarTab = fight ? "spells" : tabProp;
  // Elegir y soltar (sprint 55, T4): un objeto elegido en el inventario se suelta tocando una casilla.
  const pick = usePick();
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo cuenta el objeto elegido
  useEffect(() => {
    if (touch && !fight && tab === "spells" && pick?.type === ITEM_DRAG_TYPE) {
      onTabChange("items");
    }
    // Un hechizo elegido en el libro (C2) se suelta en la pestaña de hechizos.
    if (touch && !fight && tab === "items" && pick?.type === SPELL_DRAG_TYPE) {
      onTabChange("spells");
    }
  }, [touch, fight, pick]);
  // Sprint 63 (T5): la barra de abajo deja pasar los clics al mundo por su franja vacía y por las
  // casillas vacías (`data-passthrough`, como el resto del HUD flotante), salvo mientras se arrastra
  // algo, que las casillas vacías son destino. Solo en el PC: en táctil se elige y se suelta
  // tocando la casilla y la fila del móvil se desliza.
  const passthrough = banner && !touch;
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (!passthrough) return;
    const start = (): void => setDragging(true);
    const stop = (): void => setDragging(false);
    document.addEventListener("dragstart", start, true);
    document.addEventListener("dragend", stop, true);
    document.addEventListener("drop", stop, true);
    window.addEventListener("blur", stop);
    return () => {
      document.removeEventListener("dragstart", start, true);
      document.removeEventListener("dragend", stop, true);
      document.removeEventListener("drop", stop, true);
      window.removeEventListener("blur", stop);
      setDragging(false);
    };
  }, [passthrough]);
  const barRef = useRef<HTMLDivElement>(null);
  // Huecos a la espera de confirmación: clave `<pestaña>:<posición>` y firma del contenido al soltar.
  const [pending, setPending] = useState<ReadonlyMap<string, string>>(
    new Map(),
  );
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const keyOf = (position: number): string => `${tab}:${position}`;

  const clearPending = (key: string): void => {
    const timer = timers.current.get(key);
    if (timer !== undefined) clearTimeout(timer);
    timers.current.delete(key);
    setPending((prev) => {
      if (!prev.has(key)) return prev;
      const next = new Map(prev);
      next.delete(key);
      return next;
    });
  };

  // La confirmación del servidor cambia el contenido del hueco: deja de estar pendiente.
  // biome-ignore lint/correctness/useExhaustiveDependencies: clearPending solo usa refs y el setter
  useEffect(() => {
    for (const [key, sig] of pending) {
      const [slotTab, position] = key.split(":");
      if (slotTab !== tab) continue;
      const slot = slots.find((s) => s.position === Number(position));
      if (signature(slot) !== sig) clearPending(key);
    }
  }, [slots, pending, tab]);

  useEffect(() => {
    const live = timers.current;
    return () => {
      for (const timer of live.values()) clearTimeout(timer);
      live.clear();
    };
  }, []);

  const emit = (intent: QuickBarIntent, target: number): void => {
    const result = onIntent(intent);
    if (result !== undefined && !result.ok) return;
    const key = keyOf(target);
    const sig = signature(slots.find((s) => s.position === target));
    const old = timers.current.get(key);
    if (old !== undefined) clearTimeout(old);
    setPending((prev) => new Map(prev).set(key, sig));
    timers.current.set(
      key,
      setTimeout(() => clearPending(key), QUICK_BAR_PENDING_MS),
    );
  };

  const onDropSlot = (drop: DropPayload, position: number): void => {
    if (tab === "spells") {
      if (!drop.has(SPELL_DRAG_TYPE)) return;
      const spellId = Number(drop.get(SPELL_DRAG_TYPE));
      if (!Number.isSafeInteger(spellId)) return;
      drop.accept();
      // Soltar un hechizo sobre su propio hueco no cambia nada: ni `SM` ni pendiente.
      const here = slots.find((s) => s.position === position)?.content;
      if (here?.kind === "spell" && here.spellId === spellId) return;
      emit({ type: "moveSpellShortcut", spellId, position }, position);
      return;
    }
    if (drop.has(QUICK_SET_DRAG_TYPE)) {
      const index = Number(drop.get(QUICK_SET_DRAG_TYPE));
      if (!Number.isSafeInteger(index) || index < 0 || index > 9) return;
      drop.accept();
      emit({ type: "setQuickSetShortcut", position, index }, position);
      return;
    }
    if (drop.has(QUICK_ITEM_DRAG_TYPE)) {
      const from = Number(drop.get(QUICK_ITEM_DRAG_TYPE));
      if (!Number.isSafeInteger(from) || from === position) return;
      drop.accept();
      emit({ type: "moveItemShortcut", from, to: position }, position);
      return;
    }
    if (drop.has(ITEM_DRAG_TYPE)) {
      // El inventario (`ASK`, `OAKO`) trae el guid en hex; `setItemShortcut` lo quiere numérico.
      const guid = Number.parseInt(drop.get(ITEM_DRAG_TYPE), 16);
      if (!Number.isSafeInteger(guid) || guid <= 0) return;
      drop.accept();
      emit({ type: "setItemShortcut", position, guid }, position);
    }
  };

  /** Toque sobre una casilla con un objeto elegido: lo suelta ahí. `true` si lo gestionó. */
  const tapDrop = (position: number): boolean => {
    if (!touch || pick === null) return false;
    if (tab === "spells" && pick.type !== SPELL_DRAG_TYPE) return false;
    if (tab === "items" && pick.type === SPELL_DRAG_TYPE) return false;
    clearPick();
    onDropSlot(
      {
        has: (type) => type === pick.type,
        get: () => pick.data,
        accept: () => {},
      },
      position,
    );
    return true;
  };

  /** Soltar fuera de la barra quita el acceso (el aviso del navegador de «sin destino» es `none`). */
  const onDragEndSlot = (event: DragEvent, slot: QuickBarSlot): void => {
    if (event.dataTransfer.dropEffect !== "none") return;
    // Esc cancela con `none` y sin coordenadas: solo cuenta un suelta real fuera de la barra.
    if (event.clientX === 0 && event.clientY === 0) return;
    const rect = barRef.current?.getBoundingClientRect();
    if (
      rect !== undefined &&
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom
    ) {
      return;
    }
    const content = slot.content;
    if (content === null) return;
    if (content.kind === "spell") {
      emit(
        { type: "removeSpellShortcut", position: slot.position },
        slot.position,
      );
    } else {
      emit(
        { type: "removeItemShortcut", position: slot.position },
        slot.position,
      );
    }
  };

  const renderSlot = (slot: QuickBarSlot, index: number): ReactElement => {
    const { position, content } = slot;
    const hotkey = banner && !touch ? (slotKeys?.[index] ?? null) : null;
    const keyLine = hotkey === null ? null : t("hud.menu.key", { key: hotkey });
    const hotkeyBadge =
      hotkey === null || !showKeys ? null : (
        <span className={styles.hotkey} data-part="hotkey" aria-hidden="true">
          {hotkey}
        </span>
      );
    if (!slot.enabled) {
      return (
        <div key={position} className={styles.hidden} aria-hidden="true" />
      );
    }
    const isPending =
      pending.has(keyOf(position)) || forcePending.includes(position);
    const common = {
      type: "button" as const,
      className: styles.slot,
      "data-pending": isPending || undefined,
      "data-position": position,
      onDragOver: (event: DragEvent) => {
        const accepts =
          tab === "spells"
            ? hasType(event, SPELL_DRAG_TYPE)
            : hasType(event, QUICK_ITEM_DRAG_TYPE) ||
              hasType(event, QUICK_SET_DRAG_TYPE) ||
              hasType(event, ITEM_DRAG_TYPE);
        if (!accepts) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        event.currentTarget.setAttribute("data-over", "true");
      },
      onDragLeave: (event: DragEvent) =>
        event.currentTarget.removeAttribute("data-over"),
      "data-target":
        (touch &&
          pick !== null &&
          (tab === "items"
            ? pick.type !== SPELL_DRAG_TYPE
            : pick.type === SPELL_DRAG_TYPE)) ||
        undefined,
      onClick: () => {
        tapDrop(position);
      },
      onDrop: (event: DragEvent) => {
        event.currentTarget.removeAttribute("data-over");
        onDropSlot(dragPayload(event), position);
      },
    };
    if (content === null) {
      return (
        <button
          key={position}
          {...common}
          data-empty="true"
          aria-label={t("hud.quickBar.emptySlot", { position })}
        >
          {hotkeyBadge}
        </button>
      );
    }
    if (content.kind === "spell") {
      const info = spellInfo?.(content.spellId, content.level);
      const name = info?.name ?? `#${content.spellId}`;
      const ap = info?.ap ?? null;
      const entry = fight ? availability?.(content.spellId) : undefined;
      const state = fight ? (entry?.availability ?? "ok") : undefined;
      const reason = reasonOf(entry);
      const cooldown =
        state === "cooldown" && (entry?.cooldownTurns ?? 0) > 0
          ? (entry?.cooldownTurns ?? 0)
          : null;
      return (
        <Tooltip
          key={position}
          disabled={touch}
          content={
            <HudTip
              title={name}
              detail={
                <>
                  {t("hud.quickBar.spell", { name, level: content.level })}
                  {reason !== null && (
                    <>
                      <br />
                      {reason}
                    </>
                  )}
                  {keyLine !== null && (
                    <>
                      <br />
                      {keyLine}
                    </>
                  )}
                </>
              }
            />
          }
        >
          <button
            {...common}
            aria-label={name}
            data-kind="spell"
            data-availability={state}
            data-selected={
              (fight && selectedSpellId === content.spellId) || undefined
            }
            aria-description={reason ?? undefined}
            draggable
            onClick={(event) => {
              if (tapDrop(position)) return;
              if (
                fight &&
                onSpellSelfCast !== undefined &&
                selfCastPressed(event, selfCastKey)
              ) {
                onSpellSelfCast(content.spellId);
                return;
              }
              onSpellActivate?.(content.spellId);
            }}
            onDragStart={(event) => {
              event.dataTransfer.setData(
                SPELL_DRAG_TYPE,
                String(content.spellId),
              );
              event.dataTransfer.effectAllowed = "move";
            }}
            onDragEnd={(event) => onDragEndSlot(event, slot)}
          >
            <SlotIcon icon={info?.icon} name={name} />
            {hotkeyBadge}
            {ap !== null && (
              <span className={styles.cost} data-part="cost">
                {ap}
              </span>
            )}
            {cooldown !== null && (
              <span className={styles.cooldown} data-part="cooldown">
                {cooldown}
              </span>
            )}
          </button>
        </Tooltip>
      );
    }
    const quickSet = content.kind === "quickSet";
    const info =
      content.kind === "item" ? itemInfo?.(content.templateId) : undefined;
    const set = content.kind === "quickSet" ? content.set : undefined;
    const name =
      content.kind === "quickSet"
        ? set === undefined
          ? t("hud.quickBar.quickSet", { index: content.index })
          : t("hud.quickBar.quickSetNamed", {
              index: content.index,
              name: set.name,
            })
        : (info?.name ?? `#${content.templateId}`);
    const quantity = info?.quantity;
    const blocked = quickSet && quickSetBlock !== null;
    const blockedReason =
      blocked && quickSetBlock !== null
        ? t(`inventory.quickSets.blocked.${quickSetBlock}`)
        : null;
    const itemDetail =
      blockedReason === null ? (
        keyLine
      ) : keyLine === null ? (
        blockedReason
      ) : (
        <>
          {blockedReason}
          <br />
          {keyLine}
        </>
      );
    return (
      <Tooltip
        key={position}
        disabled={touch}
        content={
          <HudTip
            title={name}
            {...(itemDetail === null ? {} : { detail: itemDetail })}
          />
        }
      >
        <button
          {...common}
          aria-label={name}
          data-kind={quickSet ? "quickSet" : "item"}
          data-disabled={blocked || undefined}
          aria-disabled={blocked || undefined}
          onClick={() => {
            if (tapDrop(position)) return;
            if (content.kind !== "quickSet" || blocked) return;
            emit({ type: "quickSetEquip", index: content.index - 1 }, position);
          }}
          draggable
          onDragStart={(event) => {
            event.dataTransfer.setData(QUICK_ITEM_DRAG_TYPE, String(position));
            event.dataTransfer.effectAllowed = "move";
          }}
          onDragEnd={(event) => onDragEndSlot(event, slot)}
        >
          <SlotIcon
            icon={set === undefined ? info?.icon : quickSetIcon?.(set.icon)}
            name={quickSet ? t("hud.quickBar.quickSetTag") : name}
          />
          {hotkeyBadge}
          {quickSet && (
            <span className={styles.quantity}>
              {t("hud.quickBar.quickSetTag")}
            </span>
          )}
          {!quickSet && quantity !== undefined && quantity > 1 && (
            <span className={styles.quantity}>{formatNumber(quantity)}</span>
          )}
        </button>
      </Tooltip>
    );
  };

  // En pelea la barra deja sitio al arma y a «Pasar turno»: se recortan las casillas vacías del
  // final (mínimo 17, como en la maqueta) para que las 20 quepan sin encoger. En la colocación (sin
  // arma, sprint 54 T7) también, con una casilla más en el sitio del arma.
  let shown = slots;
  if (banner && fight) {
    let last = -1;
    slots.forEach((slot, i) => {
      if (slot.content !== null) last = i;
    });
    const min = FIGHT_MIN_SLOTS + (weapon === undefined ? 1 : 0);
    shown = slots.slice(0, Math.max(min, last + 1));
  }

  const weaponButton =
    banner && fight && weapon !== undefined ? (
      <Tooltip
        disabled={touch}
        content={
          <HudTip
            title={t("fight.controls.weapon")}
            detail={t("fight.controls.weaponHint")}
          />
        }
      >
        <button
          type="button"
          className={styles.slot}
          data-weapon="true"
          data-selected={weapon.active || undefined}
          aria-label={t("fight.controls.weapon")}
          aria-pressed={weapon.active}
          aria-disabled={!weapon.myTurn || undefined}
          onClick={() => {
            if (weapon.myTurn) weapon.onActivate();
          }}
        >
          {weapon.icon === undefined || weapon.icon === null ? (
            <svg
              className={styles.weaponGlyph}
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M14 4l6 0 0 6-9 9-3-3z" />
              <path d="M5 15l4 4M3 21l3-3" />
            </svg>
          ) : (
            <SlotIcon icon={weapon.icon} name={t("fight.controls.weapon")} />
          )}
        </button>
      </Tooltip>
    ) : null;
  const island = layout === "island";
  const splitFight = banner && fight && !compact;
  const leftCount = weaponButton !== null ? 9 : 10;
  const slotRow = <div className={styles.slots}>{shown.map(renderSlot)}</div>;

  return (
    // biome-ignore lint/a11y/useSemanticElements: un fieldset arrastraría estilos de formulario
    <div
      ref={barRef}
      className={[styles.bar, className].filter(Boolean).join(" ")}
      role="group"
      data-hud={island ? "quick-items" : banner ? "spell-bar" : undefined}
      data-session={sessionId}
      data-mode={mode}
      data-layout={layout}
      data-compact={compact || undefined}
      data-passthrough={passthrough || undefined}
      data-dragging={(passthrough && dragging) || undefined}
      aria-label={t(
        island
          ? "hud.quickItems.button"
          : banner
            ? "hud.quickBar"
            : "hud.movableBar",
      )}
      style={
        banner || island
          ? undefined
          : ({ "--slots": Math.max(1, slots.length) } as CSSProperties)
      }
    >
      {banner && fight && controlledName !== null && (
        <span className={styles.controlled} data-part="controlled">
          {t("hud.quickBar.controlled", { name: controlledName })}
        </span>
      )}
      {splitFight ? (
        <>
          <div className={styles.island} data-island="left">
            {weaponButton}
            <div className={styles.slots}>
              {shown.slice(0, leftCount).map(renderSlot)}
            </div>
          </div>
          <span
            className={styles.islandGap}
            data-part="island-gap"
            aria-hidden="true"
          />
          <div className={styles.island} data-island="right">
            <div className={styles.slots}>
              {shown.slice(leftCount).map(renderSlot)}
            </div>
            {/* biome-ignore lint/a11y/useSemanticElements: un fieldset arrastraría estilos de formulario */}
            <div
              className={styles.tabs}
              role="group"
              aria-label={t("hud.quickBar.tabs")}
            >
              <button
                type="button"
                className={styles.tab}
                aria-pressed={tab === "spells"}
                onClick={() => onTabChange("spells")}
              >
                {t("hud.quickBar.tabSpells")}
              </button>
              <button
                type="button"
                className={styles.tab}
                aria-pressed={tab === "items"}
                aria-disabled={fight || undefined}
                onClick={() => {
                  if (!fight) onTabChange("items");
                }}
              >
                {t("hud.quickBar.tabItems")}
              </button>
            </div>
            <div className={styles.pages}>
              <button
                type="button"
                className={styles.pageButton}
                aria-label={t("hud.quickBar.pagePrev")}
                aria-disabled={page === 1 || undefined}
                onClick={() => {
                  if (page === 2) onPageChange(1);
                }}
              >
                ▲
              </button>
              <span
                className={styles.pageNumber}
                title={t("hud.quickBar.page", { page })}
              >
                {page}
              </span>
              <button
                type="button"
                className={styles.pageButton}
                aria-label={t("hud.quickBar.pageNext")}
                aria-disabled={page === 2 || undefined}
                onClick={() => {
                  if (page === 1) onPageChange(2);
                }}
              >
                ▼
              </button>
            </div>
          </div>
        </>
      ) : compact ? (
        // Móvil (sprint 55, maqueta v17 `.p-qb`): el primer botón cambia Hechizos / Objetos y las
        // casillas van en una fila que se desliza de lado, con la página al final.
        <>
          <button
            type="button"
            className={styles.toggle}
            data-part="tab-toggle"
            aria-label={t(
              tab === "spells"
                ? "hud.quickBar.showItems"
                : "hud.quickBar.showSpells",
            )}
            aria-disabled={fight || undefined}
            onClick={() => {
              if (!fight) onTabChange(tab === "spells" ? "items" : "spells");
            }}
          >
            <svg
              className={styles.toggleIcon}
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              {tab === "spells" ? (
                <path d="M12 3l2.2 5.6L20 9l-4.5 3.8L17 19l-5-3.2L7 19l1.5-6.2L4 9l5.8-.4z" />
              ) : (
                <path d="M9 3h6v4l3 3v10H6V10l3-3z" />
              )}
            </svg>
          </button>
          <div className={styles.scroller} data-part="scroller">
            {weaponButton}
            {slotRow}
            <button
              type="button"
              className={styles.pageToggle}
              data-part="page-toggle"
              aria-label={t("hud.quickBar.pageToggle", { page })}
              onClick={() => onPageChange(page === 1 ? 2 : 1)}
            >
              {page}
            </button>
          </div>
        </>
      ) : (
        <>
          {weaponButton}
          {slotRow}
        </>
      )}
      {banner && !compact && !splitFight && <span className={styles.spacer} />}
      {banner && !compact && !splitFight && (
        // biome-ignore lint/a11y/useSemanticElements: un fieldset arrastraría estilos de formulario
        <div
          className={styles.tabs}
          role="group"
          aria-label={t("hud.quickBar.tabs")}
        >
          <button
            type="button"
            className={styles.tab}
            aria-pressed={tab === "spells"}
            onClick={() => onTabChange("spells")}
          >
            {t("hud.quickBar.tabSpells")}
          </button>
          <button
            type="button"
            className={styles.tab}
            aria-pressed={tab === "items"}
            aria-disabled={fight || undefined}
            onClick={() => {
              if (!fight) onTabChange("items");
            }}
          >
            {t("hud.quickBar.tabItems")}
          </button>
        </div>
      )}
      {banner && !compact && !splitFight && (
        <div className={styles.pages}>
          <button
            type="button"
            className={styles.pageButton}
            aria-label={t("hud.quickBar.pagePrev")}
            aria-disabled={page === 1 || undefined}
            onClick={() => {
              if (page === 2) onPageChange(1);
            }}
          >
            ▲
          </button>
          <span
            className={styles.pageNumber}
            title={t("hud.quickBar.page", { page })}
          >
            {page}
          </span>
          <button
            type="button"
            className={styles.pageButton}
            aria-label={t("hud.quickBar.pageNext")}
            aria-disabled={page === 2 || undefined}
            onClick={() => {
              if (page === 1) onPageChange(2);
            }}
          >
            ▼
          </button>
        </div>
      )}
    </div>
  );
}
