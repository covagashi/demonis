import {
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type Ref,
  useId,
  useState,
} from "react";

import { t } from "../../i18n";
import styles from "./TextField.module.css";

export interface TextFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "type"> {
  label: ReactNode;
  type?: "text" | "password" | "search";
  /** Texto de ayuda bajo el campo. */
  help?: ReactNode;
  /** Texto de error bajo el campo; pone `aria-invalid`. Tiene prioridad sobre `help`. */
  error?: ReactNode;
  /** Muestra «n / máximo» si hay `maxLength`. */
  showCounter?: boolean;
  /** Botón a la derecha dentro del campo (por ejemplo, el dado del nombre aleatorio). */
  action?: ReactNode;
  /**
   * `large`: el campo de las pantallas previas al juego (maqueta `.field`): 52 de alto, texto de
   * 18 en negrita, etiqueta sobre el borde y ojo para mostrar la contraseña. El fondo de la
   * etiqueta sale de `--field-notch-bg` (por defecto `--c-parch-200`).
   */
  appearance?: "default" | "large";
  ref?: Ref<HTMLInputElement>;
}

/** Campo de texto con etiqueta encima y ayuda o error debajo (sprint 15, T2). */
export function TextField({
  label,
  type = "text",
  help,
  error,
  showCounter = false,
  action,
  appearance = "default",
  id,
  maxLength,
  value,
  defaultValue,
  onChange,
  className,
  disabled,
  ref,
  ...rest
}: TextFieldProps): ReactElement {
  const autoId = useId();
  const inputId = id ?? `${autoId}-input`;
  const noteId = `${autoId}-note`;
  const [shown, setShown] = useState(false);
  const [length, setLength] = useState(
    () => String(value ?? defaultValue ?? "").length,
  );
  const count = value === undefined ? length : String(value).length;
  const invalid = error !== undefined && error !== null && error !== false;
  const note = invalid ? error : help;
  const isPassword = type === "password";
  return (
    <div
      className={[
        styles.field,
        appearance === "large" ? styles.large : undefined,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      data-invalid={invalid || undefined}
      data-disabled={disabled || undefined}
    >
      <label className={styles.label} htmlFor={inputId}>
        {label}
      </label>
      <div className={styles.box}>
        <input
          {...rest}
          ref={ref}
          id={inputId}
          className={styles.input}
          type={isPassword && shown ? "text" : type}
          maxLength={maxLength}
          value={value}
          defaultValue={defaultValue}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-describedby={note === undefined ? undefined : noteId}
          onChange={(event) => {
            setLength(event.currentTarget.value.length);
            onChange?.(event);
          }}
        />
        {isPassword && (
          <button
            type="button"
            className={styles.reveal}
            aria-pressed={shown}
            aria-label={t(
              shown ? "ui.textField.hidePassword" : "ui.textField.showPassword",
            )}
            disabled={disabled}
            onClick={() => setShown((s) => !s)}
          >
            {appearance === "large" ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
                <circle cx="12" cy="12" r="3" />
                {!shown && <path d="M4 4l16 16" />}
              </svg>
            ) : (
              t(shown ? "ui.textField.hide" : "ui.textField.show")
            )}
          </button>
        )}
        {action}
      </div>
      {(note !== undefined || (showCounter && maxLength !== undefined)) && (
        <div className={styles.foot}>
          {note !== undefined && (
            <span id={noteId} className={invalid ? styles.error : styles.help}>
              {note}
            </span>
          )}
          {showCounter && maxLength !== undefined && (
            <span className={styles.counter}>
              {t("ui.textField.counter", { count, max: maxLength })}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
