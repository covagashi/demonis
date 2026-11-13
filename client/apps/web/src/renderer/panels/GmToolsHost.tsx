/**
 * Herramientas de MJ de la sesión activa (sprint 52, H30): el atajo `openConsole` (`CONSOLE`,
 * Ctrl + º) abre y cierra `GmToolsWindow`, solo con una cuenta de MJ
 * (`KeyManager.as:552-558`, `isAuthorized`). Los comandos van con `adminCommand` (`BA`).
 */

import {
  type GmConsoleLine,
  type LangData,
  type SessionState,
  selectGmItems,
  selectGmMonsters,
} from "@dc/game-core";
import {
  GmToolsWindow,
  useActiveSession,
  useActiveSessionDo,
  useShortcut,
} from "@dc/ui";
import { type ReactElement, useCallback, useSyncExternalStore } from "react";

// Estado abierto/cerrado de la consola: lo comparten la tecla (`openConsole`) y la entrada
// «Consola» del menú del móvil (sprint 55, T6).
let consoleOpen = false;
const consoleListeners = new Set<() => void>();
function setConsoleOpen(open: boolean): void {
  if (consoleOpen === open) return;
  consoleOpen = open;
  for (const listener of [...consoleListeners]) listener();
}
/** Abre o cierra la consola de MJ (sin comprobar la cuenta: `GmToolsHost` solo la enseña a un MJ). */
export function toggleGmConsole(): void {
  setConsoleOpen(!consoleOpen);
}
function subscribeConsole(listener: () => void): () => void {
  consoleListeners.add(listener);
  return () => consoleListeners.delete(listener);
}

const selectIsGm = (s: SessionState | null): boolean =>
  s?.phase === "world" && s.account?.isGm === true;
const NO_LINES: readonly GmConsoleLine[] = [];
const selectLines = (s: SessionState | null): readonly GmConsoleLine[] =>
  s?.world.gmConsole ?? NO_LINES;

export function GmToolsHost({
  lang,
  assetsBaseUrl,
}: {
  lang: LangData;
  assetsBaseUrl: string;
}): ReactElement | null {
  const isGm = useActiveSession(selectIsGm);
  const lines = useActiveSession(selectLines);
  const send = useActiveSessionDo();
  const open = useSyncExternalStore(subscribeConsole, () => consoleOpen);
  useShortcut(
    "openConsole",
    () => {
      if (!isGm) return false;
      toggleGmConsole();
    },
    { context: "all" },
  );
  const searchItems = useCallback(
    (query: string) => selectGmItems(lang, query),
    [lang],
  );
  const searchMonsters = useCallback(
    (query: string) => selectGmMonsters(lang, query),
    [lang],
  );
  if (!open || !isGm) return null;
  return (
    <GmToolsWindow
      lines={lines}
      searchItems={searchItems}
      searchMonsters={searchMonsters}
      onCommand={(command) => send({ type: "adminCommand", command })}
      artworkUrl={(gfx) => `${assetsBaseUrl}artworks/big/${gfx}.webp`}
      onClose={() => setConsoleOpen(false)}
    />
  );
}
