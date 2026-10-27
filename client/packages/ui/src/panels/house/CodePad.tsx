/**
 * Teclado de código de casas y cofres (sprint 24, T10): visor de `digits` casillas con puntos,
 * rejilla 3x4 (1-9, «Borrar», 0, «Aceptar») y teclado físico (dígitos y Retroceso aquí; `Enter` es
 * el atajo `acceptDialog` y `codeClear` borra todo el código; Esc lo recoge el `Dialog`). Con `KKE` (`wrongCount` sube) el visor vibra 300 ms y avisa «Código
 * incorrecto». El servidor manda `KV` justo después de `KKE`, así que `closed` deja el teclado a
 * la vista un momento sin aceptar más cifras.
 */

import type { CodePadState } from "@dc/game-core";
import { type ReactElement, useEffect, useRef, useState } from "react";

import { Dialog } from "../../components/Dialog";
import { t } from "../../i18n";
import { useShortcut } from "../../shortcuts/useShortcut";
import styles from "./House.module.css";

export const CODE_SHAKE_MS = 300;

export interface CodePadProps {
  pad: CodePadState;
  /** `codeWrongCount` de la sesión: cada subida es un `KKE`. */
  wrongCount: number;
  /** Enviar el código (`submitCode`). */
  onSubmit: (code: string) => void;
  /** Cerrar el teclado (`closeCode`). */
  onClose: () => void;
  /** El servidor ya cerró el teclado: solo se muestra el aviso. */
  closed?: boolean;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

export function CodePad({
  pad,
  wrongCount,
  onSubmit,
  onClose,
  closed = false,
}: CodePadProps): ReactElement {
  const [code, setCode] = useState("");
  const [shaking, setShaking] = useState(pad.wrong);
  const [showWrong, setShowWrong] = useState(pad.wrong);
  const seen = useRef(wrongCount);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Si monta ya en error (el `KV` llegó con el `KKE`), vibra y avisa desde el primer cuadro.
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo al montar
  useEffect(() => {
    if (!pad.wrong) return;
    timer.current = setTimeout(() => setShaking(false), CODE_SHAKE_MS);
  }, []);
  useEffect(() => {
    if (wrongCount === seen.current) return;
    seen.current = wrongCount;
    setCode("");
    setShowWrong(true);
    setShaking(true);
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => setShaking(false), CODE_SHAKE_MS);
  }, [wrongCount]);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  const push = (digit: string): void => {
    if (closed) return;
    setShowWrong(false);
    setCode((c) => (c.length < pad.digits ? c + digit : c));
  };
  const erase = (all = false): void => {
    if (closed) return;
    setShowWrong(false);
    setCode((c) => (all ? "" : c.slice(0, -1)));
  };
  const accept = (): void => {
    if (closed || code.length === 0) return;
    onSubmit(code);
  };

  // Teclado físico. Se atiende en captura para que los dígitos no pulsen además el botón enfocado.
  const latest = useRef({ push, erase, accept });
  latest.current = { push, erase, accept };
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        latest.current.push(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        latest.current.erase();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);

  // Atajos del teclado de código (sprint 30, T6b). `acceptDialog` se registra aquí, después del
  // `Dialog` que lo contiene, para que `Enter` acepte aunque el foco esté en una tecla de la
  // rejilla; `codeClear` (`Espacio`, `Supr`) vacía el visor.
  useShortcut("acceptDialog", () => accept(), { context: "dialog" });
  useShortcut("codeClear", () => erase(true), { context: "codePad" });

  const cells = Array.from({ length: pad.digits }, (_, i) => i);
  return (
    <Dialog
      open
      onCancel={onClose}
      onConfirm={accept}
      title={t("codePad.title")}
      description={pad.mode === "enter" ? t("codePad.enter") : t("codePad.set")}
      confirmLabel={t("codePad.accept")}
      cancelLabel={t("house.close")}
      hideConfirm
      width={280}
      minHeight={360}
      popupProps={{ "data-testid": "code-pad" }}
    >
      <div
        className={styles.display}
        role="img"
        aria-label={t("codePad.display", {
          count: code.length,
          max: pad.digits,
        })}
        data-testid="code-display"
        data-shortcut-context="codePad"
        data-shaking={shaking ? "" : undefined}
        data-wrong={showWrong ? "" : undefined}
      >
        {cells.map((i) => (
          <span
            key={i}
            className={styles.cell}
            data-filled={i < code.length ? "" : undefined}
          >
            {i < code.length ? <i className={styles.dot} /> : null}
          </span>
        ))}
      </div>
      <p className={styles.wrong} role="alert" aria-live="assertive">
        {showWrong ? t("codePad.wrong") : " "}
      </p>
      <div className={styles.keys}>
        {KEYS.map((k) => (
          <button
            key={k}
            type="button"
            className={styles.key}
            disabled={closed}
            onClick={() => push(k)}
          >
            {k}
          </button>
        ))}
        <button
          type="button"
          className={styles.key}
          data-kind="delete"
          disabled={closed}
          onClick={() => erase()}
        >
          {t("codePad.delete")}
        </button>
        <button
          type="button"
          className={styles.key}
          disabled={closed}
          onClick={() => push("0")}
        >
          0
        </button>
        <button
          type="button"
          className={styles.key}
          data-kind="accept"
          disabled={closed || code.length === 0}
          onClick={accept}
        >
          {t("codePad.accept")}
        </button>
      </div>
    </Dialog>
  );
}
