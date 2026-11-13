/**
 * Ventana de montura de la sesión activa (sprint 24, T9). Se abre y se cierra con el atajo `openMount`
 * (`D`) o con el botón «Montura» del banner (sprint 51, H32: `_btnMount`, `Banner.as:3060-3083`), y
 * `mounting` (`Mayús+D`) monta o desmonta.
 * `@dc/ui` es presentacional: aquí se leen el selector y las intenciones.
 */

import {
  type IntentResult,
  type LangData,
  type SessionState,
  selectMountView,
} from "@dc/game-core";
import { MountPanel, t, useActiveSessionDo, useShortcut } from "@dc/ui";
import {
  type ReactElement,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { withDeferredSession } from "../hud/deferredSession";

// Ventana abierta o cerrada, compartida con el botón del banner.
let mountOpen = false;
const listeners = new Set<() => void>();
function setMountOpen(next: boolean | ((v: boolean) => boolean)): void {
  const value = typeof next === "function" ? next(mountOpen) : next;
  if (value === mountOpen) return;
  mountOpen = value;
  for (const l of listeners) l();
}
const subscribe = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const snapshot = (): boolean => mountOpen;

/** Abre o cierra la ventana de montura (botón del banner). */
export function toggleMountWindow(): void {
  setMountOpen((v) => !v);
}

/** La ventana de montura está abierta (botón pulsado). */
export function useMountWindowOpen(): boolean {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

function refusedText(result: IntentResult): string | null {
  if (result.ok) return null;
  switch (result.reason) {
    case "noMount":
      return t("mount.error.noMount");
    case "fight":
      return t("mount.error.fight");
    case "notMountable":
      return t("mount.error.notMountable");
    case "invalid":
      return t("mount.error.invalid");
    default:
      return t("mount.error.generic");
  }
}

function MountHostBody({
  lang,
  state,
}: {
  lang: LangData;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const open = useMountWindowOpen();
  const setOpen = setMountOpen;
  const [error, setError] = useState<string | null>(null);
  const inWorld = state?.phase === "world";

  // Atajos `openMount` (`D`, abre y cierra la ventana) y `mounting` (`Mayús+D`, montar o desmontar).
  useShortcut(
    "openMount",
    () => {
      if (!inWorld) return false;
      setError(null);
      setOpen((value) => !value);
    },
    { context: "world" },
  );
  useShortcut(
    "mounting",
    () => {
      if (!inWorld) return false;
      setError(refusedText(send({ type: "toggleRide" })));
    },
    { context: "world" },
  );

  const view = useMemo(
    () => (state === null || !inWorld ? null : selectMountView(state, lang)),
    [state, lang, inWorld],
  );
  if (state === null || view === null || !open) return null;
  const run = (intent: Parameters<typeof send>[0]): void =>
    setError(refusedText(send(intent)));
  return (
    <MountPanel
      key={state.sessionId}
      view={view}
      inFight={state.fight !== null}
      error={error}
      onToggleRide={() => run({ type: "toggleRide" })}
      onShare={(percent) => run({ type: "setMountXpShare", percent })}
      onRename={(name) => run({ type: "renameMount", name })}
      onCastrate={() => run({ type: "castrateMount" })}
      onFree={() => run({ type: "freeMount" })}
      onInventory={() => {
        setOpen(false);
        run({ type: "openMountInventory" });
      }}
      onClose={() => setOpen(false)}
    />
  );
}

export const MountHost = withDeferredSession(MountHostBody);
