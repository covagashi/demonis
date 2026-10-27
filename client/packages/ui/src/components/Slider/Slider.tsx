import { Slider as BaseSlider } from "@base-ui/react/slider";
import type { ReactElement } from "react";

import styles from "./Slider.module.css";

export interface SliderProps {
  /** Nombre accesible del deslizador (no se pinta). */
  label: string;
  value: number;
  /** Se llama con el valor ya ajustado al paso y a `[min, max]`. */
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  className?: string;
}

/**
 * Deslizador numérico (sprint 30, T7; maqueta v13 `30-opciones`): pista en `--c-track` con el
 * tramo recorrido en `--c-accent` y un tirador redondo con el borde de madera. Base UI `Slider`:
 * flechas, Inicio, Fin y Re Pág / Av Pág funcionan sin código propio.
 */
export function Slider({
  label,
  value,
  onValueChange,
  min = 0,
  max = 100,
  step = 1,
  disabled,
  className,
}: SliderProps): ReactElement {
  return (
    <BaseSlider.Root
      className={[styles.root, className].filter(Boolean).join(" ")}
      value={value}
      min={min}
      max={max}
      step={step}
      onValueChange={(next) => {
        if (typeof next === "number") onValueChange(next);
      }}
      {...(disabled === undefined ? {} : { disabled })}
    >
      <BaseSlider.Control className={styles.control}>
        <BaseSlider.Track className={styles.track}>
          <BaseSlider.Indicator className={styles.indicator} />
          <BaseSlider.Thumb className={styles.thumb} aria-label={label} />
        </BaseSlider.Track>
      </BaseSlider.Control>
    </BaseSlider.Root>
  );
}
