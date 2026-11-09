/**
 * Ventana de montura de la sesión activa (sprint 24, T9). Se abre y se cierra con el atajo `openMount`
 * (`D`) y `mounting` (`Mayús+D`) monta o desmonta; el menú del banner no tiene botón de montura.
 * `@dc/ui` es presentacional: aquí se leen el selector y las intenciones.
 */

import {
  type IntentResult,
  type LangData,
  type SessionState,
  selectMountView,
} from "@dc/game-core";
import {
  MountPanel,
  t,
  useActiveSession,
  useActiveSessionDo,
  useShortcut,
} from "@dc/ui";
import { type ReactElement, useMemo, useState } from "react";

const selectState = (s: SessionState | null): SessionState | null => s;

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

export function MountHost({ lang }: { lang: LangData }): ReactElement | null {
  const state = useActiveSession(selectState);
  const send = useActiveSessionDo();
  const [open, setOpen] = useState(false);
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
