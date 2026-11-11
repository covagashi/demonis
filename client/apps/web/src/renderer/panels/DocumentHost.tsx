/**
 * Documentos del mundo de la sesión activa (sprint 47, H16): `state.world.document` (`dCK`) abre
 * `DocumentWindow` con el texto de `<assetsBaseUrl>data/docs-es.json`; cerrar manda `dV`; el enlace «Ponerse en busca de…» de un pergamino manda `GA034<misión>` y `dV`
 * (sprint 53, H73). El
 * catálogo se pide la primera vez que hace falta y queda en memoria.
 */

import type { SessionState } from "@dc/game-core";
import {
  type DocumentEntry,
  DocumentWindow,
  useActiveSession,
  useActiveSessionDo,
} from "@dc/ui";
import { type ReactElement, useEffect, useState } from "react";

type Catalog = Readonly<Record<string, DocumentEntry>>;

let pending: Promise<Catalog> | null = null;

export function loadDocuments(
  assetsBaseUrl: string,
  fetcher: (url: string) => Promise<Response> = (url) => fetch(url),
): Promise<Catalog> {
  if (pending !== null) return pending;
  const url = `${assetsBaseUrl}data/docs-es.json`;
  pending = fetcher(url)
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as Catalog;
    })
    .catch((error: unknown) => {
      console.warn(
        `documentos: no se pudo leer ${url}: ${error instanceof Error ? error.message : String(error)}`,
      );
      pending = null;
      return {};
    });
  return pending;
}

const selectDocument = (s: SessionState | null): string | null =>
  s?.world.document ?? null;

export function DocumentHost({
  assetsBaseUrl,
}: {
  assetsBaseUrl: string;
}): ReactElement | null {
  const key = useActiveSession(selectDocument);
  const send = useActiveSessionDo();
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  useEffect(() => {
    if (key === null || catalog !== null) return;
    let live = true;
    void loadDocuments(assetsBaseUrl).then((c) => {
      if (live) setCatalog(c);
    });
    return () => {
      live = false;
    };
  }, [key, catalog, assetsBaseUrl]);
  if (key === null || catalog === null) return null;
  return (
    <DocumentWindow
      key={key}
      doc={catalog[key] ?? null}
      onClose={() => void send({ type: "closeDocument" })}
      onQuestLink={(questId) =>
        void send({ type: "acceptDocumentQuest", questId })
      }
    />
  );
}
