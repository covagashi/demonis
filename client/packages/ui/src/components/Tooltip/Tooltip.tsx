import { Tooltip as BaseTooltip } from "@base-ui/react/tooltip";
import type { ReactElement, ReactNode } from "react";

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

/** Globo de ayuda al pasar el ratón o con el foco (sprint 15, T2). */
export function Tooltip({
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
