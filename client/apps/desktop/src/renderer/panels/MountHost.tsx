/**
 * Ventana de montura de la sesión activa (sprint 24, T9). Se abre y se cierra con la tecla D (sin
 * modificadores y fuera de los campos de texto); el menú del banner no tiene botón de montura.
 * `@dc/ui` es presentacional: aquí se leen el selector y las intenciones.
 */

import {
  type IntentResult,
  type LangData,
  type SessionState,
  selectMountView,
} from "@dc/game-core";
import { MountPanel, t, useActiveSession, useActiveSessionDo } from "@dc/ui";
import { type ReactElement, useEffect, useMemo, useState } from "react";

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

  useEffect(() => {
    if (!inWorld) return;
    const onKey = (event: KeyboardEvent): void => {
      if (
        event.defaultPrevented ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.shiftKey ||
        isEditable(event.target) ||
        event.key.toLowerCase() !== "d"
      ) {
        return;
      }
      event.preventDefault();
      setError(null);
      setOpen((value) => !value);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inWorld]);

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
      onClose={() => setOpen(false)}
    />
  );
}
