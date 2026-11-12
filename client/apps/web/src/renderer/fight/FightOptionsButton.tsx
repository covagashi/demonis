/**
 * Botones cuadrados de la pelea (sprint 54, T7; maqueta v16b `.fx .sq`), al final de la fila de
 * «Abandonar» (hueco `options` de `FightHud`): modo táctico (sprint 34, `tacticStore`), rejilla
 * (`display.showGrid`), información de los luchadores (la ficha del sprint 50, H42, del jugado; solo
 * en el turno), «Enseñar una celda» (sprint 50, H43: `FightOptionButtons._btnFlag`, atajo `showCell`,
 * salvo al espectador) y el último, «Opciones del combate», con lo menos usado en un desplegable:
 * modo criaturas (`combat.creaturesMode`: activa 1, apaga 0; el umbral fino está en Opciones),
 * jugadores en transparencia (`display.transparentPlayers`), bloquear espectadores (solo quien lanzó
 * la pelea, sprint 53 H74) y el resultado compacto. Solo se ve en pelea.
 */

import {
  type SessionState,
  selectIsFightInitiator,
  selectPlayedId,
} from "@dc/game-core";
import {
  Checkbox,
  Dialog,
  FightSquareButton,
  registerShortcutHandler,
  setSetting,
  t,
  useActiveSession,
  useActiveSessionDo,
  useSettings,
} from "@dc/ui";
import { type ReactElement, useEffect, useRef, useState } from "react";

import styles from "./FightOptionsButton.module.css";
import {
  closeFighterInfo,
  openFighterInfo,
  useFighterInfo,
} from "./fighterInfoStore";
import { fightCommands, useFightUi } from "./fightUi";
import {
  resetTacticMode,
  toggleTacticMode,
  useTacticMode,
} from "./tacticStore";

const selectInFight = (s: SessionState | null): boolean => s?.fight != null;
const selectSpectator = (s: SessionState | null): boolean =>
  s?.fight?.spectator ?? false;
const selectActive = (s: SessionState | null): boolean =>
  s?.fight?.phase === "active";
/** Quien lanzó la pelea y no mira (sprint 53, H74): el único al que el servidor atiende `fS`. */
const selectCanBlockSpectators = (s: SessionState | null): boolean =>
  s !== null && selectIsFightInitiator(s);
/** `Go` de espectadores: `true` = se admiten. */
const selectSpectatorsAllowed = (s: SessionState | null): boolean =>
  s?.fight?.options.spectators ?? true;
const selectSessionId = (s: SessionState | null): string => s?.sessionId ?? "";
/** Ficha que abre «Información de los luchadores»: la del jugado o, al espectador, la del turno. */
const selectInfoTarget = (s: SessionState | null): number | null =>
  s === null
    ? null
    : (selectPlayedId(s) ??
      s.fight?.turn?.actorId ??
      s.fight?.turnOrder[0] ??
      null);

export function FightOptionsButton(): ReactElement | null {
  const inFight = useActiveSession(selectInFight);
  const spectator = useActiveSession(selectSpectator);
  const active = useActiveSession(selectActive);
  const flagMode = useFightUi().mode.kind === "flag";
  const sessionId = useActiveSession(selectSessionId);
  const canBlockSpectators = useActiveSession(selectCanBlockSpectators);
  const spectatorsAllowed = useActiveSession(selectSpectatorsAllowed);
  const infoTarget = useActiveSession(selectInfoTarget);
  const infoOpen = useFighterInfo(sessionId) !== null;
  const send = useActiveSessionDo();
  const [confirmBlock, setConfirmBlock] = useState(false);
  const settings = useSettings();
  const { creaturesMode, lightEndFight } = settings.combat;
  const { showGrid, transparentPlayers } = settings.display;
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
      <FightSquareButton
        icon="tactic"
        label={t("fight.options.tactic")}
        pressed={tactic}
        onClick={() => toggleTacticMode(sessionId)}
        data={{ "data-fight": "tactic" }}
      />
      <FightSquareButton
        icon="grid"
        label={t("fight.options.grid")}
        pressed={showGrid}
        onClick={() => setSetting("display.showGrid", !showGrid)}
        data={{ "data-fight": "grid" }}
      />
      {active && infoTarget !== null && (
        <FightSquareButton
          icon="info"
          label={t("fight.options.info")}
          pressed={infoOpen}
          onClick={() =>
            infoOpen
              ? closeFighterInfo(sessionId)
              : openFighterInfo(sessionId, infoTarget)
          }
          data={{ "data-fight": "fighter-info-toggle" }}
        />
      )}
      {!spectator && (
        <FightSquareButton
          icon="flag"
          label={t("fight.showCell")}
          detail={t("fight.showCell.help")}
          pressed={flagMode}
          onClick={() => fightCommands.showCell()}
          data={{ "data-fight": "show-cell" }}
        />
      )}
      <FightSquareButton
        icon="more"
        label={t("fight.options.more")}
        expanded={open}
        onClick={() => setOpen((v) => !v)}
      />
      {open && (
        <div
          className={styles.menu}
          {...{ role: "group", "aria-label": t("fight.options.more") }}
        >
          <Checkbox
            label={t("fight.options.creatures")}
            checked={creaturesMode > 0}
            onCheckedChange={(checked) =>
              setSetting("combat.creaturesMode", checked ? 1 : 0)
            }
          />
          <Checkbox
            label={t("fight.options.transparency")}
            checked={transparentPlayers}
            onCheckedChange={(checked) =>
              setSetting("display.transparentPlayers", checked)
            }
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
            label={t("fight.options.compactResult")}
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
