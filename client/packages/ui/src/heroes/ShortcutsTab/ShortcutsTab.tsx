import {
  cleanControls,
  DEFAULT_HEROES_CONTROLS,
  type HeroesControls,
  type PortraitModifier,
} from "@dc/game-core";
import { type ReactElement, useEffect, useRef, useState } from "react";

import { Button } from "../../components/Button";
import { Select } from "../../components/Select";
import { t } from "../../i18n";
import styles from "./ShortcutsTab.module.css";

export interface ShortcutsTabProps {
  /** `heroes.controls` guardado. */
  controls: HeroesControls;
  /** Atajos nuevos, ya validados con `cleanControls`; el host los guarda. */
  onChange: (next: HeroesControls) => void;
  /**
   * Empieza o termina una grabación. El host suspende con esto sus atajos de Héroes (`Alt+H`,
   * `Esc`, `Alt+1…8`) para que la pulsación sea solo para la grabación.
   */
  onRecordingChange?: (recording: boolean) => void;
}

/** Fila editable: una acción con nombre y su atajo. */
type RowId = "next" | "previous" | "last" | "leader" | `slot${number}`;

const ROW_IDS: readonly RowId[] = [
  "next",
  "previous",
  "last",
  "leader",
  ...Array.from({ length: 8 }, (_, i): RowId => `slot${i}`),
];

const PORTRAIT_MODIFIERS: readonly PortraitModifier[] = [
  "Ctrl",
  "Alt",
  "Shift",
  "disabled",
];

const CODE_NAMES: Readonly<Record<string, string>> = {
  ArrowLeft: "Left",
  ArrowRight: "Right",
  ArrowUp: "Up",
  ArrowDown: "Down",
  PageUp: "PageUp",
  PageDown: "PageDown",
  Home: "Home",
  End: "End",
};

/** Nombre de tecla del formato de `cleanControls` según `KeyboardEvent.code`; `null` si no sirve. */
function keyName(code: string): string | null {
  const named = CODE_NAMES[code];
  if (named !== undefined) return named;
  let m = /^Key([A-Z])$/.exec(code);
  if (m) return m[1] as string;
  m = /^Digit([0-9])$/.exec(code);
  if (m) return m[1] as string;
  if (/^F(?:[1-9]|1[0-2])$/.test(code)) return code;
  return null;
}

const MODIFIER_CODES = /^(?:Control|Alt|Shift|Meta|OS)(?:Left|Right)$/;

function bindingOf(controls: HeroesControls, id: RowId): string {
  if (id.startsWith("slot")) return controls.slots[Number(id.slice(4))] ?? "";
  return controls[id as "next" | "previous" | "last" | "leader"];
}

function withValue(
  controls: HeroesControls,
  id: RowId,
  value: string,
): HeroesControls {
  if (id.startsWith("slot")) {
    const index = Number(id.slice(4));
    return {
      ...controls,
      slots: controls.slots.map((s, i) => (i === index ? value : s)),
    };
  }
  return { ...controls, [id]: value };
}

function rowLabel(id: RowId): string {
  return id.startsWith("slot")
    ? t("heroes.shortcuts.action.slot", { n: Number(id.slice(4)) + 1 })
    : t(`heroes.shortcuts.action.${id}`);
}

/**
 * Pestaña «Atajos» del panel Héroes (sprint 19, T9; D §2.5): una fila por acción con su atajo
 * como botón que graba la siguiente pulsación (`Esc` cancela, `Retroceso` lo deja vacío). Cada
 * cambio se valida entero con `cleanControls`; si falla, el error sale bajo la fila y no se
 * guarda nada. Presentacional: no conoce el almacén.
 */
