import type {
  Intent,
  IntentResult,
  Session,
  SessionState,
} from "@dc/game-core";
import {
  createContext,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useSyncExternalStore,
} from "react";

/**
 * Fuente de sesiones que la interfaz lee (C8). La implementa el registro de `apps/desktop`
 * (sprint 19: el roster de Héroes); la UI nunca guarda una copia del estado del juego.
 */
export interface SessionSource {
  subscribe(listener: () => void): () => void;
  /** Estado de la sesión activa; misma identidad mientras no cambie. */
  activeState(): SessionState | null;
  /** La sesión activa, para mandarle intenciones. */
  active(): Session | undefined;
}

const SessionContext = createContext<SessionSource | null>(null);

export function SessionProvider({
  source,
  children,
}: {
  source: SessionSource;
  children: ReactNode;
}): ReactElement {
  return (
    <SessionContext.Provider value={source}>{children}</SessionContext.Provider>
  );
}

function useSource(): SessionSource {
  const source = useContext(SessionContext);
  if (source === null)
    throw new Error("useActiveSession: falta <SessionProvider>");
  return source;
}

/**
 * Lee de la sesión activa con `useSyncExternalStore`. El selector debe devolver un valor estable
 * (un campo del estado o un primitivo): para listas derivadas, seleccionar el trozo del estado y
 * derivar con `useMemo`.
 */
export function useActiveSession<T>(
  selector: (state: SessionState | null) => T,
): T {
  const source = useSource();
  const read = (): T => selector(source.activeState());
  return useSyncExternalStore(source.subscribe, read, read);
}

/** `session.do(intent)` de la sesión activa (C4: única puerta de salida de paquetes). */
export function useActiveSessionDo(): (intent: Intent) => IntentResult {
  const source = useSource();
  return useCallback(
    (intent: Intent) =>
      source.active()?.do(intent) ?? { ok: false, reason: "phase" },
    [source],
  );
}

/** La sesión activa (para lotes que necesitan `getState` y `subscribe`, como `createBatchRunner`). */
export function useActiveSessionHandle(): Session | undefined {
  const source = useSource();
  // Se relee en cada cambio de estado: la sesión activa puede cambiar (Héroes).
  useSyncExternalStore(
    source.subscribe,
    source.activeState,
    source.activeState,
  );
  return source.active();
}
