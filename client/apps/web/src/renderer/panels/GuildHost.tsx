/**
 * Ventana del gremio de la sesión activa (sprint 23, T9). `@dc/ui` es presentacional; aquí se pasan
 * el estado, las intenciones (`session.do`), los rangos del lang `ranks`, el nombre de la clase
 * (lang `classes`), la cara del gfx (`artworks/faces/<gfx>.webp`) y el relleno del chat para el
 * mensaje privado, y el nombre y el icono de los hechizos del recaudador (pestaña Mejoras).
 * Se abre desde el botón Gremio del menú del banner o con `G` (`panelStore`), y también con una
 * petición de pestaña (`social.guildTab`: `gUT`/`gUF` o el enlace del aviso de ataque, sprint 49).
 * La invitación entrante se muestra aunque la ventana esté cerrada.
 */

import {
  actorLangOf,
  type LangData,
  mapInfoOf,
  mapZoneTitle,
  modernClassById,
  type SessionState,
  selectSpellDetail,
  spellInfo,
} from "@dc/game-core";
import {
  chatPrefill,
  GuildCreateWindow,
  GuildInviteDialog,
  GuildPanel,
  type GuildRankInfo,
  useActiveSessionDo,
} from "@dc/ui";
import { type ReactElement, useCallback, useEffect, useMemo } from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { setPanelOpen, useOpenPanels } from "./panelStore";
import { SpellIcon, useSpellIconAtlas } from "./spellIcons";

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

/** Nombre de la casa en el lang `houses` (`H.h[id].n`). */
function houseNameOf(lang: LangData, houseId: number): string | null {
  const n = (
    lang as { houses?: { H?: { h?: Record<string, { n?: unknown }> } } }
  ).houses?.H?.h?.[String(houseId)]?.n;
  return typeof n === "string" && n !== "" ? n : null;
}

/** Nombre del modelo de montura en el lang `rides` (`RI[id].n`). */
function mountModelOf(lang: LangData, model: number): string | null {
  const n = (lang as { rides?: { RI?: Record<string, { n?: unknown }> } }).rides
    ?.RI?.[String(model)]?.n;
  return typeof n === "string" && n !== "" ? n : null;
}

function GuildHostBody({
  lang,
  assetsBaseUrl,
  now,
  state,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  now: () => number;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const open = useOpenPanels().includes("guild");
  const request = state?.social.guildTab ?? null;
  const requestSeq = request?.seq ?? 0;
  useEffect(() => {
    if (requestSeq > 0) setPanelOpen("guild", true);
  }, [requestSeq]);
  const lookups = useMemo(
    () => ({
      collectorName: (first: number, last: number) =>
        actorLangOf(lang).collectorName(first, last),
      mapInfo: (mapId: number) => {
        const info = mapInfoOf(lang, mapId);
        return info === null
          ? null
          : { zone: mapZoneTitle(info), x: info.x, y: info.y };
      },
      houseName: (houseId: number) => houseNameOf(lang, houseId),
      mountModelName: (model: number) => mountModelOf(lang, model),
      spellDetail: (spellId: number, level: number) =>
        selectSpellDetail(lang, spellId, level),
    }),
    [lang],
  );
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
          spellDetail={lookups.spellDetail}
          collectorName={lookups.collectorName}
          mapInfo={lookups.mapInfo}
          houseName={lookups.houseName}
          mountModelName={lookups.mountModelName}
          tabRequest={request}
          now={now}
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

export const GuildHost = withDeferredSession(GuildHostBody);
