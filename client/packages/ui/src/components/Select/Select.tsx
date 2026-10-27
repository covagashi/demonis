import { Select as BaseSelect } from "@base-ui/react/select";
import { type ReactElement, type ReactNode, useId } from "react";

import styles from "./Select.module.css";

export interface SelectOption<V extends string> {
  value: V;
  label: string;
}

export interface SelectProps<V extends string> {
  label: ReactNode;
  options: readonly SelectOption<V>[];
  value: V;
  onValueChange: (value: V) => void;
  disabled?: boolean;
  /** Texto de ayuda bajo el campo. */
  help?: ReactNode;
  className?: string;
  /** Etiqueta a la izquierda y disparador de ancho fijo a la derecha (filas de «Opciones»). */
  inline?: boolean;
}

/**
 * Lista desplegable (sprint 19, T9; «Servidor» del diálogo de cuenta y «Consultar con clic en el
 * retrato» de «Atajos»): etiqueta encima y disparador con el aspecto de `TextField`. Base UI
 * `Select`: el valor siempre es uno de `options` (la opción vacía va como `""`).
 */
export function Select<V extends string>({
  label,
  options,
  value,
  onValueChange,
  disabled,
  help,
  className,
  inline,
}: SelectProps<V>): ReactElement {
  const id = useId();
  const helpId = `${id}-help`;
  const items = options.map((o) => ({ value: o.value, label: o.label }));
  return (
    <div
      className={[styles.field, inline ? styles.inline : undefined, className]
        .filter(Boolean)
        .join(" ")}
      data-disabled={disabled || undefined}
    >
      <span className={styles.label} id={`${id}-label`}>
        {label}
      </span>
      <BaseSelect.Root
        items={items}
        value={value}
        onValueChange={(next) => {
          if (typeof next === "string") onValueChange(next as V);
        }}
        {...(disabled === undefined ? {} : { disabled })}
      >
        <BaseSelect.Trigger
          className={styles.trigger}
          aria-labelledby={`${id}-label`}
          {...(help === undefined ? {} : { "aria-describedby": helpId })}
        >
          <BaseSelect.Value className={styles.value} />
          <BaseSelect.Icon className={styles.icon}>
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2.5 4.5 6 8l3.5-3.5" />
            </svg>
          </BaseSelect.Icon>
        </BaseSelect.Trigger>
        <BaseSelect.Portal>
          <BaseSelect.Positioner
            className={styles.positioner}
            sideOffset={4}
            alignItemWithTrigger={false}
          >
            <BaseSelect.Popup className={styles.popup}>
              <BaseSelect.List>
                {options.map((o) => (
                  <BaseSelect.Item
                    key={o.value}
                    value={o.value}
                    className={styles.item}
                  >
                    <BaseSelect.ItemText>{o.label}</BaseSelect.ItemText>
                  </BaseSelect.Item>
                ))}
              </BaseSelect.List>
            </BaseSelect.Popup>
          </BaseSelect.Positioner>
        </BaseSelect.Portal>
      </BaseSelect.Root>
      {help !== undefined && (
        <span id={helpId} className={styles.help}>
          {help}
        </span>
      )}
    </div>
  );
}
