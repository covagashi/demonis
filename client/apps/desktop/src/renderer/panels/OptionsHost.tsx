/**
 * Ventana «Opciones» (sprint 30, T7). Se abre y cierra con el botón «Opciones» del menú del banner
 * y con el atajo `openOptions` (`useShortcut`); `Esc` la cierra por el `WindowManager`. El
 * `AudioManager` aún no lo crea la app (T6): sin él, la ventana enseña «No hay salida de audio».
 */

import { type OptionsAudio, OptionsWindow, useShortcut } from "@dc/ui";
import type { ReactElement } from "react";

import { setWindowOpen, toggleWindow, useWindowOpen } from "./windowStore";

export function OptionsHost({
  audio = null,
}: {
  audio?: OptionsAudio | null;
}): ReactElement | null {
  const open = useWindowOpen("options");
  useShortcut("openOptions", () => toggleWindow("options"));
  if (!open) return null;
  return (
    <OptionsWindow
      audio={audio}
      onClose={() => setWindowOpen("options", false)}
    />
  );
}
