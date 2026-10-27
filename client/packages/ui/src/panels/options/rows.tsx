/**
 * Filas de la ventana «Opciones» (sprint 30, T7): interruptor, desplegable, número y deslizador
 * sobre un ajuste de `SettingsV1`. Cada una lee y escribe con `useSetting` / `setSetting`, así que
 * el cambio se aplica al momento a todas las sesiones.
 */

import type { ScalarSettingPath, SettingValue } from "@dc/game-core";
import type { ReactElement } from "react";

import { Checkbox } from "../../components/Checkbox";
import { NumberInput } from "../../components/NumberInput";
import { Select, type SelectOption } from "../../components/Select";
import { Slider } from "../../components/Slider";
import { formatNumber } from "../../format";
import { type I18nKey, t } from "../../i18n";
import { setSetting, useSetting } from "../../settings/useSettings";
import styles from "./OptionsWindow.module.css";

type PathOf<V> = {
  [P in ScalarSettingPath]: SettingValue<P> extends V ? P : never;
}[ScalarSettingPath];

export type BooleanPath = PathOf<boolean>;
export type NumberPath = PathOf<number>;

interface BaseProps {
  /** Opción que no se puede cambiar ahora (en pelea); sin uso en v1. */
  disabled?: boolean;
}

export function SwitchRow<P extends BooleanPath>({
  path,
  label,
  disabled,
}: BaseProps & { path: P; label: I18nKey }): ReactElement {
  const value = useSetting(path);
  return (
    <div className={styles.row}>
      <Checkbox
        size="switch"
        label={t(label)}
        checked={value as boolean}
        onCheckedChange={(next) => setSetting(path, next as SettingValue<P>)}
        {...(disabled === undefined ? {} : { disabled })}
      />
    </div>
  );
}

export function SelectRow<P extends ScalarSettingPath, V extends string>({
  path,
  label,
  options,
  toValue,
  fromValue,
  disabled,
  onChange,
}: BaseProps & {
  path: P;
  label: I18nKey;
  options: readonly SelectOption<V>[];
  /** Ajuste a valor de la lista (por defecto, el propio ajuste como texto). */
  toValue: (setting: SettingValue<P>) => V;
  fromValue: (value: V) => SettingValue<P>;
  /** Efecto extra al elegir (cambiar el idioma activo). */
  onChange?: (value: V) => void;
}): ReactElement {
  const setting = useSetting(path);
  const current = toValue(setting);
  const list = options.some((o) => o.value === current)
    ? options
    : [...options, { value: current, label: current }];
  return (
    <div className={styles.row}>
      <Select
        inline
        label={t(label)}
        options={list}
        value={current}
        onValueChange={(next) => {
          setSetting(path, fromValue(next));
          onChange?.(next);
        }}
        {...(disabled === undefined ? {} : { disabled })}
      />
    </div>
  );
}

export function NumberRow<P extends NumberPath>({
  path,
  label,
  min,
  max,
  disabled,
}: BaseProps & {
  path: P;
  label: I18nKey;
  min: number;
  max: number;
}): ReactElement {
  const value = useSetting(path);
  return (
    <div className={styles.row}>
      <NumberInput
        inline
        label={t(label)}
        value={value as number}
        min={min}
        max={max}
        onValueChange={(next) => {
          if (next !== null) setSetting(path, next as SettingValue<P>);
        }}
        {...(disabled === undefined ? {} : { disabled })}
      />
    </div>
  );
}

export function SliderRow<P extends NumberPath>({
  path,
  label,
  min = 0,
  max = 100,
  disabled,
}: BaseProps & {
  path: P;
  label: I18nKey;
  min?: number;
  max?: number;
}): ReactElement {
  const value = useSetting(path) as number;
  return (
    <div className={`${styles.row} ${styles.sliderRow}`}>
      <span className={styles.rowLabel}>{t(label)}</span>
      <Slider
        label={t(label)}
        value={value}
        min={min}
        max={max}
        onValueChange={(next) => setSetting(path, next as SettingValue<P>)}
        {...(disabled === undefined ? {} : { disabled })}
      />
      <output className={styles.sliderValue}>{formatNumber(value)}</output>
    </div>
  );
}
