import {
  type ReactElement,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { useDeviceMode } from "../../device";
import { HudIcon, RoundButton } from "../../hud/RoundButton";
import { t } from "../../i18n";
import { useUiScale } from "../../scale";
import { clearPick, usePick } from "../ItemSlot/pick";
import {
  centeredPosition,
  clampWindowPosition,
  dragWindowPosition,
  fitWindowPosition,
  type Point,
} from "./geometry";
import styles from "./Window.module.css";
import { useWindowManager } from "./WindowManager";

export interface WindowProps {
  /** Clave de la ventana en el gestor y en `ui.layout`. */
  id: string;
  title: ReactNode;
  onClose: () => void;
  /** Ancho en unidades lógicas. */
  width: number;
  /** Alto en unidades lógicas; sin él, se ajusta al contenido. */
  height?: number;
  footer?: ReactNode;
  /** Permite cambiar el tamaño desde la esquina inferior derecha. */
  resizable?: boolean;
  /** Esquina superior izquierda en unidades lógicas; por defecto, centrada. */
  initialPosition?: Point;
  /** Atajo de teclado que se muestra en la cabecera («I», «S»…). */
  shortcut?: string;
  /** Selector CSS del elemento que recibe el foco al abrir; por defecto, el primero del cuerpo. */
  initialFocus?: string;
  /** Tono de la cabecera: `danger` la pinta de rojo (derrota de pelea, sprint 18). */
  tone?: "danger";
  /** Botones de la cabecera, a la izquierda del de cerrar (sprint 26: «Componentes especiales»). */
  headerActions?: ReactNode;
  children: ReactNode;
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Ventana de panel (sprint 15, T3; C8 `<Window id title onClose>`). Aspecto de la maqueta v9
 * aprobada: cabecera de madera que arrastra, botón cerrar redondo naranja y cuerpo de pergamino.
 */
export function Window({
  id,
  title,
  onClose,
  width,
  height,
  footer,
  resizable = false,
  initialPosition,
  shortcut,
  initialFocus,
  tone,
  headerActions,
  children,
}: WindowProps): ReactElement {
  const manager = useWindowManager();
  const scale = useUiScale();
  // Móvil (sprint 55, T4): hoja a pantalla completa del lienzo, sin arrastre.
  const sheet = useDeviceMode() === "phone";
  const pick = usePick();
  // Un objeto elegido no sobrevive a la ventana que lo eligió.
  useEffect(() => () => clearPick(), []);
  const titleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const moved = useRef(false);
  const saved = manager.layout[id];
  const [pos, setPos] = useState<Point>(() =>
    fitWindowPosition(
      clampWindowPosition(
        saved ?? initialPosition ?? centeredPosition(width, height ?? 0),
        width,
      ),
      width,
      height ?? 0,
    ),
  );

  // La posición guardada puede llegar después del montaje (lectura asíncrona del almacén).
  useEffect(() => {
    if (saved !== undefined && !moved.current)
      setPos(
        fitWindowPosition(
          clampWindowPosition(saved, width),
          width,
          height ?? 0,
        ),
      );
  }, [saved, width, height]);

  const { register } = manager;
  useEffect(() => register(id, () => onCloseRef.current()), [register, id]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: el foco inicial solo cuenta al montar
  useEffect(() => {
    const first =
      (initialFocus === undefined
        ? null
        : rootRef.current?.querySelector<HTMLElement>(initialFocus)) ??
      bodyRef.current?.querySelector<HTMLElement>(FOCUSABLE) ??
      rootRef.current?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
  }, []);

  const startDrag = (event: ReactPointerEvent<HTMLElement>): void => {
    if (
      sheet ||
      event.button !== 0 ||
      (event.target as Element).closest("button")
    )
      return;
    event.preventDefault();
    const start = { x: event.clientX, y: event.clientY };
    const origin = pos;
    let last = origin;
    // Alto real en unidades lógicas (las ventanas de alto automático no lo traen en `height`).
    const measured = (rootRef.current?.offsetHeight ?? 0) / scale;
    const move = (e: PointerEvent): void => {
      last = dragWindowPosition(
        {
          x: origin.x + (e.clientX - start.x) / scale,
          y: origin.y + (e.clientY - start.y) / scale,
        },
        width,
        height ?? measured,
      );
      moved.current = true;
      setPos(last);
    };
    const up = (): void => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", up);
      if (last.x !== origin.x || last.y !== origin.y)
        manager.savePosition(id, last);
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", up);
  };

  const depth = manager.stack.indexOf(id);
  const isTop = depth >= 0 && depth === manager.stack.length - 1;
  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-labelledby={titleId}
      data-window-id={id}
      data-top={isTop || undefined}
      data-tone={tone}
      data-sheet={sheet || undefined}
      data-peek={(sheet && pick?.peek) || undefined}
      className={[
        styles.window,
        resizable && !sheet ? styles.resizable : undefined,
        sheet ? styles.sheet : undefined,
      ]
        .filter(Boolean)
        .join(" ")}
      style={{
        ...(sheet
          ? {}
          : {
              left: `calc(${pos.x} * var(--u))`,
              top: `calc(${pos.y} * var(--u))`,
              width: `calc(${width} * var(--u))`,
              ...(height === undefined
                ? {}
                : { height: `calc(${height} * var(--u))` }),
            }),
        zIndex: `calc(var(--z-window) + ${Math.max(0, depth)})`,
      }}
      onPointerDownCapture={() => manager.bringToFront(id)}
    >
      {sheet && <div className={styles.grab} aria-hidden="true" />}
      <header className={styles.header} onPointerDown={startDrag}>
        {!sheet && (
          <button
            type="button"
            className={styles.close}
            aria-label={t("ui.window.close")}
            onClick={() => onCloseRef.current()}
          >
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2.5 2.5 9.5 9.5M9.5 2.5 2.5 9.5" />
            </svg>
          </button>
        )}
        <div className={styles.titleWrap}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          {shortcut !== undefined && !sheet && (
            <kbd className={styles.shortcut}>{shortcut}</kbd>
          )}
        </div>
        {headerActions !== undefined && (
          <div className={styles.actions}>{headerActions}</div>
        )}
        {sheet && (
          <RoundButton
            size="xs"
            className={styles.xbig}
            aria-label={t("ui.window.close")}
            onClick={() => onCloseRef.current()}
          >
            <HudIcon name="close" />
          </RoundButton>
        )}
      </header>
      <div ref={bodyRef} className={styles.body}>
        {children}
      </div>
      {footer !== undefined && (
        <footer className={styles.footer}>{footer}</footer>
      )}
      {sheet && pick?.peek === true && (
        <div className={styles.peekBar} role="status">
          <span>{t("ui.window.pickBar")}</span>
          <button type="button" onClick={() => clearPick()}>
            {t("ui.window.pickCancel")}
          </button>
        </div>
      )}
    </div>
  );
}
