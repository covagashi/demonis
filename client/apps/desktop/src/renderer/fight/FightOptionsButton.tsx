/**
 * Botón de opciones de pelea (sprint 18, T6): cuadrado de 34, con una casilla «Modo criaturas»
 * (`combat.creaturesMode`: activa 1, apaga 0; el umbral fino está en Opciones) y otra con el modo del resultado.
 * Va en el hueco `options` de `FightHud` (T5), junto a la bandera «Abandonar». Solo se ve en pelea.
 */

import type { SessionState } from "@dc/game-core";
import { Checkbox, setSetting, useActiveSession, useSettings } from "@dc/ui";
import { type ReactElement, useEffect, useRef, useState } from "react";

import styles from "./FightOptionsButton.module.css";

const selectInFight = (s: SessionState | null): boolean => s?.fight != null;

export function FightOptionsButton(): ReactElement | null {
  const inFight = useActiveSession(selectInFight);
  const { creaturesMode, lightEndFight } = useSettings().combat;
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent): void => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!inFight) return null;
  return (
    <div ref={root} className={styles.root} data-fight="options">
      <button
        type="button"
        className={styles.button}
        aria-label="Opciones del combate"
        aria-expanded={open}
        title="Opciones del combate"
        onClick={() => setOpen((v) => !v)}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="10" cy="10" r="3" />
          <path d="M10 1.5v3M10 15.5v3M1.5 10h3M15.5 10h3M4 4l2.1 2.1M13.9 13.9 16 16M16 4l-2.1 2.1M6.1 13.9 4 16" />
        </svg>
      </button>
      {open && (
        <div
          className={styles.menu}
          {...{ role: "group", "aria-label": "Opciones del combate" }}
        >
          <Checkbox
            label="Modo criaturas"
            checked={creaturesMode > 0}
            onCheckedChange={(checked) =>
              setSetting("combat.creaturesMode", checked ? 1 : 0)
            }
          />
          <Checkbox
            label="Resultado compacto"
            checked={lightEndFight}
            onCheckedChange={(checked) =>
              setSetting("combat.lightEndFight", checked)
            }
          />
        </div>
      )}
    </div>
  );
}
