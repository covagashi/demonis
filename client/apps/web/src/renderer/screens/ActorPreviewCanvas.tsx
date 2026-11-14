import type { ActorLook } from "@dc/game-core";
import { type ReactElement, useEffect, useRef } from "react";

import { type PreviewHandle, useShell } from "../shell/ShellContext";

export interface ActorPreviewCanvasProps {
  look: ActorLook;
  /** Dirección 0 a 7; por defecto 1 (sureste). */
  dir?: number;
  className?: string | undefined;
  label?: string;
}

/**
 * Marca el hueco con `data-preview-state`: `loading` hasta que se dibuja el último aspecto pedido y
 * `ready` después (sprint 56: las capturas esperaban un tiempo fijo y a veces salía el muñeco anterior).
 */
function trackReady(el: HTMLElement | null, handle: PreviewHandle): void {
  const ready = handle.ready;
  if (el === null || ready === undefined) return;
  el.dataset.previewState = "loading";
  void ready.then(() => {
    if (handle.ready === ready) el.dataset.previewState = "ready";
  });
}

/** Hueco con la vista previa de un actor; la monta \`apps/web\` con \`mountActorPreview\` (C7). */
export function ActorPreviewCanvas({
  look,
  dir = 1,
  className,
  label,
}: ActorPreviewCanvasProps): ReactElement {
  const { mountPreview } = useShell();
  const parent = useRef<HTMLDivElement>(null);
  const handle = useRef<PreviewHandle | null>(null);
  const first = useRef({ look, dir });

  useEffect(() => {
    if (parent.current === null) return;
    const mounted = mountPreview(
      parent.current,
      first.current.look,
      first.current.dir,
    );
    handle.current = mounted;
    trackReady(parent.current, mounted);
    return () => {
      mounted.destroy();
      handle.current = null;
    };
  }, [mountPreview]);

  // Mismo actor con otro aspecto: se actualiza sin recrear la aplicación de Pixi.
  useEffect(() => {
    const current = handle.current;
    if (look === first.current.look || current === null) return;
    current.update(look);
    trackReady(parent.current, current);
  }, [look]);

  useEffect(() => {
    handle.current?.setDirection(dir);
  }, [dir]);

  if (label === undefined)
    return <div ref={parent} className={className} aria-hidden="true" />;
  return (
    <div ref={parent} className={className} role="img" aria-label={label} />
  );
}
