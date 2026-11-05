/**
 * Sesiones vivas del renderer y cuál es la activa. Provisional (sprint 12, T7): el sprint 19
 * (Héroes I) lo sustituye por el roster; aquí solo hace falta que `WorldHost` pueda suscribirse
 * al estado de la sesión activa sin copiar nada del juego.
 */

import type { Session, SessionState } from "@dc/game-core";

export interface SessionRegistry {
  /** Registra la sesión; la primera pasa a ser la activa. */
  add(session: Session): void;
  /** Da de baja la sesión (sin `dispose`: lo hace quien la creó). */
  remove(id: string): void;
  setActive(id: string): void;
  get(id: string): Session | undefined;
  /** Ids de las sesiones registradas, en orden de alta (sprint 26: conductores por sesión). */
  ids(): string[];
  /** La sesión activa (para mandarle intenciones desde la UI, C8). */
  active(): Session | undefined;
  /** Estado de la sesión activa, `null` si no hay ninguna. Misma identidad mientras no cambie. */
  activeState(): SessionState | null;
  /** Avisa al cambiar la sesión activa o su estado. Devuelve la baja. */
  subscribe(listener: () => void): () => void;
}

export function createSessionRegistry(): SessionRegistry {
  const sessions = new Map<string, { session: Session; off: () => void }>();
  const listeners = new Set<() => void>();
  let activeId: string | null = null;

  const notify = (): void => {
    for (const listener of [...listeners]) listener();
  };

  return {
    add(session) {
      sessions.get(session.id)?.off();
      const off = session.subscribe(() => {
        if (session.id === activeId) notify();
      });
      sessions.set(session.id, { session, off });
      activeId ??= session.id;
      notify();
    },
    remove(id) {
      const entry = sessions.get(id);
      if (entry === undefined) return;
      entry.off();
      sessions.delete(id);
      if (activeId === id) activeId = sessions.keys().next().value ?? null;
      notify();
    },
    setActive(id) {
      if (!sessions.has(id) || activeId === id) return;
      activeId = id;
      notify();
    },
    get: (id) => sessions.get(id)?.session,
    ids: () => [...sessions.keys()],
    active: () =>
      activeId === null ? undefined : sessions.get(activeId)?.session,
    activeState() {
      return activeId === null
        ? null
        : (sessions.get(activeId)?.session.getState() ?? null);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
