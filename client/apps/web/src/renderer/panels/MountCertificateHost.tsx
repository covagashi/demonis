/**
 * Montura de un certificado (sprint 47, H67): «Ver la montura» del inventario pide `Rd<id>|0` y,
 * cuando llega la descripción de esa montura, abre `MountPanel` en solo lectura.
 */

import {
  buildMountView,
  type LangData,
  type SessionState,
} from "@dc/game-core";
import { MountPanel, useActiveSession } from "@dc/ui";
import { type ReactElement, useSyncExternalStore } from "react";

let requested: number | null = null;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const read = () => requested;

/** Marca la montura que se quiere ver; la ficha sale al llegar su `Rd`. */
export function viewCertificateMount(id: number | null): void {
  requested = id;
  for (const fn of [...listeners]) fn();
}

const selectDescription = (s: SessionState | null) =>
  s?.world.mount.lastDescription ?? null;

export function MountCertificateHost({
  lang,
}: {
  lang: LangData;
}): ReactElement | null {
  const id = useSyncExternalStore(subscribe, read, read);
  const mount = useActiveSession(selectDescription);
  if (id === null || mount === null || mount.id !== id) return null;
  const noop = () => {};
  return (
    <MountPanel
      readOnly
      view={{
        mount: buildMountView(mount, lang),
        riding: false,
        xpShare: 0,
        canRide: false,
      }}
      onToggleRide={noop}
      onShare={noop}
      onRename={noop}
      onCastrate={noop}
      onFree={noop}
      onClose={() => viewCertificateMount(null)}
    />
  );
}
