import {
  type ReactElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import styles from "./WorldPopupMenu.module.css";

/** Entrada del menú: `reason` (solo si está deshabilitada) va en el `title`. */
export interface PopupEntry {
  id: number;
  label: string;
  enabled: boolean;
  reason?: string;
}

export interface WorldPopupMenuProps {
  /** Esquina superior izquierda deseada, en px CSS relativos al área del juego. */
  x: number;
  y: number;
  title: string;
  entries: readonly PopupEntry[];
  /** Tamaño del área del juego en px CSS: el menú no sale de ella. */
  bounds: { width: number; height: number };
  /** Entrada habilitada elegida (clic o `Intro`). */
  onSelect(id: number): void;
  onClose(): void;
}

/**
 * Esquina superior izquierda en el cursor, desplazada lo justo para que la caja quede dentro del
 * área del juego (si no cabe, pegada a la esquina superior izquierda).
 */
export function clampMenuPosition(
  x: number,
  y: number,
  size: { width: number; height: number },
  bounds: { width: number; height: number },
): { x: number; y: number } {
  const maxX = bounds.width - size.width;
  const maxY = bounds.height - size.height;
  return {
    x: Math.max(0, Math.min(x, maxX)),
    y: Math.max(0, Math.min(y, maxY)),
  };
}

/**
 * Menú de objetos interactivos del mundo (sprint 14, T5). Provisional: se migra a
 * `ContextMenu.openAt` en el sprint 16 (`docs/backlog.md`). Flechas arriba y abajo recorren las
 * entradas habilitadas, `Intro` elige, `Esc` y el clic fuera cierran. Una entrada deshabilitada se
 * ve al 45 %, sin hover, con su motivo en `title`, y no dispara nada.
 */
export function WorldPopupMenu({
  x,
  y,
  title,
  entries,
  bounds,
  onSelect,
  onClose,
}: WorldPopupMenuProps): ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });
  const [active, setActive] = useState<number | null>(null);

  // Mide la caja ya pintada y la mete en el área del juego.
  useLayoutEffect(() => {
    const el = ref.current;
    const rect = el?.getBoundingClientRect();
    setPos(
      clampMenuPosition(
        x,
        y,
        { width: rect?.width ?? 0, height: rect?.height ?? 0 },
        bounds,
      ),
    );
  }, [x, y, bounds]);

  const choose = useCallback(
    (entry: PopupEntry | undefined): void => {
      if (entry === undefined || !entry.enabled) return;
      onSelect(entry.id);
    },
    [onSelect],
  );

  // Teclado y clic fuera: en captura sobre `window`, para que el mundo no reaccione también.
  useEffect(() => {
    const enabled = entries
      .map((entry, index) => ({ entry, index }))
      .filter((e) => e.entry.enabled);
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        if (enabled.length === 0) return;
        const at = enabled.findIndex((c) => c.index === active);
        const step = e.key === "ArrowDown" ? 1 : -1;
        const next =
          at === -1
            ? step === 1
              ? 0
              : enabled.length - 1
            : (at + step + enabled.length) % enabled.length;
        setActive((enabled[next] as { index: number }).index);
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        if (active !== null) choose(entries[active]);
      }
    };
    const onPointerDown = (e: PointerEvent): void => {
      const el = ref.current;
      if (el !== null && e.target instanceof Node && el.contains(e.target)) {
        return;
      }
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [entries, active, choose, onClose]);

  return (
    <div
      ref={ref}
      className={styles.menu}
      role="menu"
      aria-label={title === "" ? "Acciones" : title}
      data-testid="world-popup-menu"
      style={{ left: pos.x, top: pos.y }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {title === "" ? null : <div className={styles.title}>{title}</div>}
      <div className={styles.list} role="presentation">
        {entries.map((entry, index) => (
          // biome-ignore lint/a11y/useKeyWithClickEvents: el teclado se atiende en `window` (flechas e Intro)
          <div
            key={entry.id}
            role="menuitem"
            tabIndex={-1}
            className={styles.item}
            aria-disabled={entry.enabled ? undefined : true}
            data-active={active === index ? "true" : undefined}
            {...(entry.enabled || entry.reason === undefined
              ? {}
              : { title: entry.reason })}
            onMouseEnter={() => {
              if (entry.enabled) setActive(index);
            }}
            onClick={() => choose(entry)}
          >
            {entry.label}
          </div>
        ))}
      </div>
    </div>
  );
}
