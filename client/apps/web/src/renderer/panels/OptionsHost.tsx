/**
 * Ventana «Opciones» (sprint 30, T7). Se abre y cierra con el botón «Opciones» del menú del banner
 * y con el atajo `openOptions` (`useShortcut`); `Esc` la cierra por el `WindowManager`. El
 * `AudioManager` es el que arranca `startAudio` (T6a); sin él (sin índice de audio), la ventana
 * enseña «No hay salida de audio» y «Probar sonido» queda deshabilitado.
 */

import {
  type OptionsAudio,
  OptionsWindow,
  useActiveSession,
  useActiveSessionDo,
  useShortcut,
} from "@dc/ui";
import type { ReactElement } from "react";

import { useAudioManager } from "../audio/startAudio";
import { useHeroesPanel } from "../heroes/HeroesHost";
import {
  fullscreenAvailable,
  toggleFullscreen,
  useFullscreen,
} from "../shell/fullscreen";
import { setWindowOpen, toggleWindow, useWindowOpen } from "./windowStore";

export function OptionsHost({
  audio: audioProp,
}: {
  /** Sustituye al `AudioManager` en marcha (tests); ausente = el de `startAudio`. */
  audio?: OptionsAudio | null;
}): ReactElement | null {
  const running = useAudioManager();
  const audio = audioProp === undefined ? running : audioProp;
  const open = useWindowOpen("options");
  const heroes = useHeroesPanel();
  const fullscreen = useFullscreen();
  const send = useActiveSessionDo();
  // Menú de juego (sprint 47, H15): solo con un personaje en el mundo.
  const world = useActiveSession((st) => st?.phase === "world");
  const inFight = useActiveSession((st) => st?.fight != null);
  useShortcut("openOptions", () => toggleWindow("options"));
  if (!open) return null;
  return (
    <OptionsWindow
      audio={audio}
      {...(fullscreenAvailable()
        ? {
            fullscreen: {
              active: fullscreen,
              toggle: () => toggleFullscreen(),
            },
          }
        : {})}
      {...(heroes === null
        ? {}
        : {
            heroesControls: heroes.controls,
            onEditHeroes: () => {
              setWindowOpen("options", false);
              heroes.setOpen(true);
            },
          })}
      {...(world
        ? {
            gameMenu: {
              canSwitch: !inFight,
              switchCharacter: () => {
                setWindowOpen("options", false);
                send({ type: "switchCharacter" });
              },
              disconnect: () => {
                setWindowOpen("options", false);
                send({ type: "disconnect" });
              },
            },
          }
        : {})}
      onClose={() => setWindowOpen("options", false)}
    />
  );
}
