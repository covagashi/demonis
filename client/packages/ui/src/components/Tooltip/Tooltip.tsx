import { Tooltip as BaseTooltip } from "@base-ui/react/tooltip";
import {
  cloneElement,
  isValidElement,
  memo,
  type ReactElement,
  type ReactNode,
  useLayoutEffect,
  useRef,
} from "react";

import { useUiScale } from "../../scale";
import styles from "./Tooltip.module.css";

/** Retrasos de apertura y cierre de los retos del Flash (D §3.18). */
export const TOOLTIP_OPEN_DELAY_MS = 120;
export const TOOLTIP_CLOSE_DELAY_MS = 180;

export interface TooltipProps {
  /** Contenido del globo; admite contenido rico. */
  content: ReactNode;
  /** Elemento que dispara el globo; recibe las props del disparador. */
  children: ReactElement;
  side?: "top" | "bottom" | "left" | "right";
  /** Sin globo (por ejemplo, cuando no hay motivo que explicar). */
  disabled?: boolean;
  /** Abierto o cerrado desde fuera (historias del catálogo). */
  open?: boolean;
}

type Props = Readonly<Record<string, unknown>>;
type Fn = (...args: unknown[]) => unknown;

/**
 * Igualdad de forma de dos valores de props: el mismo valor, o dos elementos del mismo tipo y clave
 * con props iguales hasta `depth` niveles (los iconos y textos que el HUD crea en cada render).
 */
function sameValue(a: unknown, b: unknown, depth: number): boolean {
  if (Object.is(a, b)) return true;
  if (depth === 0) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    return (
      a.length === b.length && a.every((v, i) => sameValue(v, b[i], depth - 1))
    );
  }
  if (!isValidElement(a) || !isValidElement(b)) return false;
  if (a.type !== b.type || a.key !== b.key) return false;
  const pa = a.props as Props;
  const pb = b.props as Props;
  const keys = Object.keys(pa);
  return (
    keys.length === Object.keys(pb).length &&
    keys.every((k) => k in pb && sameValue(pa[k], pb[k], depth - 1))
  );
}

const SHAPE_DEPTH = 4;

/**
 * Globo de ayuda al pasar el ratón o con el foco (sprint 15, T2).
 *
 * Sprint 56: el HUD de combate tiene unos veinte globos que se volvían a pintar enteros (`Root`,
 * `Trigger` y `Portal` de Base UI) con cada estado de la sesión, más del 10 % de la CPU en el modo
 * bajo. Las funciones del disparador pasan por proxies estables que llaman a la última versión, y
 * el globo solo se vuelve a pintar si cambia la forma del hijo o del contenido.
 */
export function Tooltip({ children, ...rest }: TooltipProps): ReactElement {
  const latest = useRef(children.props as Props);
  useLayoutEffect(() => {
    latest.current = children.props as Props;
  });
  const proxies = useRef(new Map<string, Fn>());
  const stable: Record<string, Fn> = {};
  for (const [key, value] of Object.entries(children.props as Props)) {
    if (typeof value !== "function") continue;
    let proxy = proxies.current.get(key);
    if (proxy === undefined) {
      proxy = (...args) => (latest.current[key] as Fn | undefined)?.(...args);
      proxies.current.set(key, proxy);
    }
    stable[key] = proxy;
  }
  return (
    <ShapedTooltip {...rest}>{cloneElement(children, stable)}</ShapedTooltip>
  );
}

const ShapedTooltip = memo(
  TooltipBody,
  (a, b) =>
    a.side === b.side &&
    a.disabled === b.disabled &&
    a.open === b.open &&
    sameValue(a.content, b.content, SHAPE_DEPTH) &&
    sameValue(a.children, b.children, SHAPE_DEPTH),
);

function TooltipBody({
  content,
  children,
  side = "top",
  disabled = false,
  open,
}: TooltipProps): ReactElement {
  const scale = useUiScale();
  return (
    <BaseTooltip.Root
      disabled={disabled}
      {...(open === undefined ? {} : { open })}
    >
      <BaseTooltip.Trigger
        delay={TOOLTIP_OPEN_DELAY_MS}
        closeDelay={TOOLTIP_CLOSE_DELAY_MS}
        render={children}
      />
      <BaseTooltip.Portal>
        <BaseTooltip.Positioner
          className={styles.positioner}
          side={side}
          sideOffset={6 * scale}
        >
          <BaseTooltip.Popup className={styles.popup}>
            {content}
          </BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  );
}
