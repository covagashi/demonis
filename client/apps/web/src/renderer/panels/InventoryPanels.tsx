/**
 * Panel Inventario con la sesión activa (sprint 21, T6). `@dc/ui` es presentacional; aquí se
 * pasan el estado de la sesión activa, el lang, las intenciones (`session.do`), los iconos de
 * objeto y el muñeco del personaje (vista previa del actor con su equipo). Se abre desde el menú
 * del banner o con el atajo `openInventory` (`I`). El estado del inventario lo fija el servidor.
 */

import {
  type LangData,
  type SessionState,
  selectActorLook,
} from "@dc/game-core";
import {
  InventoryPanel,
  quickSetIconUrl,
  useActiveSessionDo,
  useShortcut,
} from "@dc/ui";
import { type ReactElement, useCallback, useMemo } from "react";
import { withDeferredSession } from "../hud/deferredSession";
import { ActorPreviewCanvas } from "../screens/ActorPreviewCanvas";
import { useShell } from "../shell/ShellContext";
import { useItemIconResolver } from "./itemIcons";
import { viewCertificateMount } from "./MountCertificateHost";
import { setPanelOpen, togglePanel, useOpenPanels } from "./panelStore";

/** Atajo `openInventory` (`I`): abre y cierra el inventario con el mundo en pantalla. */
function useInventoryShortcut(active: boolean): void {
  useShortcut(
    "openInventory",
    () => {
      if (!active) return false;
      togglePanel("inventory");
    },
    { context: "world" },
  );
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
function InventoryPanelsBody({
  lang,
  assetsBaseUrl,
  now,
  state,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  /** Reloj de la sesión (pendiente de los conjuntos rápidos). */
  now?: () => number;
  state: SessionState | null;
}): ReactElement | null {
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
      onViewMount={(id) => {
        viewCertificateMount(id);
        send({ type: "describeMount", id, time: 0 });
      }}
      iconFor={iconFor}
      quickSetIconFor={quickSetIconFor}
      {...(now === undefined ? {} : { now })}
      doll={<Doll state={state} />}
      onClose={() => setPanelOpen("inventory", false)}
    />
  );
}

export const InventoryPanels = withDeferredSession(InventoryPanelsBody);
