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
import { ITEM_DRAG_TYPE } from "../../components/ItemSlot";
import { Tooltip } from "../../components/Tooltip";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import { HudTip } from "../HudTip";
import styles from "./QuickBar.module.css";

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
  spellInfo?: (spellId: number) => QuickBarSpellInfo | undefined;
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
  /** Posiciones de la pestaña activa que se pintan pendientes desde fuera (historias). */
  forcePending?: readonly number[];
  /**
   * Sprint 51 (H31): `"row"` o `"column"` pintan solo los huecos (los de la barra móvil, sin
   * páginas ni pestañas). Por defecto `"banner"`: 2 filas de 10 con páginas y pestañas.
   */
  layout?: "banner" | "row" | "column";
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

/** Lado del icono dentro del hueco, en unidades lógicas (`.icon` del CSS). */
const ICON_SIZE = 34;

function SlotIcon({
  icon,
  name,
}: {
  icon?: string | QuickBarAtlasIcon | null | undefined;
  name: string;
}): ReactElement {
  const [failed, setFailed] = useState(false);
  if (icon === undefined || icon === null || failed) {
    return <span className={styles.initials}>{initials(name)}</span>;
  }
  if (typeof icon !== "string") {
    const scale = ICON_SIZE / icon.size;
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
      draggable={false}
      onError={() => setFailed(true)}
    />
  );
}

/**
 * Barra de accesos rápidos del banner (sprint 16, T4): 2 filas por 10 huecos, páginas, pestañas
 * «Hechizos» y «Objetos», arrastrar y soltar con estado pendiente que revierte a los 3 s.
 *
 * En pelea (`mode="fight"`, sprint 18 T5) la pestaña «Hechizos» queda fija y cada hueco de hechizo
 * pinta su disponibilidad: `ap`, `state` y `perTurn` al 45 % con el motivo en el tooltip,
 * `cooldown` al 45 % con los turnos en grande y `notMyTurn` al 70 %. Con `controlledName`, la
 * cabecera «Juegas: <nombre>». El clic con `selfCastKey` pulsada llama a `onSpellSelfCast`.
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
  forcePending = [],
  layout = "banner",
  className,
}: QuickBarProps): ReactElement {
  const banner = layout === "banner";
  const fight = mode === "fight";
  const tab: QuickBarTab = fight ? "spells" : tabProp;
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

  const onDropSlot = (event: DragEvent, position: number): void => {
    const data = event.dataTransfer;
    if (tab === "spells") {
      if (!hasType(event, SPELL_DRAG_TYPE)) return;
      const spellId = Number(data.getData(SPELL_DRAG_TYPE));
      if (!Number.isSafeInteger(spellId)) return;
      event.preventDefault();
      // Soltar un hechizo sobre su propio hueco no cambia nada: ni `SM` ni pendiente.
      const here = slots.find((s) => s.position === position)?.content;
      if (here?.kind === "spell" && here.spellId === spellId) return;
      emit({ type: "moveSpellShortcut", spellId, position }, position);
      return;
    }
    if (hasType(event, QUICK_SET_DRAG_TYPE)) {
      const index = Number(data.getData(QUICK_SET_DRAG_TYPE));
      if (!Number.isSafeInteger(index) || index < 0 || index > 9) return;
      event.preventDefault();
      emit({ type: "setQuickSetShortcut", position, index }, position);
      return;
    }
    if (hasType(event, QUICK_ITEM_DRAG_TYPE)) {
      const from = Number(data.getData(QUICK_ITEM_DRAG_TYPE));
      if (!Number.isSafeInteger(from) || from === position) return;
      event.preventDefault();
      emit({ type: "moveItemShortcut", from, to: position }, position);
      return;
    }
    if (hasType(event, ITEM_DRAG_TYPE)) {
      // El inventario (`ASK`, `OAKO`) trae el guid en hex; `setItemShortcut` lo quiere numérico.
      const guid = Number.parseInt(data.getData(ITEM_DRAG_TYPE), 16);
      if (!Number.isSafeInteger(guid) || guid <= 0) return;
      event.preventDefault();
      emit({ type: "setItemShortcut", position, guid }, position);
    }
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

  const renderSlot = (slot: QuickBarSlot): ReactElement => {
    const { position, content } = slot;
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
      onDrop: (event: DragEvent) => {
        event.currentTarget.removeAttribute("data-over");
        onDropSlot(event, position);
      },
    };
    if (content === null) {
      return (
        <button
          key={position}
          {...common}
          data-empty="true"
          aria-label={t("hud.quickBar.emptySlot", { position })}
        />
      );
    }
    if (content.kind === "spell") {
      const info = spellInfo?.(content.spellId);
      const name = info?.name ?? `#${content.spellId}`;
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
          content={
            <HudTip
              title={name}
              detail={
                reason === null ? (
                  t("hud.quickBar.spell", { name, level: content.level })
                ) : (
                  <>
                    {t("hud.quickBar.spell", { name, level: content.level })}
                    <br />
                    {reason}
                  </>
                )
              }
            />
          }
        >
          <button
            {...common}
            aria-label={name}
            data-kind="spell"
            data-availability={state}
            aria-description={reason ?? undefined}
            draggable
            onClick={(event) => {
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
            <span className={styles.level}>{content.level}</span>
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
    return (
      <Tooltip
        key={position}
        content={
          <HudTip
            title={name}
            {...(blockedReason === null ? {} : { detail: blockedReason })}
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

  return (
    // biome-ignore lint/a11y/useSemanticElements: un fieldset arrastraría estilos de formulario
    <div
      ref={barRef}
      className={[styles.bar, className].filter(Boolean).join(" ")}
      role="group"
      data-session={sessionId}
      data-mode={mode}
      data-layout={layout}
      aria-label={t(banner ? "hud.quickBar" : "hud.movableBar")}
      style={
        banner
          ? undefined
          : ({ "--slots": Math.max(1, slots.length) } as CSSProperties)
      }
    >
      {banner && fight && controlledName !== null && (
        <span className={styles.controlled} data-part="controlled">
          {t("hud.quickBar.controlled", { name: controlledName })}
        </span>
      )}
      {banner && (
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
      <div className={styles.slots}>{slots.map(renderSlot)}</div>
      {banner && (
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
    </div>
  );
}
