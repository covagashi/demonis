/**
 * Taller de artesanía de la sesión activa (sprint 24, T8). Se abre solo con `ECK3`
 * (`state.world.craft` distinto de null) y se cierra con el `EV` del servidor; «Cerrar», la «x» y
 * Esc mandan `leaveExchange`.
 */

import {
  type LangData,
  type SessionState,
  selectCraftView,
} from "@dc/game-core";
import { CraftWindow, useActiveSession, useActiveSessionDo } from "@dc/ui";
import type { ReactElement } from "react";

import { useItemIconResolver } from "./itemIcons";
import { JobMedallion } from "./jobIcons";

const selectState = (s: SessionState | null): SessionState | null => s;

function rec(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/** Nombre del objeto interactivo de la habilidad (`SK[id].io` -> `IO.d[io].n`). */
function objectNameOf(lang: LangData, skillId: number): string | null {
  const skill = rec(rec(rec(lang.skills)?.SK)?.[String(skillId)]);
  const io = skill?.io;
  if (typeof io !== "number") return null;
  const name = rec(rec(rec(lang.interactiveobjects)?.IO)?.d)?.[String(io)];
  const n = rec(name)?.n;
  return typeof n === "string" ? n : null;
}

function jobGfxOf(lang: LangData, jobId: number | null): number | null {
  if (jobId === null) return null;
  const g = rec(rec(rec(lang.jobs)?.J)?.[String(jobId)])?.g;
  return typeof g === "number" && g > 0 ? g : null;
}

export function CraftHost({
  lang,
  assetsBaseUrl,
}: {
  lang: LangData;
  assetsBaseUrl: string;
}): ReactElement | null {
  const state = useActiveSession(selectState);
  const send = useActiveSessionDo();
  const iconFor = useItemIconResolver(lang, assetsBaseUrl);
  if (state === null || state.phase !== "world") return null;
  // Taller de forjamagia de Demonis (sprint 26): mientras exista el moderno, solo se ve el nativo
  // en la fase `native` (T7 añade aquí el botón «Taller moderno»).
  const fm = state.demonis.fm;
  if (fm !== null && fm.phase !== "native") return null;
  const view = selectCraftView(state, lang);
  if (view === null) return null;
  const gfx = jobGfxOf(lang, view.jobId);
  return (
    <CraftWindow
      key={state.sessionId}
      view={view}
      inventory={state.inventory.items}
      lang={lang}
      objectName={objectNameOf(lang, view.skillId)}
      iconFor={iconFor}
      medallion={
        gfx === null ? null : <JobMedallion baseUrl={assetsBaseUrl} gfx={gfx} />
      }
      onIntent={send}
      onClose={() => void send({ type: "leaveExchange" })}
    />
  );
}
