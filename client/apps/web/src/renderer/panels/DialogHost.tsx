/**
 * Diálogo con PNJ de la sesión activa (sprint 22, T6). `@dc/ui` es presentacional; aquí se lee
 * `selectDialogView` (T2), `answer` y `leaveDialog` salen por `session.do`, el retrato es el
 * artwork grande de la plantilla (`artworks/big/<gfx>.webp`, el `gfx` del actor del mapa) y un
 * bocadillo flota sobre la cabeza del PNJ mientras dura la conversación.
 *
 * Las etiquetas de acción de cada respuesta («Fin», «Oficio», coste...) no llegan al cliente: el
 * `DQ` solo trae ids y el lang no guarda `npc_reponses_actions` (`docs/backlog.md`), así que las
 * respuestas se pintan sin etiqueta.
 */

import {
  type LangData,
  type SessionState,
  selectDialogView,
  selectMapGrid,
} from "@dc/game-core";
import { cellToScreen } from "@dc/game-core/rules";
import { dialogLocalAnswers, NpcDialog, useActiveSessionDo } from "@dc/ui";
import { clientFrame, fitStage } from "@dc/world";
import { type ReactElement, useMemo, useState } from "react";
import { withDeferredSession } from "../hud/deferredSession";

import styles from "./DialogHost.module.css";

/** Lienzo del mundo en px de interfaz (`GameLayout`: 1280×800 desde el sprint 54). */
const WORLD_W = 1280;
const WORLD_H = 800;
/** Altura del bocadillo sobre los pies del PNJ, en px de pantalla. */
const BUBBLE_RISE = 96;

function Portrait({
  baseUrl,
  gfx,
}: {
  baseUrl: string;
  gfx: number;
}): ReactElement | null {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <img
      src={`${baseUrl}artworks/big/${gfx}.webp`}
      alt=""
      onError={() => setFailed(true)}
    />
  );
}

/** Posición en px de interfaz del bocadillo sobre un actor, o `null` sin mapa o sin actor. */
function bubbleSpot(
  state: SessionState,
  actorId: number,
): { x: number; y: number } | null {
  const grid = selectMapGrid(state);
  const actor = state.actors.get(actorId);
  if (grid === null || actor === undefined) return null;
  const p = cellToScreen(
    actor.cell,
    grid.width,
    grid.cells[actor.cell]?.groundLevel ?? 7,
  );
  const fit = fitStage(WORLD_W, WORLD_H);
  const frame = clientFrame(grid.width, grid.height);
  return {
    x: fit.originX + (frame.offsetX + p.x * frame.zoom) * fit.scale,
    y: fit.originY + (frame.offsetY + p.y * frame.zoom) * fit.scale,
  };
}

function DialogHostBody({
  lang,
  assetsBaseUrl,
  typewriter = true,
  state,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  /** `false` enseña siempre el texto entero (capturas). */
  typewriter?: boolean;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const view = useMemo(
    () =>
      state === null
        ? null
        : selectDialogView(state, lang, dialogLocalAnswers()),
    [state, lang],
  );
  const dialog = state?.dialog ?? null;
  if (state === null || dialog === null) return null;
  const actor = state.actors.get(dialog.npcActorId);
  const gfx = actor?.wire.type === "npc" ? actor.wire.gfx.main.gfxId : null;
  const spot = bubbleSpot(state, dialog.npcActorId);
  return (
    <>
      {spot === null ? null : (
        <div
          className={styles.bubble}
          aria-hidden="true"
          style={{
            left: `calc(${spot.x} * var(--u))`,
            top: `calc(${spot.y - BUBBLE_RISE} * var(--u))`,
          }}
        >
          <svg viewBox="0 0 30 26" role="presentation">
            <path
              d="M4 2h22a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H13l-6 5v-5H4a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3z"
              fill="#E7E2CD"
              stroke="#47382D"
              strokeWidth="2"
            />
            <circle cx="9" cy="10.5" r="1.8" fill="#47382D" />
            <circle cx="15" cy="10.5" r="1.8" fill="#47382D" />
            <circle cx="21" cy="10.5" r="1.8" fill="#47382D" />
          </svg>
        </div>
      )}
      {view === null ? null : (
        <NpcDialog
          key={state.sessionId}
          view={view}
          pending={dialog.pending}
          typewriter={typewriter}
          portrait={
            gfx === null ? undefined : (
              <Portrait key={gfx} baseUrl={assetsBaseUrl} gfx={gfx} />
            )
          }
          onAnswer={(answerId) => void send({ type: "answer", answerId })}
          onClose={() => void send({ type: "leaveDialog" })}
        />
      )}
    </>
  );
}

export const DialogHost = withDeferredSession(DialogHostBody);
