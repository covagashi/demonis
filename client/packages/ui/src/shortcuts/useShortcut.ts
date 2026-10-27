/**
 * Registro de manejadores de atajos (sprint 30, T4). `useShortcut` conecta un componente con una
 * acción del registro; el despachador (`ShortcutDispatcher`, renderer) consulta
 * `getShortcutHandler`. El último manejador registrado de una acción es el que se usa.
 */

import type { Context } from "@dc/game-core";
import { useEffect, useRef } from "react";

export type ShortcutHandler = (event: KeyboardEvent) => void;

export interface ShortcutOptions {
  /** El manejador solo vale mientras este contexto esté activo. */
  readonly context?: Context | undefined;
  /** Acciones de «mantener»: se llama al soltar la tecla. */
  readonly onRelease?: ((event: KeyboardEvent) => void) | undefined;
}

export interface ShortcutEntry {
  readonly handler: ShortcutHandler;
  readonly context?: Context | undefined;
  readonly onRelease?: ((event: KeyboardEvent) => void) | undefined;
}

const entries = new Map<string, ShortcutEntry[]>();

/** Registra un manejador; devuelve la función que lo quita. */
export function registerShortcutHandler(
  actionId: string,
  handler: ShortcutHandler,
  opts: ShortcutOptions = {},
): () => void {
  const entry: ShortcutEntry = {
    handler,
    context: opts.context,
    onRelease: opts.onRelease,
  };
  const list = entries.get(actionId) ?? [];
  list.push(entry);
  entries.set(actionId, list);
  return () => {
    const current = entries.get(actionId);
    if (current === undefined) return;
    const at = current.indexOf(entry);
    if (at !== -1) current.splice(at, 1);
    if (current.length === 0) entries.delete(actionId);
  };
}

/** Manejador vigente de la acción (el último registrado) o `undefined`. */
export function getShortcutHandler(
  actionId: string,
): ShortcutEntry | undefined {
  const list = entries.get(actionId);
  return list === undefined ? undefined : list[list.length - 1];
}

/**
 * Registra `handler` para la acción mientras el componente está montado. Siempre se llama a la
 * última versión de `handler` y de `onRelease`, sin volver a registrar en cada render.
 */
export function useShortcut(
  actionId: string,
  handler: ShortcutHandler,
  opts: ShortcutOptions = {},
): void {
  const handlerRef = useRef(handler);
  const releaseRef = useRef(opts.onRelease);
  handlerRef.current = handler;
  releaseRef.current = opts.onRelease;
  const hasRelease = opts.onRelease !== undefined;
  const context = opts.context;

  useEffect(
    () =>
      registerShortcutHandler(actionId, (e) => handlerRef.current(e), {
        context,
        onRelease: hasRelease ? (e) => releaseRef.current?.(e) : undefined,
      }),
    [actionId, context, hasRelease],
  );
}
