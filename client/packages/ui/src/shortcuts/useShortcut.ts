/**
 * Registro de manejadores de atajos (sprint 30, T4). `useShortcut` conecta un componente con una
 * acción del registro; el despachador (`ShortcutDispatcher`, renderer) consulta
 * `getShortcutHandler`. El último manejador registrado de una acción es el que se usa.
 */

import type { Context } from "@dc/game-core";
import { useEffect, useRef } from "react";

/**
 * Manejador de un atajo. Si devuelve `false`, el despachador no hace `preventDefault`: la tecla
 * sigue su curso (por ejemplo `Enter` sobre un botón enfocado).
 */
export type ShortcutHandler = (event: KeyboardEvent) => void | boolean;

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
 * Ejecuta el manejador vigente de una acción sin teclado (botones y menús táctiles, sprint 55, T6).
 * Devuelve `false` si no hay manejador o si este lo rechaza.
 */
export function runShortcut(actionId: string): boolean {
  const entry = getShortcutHandler(actionId);
  if (entry === undefined) return false;
  return entry.handler(new KeyboardEvent("keydown")) !== false;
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

/**
 * Como `useShortcut`, para un grupo de acciones que comparten manejador (la barra rápida, los
 * menús). El manejador recibe el id de la acción que disparó.
 */
export function useShortcuts(
  actionIds: readonly string[],
  handler: (actionId: string, event: KeyboardEvent) => void | boolean,
  opts: ShortcutOptions = {},
): void {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  const context = opts.context;
  const key = actionIds.join("|");
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` resume el contenido de `actionIds`
  useEffect(() => {
    const offs = actionIds.map((id) =>
      registerShortcutHandler(id, (e) => handlerRef.current(id, e), {
        context,
      }),
    );
    return () => {
      for (const off of offs) off();
    };
  }, [key, context]);
}
