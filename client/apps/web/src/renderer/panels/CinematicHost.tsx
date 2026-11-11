/**
 * Cinemática de la sesión activa (sprint 52, H29): con `state.world.cinematic` (`GA;2;<id>;<n>`)
 * se reproduce `<assets>cinematics/<n>.mp4` (etapa `cinematics`) a pantalla completa; al acabar o
 * al saltarla, `cinematicEnd` (la introducción de `TB`, sprint 53 H75, como mucho 120 s). El mapa nuevo carga debajo, como en el Flash.
 */

import {
  INTRO_CINEMATIC_ID,
  INTRO_CINEMATIC_MAX_LEN,
  type LangData,
  type SessionState,
} from "@dc/game-core";
import {
  CinematicOverlay,
  type CinematicSubtitles,
  useActiveSession,
  useActiveSessionDo,
} from "@dc/ui";
import { type ReactElement, useEffect, useMemo, useState } from "react";

const selectCinematic = (
  s: SessionState | null,
): SessionState["world"]["cinematic"] => s?.world.cinematic ?? null;

interface IndexEntry {
  fps: number;
  subtitles?: { n: number; from: number; to: number; center?: boolean }[];
}

/** `cinematics/index.json` de la etapa `cinematics`: cuándo vive cada subtítulo (sprint 53, E13). */
async function loadIndex(
  assetsBaseUrl: string,
  id: number,
): Promise<IndexEntry | null> {
  try {
    const response = await fetch(`${assetsBaseUrl}cinematics/index.json`);
    if (!response.ok) return null;
    const index = (await response.json()) as Record<string, IndexEntry>;
    return index[String(id)] ?? null;
  } catch {
    return null;
  }
}

/** Textos `SUB.<id>.<n>` de `subtitles.json` (el Flash los pide con `getSubtitle`). */
function subtitleText(lang: LangData, id: number, n: number): string | null {
  const sub = lang.subtitles as
    | { SUB?: Record<string, Record<string, string>> }
    | undefined;
  return sub?.SUB?.[String(id)]?.[String(n)] ?? null;
}

export function CinematicHost({
  lang,
  assetsBaseUrl,
}: {
  lang: LangData;
  assetsBaseUrl: string;
}): ReactElement | null {
  const cinematic = useActiveSession(selectCinematic);
  const send = useActiveSessionDo();
  const id = cinematic?.id ?? null;
  const [entry, setEntry] = useState<{ id: number; data: IndexEntry } | null>(
    null,
  );
  useEffect(() => {
    if (id === null) return;
    let alive = true;
    void loadIndex(assetsBaseUrl, id).then((data) => {
      if (alive && data !== null) setEntry({ id, data });
    });
    return () => {
      alive = false;
    };
  }, [assetsBaseUrl, id]);
  const subtitles = useMemo((): CinematicSubtitles | undefined => {
    const spans = entry?.id === id ? entry.data.subtitles : undefined;
    if (id === null || entry === null || spans === undefined) return undefined;
    return {
      spans,
      fps: entry.data.fps,
      text: (n) => subtitleText(lang, id, n),
    };
  }, [entry, id, lang]);
  if (cinematic === null) return null;
  return (
    <CinematicOverlay
      key={cinematic.seq}
      subtitles={subtitles}
      src={`${assetsBaseUrl}cinematics/${cinematic.id}.mp4`}
      onEnd={() => void send({ type: "cinematicEnd" })}
      {...(cinematic.id === INTRO_CINEMATIC_ID
        ? { maxSeconds: INTRO_CINEMATIC_MAX_LEN }
        : {})}
    />
  );
}
