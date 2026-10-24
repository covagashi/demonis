import { useCallback, useEffect, useState } from "react";

export type Async<T> =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ok"; value: T };

/** Carga asíncrona con estados `loading` / `error` / `ok` y reintento; se repite si cambian `deps`. */
export function useAsync<T>(
  load: () => Promise<T>,
  deps: readonly unknown[],
): [Async<T>, () => void] {
  const [state, setState] = useState<Async<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `load` se renueva en cada render; mandan `deps` y `attempt`
  useEffect(() => {
    let live = true;
    setState({ status: "loading" });
    load().then(
      (value) => {
        if (live) setState({ status: "ok", value });
      },
      () => {
        if (live) setState({ status: "error" });
      },
    );
    return () => {
      live = false;
    };
  }, [...deps, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return [state, retry];
}
