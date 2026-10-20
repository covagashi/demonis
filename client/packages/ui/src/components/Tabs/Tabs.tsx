import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import type { ReactElement, ReactNode } from "react";

import styles from "./Tabs.module.css";

export interface TabItem {
  value: string;
  label: ReactNode;
  content: ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  items: readonly TabItem[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  className?: string;
}

/** Pestañas: activa en madera, inactivas en pergamino; las flechas cambian de pestaña (sprint 15, T2). */
export function Tabs({
  items,
  value,
  defaultValue,
  onValueChange,
  className,
}: TabsProps): ReactElement {
  return (
    <BaseTabs.Root
      className={[styles.root, className].filter(Boolean).join(" ")}
      {...(value === undefined ? {} : { value })}
      defaultValue={defaultValue ?? items[0]?.value}
      {...(onValueChange === undefined
        ? {}
        : { onValueChange: (next: unknown) => onValueChange(String(next)) })}
    >
      <BaseTabs.List className={styles.list} activateOnFocus loopFocus>
        {items.map((item) => (
          <BaseTabs.Tab
            key={item.value}
            value={item.value}
            className={styles.tab}
            {...(item.disabled === undefined
              ? {}
              : { disabled: item.disabled })}
          >
            {item.label}
          </BaseTabs.Tab>
        ))}
      </BaseTabs.List>
      {items.map((item) => (
        <BaseTabs.Panel
          key={item.value}
          value={item.value}
          className={styles.panel}
        >
          {item.content}
        </BaseTabs.Panel>
      ))}
    </BaseTabs.Root>
  );
}
