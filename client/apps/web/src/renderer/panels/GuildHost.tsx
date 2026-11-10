/**
 * Ventana del gremio de la sesión activa (sprint 23, T9). `@dc/ui` es presentacional; aquí se pasan
 * el estado, las intenciones (`session.do`), los rangos del lang `ranks`, el nombre de la clase
 * (lang `classes`), la cara del gfx (`artworks/faces/<gfx>.webp`) y el relleno del chat para el
 * mensaje privado, y el nombre y el icono de los hechizos del recaudador (pestaña Mejoras).
 * Se abre desde el botón Gremio del menú del banner o con `G` (`panelStore`).
 * La invitación entrante se muestra aunque la ventana esté cerrada.
 */

import {
  type LangData,
  modernClassById,
  type SessionState,
  spellInfo,
} from "@dc/game-core";
import {
  chatPrefill,
  GuildCreateWindow,
  GuildInviteDialog,
  GuildPanel,
  type GuildRankInfo,
  useActiveSession,
  useActiveSessionDo,
} from "@dc/ui";
import { type ReactElement, useCallback, useMemo } from "react";

import { setPanelOpen, useOpenPanels } from "./panelStore";
import { SpellIcon, useSpellIconAtlas } from "./spellIcons";

const selectState = (s: SessionState | null): SessionState | null => s;

function classNameOf(lang: LangData, classId: number): string {
  const modern = modernClassById(classId);
  if (modern !== undefined) return modern.name;
  const classes = (
    lang as { classes?: { G?: Record<string, { sn?: unknown }> } }
  ).classes;
  const sn = classes?.G?.[String(classId)]?.sn;
  return typeof sn === "string" ? sn : "";
}

/** `lang.ranks.R[id] = { i, n, o }`: nombre y orden de cada rango. */
function ranksOf(lang: LangData): readonly GuildRankInfo[] | undefined {
  const table = (
    lang as { ranks?: { R?: Record<string, { n?: unknown; o?: unknown }> } }
  ).ranks?.R;
  if (table === undefined) return undefined;
  const ranks: GuildRankInfo[] = [];
  for (const [key, value] of Object.entries(table)) {
    const id = Number(key);
    if (
      Number.isInteger(id) &&
      typeof value.n === "string" &&
      typeof value.o === "number"
    ) {
      ranks.push({ id, name: value.n, order: value.o });
    }
  }
  return ranks;
}

export function GuildHost({
  lang,
  assetsBaseUrl,
}: {
  lang: LangData;
  assetsBaseUrl: string;
}): ReactElement | null {
  const state = useActiveSession(selectState);
  const send = useActiveSessionDo();
  const open = useOpenPanels().includes("guild");
  const className = useCallback(
    (classId: number) => classNameOf(lang, classId),
    [lang],
  );
  const face = useCallback(
    (gfx: number) => `${assetsBaseUrl}artworks/faces/${gfx}.webp`,
    [assetsBaseUrl],
  );
  const ranks = useMemo(() => ranksOf(lang), [lang]);
  const atlas = useSpellIconAtlas(assetsBaseUrl);
  const spellName = useCallback(
    (id: number) => spellInfo(id, lang, null).name,
    [lang],
  );
  const spellIcon = useCallback(
    (id: number) => {
      const icon = spellInfo(id, lang, null).icon;
      return icon?.kind === "atlas" ? (
        <SpellIcon atlas={atlas} iconId={icon.iconId} size={24} />
      ) : null;
    },
    [lang, atlas],
  );
  if (state === null || state.phase !== "world") return null;
  return (
    <>
      {open && (
        <GuildPanel
          key={state.sessionId}
          state={state}
          onIntent={send}
          ranks={ranks}
          classNameOf={className}
          faceFor={face}
          spellName={spellName}
          spellIcon={spellIcon}
          onWhisper={(name) => chatPrefill(state.sessionId, `/w ${name} `)}
          initialPosition={{ x: 240, y: 24 }}
          onClose={() => setPanelOpen("guild", false)}
        />
      )}
      <GuildCreateWindow
        key={`create-${state.sessionId}`}
        state={state}
        onIntent={send}
        assetsBaseUrl={assetsBaseUrl}
      />
      <GuildInviteDialog
        key={`invite-${state.sessionId}`}
        state={state}
        onIntent={send}
      />
    </>
  );
}
