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
import { useActiveSession, useActiveSessionDo, WorldMapWindow } from "@dc/ui";
import { type ReactElement, useEffect, useMemo } from "react";

import { setMapFlag } from "../hud/flagStore";
import { setPanelOpen, togglePanel, useOpenPanels } from "./panelStore";
import { setWorldMapPin, useWorldMapPin } from "./worldMapPin";

const selectState = (s: SessionState | null): SessionState | null => s;

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

/** `M` abre y cierra el mapa del mundo (sin modificadores y fuera de los campos de texto). */
function useWorldMapShortcut(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent): void => {
      if (
        event.defaultPrevented ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.shiftKey ||
        isEditable(event.target) ||
        event.key.toLowerCase() !== "m"
      ) {
        return;
      }
      togglePanel("worldMap");
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);
}

export function WorldMapHost({
  lang,
}: {
  lang: LangData;
}): ReactElement | null {
  const state = useActiveSession(selectState);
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
  // Solo cambia con el mapa: no se recalcula en cada paquete de la sesión.
  // biome-ignore lint/correctness/useExhaustiveDependencies: depende de `mapId`, no del estado entero
  const view = useMemo(
    () => (state === null || !open ? null : selectWorldMapView(state, lang)),
    [open, mapId, lang],
  );
  if (!open || view === null || sessionId === undefined) return null;
  return (
    <WorldMapWindow
      key={`${sessionId}:${pin?.nonce ?? 0}`}
      view={view}
      initialPin={pin === null ? null : { x: pin.x, y: pin.y }}
      onMark={(x, y) => setMapFlag(sessionId, { x, y })}
      onAutopilotTo={(x, y) => send({ type: "autopilotTo", x, y })}
      onClose={() => setPanelOpen("worldMap", false)}
    />
  );
}
