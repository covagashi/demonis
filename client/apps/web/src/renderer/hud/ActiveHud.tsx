/**
 * Pegamento del HUD con la sesión activa (sprint 16, T6). Los componentes de `@dc/ui` son
 * presentacionales; aquí se leen los selectores de `@dc/game-core`, se despachan las intenciones
 * por `session.do` y se reparte el HUD entre los huecos de `GameLayout`: `ActiveHudLeft` (zona,
 * coordenadas y chat sobre el mundo) y `ActiveBanner` (banda inferior).
 */

import {
  COMPANION_MAX_LEVEL,
  COMPANION_MIN_LEVEL,
  companionSigns,
  type LangData,
  QUICK_BAR_PAGE_SIZE,
  type QuickBarTab,
  quickSetBlocked,
  type SessionState,
  selectApMp,
  selectBannerSheet,
  selectChatLines,
  selectClaimableBadge,
  selectDisplayedHp,
  selectFrigostSearchVisible,
  selectMapInfo,
  selectMinimap,
  selectQuickBar,
  selectSpellBar,
  selectXpBar,
  type XpBar,
} from "@dc/game-core";
import {
  AutopilotChip,
  Banner,
  ChatPanel,
  chatPrefill,
  MapInfo,
  type QuickBarProps,
  quickSetIconUrl,
  setSetting,
  useActiveSession,
  useActiveSessionDo,
  useSetting,
  useShortcut,
  useShortcuts,
  useWindowManager,
} from "@dc/ui";
import {
  type CSSProperties,
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { fightCommands, useFightUi } from "../fight/fightUi";
import { openFightResult } from "../fight/resultStore";
import { useHeroesPanel } from "../heroes/HeroesHost";
import { useItemIconResolver } from "../panels/itemIcons";
import { togglePanel } from "../panels/panelStore";
import { spellAtlasCrop, useSpellIconAtlas } from "../panels/spellIcons";
import { openWindow, toggleWindow } from "../panels/windowStore";
import { useFightSettings } from "../settings/useFightSettings";
import { mergeChatLines, recordFightLog, useFightLog } from "./fightLog";
import { setMapFlag, useMapFlag } from "./flagStore";
import { itemName, itemTypeName, spellBarInfo } from "./langLookup";
import { lastWhisperFrom } from "./lastWhisper";

// Sprint 29 (T7): insignia del compañero de Frigost.
function companionBlockedKey(state: SessionState): string | null {
  if (state.fight !== null) return "hud.companion.blockedFight";
  if (state.exchange !== null) return "hud.companion.blockedBusy";
  const level = state.character?.level ?? 0;
  if (level < COMPANION_MIN_LEVEL || level > COMPANION_MAX_LEVEL) {
    return "hud.companion.blockedLevel";
  }
  return null;
}

const selectState = (s: SessionState | null): SessionState | null => s;

/** Campos de `Banner.xp` que salen de `selectXpBar` (modo nivel o Prestigio, sprint 28). */
function xpBarProps(bar: XpBar): {
  progress: number;
  mode: "level" | "prestige";
  rank: number | null;
} {
  return {
    progress: bar.progress,
    mode: bar.mode,
    rank: bar.mode === "prestige" ? bar.rank : null,
  };
}

/** XP del tooltip: la del rango (`ZPR|S`) en modo Prestigio y la del nivel (`As`) en el resto. */
function xpBarFigures(
  state: SessionState,
  level: { current: number; max: number },
): { current: number; max: number } {
  const prestige = state.demonis.prestige;
  if (selectXpBar(state).mode === "prestige" && prestige !== null)
    return { current: prestige.xp, max: prestige.needed };
  return { current: level.current, max: level.max };
}

/**
 * Mientras el personaje regenera vida, el corazón se repinta cada `min(1000, msPerHp)` ms (con
 * `ILS250` sentado, cuatro veces por segundo) y al activarse la regeneración. `msPerHp` es `null`
 * si no regenera.
 */
export function useTick(msPerHp: number | null, now: () => number): number {
  const [tick, setTick] = useState(() => now());
  const active = msPerHp !== null && msPerHp > 0;
  const period = active ? Math.min(1000, msPerHp) : 0;
  useEffect(() => {
    if (!active) return;
    setTick(now());
    const timer = setInterval(() => setTick(now()), period);
    return () => clearInterval(timer);
  }, [active, period, now]);
  return active ? tick : now();
}

interface BarView {
  tab: QuickBarTab;
  page: 1 | 2;
}
const DEFAULT_BAR: BarView = { tab: "spells", page: 1 };
const QUICK_SLOT_IDS = Array.from(
  { length: QUICK_BAR_PAGE_SIZE },
  (_, i) => `quickSlot${i + 1}`,
);

/**
 * `Esc` en el orden del sprint: primero el menú contextual (lo cierra él mismo), después la ventana
 * superior y por último quita el foco del chat. El chat quita el foco con su propio `Esc`, así que
 * si hay una ventana abierta se le adelanta en la fase de captura y se la cierra a ella.
 */
export function useHudEscape(): void {
  const { stack, closeTop } = useWindowManager();
  const hasWindow = stack.length > 0;
  useEffect(() => {
    if (!hasWindow) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // Un menú (contextual o del mundo) abierto se cierra primero y solo.
      if (document.querySelector('[role="menu"]') !== null) return;
      if (closeTop()) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [hasWindow, closeTop]);
}

/** Zona y coordenadas arriba a la izquierda y chat abajo a la izquierda, sobre el mundo. */
export function ActiveHudLeft({
  lang,
}: {
  lang: LangData;
}): ReactElement | null {
  const state = useActiveSession(selectState);
  const send = useActiveSessionDo();
  // Sprint 30 (T6a): ajustes de chat y de pelea desde el almacén de ajustes.
  const generalWarned = useSetting("chat.generalWarned");
  const showTime = useSetting("chat.timestamps");
  const chatOpacity = useSetting("chat.opacity");
  const chatFightInfo = useSetting("combat.chatFightInfo");
  const showCoords = useSetting("display.showCoords");
  const { resultMode } = useFightSettings();
  useHudEscape();
  // Sprint 30 (T6b): `replyLastWhisper` (`R`) deja `/w <nombre> ` en la entrada del chat.
  useShortcut(
    "replyLastWhisper",
    () => {
      const name = state === null ? null : lastWhisperFrom(state);
      if (state === null || name === null) return false;
      chatPrefill(state.sessionId, `/w ${name} `);
    },
    { context: "world" },
  );
  // Sprint 18: los mensajes de pelea viven en el registro de la app y se mezclan por `at`.
  useEffect(() => {
    if (state !== null) recordFightLog(state, lang);
  }, [state, lang]);
  const fightLines = useFightLog(state?.sessionId ?? null, chatFightInfo);
  // `selectChatLines` memoiza cada línea resuelta: solo se rehace la lista.
  const lines =
    state === null
      ? []
      : mergeChatLines(selectChatLines(state, lang), fightLines);
  const itemType = useCallback(
    (templateId: number) => itemTypeName(lang, templateId),
    [lang],
  );
  // Una pestaña por conversación privada abierta (sprint 23, T10).
  const privatesMap = state?.chat.privates;
  const privateNames = useMemo(
    () => (privatesMap === undefined ? [] : [...privatesMap.keys()]),
    [privatesMap],
  );
  const sessionId = state?.sessionId ?? null;
  const onPosition = useCallback(
    (x: number, y: number) => {
      if (sessionId !== null) setMapFlag(sessionId, { x, y });
    },
    [sessionId],
  );
  if (state === null) return null;
  const info = selectMapInfo(state, lang);
  return (
    <>
      <div data-hud="map-info" style={{ pointerEvents: "none" }}>
        <MapInfo
          sessionId={state.sessionId}
          info={info}
          showCoords={showCoords}
          {...(state.fight == null ? {} : { fight: "wait" as const })}
        />
      </div>
      {/* Sprint 29 (revisión final): Autopilot en curso, con «Cancelar» (`YAC`). */}
      <div data-hud="autopilot">
        <AutopilotChip
          active={state.demonis.autopilot.active}
          target={state.demonis.autopilot.target}
          onCancel={() => void send({ type: "autopilotCancel" })}
        />
      </div>
      <div
        data-hud="chat"
        style={
          {
            pointerEvents: "auto",
            "--chat-opacity": chatOpacity,
          } as CSSProperties
        }
      >
        <ChatPanel
          key={state.sessionId}
          sessionId={state.sessionId}
          lines={lines}
          channels={state.chat.channels}
          {...(state.character === null
            ? {}
            : { ownName: state.character.name })}
          connected={state.phase === "world"}
          isAdmin={state.chat.channels.includes("@")}
          showTime={showTime}
          generalWarned={generalWarned}
          onGeneralWarned={() => setSetting("chat.generalWarned", true)}
          onSay={(request) => send({ type: "say", ...request })}
          onSetChannel={(letter, on) =>
            void send({ type: "toggleChannel", letter, on })
          }
          privates={privateNames}
          unread={state.chat.unread}
          lastSent={state.chat.lastSendAt}
          onReadTab={(tab) => void send({ type: "readChatTab", tab })}
          onClosePrivate={(name) =>
            void send({ type: "closePrivateChat", name })
          }
          onPosition={onPosition}
          onInviteToParty={(name) => void send({ type: "partyInvite", name })}
          onFightResult={() => openFightResult(state.sessionId, resultMode)}
          onGuildCollectors={() =>
            void send({ type: "openGuildTab", tab: "collectors" })
          }
          itemType={itemType}
        />
      </div>
    </>
  );
}

/** Banner inferior: minimapa, vida, PA y PM, ficha, menú y accesos rápidos. */
export function ActiveBanner({
  lang,
  now = Date.now,
  assetsBaseUrl,
}: {
  lang: LangData;
  /** Base de `assets-out` para los iconos del menú «+» (sprint 27, T8). */
  assetsBaseUrl?: string;
  /** Reloj de la sesión (`Clock.now`): regeneración de vida. */
  now?: () => number;
}): ReactElement | null {
  const state = useActiveSession(selectState);
  const send = useActiveSessionDo();
  const heroesPanel = useHeroesPanel();
  // Pestaña y página de la barra por sesión: cambiar de héroe no arrastra la vista del anterior.
  const [bars, setBars] = useState<Readonly<Record<string, BarView>>>({});
  const sessionId = state?.sessionId ?? "none";
  const { tab, page } = bars[sessionId] ?? DEFAULT_BAR;
  const patchBar = useCallback(
    (patch: Partial<BarView>) =>
      setBars((prev) => ({
        ...prev,
        [sessionId]: { ...(prev[sessionId] ?? DEFAULT_BAR), ...patch },
      })),
    [sessionId],
  );
  const flag = useMapFlag(sessionId);
  const clock = useTick(state?.stats?.regen?.msPerHp ?? null, now);
  // Sprint 18: barra de hechizos de la entidad jugada y coste en PM del camino bajo el ratón.
  const { selfCastKey } = useFightSettings();
  const fightUi = useFightUi();
  const fightBar = useMemo(() => {
    if (state?.fight == null) return null;
    return new Map(
      selectSpellBar(state, lang, now()).map((e) => [e.spellId, e]),
    );
  }, [state, lang, now]);
  const availability = useCallback<NonNullable<QuickBarProps["availability"]>>(
    (spellId) => fightBar?.get(spellId),
    [fightBar],
  );

  // La brújula del servidor (`IC`) comparte la bandera del minimapa con los enlaces del chat: la
  // última en llegar gana. Solo reacciona a cambios, no al montar sin brújula.
  const compass = state?.chat.compass;
  const lastCompass = useRef(compass);
  useEffect(() => {
    if (lastCompass.current === compass) return;
    lastCompass.current = compass;
    if (sessionId !== "none") setMapFlag(sessionId, compass ?? null);
  }, [compass, sessionId]);

  const spellAtlas = useSpellIconAtlas(assetsBaseUrl ?? "");
  const spellInfo = useCallback<NonNullable<QuickBarProps["spellInfo"]>>(
    // Sprint 28, T4: `spellInfo` (lang o catálogo moderno); los modernos traen su icono suelto.
    (spellId) => {
      const info = spellBarInfo(lang, spellId, assetsBaseUrl ?? "");
      if (info === undefined) return undefined;
      if (assetsBaseUrl === undefined) return { name: info.name, icon: null };
      const icon =
        info.icon ??
        (info.atlasIconId === null
          ? null
          : spellAtlasCrop(spellAtlas, info.atlasIconId, info.colors));
      return { name: info.name, icon };
    },
    [lang, assetsBaseUrl, spellAtlas],
  );
  const items = state?.inventory.items;
  const itemInfo = useCallback<NonNullable<QuickBarProps["itemInfo"]>>(
    (templateId) => {
      const name = itemName(lang, templateId);
      if (name === undefined) return undefined;
      let quantity = 0;
      for (const item of items?.values() ?? []) {
        if (item.templateId === templateId) quantity += item.quantity;
      }
      return { name, icon: null, ...(quantity > 0 ? { quantity } : {}) };
    },
    [lang, items],
  );

  const signIcon = useItemIconResolver(lang, assetsBaseUrl ?? "");

  // Sprint 30 (T6b): `quickSlot1`..`quickSlot20` activan el hueco de la página visible (en pelea,
  // elige el hechizo; fuera, equipa el conjunto rápido) y `quickBarSwap` cambia de pestaña.
  useShortcuts(
    QUICK_SLOT_IDS,
    (id) => {
      if (state === null) return false;
      const position =
        Number(id.slice("quickSlot".length)) + (page - 1) * QUICK_BAR_PAGE_SIZE;
      if (state.fight != null) {
        if (state.fight.phase !== "active") return false;
        const spellId = state.spells.shortcuts.get(position);
        if (spellId !== undefined) fightCommands.selectSpell(spellId, false);
        return;
      }
      if (tab !== "items") return false;
      const shortcut = state.inventory.shortcuts.get(position);
      if (shortcut?.kind !== "quickSet" || quickSetBlocked(state) !== null) {
        return false;
      }
      void send({ type: "quickSetEquip", index: shortcut.index - 1 });
    },
    { context: "world" },
  );
  useShortcut(
    "quickBarSwap",
    () => {
      if (state === null || state.fight != null) return false;
      patchBar({ tab: tab === "spells" ? "items" : "spells" });
    },
    { context: "world" },
  );

  if (state === null) return null;
  const fighting = state.fight != null;
  const companion = {
    signs: companionSigns(state.inventory).map((s) => ({
      guid: s.guid,
      name: s.companion.name,
      active: s.active,
      iconUrl: assetsBaseUrl === undefined ? null : signIcon(s.templateId),
    })),
    blockedKey: companionBlockedKey(state),
    onToggle: (guid: number) => send({ type: "toggleCompanion", guid }),
  };
  const quickSetBlock = quickSetBlocked(state);
  const stats = state.stats;
  const cells = selectMinimap(
    state,
    lang,
    flag === null ? [] : [{ x: flag.x, y: flag.y, kind: "flag" }],
  );
  return (
    <Banner
      key={state.sessionId}
      sessionId={state.sessionId}
      sheet={selectBannerSheet(state, lang)}
      hp={selectDisplayedHp(state, clock)}
      apMp={selectApMp(state)}
      xp={
        stats === null
          ? null
          : {
              ...xpBarFigures(state, stats.xp),
              ...xpBarProps(selectXpBar(state)),
            }
      }
      fighting={fighting}
      mpCost={
        fighting && fightUi.sessionId === state.sessionId
          ? fightUi.pathCost
          : null
      }
      minimap={{
        cells,
        // Sprint 29 T3: doble clic en el minimapa = Autopilot a esas coordenadas (`YAP`).
        onCellDoubleClick: (x, y) => void send({ type: "autopilotTo", x, y }),
      }}
      companion={companion}
      plusMenu={{
        claimable: selectClaimableBadge(state),
        // «Tienda» no es una ventana de la app: manda `.boutique` y el `ECK20` abre `PointsShopHost`.
        onOpenWindow: (id) =>
          id === "points-shop"
            ? void send({ type: "pointsShopOpen" })
            : openWindow(id),
        ...(assetsBaseUrl === undefined ? {} : { assetsBaseUrl }),
      }}
      frigostSearch={{
        visible: selectFrigostSearchVisible(
          state.map?.id ?? null,
          state.quests,
          lang,
        ),
        onSearch: () => void send({ type: "searchSpot" }),
      }}
      mapFights={{
        visible: state.world.mapScene.fightFlags.size > 0,
        onOpen: () => openWindow("fights"),
      }}
      menu={{
        availablePanels: [
          "character",
          "spells",
          "inventory",
          "jobs",
          "quests",
          "worldMap",
          "friends",
          "guild",
          "options",
        ],
        // «Opciones» es una ventana de `windowStore` (sprint 30, T7); el resto, de `panelStore`.
        onOpenPanel: (id) =>
          id === "options" ? toggleWindow("options") : togglePanel(id),
        heroes: {
          open: heroesPanel?.open ?? false,
          available: heroesPanel !== null,
          onToggle: () => heroesPanel?.setOpen(!heroesPanel.open),
        },
      }}
      quickBar={{
        tab,
        page,
        slots: selectQuickBar(state, fighting ? "spells" : tab, page),
        onTabChange: (next) => patchBar({ tab: next }),
        onPageChange: (next) => patchBar({ page: next }),
        onIntent: send,
        spellInfo,
        itemInfo,
        quickSetBlock,
        ...(assetsBaseUrl === undefined
          ? {}
          : {
              quickSetIcon: (icon: number) =>
                quickSetIconUrl(assetsBaseUrl, icon),
            }),
        ...(fighting
          ? {
              mode: "fight" as const,
              availability,
              controlledName:
                state.fight?.controlledId == null
                  ? null
                  : (state.fight.controlledInfo?.name ?? null),
              selfCastKey,
              onSpellActivate: (spellId: number) =>
                fightCommands.selectSpell(spellId, false),
              onSpellSelfCast: (spellId: number) =>
                fightCommands.selectSpell(spellId, true),
            }
          : {}),
      }}
    />
  );
}
