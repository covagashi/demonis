import { NumberField } from "@base-ui/react/number-field";
import { type ReactElement, type ReactNode, useId } from "react";

import { NUMBER_LOCALE } from "../../format";
import { t } from "../../i18n";
import styles from "./NumberInput.module.css";

export interface NumberInputProps {
  label?: ReactNode;
  value?: number | null;
  defaultValue?: number;
  /** Se llama con el valor ya recortado a `[min, max]`. */
  onValueChange?: (value: number | null) => void;
  min?: number;
  max?: number;
  /** Paso de las flechas y los botones; `Shift` multiplica por 10. */
  step?: number;
  disabled?: boolean;
  name?: string;
  className?: string;
  /** Etiqueta a la izquierda y el campo a la derecha (filas de «Opciones», sprint 30). */
  inline?: boolean;
}

/**
 * Número con botones `−`/`+` (sprint 15, T2). Formato con espacio fino de miles (`1 176`);
 * nunca acepta valores fuera de rango: los recorta al perder el foco.
 */
export function NumberInput({
  label,
  step = 1,
  className,
  inline,
  onValueChange,
  ...rest
}: NumberInputProps): ReactElement {
  const id = useId();
  return (
    <NumberField.Root
      {...rest}
      id={id}
      step={step}
      smallStep={step}
      largeStep={step * 10}
      locale={NUMBER_LOCALE}
      format={{ maximumFractionDigits: 0 }}
      className={[styles.root, inline ? styles.inline : undefined, className]
        .filter(Boolean)
        .join(" ")}
      {...(onValueChange === undefined
        ? {}
        : { onValueChange: (value: number | null) => onValueChange(value) })}
    >
      {label !== undefined && (
        <label className={styles.label} htmlFor={id}>
          {label}
        </label>
      )}
      <NumberField.Group className={styles.group}>
        <NumberField.Decrement
          className={styles.step}
          aria-label={t("ui.numberInput.decrement")}
        >
          −
        </NumberField.Decrement>
        <NumberField.Input className={styles.input} />
        <NumberField.Increment
          className={styles.step}
          aria-label={t("ui.numberInput.increment")}
        >
          +
        </NumberField.Increment>
      </NumberField.Group>
    </NumberField.Root>
  );
}
