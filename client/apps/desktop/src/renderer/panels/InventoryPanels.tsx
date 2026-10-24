/**
 * Panel Inventario con la sesión activa (sprint 21, T6). `@dc/ui` es presentacional; aquí se
 * pasan el estado de la sesión activa, el lang, las intenciones (`session.do`), los iconos de
 * objeto y el muñeco del personaje (vista previa del actor con su equipo). Se abre desde el menú
 * del banner o con `I`. El estado del inventario lo fija el servidor.
 */

import {
  type LangData,
  type SessionState,
  selectActorLook,
} from "@dc/game-core";
import {
  InventoryPanel,
  quickSetIconUrl,
  useActiveSession,
  useActiveSessionDo,
} from "@dc/ui";
import { type ReactElement, useCallback, useEffect, useMemo } from "react";

import { ActorPreviewCanvas } from "../screens/ActorPreviewCanvas";
import { useShell } from "../shell/ShellContext";
import { useItemIconResolver } from "./itemIcons";
import { setPanelOpen, togglePanel, useOpenPanels } from "./panelStore";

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

/** `I` abre y cierra el inventario (sin modificadores y fuera de los campos de texto). */
function useInventoryShortcut(active: boolean): void {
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
        event.key.toLowerCase() !== "i"
      ) {
        return;
      }
      togglePanel("inventory");
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);
}

function Doll({ state }: { state: SessionState }): ReactElement | null {
  const { actorLang } = useShell();
  const actor =
    state.character === null ? undefined : state.actors.get(state.character.id);
  const look = useMemo(
    () => (actor === undefined ? null : selectActorLook(actor, actorLang)),
    [actor, actorLang],
  );
  if (look === null) return null;
  return <ActorPreviewCanvas look={look} dir={1} />;
}

/** Hueco `hudWindows`: Inventario de la sesión activa. */
export function InventoryPanels({
  lang,
  assetsBaseUrl,
  now,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  /** Reloj de la sesión (pendiente de los conjuntos rápidos). */
  now?: () => number;
}): ReactElement | null {
  const state = useActiveSession(selectState);
  const send = useActiveSessionDo();
  const open = useOpenPanels();
  const iconFor = useItemIconResolver(lang, assetsBaseUrl);
  const quickSetIconFor = useCallback(
    (icon: number) => quickSetIconUrl(assetsBaseUrl, icon),
    [assetsBaseUrl],
  );
  useInventoryShortcut(state?.phase === "world");
  if (state === null || !open.includes("inventory")) return null;
  return (
    <InventoryPanel
      state={state}
      lang={lang}
      onIntent={send}
      iconFor={iconFor}
      quickSetIconFor={quickSetIconFor}
      {...(now === undefined ? {} : { now })}
      doll={<Doll state={state} />}
      onClose={() => setPanelOpen("inventory", false)}
    />
  );
}
