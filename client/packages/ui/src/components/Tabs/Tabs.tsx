import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import type { ReactElement, ReactNode } from "react";

import { SegmentedControl } from "../SegmentedControl";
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
  className?: string | undefined;
  /** `vertical`: lista de pestañas a la izquierda (navegación de «Opciones», sprint 30). */
  orientation?: "horizontal" | "vertical";
}

/**
 * Pestañas: en horizontal envuelve `SegmentedControl` (estilo Cupertino, sprint 65 T1);
 * en vertical conserva la navegación lateral de Opciones.
 */
export function Tabs({
  items,
  value,
  defaultValue,
  onValueChange,
  className,
  orientation = "horizontal",
}: TabsProps): ReactElement {
  if (orientation === "horizontal") {
    return (
      <SegmentedControl
        items={items}
        {...(value === undefined ? {} : { value })}
        {...(defaultValue === undefined ? {} : { defaultValue })}
        {...(onValueChange === undefined ? {} : { onValueChange })}
        className={className}
      />
    );
  }
  return (
    <BaseTabs.Root
      className={[
        styles.root,
        orientation === "vertical" ? styles.vertical : undefined,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      orientation={orientation}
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
