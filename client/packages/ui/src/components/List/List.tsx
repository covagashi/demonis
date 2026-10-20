import { useVirtualizer } from "@tanstack/react-virtual";
import {
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { t } from "../../i18n";
import { useUiScale } from "../../scale";
import { Button } from "../Button";
import styles from "./List.module.css";

export type ListKey = string | number;

export interface ListProps<T> {
  items: readonly T[];
  getKey: (item: T, index: number) => ListKey;
  /** Alto fijo de fila en unidades lógicas (se pasa a px con la escala). */
  rowHeight: number;
  renderRow: (item: T, index: number, selected: boolean) => ReactNode;
  /** Alto visible en unidades lógicas; sin él ocupa el alto del contenedor. */
  height?: number;
  selectionMode?: "none" | "single" | "multiple";
  selected?: ReadonlySet<ListKey>;
  onSelectionChange?: (selected: ReadonlySet<ListKey>) => void;
  /** `Intro` o doble clic sobre una fila. */
  onActivate?: (item: T, index: number) => void;
  status?: "ready" | "loading" | "error";
  emptyText?: ReactNode;
  errorText?: ReactNode;
  onRetry?: () => void;
  ariaLabel: string;
  className?: string;
}

/**
 * Lista virtualizada (sprint 15, T3) con selección por teclado. Filas alternas en pergamino;
 * la seleccionada en `--c-selected` con borde `--c-accent` (maqueta aprobada).
 */
export function List<T>({
  items,
  getKey,
  rowHeight,
  renderRow,
  height,
  selectionMode = "single",
  selected,
  onSelectionChange,
  onActivate,
  status = "ready",
  emptyText,
  errorText,
  onRetry,
  ariaLabel,
  className,
}: ListProps<T>): ReactElement {
  const scale = useUiScale();
  const listId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(-1);
  const [ownSelection, setOwnSelection] = useState<ReadonlySet<ListKey>>(
    () => new Set(),
  );
  const selection = selected ?? ownSelection;
  const rowPx = rowHeight * scale;

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowPx,
    overscan: 6,
    initialRect: { width: 0, height: (height ?? 400) * scale },
  });

  // Al cambiar la escala cambia el alto en px de cada fila: se vuelve a medir.
  // biome-ignore lint/correctness/useExhaustiveDependencies: rowPx no se lee aquí, pero su cambio obliga a medir
  useEffect(() => {
    virtualizer.measure();
  }, [rowPx, virtualizer]);

  const setSelection = (next: ReadonlySet<ListKey>): void => {
    if (selected === undefined) setOwnSelection(next);
    onSelectionChange?.(next);
  };

  const choose = (index: number, toggle: boolean): void => {
    const item = items[index];
    if (item === undefined || selectionMode === "none") return;
    const key = getKey(item, index);
    if (selectionMode === "single") {
      setSelection(new Set([key]));
      return;
    }
    const next = new Set(toggle ? selection : []);
    if (toggle && next.has(key)) next.delete(key);
    else next.add(key);
    setSelection(next);
  };

  const moveTo = (index: number): void => {
    const clamped = Math.max(0, Math.min(items.length - 1, index));
    setActive(clamped);
    virtualizer.scrollToIndex(clamped);
    if (selectionMode === "single") choose(clamped, false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (items.length === 0) return;
    const page = Math.max(1, Math.floor((height ?? 400) / rowHeight) - 1);
    const keys: Record<string, () => void> = {
      ArrowDown: () => moveTo(active + 1),
      ArrowUp: () => moveTo(active < 0 ? 0 : active - 1),
      Home: () => moveTo(0),
      End: () => moveTo(items.length - 1),
      PageDown: () => moveTo(active + page),
      PageUp: () => moveTo(active - page),
      " ": () => {
        if (active >= 0) choose(active, selectionMode === "multiple");
      },
      Enter: () => {
        const item = items[active];
        if (item !== undefined) onActivate?.(item, active);
      },
    };
    const run = keys[event.key];
    if (run === undefined) return;
    event.preventDefault();
    run();
  };

  const rowId = (index: number): string => `${listId}-row-${index}`;
  const style =
    height === undefined ? undefined : { height: `calc(${height} * var(--u))` };
  const classes = [styles.list, className].filter(Boolean).join(" ");

  if (status === "loading") {
    return (
      <div
        className={classes}
        style={style}
        aria-busy="true"
        aria-label={ariaLabel}
        role="status"
      >
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className={styles.skeleton}
            style={{ height: `calc(${rowHeight} * var(--u))` }}
          >
            <span className={styles.skeletonBar} />
          </div>
        ))}
        <span className={styles.hidden}>{t("ui.list.loading")}</span>
      </div>
    );
  }
  if (status === "error") {
    return (
      <div
        className={`${classes} ${styles.message}`}
        style={style}
        role="alert"
      >
        <span className={styles.errorText}>
          {errorText ?? t("ui.list.error")}
        </span>
        {onRetry !== undefined && (
          <Button variant="secondary" size="s" onClick={onRetry}>
            {t("ui.list.retry")}
          </Button>
        )}
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <div className={`${classes} ${styles.message}`} style={style}>
        <span className={styles.emptyText}>
          {emptyText ?? t("ui.list.empty")}
        </span>
      </div>
    );
  }
  return (
    <div
      ref={scrollRef}
      className={classes}
      style={style}
      role="listbox"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-multiselectable={selectionMode === "multiple" || undefined}
      aria-activedescendant={active >= 0 ? rowId(active) : undefined}
      onKeyDown={onKeyDown}
    >
      <div
        className={styles.inner}
        style={{ height: virtualizer.getTotalSize() }}
      >
        {virtualizer.getVirtualItems().map((row) => {
          const item = items[row.index] as T;
          const isSelected = selection.has(getKey(item, row.index));
          return (
            // biome-ignore lint/a11y/useFocusableInteractive: el foco lo lleva la lista (aria-activedescendant)
            // biome-ignore lint/a11y/useKeyWithClickEvents: el teclado lo atiende la lista (onKeyDown del listbox)
            <div
              key={row.key}
              id={rowId(row.index)}
              role="option"
              aria-selected={isSelected}
              data-active={row.index === active || undefined}
              data-odd={row.index % 2 === 1 || undefined}
              className={styles.row}
              style={{
                height: row.size,
                transform: `translateY(${row.start}px)`,
              }}
              onClick={(event) => {
                setActive(row.index);
                choose(row.index, event.ctrlKey || event.metaKey);
              }}
              onDoubleClick={() => onActivate?.(item, row.index)}
            >
              {renderRow(item, row.index, isSelected)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