export function ShortcutsTab({
  controls,
  onChange,
  onRecordingChange,
}: ShortcutsTabProps): ReactElement {
  const [recording, setRecording] = useState<RowId | null>(null);
  const [error, setError] = useState<{ row: RowId; text: string } | null>(null);

  // Avisa al host al empezar y al terminar (también al desmontar a media grabación).
  const anyRecording = recording !== null;
  const notify = useRef(onRecordingChange);
  notify.current = onRecordingChange;
  useEffect(() => {
    if (!anyRecording) return;
    notify.current?.(true);
    return () => notify.current?.(false);
  }, [anyRecording]);

  // Mientras se graba, la pulsación no debe llegar a los atajos de Héroes ni al juego.
  useEffect(() => {
    if (recording === null) return;
    const row = recording;
    const onKey = (event: KeyboardEvent): void => {
      if (MODIFIER_CODES.test(event.code)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.code === "Escape") {
        setRecording(null);
        return;
      }
      const plain = !event.ctrlKey && !event.altKey && !event.shiftKey;
      let value: string;
      if (event.code === "Backspace" && plain) {
        value = "";
      } else {
        const key = keyName(event.code);
        if (key === null) return;
        value = [
          event.ctrlKey ? "Ctrl" : null,
          event.altKey ? "Alt" : null,
          event.shiftKey ? "Shift" : null,
          key,
        ]
          .filter((part) => part !== null)
          .join("+");
      }
      setRecording(null);
      const parsed = cleanControls(withValue(controls, row, value));
      if (!parsed.ok) {
        setError({ row, text: parsed.error });
        return;
      }
      setError(null);
      onChange(parsed.value);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [recording, controls, onChange]);

  const changeModifier = (modifier: PortraitModifier): void => {
    const parsed = cleanControls({ ...controls, portraitModifier: modifier });
    if (parsed.ok) {
      setError(null);
      onChange(parsed.value);
    }
  };

  return (
    <div className={styles.root} data-heroes="shortcuts">
      <ul className={styles.rows} aria-label={t("heroes.tab.shortcuts")}>
        <li className={`${styles.row} ${styles.head}`} aria-hidden="true">
          <span>{t("heroes.shortcuts.header.action")}</span>
          <span>{t("heroes.shortcuts.header.shortcut")}</span>
        </li>
        {ROW_IDS.map((id) => {
          const value = bindingOf(controls, id);
          const isRecording = recording === id;
          const rowError = error?.row === id ? error.text : null;
          return (
            <li key={id} className={styles.item}>
              <div className={styles.row}>
                <span className={styles.action}>{rowLabel(id)}</span>
                <button
                  type="button"
                  className={styles.binding}
                  data-recording={isRecording || undefined}
                  data-empty={value === "" || undefined}
                  aria-label={`${rowLabel(id)}: ${
                    isRecording
                      ? t("heroes.shortcuts.recording")
                      : value === ""
                        ? t("heroes.shortcuts.none")
                        : value
                  }`}
                  onClick={() => {
                    setError(null);
                    setRecording(isRecording ? null : id);
                  }}
                  onBlur={() => {
                    if (isRecording) setRecording(null);
                  }}
                >
                  {isRecording
                    ? t("heroes.shortcuts.recording")
                    : value === ""
                      ? t("heroes.shortcuts.none")
                      : value}
                </button>
              </div>
              {rowError !== null && (
                <p className={styles.error} role="alert">
                  {rowError}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <p className={styles.hint}>{t("heroes.shortcuts.hint")}</p>
      <Select
        label={t("heroes.shortcuts.portraitModifier")}
        value={controls.portraitModifier}
        options={PORTRAIT_MODIFIERS.map((m) => ({
          value: m,
          label: t(`heroes.shortcuts.modifier.${m}`),
        }))}
        onValueChange={changeModifier}
      />
      <p className={styles.note}>{t("heroes.shortcuts.note")}</p>
      <Button
        variant="secondary"
        size="s"
        onClick={() => {
          setError(null);
          setRecording(null);
          onChange(DEFAULT_HEROES_CONTROLS);
        }}
      >
        {t("heroes.shortcuts.reset")}
      </Button>
    </div>
  );
}
