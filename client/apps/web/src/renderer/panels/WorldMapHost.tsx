/**
 * Mapa del mundo de la sesión activa (sprint 24, T12). Se abre y cierra con `M` y con el botón
 * «Mapa del mundo» del menú del banner (`panelStore`). El doble clic en una casilla la deja como
 * bandera del minimapa (`flagStore`), igual que los enlaces de posición del chat, y ofrece ir con
 * el Autopilot; el bloque «Ir a» llama a `autopilotTo` (sprint 29 T3).
 */

import {
  type LangData,
  type SessionState,
  selectWorldMapView,
} from "@dc/game-core";
import { useActiveSessionDo, useShortcut, WorldMapWindow } from "@dc/ui";
import { type ReactElement, useCallback, useEffect, useMemo } from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { setMapFlag } from "../hud/flagStore";
import { setPanelOpen, togglePanel, useOpenPanels } from "./panelStore";
import { setWorldMapPin, useWorldMapPin } from "./worldMapPin";

/** Atajo `openWorldMap` (`M`): abre y cierra el mapa del mundo con el mundo en pantalla. */
function useWorldMapShortcut(active: boolean): void {
  useShortcut(
    "openWorldMap",
    () => {
      if (!active) return false;
      togglePanel("worldMap");
    },
    { context: "world" },
  );
}

function WorldMapHostBody({
  lang,
  assetsBaseUrl,
  state,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const open = useOpenPanels().includes("worldMap");
  const inWorld = state !== null && state.phase === "world";
  useWorldMapShortcut(inWorld);
  const mapId = state?.map?.id;
  const sessionId = state?.sessionId;
  const pin = useWorldMapPin(sessionId ?? null);
  // Cerrar el mapa (también con `M`) suelta la casilla pedida por el diario de misiones.
  const hasPin = pin !== null;
  useEffect(() => {
    if (!open && hasPin && sessionId !== undefined)
      setWorldMapPin(sessionId, null);
  }, [open, hasPin, sessionId]);
  // Solo cambia con el mapa y el diario: no se recalcula en cada paquete de la sesión.
  const quests = state?.quests;
  const highlights = state?.highlights;
  // biome-ignore lint/correctness/useExhaustiveDependencies: depende de `mapId` y del diario, no del estado entero
  const view = useMemo(
    () => (state === null || !open ? null : selectWorldMapView(state, lang)),
    [open, mapId, quests, highlights, lang],
  );
  const hintIconUrl = useCallback(
    (gfx: number) => `${assetsBaseUrl}icons/hints/${gfx}.svg`,
    [assetsBaseUrl],
  );
  if (!open || view === null || sessionId === undefined) return null;
  return (
    <WorldMapWindow
      key={`${sessionId}:${pin?.nonce ?? 0}`}
      view={view}
      initialPin={pin === null ? null : { x: pin.x, y: pin.y }}
      hintIconUrl={hintIconUrl}
      tilesBaseUrl={`${assetsBaseUrl}worldmap/0/`}
      {...(state?.account?.isGm === true
        ? {
            onGmMove: (x: number, y: number) =>
              void send({ type: "gmMove", x, y }),
          }
        : {})}
      onMark={(x, y) => setMapFlag(sessionId, { x, y })}
      onAutopilotTo={(x, y) => send({ type: "autopilotTo", x, y })}
      onClose={() => setPanelOpen("worldMap", false)}
    />
  );
}

export const WorldMapHost = withDeferredSession(WorldMapHostBody);
