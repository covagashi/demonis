import { Collapsible as BaseCollapsible } from "@base-ui/react/collapsible";
import type { ReactElement, ReactNode } from "react";

import styles from "./Collapsible.module.css";

export interface CollapsibleProps {
  /** Texto de la cabecera, que es el botón que abre y cierra. */
  title: ReactNode;
  children: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

/**
 * Sección plegable (sprint 19, T8; secciones del panel Héroes): cabecera con flecha en
 * `--c-parch-400` y cuerpo con borde fino. Base UI `Collapsible`: `aria-expanded` en la cabecera
 * y el cuerpo fuera del árbol mientras está cerrada.
 */
export function Collapsible({
  title,
  children,
  open,
  defaultOpen,
  onOpenChange,
  className,
}: CollapsibleProps): ReactElement {
  return (
    <BaseCollapsible.Root
      className={[styles.root, className].filter(Boolean).join(" ")}
      {...(open === undefined ? {} : { open })}
      {...(defaultOpen === undefined ? {} : { defaultOpen })}
      {...(onOpenChange === undefined
        ? {}
        : { onOpenChange: (next: boolean) => onOpenChange(next) })}
    >
      <BaseCollapsible.Trigger className={styles.trigger}>
        <svg viewBox="0 0 12 12" className={styles.chevron} aria-hidden="true">
          <path d="M4 2.5 7.5 6 4 9.5" />
        </svg>
        <span className={styles.title}>{title}</span>
      </BaseCollapsible.Trigger>
      <BaseCollapsible.Panel className={styles.panel}>
        {children}
      </BaseCollapsible.Panel>
    </BaseCollapsible.Root>
  );
}
