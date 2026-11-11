/**
 * Botón de opciones de pelea (sprint 18, T6): cuadrado de 34, con una casilla «Modo criaturas»
 * (`combat.creaturesMode`: activa 1, apaga 0; el umbral fino está en Opciones), «Modo táctico» (sprint 34, T3:
 * `tacticStore`) y otra con el modo del resultado.
 * Va en el hueco `options` de `FightHud` (T5), junto a la bandera «Abandonar». Solo se ve en pelea.
 * Sprint 50 (H43): a su izquierda, «Enseñar una celda» (`FightOptionButtons._btnFlag`, atajo
 * `showCell`), salvo al espectador.
 */

import { type SessionState, selectIsFightInitiator } from "@dc/game-core";
import {
  Checkbox,
  Dialog,
  registerShortcutHandler,
  setSetting,
  t,
  useActiveSession,
  useActiveSessionDo,
  useSettings,
} from "@dc/ui";
import { type ReactElement, useEffect, useRef, useState } from "react";

import styles from "./FightOptionsButton.module.css";
import { fightCommands, useFightUi } from "./fightUi";
import {
  resetTacticMode,
  toggleTacticMode,
  useTacticMode,
} from "./tacticStore";

const selectInFight = (s: SessionState | null): boolean => s?.fight != null;
const selectSpectator = (s: SessionState | null): boolean =>
  s?.fight?.spectator ?? false;
/** Quien lanzó la pelea y no mira (sprint 53, H74): el único al que el servidor atiende `fS`. */
const selectCanBlockSpectators = (s: SessionState | null): boolean =>
  s !== null && selectIsFightInitiator(s);
/** `Go` de espectadores: `true` = se admiten. */
const selectSpectatorsAllowed = (s: SessionState | null): boolean =>
  s?.fight?.options.spectators ?? true;
const selectSessionId = (s: SessionState | null): string => s?.sessionId ?? "";

export function FightOptionsButton(): ReactElement | null {
  const inFight = useActiveSession(selectInFight);
  const spectator = useActiveSession(selectSpectator);
  const flagMode = useFightUi().mode.kind === "flag";
  const sessionId = useActiveSession(selectSessionId);
  const canBlockSpectators = useActiveSession(selectCanBlockSpectators);
  const spectatorsAllowed = useActiveSession(selectSpectatorsAllowed);
  const send = useActiveSessionDo();
  const [confirmBlock, setConfirmBlock] = useState(false);
  const { creaturesMode, lightEndFight } = useSettings().combat;
  const tactic = useTacticMode(sessionId);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  // Al acabar la pelea (o con una sesión que no está en pelea) el mapa vuelve al normal.
  useEffect(() => {
    if (!inFight) resetTacticMode(sessionId);
  }, [inFight, sessionId]);

  // Atajo `toggleTactic` (sin tecla por defecto): solo actúa en pelea.
  useEffect(
    () =>
      registerShortcutHandler(
        "toggleTactic",
        () => {
          if (!inFight) return false;
          toggleTacticMode(sessionId);
        },
        { context: "world" },
      ),
    [inFight, sessionId],
  );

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
      {!spectator && (
        <button
          type="button"
          className={styles.button}
          data-fight="show-cell"
          aria-pressed={flagMode}
          aria-label={t("fight.showCell")}
          title={t("fight.showCell.help")}
          onClick={() => fightCommands.showCell()}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M3 14.5 10 11l7 3.5-7 3.5z" fill="none" />
            <path d="M10 2v7M7 6.5 10 9.5 13 6.5" fill="none" />
          </svg>
        </button>
      )}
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
            label={t("fight.options.tactic")}
            checked={tactic}
            onCheckedChange={(checked) => {
              if (checked !== tactic) toggleTacticMode(sessionId);
            }}
          />
          {canBlockSpectators && (
            <Checkbox
              label={t("fight.options.blockSpectators")}
              checked={!spectatorsAllowed}
              onCheckedChange={(checked) => {
                // Bloquear expulsa a quien ya mira: se confirma (`FIGHT_OPTION_SPECTATOR`).
                if (checked) setConfirmBlock(true);
                else void send({ type: "fightOption", option: "spectators" });
              }}
            />
          )}
          <Checkbox
            label="Resultado compacto"
            checked={lightEndFight}
            onCheckedChange={(checked) =>
              setSetting("combat.lightEndFight", checked)
            }
          />
        </div>
      )}
      <Dialog
        open={confirmBlock}
        title={t("fight.options.blockSpectators.title")}
        description={t("fight.options.blockSpectators.question")}
        confirmLabel={t("fight.options.blockSpectators.confirm")}
        onCancel={() => setConfirmBlock(false)}
        onConfirm={() => {
          setConfirmBlock(false);
          void send({ type: "fightOption", option: "spectators" });
        }}
        popupProps={{ "data-testid": "block-spectators-dialog" }}
      />
    </div>
  );
}
