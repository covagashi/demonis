import { Checkbox as BaseCheckbox } from "@base-ui/react/checkbox";
import type { ReactElement, ReactNode } from "react";

import { Switch } from "../Switch";
import styles from "./Checkbox.module.css";

export interface CheckboxProps {
  label: ReactNode;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  name?: string;
  className?: string;
  /**
   * `l`: casilla de 22 rellena de `--c-accent` con la marca blanca (maqueta `.chk` del login).
   * `switch`: interruptor con la etiqueta a la izquierda (filas de «Opciones», sprint 30).
   */
  size?: "m" | "l" | "switch";
  /** `switch` pinta el componente `Switch` (`role="switch"`, sprint 65 T1). */
  appearance?: "checkbox" | "switch";
}

/** Casilla de 16 unidades con la marca en `--c-tint` y la etiqueta clicable (sprint 15/65). */
export function Checkbox({
  label,
  onCheckedChange,
  className,
  size = "m",
  appearance = "checkbox",
  ...rest
}: CheckboxProps): ReactElement {
  if (appearance === "switch") {
    return (
      <Switch
        label={label}
        {...(rest.checked === undefined ? {} : { checked: rest.checked })}
        {...(rest.defaultChecked === undefined
          ? {}
          : { defaultChecked: rest.defaultChecked })}
        {...(onCheckedChange === undefined ? {} : { onCheckedChange })}
        {...(rest.disabled === undefined ? {} : { disabled: rest.disabled })}
        {...(rest.name === undefined ? {} : { name: rest.name })}
        {...(className === undefined ? {} : { className })}
      />
    );
  }
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: Base UI pinta el control (role="checkbox") dentro de la etiqueta
    <label
      className={[
        styles.root,
        size === "l" ? styles.large : undefined,
        size === "switch" ? styles.switch : undefined,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      data-disabled={rest.disabled || undefined}
    >
      <BaseCheckbox.Root
        {...rest}
        className={styles.box}
        {...(onCheckedChange === undefined
          ? {}
          : { onCheckedChange: (value: boolean) => onCheckedChange(value) })}
      >
        <BaseCheckbox.Indicator className={styles.mark}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 8.5 6.5 12 13 4.5" />
          </svg>
        </BaseCheckbox.Indicator>
      </BaseCheckbox.Root>
      <span className={styles.label}>{label}</span>
    </label>
  );
}
