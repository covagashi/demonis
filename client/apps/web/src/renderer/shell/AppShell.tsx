import {
  ContextMenuProvider,
  RotateNotice,
  SessionProvider,
  type SessionSource,
  startUiScale,
  WindowManager,
} from "@dc/ui";
import { type ReactElement, type ReactNode, useEffect } from "react";

import styles from "./AppShell.module.css";
import { PhaseRouter } from "./PhaseRouter";
import { ShellProvider, type ShellServices } from "./ShellContext";

export interface AppShellProps {
  source: SessionSource;
  services: ShellServices;
  /** Hueco del mundo en `GameLayout`. */
  world: ReactNode;
  /** Chat y zona sobre el mundo (sprint 16). */
  hudLeft?: ReactNode;
  /** Banner inferior (sprint 16). */
  hudBottom?: ReactNode;
  /** Hueco derecho sobre el mundo (libre: el panel Héroes va en `hudWindows`, sprint 19). */
  hudRight?: ReactNode;
  /** Paneles de pelea sobre el lienzo (sprint 18). */
  hudWindows?: ReactNode;
  /** UI de pelea sobre el mundo (sprint 18). */
  hudFight?: ReactNode;
  /** Escala fija (tests y capturas); sin ella se calcula con la ventana. */
  fixedScale?: boolean;
  /** Contador de rendimiento de las pantallas previas al juego (`DC_PERF=1`). */
  perf?: ReactNode;
  /** Avisos sobre cualquier pantalla (actualización de la app, sin conexión; sprint 31). */
  notices?: ReactNode;
}

/**
 * Raíz de la app (sprint 15 T6): escala `--ui-scale`, lienzo lógico centrado (1280×800 en el PC; el
 * de la tableta y el móvil, sprint 55), gestor de ventanas, menú contextual y la pantalla de la fase
 * de la sesión activa.
 */
export function AppShell({
  source,
  services,
  world,
  hudLeft,
  hudBottom,
  hudRight,
  hudWindows,
  hudFight,
  fixedScale = false,
  perf,
  notices,
}: AppShellProps): ReactElement {
  useEffect(
    () => (fixedScale ? undefined : startUiScale(window)),
    [fixedScale],
  );
  return (
    <ShellProvider value={services}>
      <SessionProvider source={source}>
        <WindowManager>
          <ContextMenuProvider>
            <div className={styles.viewport}>
              <div className={styles.stage} data-stage="">
                <PhaseRouter
                  world={world}
                  hudLeft={hudLeft}
                  hudBottom={hudBottom}
                  hudRight={hudRight}
                  hudWindows={hudWindows}
                  hudFight={hudFight}
                  perf={perf}
                />
                {notices}
              </div>
            </div>
            {/* Sprint 55 (T1): en vertical, en móvil y tableta; la partida sigue debajo. */}
            <RotateNotice />
          </ContextMenuProvider>
        </WindowManager>
      </SessionProvider>
    </ShellProvider>
  );
}
