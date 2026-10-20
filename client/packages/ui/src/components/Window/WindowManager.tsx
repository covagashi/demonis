import {
  createContext,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  defaultStore,
  type KeyValueStore,
  LAYOUT_KEY,
  type WindowLayout,
} from "./layoutStore";

export interface WindowManagerApi {
  /** Orden de las ventanas abiertas, de abajo arriba. */
  readonly stack: readonly string[];
  readonly layout: WindowLayout;
  register(id: string, onClose: () => void): () => void;
  bringToFront(id: string): void;
  /** Cierra la ventana superior; devuelve `false` si no había ninguna. */
  closeTop(): boolean;
  savePosition(id: string, pos: { x: number; y: number }): void;
}

const WindowManagerContext = createContext<WindowManagerApi | null>(null);

export interface WindowManagerProps {
  children: ReactNode;
  /** Almacén de `ui.layout`; por defecto `window.dc.store` o memoria. */
  store?: KeyValueStore;
}

/**
 * Pila de ventanas (sprint 15, T3; C8): la que recibe un clic pasa arriba, `Esc` cierra solo la
 * superior y las posiciones se guardan por `id` en `ui.layout`.
 */
export function WindowManager({
  children,
  store,
}: WindowManagerProps): ReactElement {
  const storeRef = useRef<KeyValueStore>(store ?? defaultStore());
  const [stack, setStack] = useState<readonly string[]>([]);
  const [layout, setLayout] = useState<WindowLayout>({});
  const closers = useRef(new Map<string, () => void>());
  const stackRef = useRef(stack);
  stackRef.current = stack;
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  useEffect(() => {
    let alive = true;
    storeRef.current
      .get<WindowLayout>(LAYOUT_KEY)
      .then((saved) => {
        if (alive && saved !== undefined)
          setLayout((now) => ({ ...saved, ...now }));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const register = useCallback((id: string, onClose: () => void) => {
    closers.current.set(id, onClose);
    setStack((s) => [...s.filter((x) => x !== id), id]);
    return () => {
      closers.current.delete(id);
      setStack((s) => s.filter((x) => x !== id));
    };
  }, []);

  const bringToFront = useCallback((id: string) => {
    setStack((s) =>
      s[s.length - 1] === id || !s.includes(id)
        ? s
        : [...s.filter((x) => x !== id), id],
    );
  }, []);

  const closeTop = useCallback(() => {
    const top = stackRef.current[stackRef.current.length - 1];
    if (top === undefined) return false;
    closers.current.get(top)?.();
    return true;
  }, []);

  const savePosition = useCallback(
    (id: string, pos: { x: number; y: number }) => {
      const next = { ...layoutRef.current, [id]: pos };
      layoutRef.current = next;
      setLayout(next);
      storeRef.current.set(LAYOUT_KEY, next).catch(() => {});
    },
    [],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // Un menú o un diálogo modal abierto se cierra solo; no es asunto de las ventanas.
      const target = event.target as Element | null;
      if (target?.closest?.('[role="menu"], [aria-modal="true"]')) return;
      if (closeTop()) event.preventDefault();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [closeTop]);

  const api = useMemo<WindowManagerApi>(
    () => ({ stack, layout, register, bringToFront, closeTop, savePosition }),
    [stack, layout, register, bringToFront, closeTop, savePosition],
  );
  return (
    <WindowManagerContext.Provider value={api}>
      {children}
    </WindowManagerContext.Provider>
  );
}

/** API del gestor de ventanas; lanza fuera de un `WindowManager`. */
export function useWindowManager(): WindowManagerApi {
  const api = useContext(WindowManagerContext);
  if (api === null) throw new Error("useWindowManager: falta <WindowManager>");
  return api;
}
