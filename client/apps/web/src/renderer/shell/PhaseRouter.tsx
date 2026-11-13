import type { SessionState } from "@dc/game-core";
import { useActiveSession } from "@dc/ui";
import type { ReactElement, ReactNode } from "react";

import { CharacterSelectScreen } from "../screens/CharacterSelectScreen";
import { LoadingScreen } from "../screens/LoadingScreen";
import { LoginScreen } from "../screens/LoginScreen";
import { NicknameScreen } from "../screens/NicknameScreen";
import { QueueScreen } from "../screens/QueueScreen";
import { ServerSelectScreen } from "../screens/ServerSelectScreen";
import { useFullscreenOnEnter } from "./fullscreen";
import { GameLayout } from "./GameLayout";

export type ScreenId =
  | "login"
  | "queue"
  | "nickname"
  | "servers"
  | "characters"
  | "loading"
  | "game";

/**
 * Pantalla de cada fase (C4 `phase`, sprint 15 T6). `idle`, `login` y `closed` son el login (en
 * `login` con el botón conectando); un `AlEr`/`AlEs` deja la fase en `login` con `needsNickname`.
 * `entering` ya con mapa (`GDM` recibido, falta `GDK`) va al juego: ahí `WorldHost` enseña
 * «Cargando el mapa» o el error con «Reintentar» (sprint 12 T7).
 */
export function screenFor(state: SessionState | null): ScreenId {
  switch (state?.phase ?? "idle") {
    case "login":
      return state?.account?.needsNickname === true ? "nickname" : "login";
    case "queue":
      return "queue";
    case "serverPick":
      return "servers";
    case "charPick":
      return "characters";
    case "entering":
      return state?.map == null ? "loading" : "game";
    case "world":
      return "game";
    default:
      return "login";
  }
}

export interface PhaseRouterProps {
  /** Lo que va en el hueco del mundo de `GameLayout` (`WorldHost`, C7). */
  world: ReactNode;
  /** Chat y zona sobre el mundo (`ActiveHudLeft`, sprint 16). */
  hudLeft?: ReactNode;
  /** Banner inferior (`ActiveBanner`, sprint 16). */
  hudBottom?: ReactNode;
  /** Hueco derecho sobre el mundo (libre: el panel Héroes va en `hudWindows`, sprint 19). */
  hudRight?: ReactNode;
  /** Paneles de pelea sobre el lienzo (sprint 18). */
  hudWindows?: ReactNode;
  /** UI de pelea sobre el mundo (`ActiveFightHud`, sprint 18). */
  hudFight?: ReactNode;
  /**
   * Contador de rendimiento fuera del juego (`DC_PERF=1`): `world-perf` mide con él los fps de la
   * app vacía. En el juego lo pinta el propio `WorldHost`.
   */
  perf?: ReactNode;
}

/** Renderiza la pantalla de la sesión activa. No conoce paquetes: solo la fase. */
export function PhaseRouter({
  world,
  hudLeft,
  hudBottom,
  hudRight,
  hudWindows,
  hudFight,
  perf,
}: PhaseRouterProps): ReactElement {
  const screen = useActiveSession(screenFor);
  const phase = useActiveSession((s) => s?.phase ?? "idle");
  // Sprint 55, T7: en táctiles, el primer toque tras entrar al mundo pasa a pantalla completa.
  useFullscreenOnEnter(screen === "game");
  // Sesión que se ve (sprint 19): cambia con el héroe activo; con Héroes apagado es `h1`.
  const sessionId = useActiveSession((s) => s?.sessionId ?? "");
  // Cada sesión tiene sus propias pantallas previas: al cambiar de héroe se montan de nuevo.
  const key = `${sessionId}:${screen}`;
  return (
    <div
      className="phase-router"
      data-screen={screen}
      data-phase={phase}
      data-active-session={sessionId}
    >
      {screen === "login" && <LoginScreen key={key} />}
      {screen === "queue" && <QueueScreen key={key} />}
      {screen === "nickname" && <NicknameScreen key={key} />}
      {screen === "servers" && <ServerSelectScreen key={key} />}
      {screen === "characters" && <CharacterSelectScreen key={key} />}
      {screen === "loading" && <LoadingScreen key={key} />}
      {screen === "game" && (
        <GameLayout
          world={world}
          hudLeft={hudLeft}
          hudRight={hudRight}
          hudBottom={hudBottom}
          hudWindows={hudWindows}
          hudFight={hudFight}
        />
      )}
      {screen !== "game" && perf}
    </div>
  );
}
