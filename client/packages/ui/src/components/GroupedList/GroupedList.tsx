import type { ReactElement, ReactNode } from "react";

import styles from "./GroupedList.module.css";

export interface GroupedListProps {
  /** Cabecera opcional en versalitas secundarias. */
  header?: ReactNode;
  /** Pie explicativo opcional bajo el grupo. */
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}

export interface GroupedListRowProps {
  selected?: boolean;
  children: ReactNode;
  className?: string;
}

/** Lista agrupada con inserción estilo Cupertino (sprint 65 T1). */
export function GroupedList({
  header,
  footer,
  children,
  className,
}: GroupedListProps): ReactElement {
  return (
    <div className={[styles.section, className].filter(Boolean).join(" ")}>
      {header !== undefined && <div className={styles.header}>{header}</div>}
      <div className={styles.group} data-squircle="">
        {children}
      </div>
      {footer !== undefined && <div className={styles.footer}>{footer}</div>}
    </div>
  );
}

/** Fila individual dentro de un `GroupedList`, con separador de 0,5 con inserción. */
export function GroupedListRow({
  selected = false,
  children,
  className,
}: GroupedListRowProps): ReactElement {
  return (
    <div
      className={[styles.row, className].filter(Boolean).join(" ")}
      data-selected={selected ? "true" : undefined}
    >
      {children}
    </div>
  );
}
