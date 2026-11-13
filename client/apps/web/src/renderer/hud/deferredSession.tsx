/**
 * Estado de la sesión diferido para las piezas grandes del HUD (sprint 56).
 *
 * `useActiveSession` va por `useSyncExternalStore`, y React pinta sus cambios de forma síncrona: con
 * cada estado del combate, el HUD entero bloqueaba el hilo principal sin dejar pasar fotogramas de
 * Pixi. Aquí el envoltorio lee el estado y lo difiere con `useDeferredValue`; el cuerpo, memoizado,
 * se vuelve a pintar en segundo plano, troceado e interrumpible. El mundo (`WorldHost`) sigue leyendo
 * el estado al momento.
 */

import type { SessionState } from "@dc/game-core";
import { useActiveSession } from "@dc/ui";
import {
  type FunctionComponent,
  memo,
  type ReactElement,
  useDeferredValue,
} from "react";

const selectState = (s: SessionState | null): SessionState | null => s;

export function withDeferredSession<P extends { state: SessionState | null }>(
  body: FunctionComponent<P>,
): (props: Omit<P, "state">) => ReactElement {
  const Body = memo(body) as unknown as FunctionComponent<P>;
  return function DeferredSession(props: Omit<P, "state">): ReactElement {
    const state = useDeferredValue(useActiveSession(selectState));
    return <Body {...({ ...props, state } as P)} />;
  };
}
