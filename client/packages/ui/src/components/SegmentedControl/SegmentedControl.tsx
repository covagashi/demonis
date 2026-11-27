import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import type { ReactElement, ReactNode } from "react";

import styles from "./SegmentedControl.module.css";

export interface SegmentedItem {
  value: string;
  label: ReactNode;
  content?: ReactNode;
  disabled?: boolean;
}

export interface SegmentedControlProps {
  items: readonly SegmentedItem[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Cuando es `true`, el segmento activo se tiñe con `--c-tint` en lugar de `--c-fill-primary`. */
  tinted?: boolean;
  className?: string | undefined;
}

/** Control segmentado estilo Cupertino (`role="tablist"`, sprint 65 T1). */
export function SegmentedControl({
  items,
  value,
  defaultValue,
  onValueChange,
  tinted = false,
  className,
}: SegmentedControlProps): ReactElement {
  const hasPanels = items.some((item) => item.content !== undefined);
  return (
    <BaseTabs.Root
      className={[styles.root, tinted ? styles.tinted : undefined, className]
        .filter(Boolean)
        .join(" ")}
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
      {hasPanels &&
        items.map((item) => (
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
