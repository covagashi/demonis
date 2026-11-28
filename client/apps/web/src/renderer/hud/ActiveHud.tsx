/**
 * Pegamento del HUD con la sesión activa (sprint 16, T6). Los componentes de `@dc/ui` son
 * presentacionales; aquí se leen los selectores de `@dc/game-core`, se despachan las intenciones
 * por `session.do` y se reparte el HUD entre los huecos de `GameLayout`: `ActiveHudLeft` (zona,
 * coordenadas y chat sobre el mundo) y `ActiveBanner` (HUD flotante: retrato, botones y barra).
 */

import {
  type ChatItemRef,
  COMPANION_MAX_LEVEL,
  COMPANION_MIN_LEVEL,
  companionSigns,
  createAchievementChatLocalizer,
  formatBinding,
  type LangData,
  type MinimapMarker,
  MOVABLE_BAR_MAX,
  QUICK_BAR_PAGE_SIZE,
  type QuickBarTab,
  quickSetBlocked,
  type SessionState,
  SMILEY_COUNT,
  selectApMp,
  selectBannerSheet,
  selectBuffItems,
  selectChatLines,
  selectChatNames,
  selectClaimableBadge,
  selectDisplayedHp,
  selectFrigostSearchVisible,
  selectIsMyTurn,
  selectMapInfo,
  selectMinimap,
  selectMovableBar,
  selectPlayedId,
  selectQuickBar,
  selectSpellBar,
  selectXpBar,
  type XpBar,
} from "@dc/game-core";
import {
  type BuffBarProps,
  ChatFeed,
  ChatPanel,
  chatPrefill,
  FloatingHud,
  getSettings,
  isTouchDevice,
  MovableBar,
  type MovableBarPlace,
  type PhoneMenuEntry,
  type QuickBarProps,
  quickSetIconUrl,
  setSetting,
  showItemSheet,
  subscribeChatDemand,
  t,
  useActiveSessionDo,
  useDeviceMode,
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
  useSyncExternalStore,
} from "react";
import { FightStatusHost } from "../fight/FightStatusHost";
import {
  closeFighterInfo,
  openFighterInfo,
  useFighterInfo,
} from "../fight/fighterInfoStore";
import { fightCommands, useFightUi } from "../fight/fightUi";
import { openFightResult } from "../fight/resultStore";
import { toggleTacticMode, useTacticMode } from "../fight/tacticStore";
import { useHeroesPanel } from "../heroes/HeroesHost";
import { useAchievementTexts } from "../panels/achievementTexts";
import { toggleGmConsole } from "../panels/GmToolsHost";
import { useItemIconResolver } from "../panels/itemIcons";
import { toggleMountWindow, useMountWindowOpen } from "../panels/MountHost";
import { togglePanel } from "../panels/panelStore";
import { spellAtlasCrop, useSpellIconAtlas } from "../panels/spellIcons";
import { openWindow, toggleWindow } from "../panels/windowStore";
import { useFightSettings } from "../settings/useFightSettings";
import {
  fullscreenAvailable,
  toggleFullscreen,
  useFullscreen,
} from "../shell/fullscreen";
import { censorLines, useCensor } from "./censor";
import { withDeferredSession } from "./deferredSession";
import { faceCandidates } from "./faceUrl";
import { mergeChatLines, recordFightLog, useFightLog } from "./fightLog";
import { setMapFlag, useMapFlag } from "./flagStore";
import { itemName, itemTypeName, spellBarInfo } from "./langLookup";
import { lastWhisperFrom } from "./lastWhisper";
import { useFaceUrl } from "./useFaceUrl";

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

/** Pone el foco en la entrada del chat abierto. */
function focusChatInput(): void {
  document
    .querySelector<HTMLInputElement>(
      '[data-hud="chat"] input[type="text"], [data-hud="chat"] input:not([type])',
    )
    ?.focus();
}

/**
 * Chat plegado (sprint 54, T5; `display.chatFolded`, por defecto sí): abrirlo desde el botón de la
 * columna o con `Intro` lo despliega y, pasado el repintado, enfoca la entrada.
 */
let focusAfterOpen = false;
function openChat(): void {
  if (getSettings().display.chatFolded) {
    focusAfterOpen = true;
    setSetting("display.chatFolded", false);
  } else focusChatInput();
}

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

/** Tope de objetos del botón «Objeto» del chat táctil. */
const LINKABLE_ITEMS_MAX = 40;

/** Zona y coordenadas arriba a la izquierda y chat abajo a la izquierda, sobre el mundo. */
function ActiveHudLeftBody({
  lang,
  assetsBaseUrl,
  state,
}: {
  lang: LangData;
  /** Base de `assets-out` para los iconos de las caritas (sprint 51). */
  assetsBaseUrl?: string;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  // Sprint 55 (T1): en el móvil el registro suelto enseña 3 líneas (maqueta v17 `.p-log`).
  const deviceMode = useDeviceMode();
  const phone = deviceMode === "phone";
  const touch = isTouchDevice(deviceMode);
  // Sprint 30 (T6a): ajustes de chat y de pelea desde el almacén de ajustes.
  const generalWarned = useSetting("chat.generalWarned");
  const showTime = useSetting("chat.timestamps");
  const chatOpacity = useSetting("chat.opacity");
  const chatFightInfo = useSetting("combat.chatFightInfo");
  const chatFolded = useSetting("display.chatFolded");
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
  // Sprint 54 (T5): `Intro` abre el chat (si está plegado) y enfoca la entrada.
  useShortcut(
    "focusChat",
    () => {
      // Un menú abierto (contextual o del mundo) se queda con `Intro`.
      if (document.querySelector('[role="menu"]') !== null) return false;
      openChat();
    },
    { context: "world" },
  );
  // Un susurro o un objeto para el chat plegado: se despliega y la entrada recibe la orden pendiente.
  useEffect(
    () =>
      subscribeChatDemand(() => {
        if (getSettings().display.chatFolded) openChat();
      }),
    [],
  );
  useEffect(() => {
    if (chatFolded || !focusAfterOpen) return;
    focusAfterOpen = false;
    focusChatInput();
  }, [chatFolded]);
  // Sprint 55 (T5): en móvil y tableta, tocar el mundo con el chat abierto lo cierra (sin Esc).
  useEffect(() => {
    if (!touch || chatFolded) return;
    const onDown = (event: PointerEvent): void => {
      if (event.target instanceof HTMLCanvasElement) {
        setSetting("display.chatFolded", true);
      }
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [touch, chatFolded]);
  // Sprint 18: los mensajes de pelea viven en el registro de la app y se mezclan por `at`.
  useEffect(() => {
    if (state !== null) recordFightLog(state, lang);
  }, [state, lang]);
  const fightLines = useFightLog(state?.sessionId ?? null, chatFightInfo);
  // `selectChatLines` memoiza cada línea resuelta: solo se rehace la lista.
  // Sprint 51 (H46): filtro de palabras (`chat.censorship`).
  // Sprint 63 (T8): traduce el aviso de logro desbloqueado del servidor.
  const achievementTexts = useAchievementTexts(assetsBaseUrl);
  const localizeAchievementChat = useMemo(
    () =>
      achievementTexts == null
        ? null
        : createAchievementChatLocalizer(achievementTexts),
    [achievementTexts],
  );
  const censor = useCensor(lang);
  const lines =
    state === null
      ? []
      : censorLines(
          (() => {
            const merged = mergeChatLines(
              selectChatLines(state, lang),
              fightLines,
            );
            return localizeAchievementChat === null
              ? merged
              : merged.map(localizeAchievementChat);
          })(),
          censor,
        );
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
  // Sprint 55 (T5): objetos del inventario para el botón «Objeto» del chat táctil.
  const inventoryItems = state?.inventory.items;
  const linkableItems = useCallback((): ChatItemRef[] => {
    const out: ChatItemRef[] = [];
    const seen = new Set<string>();
    for (const item of inventoryItems?.values() ?? []) {
      const effects = item.raw.split("~")[4] ?? "";
      const key = `${item.templateId}~${effects}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        templateId: item.templateId,
        name: itemName(lang, item.templateId) ?? `#${item.templateId}`,
        effects,
      });
      if (out.length >= LINKABLE_ITEMS_MAX) break;
    }
    return out;
  }, [inventoryItems, lang]);
  const onPosition = useCallback(
    (x: number, y: number) => {
      if (sessionId !== null) setMapFlag(sessionId, { x, y });
    },
    [sessionId],
  );
  if (state === null) return null;
  return (
    <>
      {chatFolded ? (
        <ChatFeed
          key={state.sessionId}
          lines={lines}
          channels={state.chat.channels}
          fighting={state.fight != null}
          {...(phone ? { maxLines: 3 } : {})}
        />
      ) : (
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
            onCommand={(command) =>
              command.command === "whois"
                ? send({ type: "whoIs", name: command.name })
                : send({ type: "playerState", state: command.command })
            }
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
            names={() => selectChatNames(state)}
            linkableItems={linkableItems}
            onClose={() => setSetting("display.chatFolded", true)}
            smileys={{
              count: SMILEY_COUNT,
              url: (n) =>
                assetsBaseUrl === undefined
                  ? null
                  : `${assetsBaseUrl}icons/smileys/${n}.svg`,
              onPick: (smiley) => void send({ type: "useSmiley", smiley }),
            }}
          />
        </div>
      )}
    </>
  );
}

export const ActiveHudLeft = withDeferredSession(ActiveHudLeftBody);

// Pestaña y página de la barra por sesión: cambiar de héroe no arrastra la vista del anterior. La
// comparten la barra del banner y la barra móvil (sprint 51: la misma pestaña, `Banner.as:3624`).
let barViews: Readonly<Record<string, BarView>> = {};
const barListeners = new Set<() => void>();
const subscribeBars = (l: () => void): (() => void) => {
  barListeners.add(l);
  return () => barListeners.delete(l);
};
const barsSnapshot = (): Readonly<Record<string, BarView>> => barViews;

function useBarView(
  sessionId: string,
): [BarView, (patch: Partial<BarView>) => void] {
  const views = useSyncExternalStore(subscribeBars, barsSnapshot, barsSnapshot);
  const patch = useCallback(
    (p: Partial<BarView>) => {
      barViews = {
        ...barViews,
        [sessionId]: { ...(barViews[sessionId] ?? DEFAULT_BAR), ...p },
      };
      for (const l of barListeners) l();
    },
    [sessionId],
  );
  return [views[sessionId] ?? DEFAULT_BAR, patch];
}

type QuickBarBase = Omit<
  QuickBarProps,
  "sessionId" | "tab" | "page" | "slots" | "onTabChange" | "onPageChange"
>;

/** Lo que comparten la barra del banner y la móvil: iconos, nombres y el modo pelea. */
function useQuickBarBase(
  state: SessionState | null,
  lang: LangData,
  assetsBaseUrl: string | undefined,
  now: () => number,
  send: ReturnType<typeof useActiveSessionDo>,
): {
  props: QuickBarBase | null;
  signIcon: (templateId: number) => string | null;
} {
  // Sprint 18: barra de hechizos de la entidad jugada.
  const { selfCastKey } = useFightSettings();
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

  const spellAtlas = useSpellIconAtlas(assetsBaseUrl ?? "");
  const spellInfo = useCallback<NonNullable<QuickBarProps["spellInfo"]>>(
    // Sprint 28, T4: `spellInfo` (lang o catálogo moderno); los modernos traen su icono suelto.
    (spellId, level) => {
      const info = spellBarInfo(lang, spellId, assetsBaseUrl ?? "", level);
      if (info === undefined) return undefined;
      if (assetsBaseUrl === undefined) {
        return { name: info.name, icon: null, ap: info.ap };
      }
      const icon =
        info.icon ??
        (info.atlasIconId === null
          ? null
          : spellAtlasCrop(spellAtlas, info.atlasIconId, info.colors));
      return { name: info.name, icon, ap: info.ap };
    },
    [lang, assetsBaseUrl, spellAtlas],
  );
  const signIcon = useItemIconResolver(lang, assetsBaseUrl ?? "");
  const items = state?.inventory.items;
  // Sprint 51 (H32): icono del objeto (atlas de `@dc/assets-runtime`) en lugar de las iniciales.
  const itemInfo = useCallback<NonNullable<QuickBarProps["itemInfo"]>>(
    (templateId) => {
      const name = itemName(lang, templateId);
      if (name === undefined) return undefined;
      let quantity = 0;
      for (const item of items?.values() ?? []) {
        if (item.templateId === templateId) quantity += item.quantity;
      }
      const icon = assetsBaseUrl === undefined ? null : signIcon(templateId);
      return { name, icon, ...(quantity > 0 ? { quantity } : {}) };
    },
    [lang, items, assetsBaseUrl, signIcon],
  );

  if (state === null) return { props: null, signIcon };
  const fighting = state.fight != null;
  return {
    signIcon,
    props: {
      onIntent: send,
      spellInfo,
      itemInfo,
      quickSetBlock: quickSetBlocked(state),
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
    },
  };
}

/**
 * HUD flotante (sprint 54, T2 y T4): retrato con medallas y ficha rápida, bonificaciones, grupo de
 * sistema, columna de botones con el menú «+», minimapa plegado y accesos rápidos.
 */
function ActiveBannerBody({
  lang,
  now = Date.now,
  assetsBaseUrl,
  state,
}: {
  lang: LangData;
  /** Base de `assets-out` para los iconos del menú «+» (sprint 27, T8). */
  assetsBaseUrl?: string;
  /** Reloj de la sesión (`Clock.now`): regeneración de vida. */
  now?: () => number;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const heroesPanel = useHeroesPanel();
  const mountOpen = useMountWindowOpen();
  const sessionId = state?.sessionId ?? "none";
  const [{ tab, page }, patchBar] = useBarView(sessionId);
  const flag = useMapFlag(sessionId);
  const clock = useTick(state?.stats?.regen?.msPerHp ?? null, now);
  const fightUi = useFightUi();
  const base = useQuickBarBase(state, lang, assetsBaseUrl, now, send);
  const signIcon = base.signIcon;
  const buffs = useBuffBar(state, lang, assetsBaseUrl);
  // «Sonido» del grupo de sistema: silencio general, los dos ajustes de la sección Sonido de Opciones.
  const muteMusic = useSetting("audio.muteMusic");
  const muteSounds = useSetting("audio.muteSounds");
  // Rueda de hechizos (sprint 54, T3): con el ajuste activo, `toggleSpellWheel` la abre y la cierra.
  const wheelEnabled = useSetting("display.spellWheel");
  // Nombre del mapa y minimapa (sprint 54, T6): `display.showCoords` y `display.minimapOpen`, y `N`.
  const showCoords = useSetting("display.showCoords");
  const minimapOpen = useSetting("display.minimapOpen");
  const chatFolded = useSetting("display.chatFolded");
  const [wheelOpen, setWheelOpen] = useState(false);
  const [quickItemsOpen, setQuickItemsOpen] = useState(false);
  const mapId = state?.map?.id ?? null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: el cambio de mapa o inicio de pelea pliega los objetos rápidos
  useEffect(() => {
    setQuickItemsOpen(false);
  }, [mapId, state?.fight != null]);
  // Sprint 55 (T1): fila «Combate» y pantalla completa del menú del móvil.
  const showGrid = useSetting("display.showGrid");
  const tactic = useTacticMode(sessionId);
  const fighterInfoOpen = useFighterInfo(sessionId) !== null;
  const fullscreen = useFullscreen();
  const shortcuts = useSetting("shortcuts");
  const minimapKey = shortcuts.toggleMinimap?.main;
  const slotKeys = useMemo(
    () =>
      Array.from({ length: 10 }, (_, i) => {
        const main = shortcuts[`quickSlot${i + 1}`]?.main;
        return main === null || main === undefined ? null : formatBinding(main);
      }),
    [shortcuts],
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
    "toggleMinimap",
    () => {
      setSetting("display.minimapOpen", !getSettings().display.minimapOpen);
    },
    { context: "world" },
  );
  useShortcut(
    "toggleSpellWheel",
    () => {
      if (!wheelEnabled || state === null) return false;
      setWheelOpen((open) => !open);
    },
    { context: "world" },
  );
  useShortcut(
    "toggleQuickItems",
    () => {
      if (state === null || state.fight != null) return false;
      setQuickItemsOpen((open) => !open);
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

  // Sprint 63 (T3): la cara se prueba (cara del gfx, retrato moderno, cara de la clase).
  const character = state?.character ?? null;
  const faceUrl = useFaceUrl(
    assetsBaseUrl === undefined || character === null
      ? null
      : faceCandidates(assetsBaseUrl, character),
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
  const stats = state.stats;
  // Banderas de los miembros del grupo del último `IH` (`MiniMap.as:176-183`). Las del fénix
  // (sin tipo en el `IH` de Demonis) no salen en el minimapa del Flash, solo en el mapa del mundo.
  const markers: MinimapMarker[] = (state.highlights ?? []).flatMap((h) =>
    h.kind === "group"
      ? [{ x: h.x, y: h.y, kind: "group" as const, label: h.label }]
      : [],
  );
  if (flag !== null) markers.unshift({ x: flag.x, y: flag.y, kind: "flag" });
  const cells = selectMinimap(state, lang, markers);
  const phoneFight = fighting
    ? phoneFightEntries(state, {
        tactic,
        showGrid,
        fighterInfoOpen,
        onLeave: () => void send({ type: "leaveFight" }),
      })
    : undefined;
  let unread = 0;
  for (const count of state.chat.unread.values()) unread += count;
  return (
    <FloatingHud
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
      faceUrl={faceUrl}
      mpCost={
        fighting && fightUi.sessionId === state.sessionId
          ? fightUi.pathCost
          : null
      }
      mapTitle={{
        info: selectMapInfo(state, lang),
        showCoords,
        ...(minimapKey === null || minimapKey === undefined
          ? {}
          : { keyLabel: formatBinding(minimapKey) }),
      }}
      minimap={{
        cells,
        open: minimapOpen,
        onToggle: () =>
          setSetting("display.minimapOpen", !getSettings().display.minimapOpen),
        // Sprint 29 T3: doble clic en el minimapa = Autopilot a esas coordenadas (`YAP`).
        onCellDoubleClick: (x, y) => void send({ type: "autopilotTo", x, y }),
      }}
      // Sprint 29 (revisión final): Autopilot en curso, con «Cancelar» (`YAC`).
      autopilot={{
        active: state.demonis.autopilot.active,
        target: state.demonis.autopilot.target,
        onCancel: () => void send({ type: "autopilotCancel" }),
      }}
      companion={companion}
      {...(buffs === null ? {} : { buffs })}
      // Sprint 54 (T7): retos y efectos del jugado arriba de la columna de estado.
      {...(fighting
        ? {
            fightStatus: (
              <FightStatusHost
                lang={lang}
                assetsBaseUrl={assetsBaseUrl ?? ""}
                now={now}
              />
            ),
          }
        : {})}
      system={{
        onToggleOptions: () => toggleWindow("options"),
        muted: muteMusic && muteSounds,
        onToggleMute: () => {
          const next = !(muteMusic && muteSounds);
          setSetting("audio.muteMusic", next);
          setSetting("audio.muteSounds", next);
        },
        // Mismo efecto que «Desconectar» de Opciones (`OptionsHost`), con su diálogo de confirmación.
        ...(state.phase === "world"
          ? { onExit: () => void send({ type: "disconnect" }) }
          : {}),
      }}
      // Sprint 54 (T5): el botón pliega y despliega el chat; el contador cuenta lo no leído mientras
      // está plegado y se pone a 0 al abrirlo.
      chat={{
        unread: chatFolded ? unread : 0,
        onOpen: () => {
          if (chatFolded) {
            for (const tab of state.chat.unread.keys()) {
              void send({ type: "readChatTab", tab });
            }
            openChat();
          } else setSetting("display.chatFolded", true);
        },
      }}
      plusMenu={{
        claimable: selectClaimableBadge(state),
        // «Tienda» no es una ventana de la app: manda `.boutique` y el `ECK20` abre `PointsShopHost`.
        onOpenWindow: (id) =>
          id === "points-shop"
            ? void send({ type: "pointsShopOpen" })
            : openWindow(id),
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
        count: state.world.mapScene.fightFlags.size,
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
        mount: { open: mountOpen, onToggle: toggleMountWindow },
      }}
      quickItems={{
        open: quickItemsOpen,
        onToggle: () => {
          setQuickItemsOpen((open) => {
            if (!open) patchBar({ tab: "items" });
            return !open;
          });
        },
        onClose: () => setQuickItemsOpen(false),
        shortcutLabel: "Alt+O",
        slots: selectQuickBar(state, "items", page),
      }}
      quickBar={{
        ...base.props,
        onIntent: send,
        tab,
        page,
        slots: selectQuickBar(state, fighting ? "spells" : tab, page),
        slotKeys,
        onTabChange: (next) => patchBar({ tab: next }),
        onPageChange: (next) => patchBar({ page: next }),
        // Primera casilla fija: el arma (desde la T7 del sprint 54, el único botón del arma).
        ...(fighting &&
        state.fight?.phase === "active" &&
        !state.fight.spectator &&
        fightUi.sessionId === state.sessionId
          ? {
              weapon: {
                active: fightUi.mode.kind === "weapon",
                myTurn: selectIsMyTurn(state),
                onActivate: () => fightCommands.toggleWeapon(),
              },
              selectedSpellId:
                fightUi.mode.kind === "spell" ? fightUi.mode.spellId : null,
            }
          : {}),
      }}
      spellWheel={{
        open: wheelEnabled && wheelOpen,
        onClose: () => setWheelOpen(false),
      }}
      phoneMenu={{
        ...(phoneFight === undefined ? {} : { fight: phoneFight }),
        // Sprint 55 (T6): la consola de MJ (tecla `openConsole`) en el menú del móvil, solo para MJ.
        ...(state.phase === "world" && state.account?.isGm === true
          ? { console: { onToggle: toggleGmConsole } }
          : {}),
        ...(fullscreenAvailable()
          ? {
              fullscreen: {
                active: fullscreen,
                onToggle: () => toggleFullscreen(),
              },
            }
          : {}),
      }}
    />
  );
}

export const ActiveBanner = withDeferredSession(ActiveBannerBody);

/**
 * Fila «Combate» del menú del móvil (sprint 55, T1): las mismas acciones que la fila de «Abandonar»
 * del PC (`FightOptionsButton`, `LeaveButton`): abandonar (con su confirmación), modo táctico,
 * rejilla e información de los luchadores (la ficha del jugado o, al espectador, la del turno; solo
 * en el turno, como en el PC).
 */
function phoneFightEntries(
  state: SessionState,
  {
    tactic,
    showGrid,
    fighterInfoOpen,
    onLeave,
  }: {
    tactic: boolean;
    showGrid: boolean;
    fighterInfoOpen: boolean;
    onLeave: () => void;
  },
): PhoneMenuEntry[] {
  const fight = state.fight;
  if (fight == null) return [];
  const sessionId = state.sessionId;
  const entries: PhoneMenuEntry[] = [];
  if (!fight.spectator) {
    entries.push({
      id: "fight-leave",
      icon: "flag",
      label: t("fight.placement.leave"),
      confirm: {
        title: t("fight.placement.leaveTitle"),
        description: t("fight.placement.leaveText"),
        confirmLabel: t("fight.placement.leave"),
      },
      onSelect: onLeave,
    });
  }
  entries.push(
    {
      id: "fight-tactic",
      icon: "tactic",
      label: t("fight.options.tactic"),
      pressed: tactic,
      keepOpen: true,
      onSelect: () => toggleTacticMode(sessionId),
    },
    {
      id: "fight-grid",
      icon: "grid",
      label: t("fight.options.grid"),
      pressed: showGrid,
      keepOpen: true,
      onSelect: () => setSetting("display.showGrid", !showGrid),
    },
  );
  const infoTarget =
    selectPlayedId(state) ?? fight.turn?.actorId ?? fight.turnOrder[0] ?? null;
  if (fight.phase === "active" && infoTarget !== null) {
    entries.push({
      id: "fight-info",
      icon: "info",
      label: t("fight.options.info"),
      pressed: fighterInfoOpen,
      onSelect: () =>
        fighterInfoOpen
          ? closeFighterInfo(sessionId)
          : openFighterInfo(sessionId, infoTarget),
    });
  }
  return entries;
}

/** Lo que se guarda de la barra móvil por servidor y personaje (`MovableBarCoord` del Flash). */
interface MovableBarSaved {
  place: MovableBarPlace | null;
  collapsed: boolean;
}
type MovableBarStore = Record<string, Record<string, MovableBarSaved>>;
const MOVABLE_KEY = "ui.movableBar";
const MOVABLE_SLOT_IDS = Array.from(
  { length: MOVABLE_BAR_MAX },
  (_, i) => `movableSlot${i + 1}`,
);

function cleanPlace(v: unknown): MovableBarPlace | null {
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  return typeof o.x === "number" &&
    typeof o.y === "number" &&
    typeof o.vertical === "boolean"
    ? { x: o.x, y: o.y, vertical: o.vertical }
    : null;
}

/**
 * Barra móvil de accesos rápidos (sprint 51, H31): `display.movableBar` la muestra (y el atajo
 * `toggleMovableBar`, `KeyManager.as:634-637`), `display.movableBarSize` da los huecos y la
 * posición y el plegado se guardan por personaje en `ui.movableBar`. En pelea sigue visible
 * (`Banner.as:2490-2493`). `movableSlot1`..`16` (`MOVABLEBAR_SH0`..`15`) activan sus huecos.
 */
function ActiveMovableBarBody({
  lang,
  now = Date.now,
  assetsBaseUrl,
  state,
}: {
  lang: LangData;
  assetsBaseUrl?: string;
  now?: () => number;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const shown = useSetting("display.movableBar");
  const size = useSetting("display.movableBarSize");
  const sessionId = state?.sessionId ?? "none";
  const [{ tab }, patchBar] = useBarView(sessionId);
  const base = useQuickBarBase(state, lang, assetsBaseUrl, now, send);
  const serverId = state?.account?.selectedServerId ?? 0;
  const charId = state?.character?.id ?? null;
  const [saved, setSaved] = useState<MovableBarSaved>({
    place: null,
    collapsed: false,
  });
  useEffect(() => {
    setSaved({ place: null, collapsed: false });
    const store = window.dc?.store;
    if (store === undefined || charId === null) return;
    let live = true;
    void store
      .get<MovableBarStore>(MOVABLE_KEY)
      .then((raw) => {
        const entry = raw?.[String(serverId)]?.[String(charId)];
        if (!live || entry === undefined) return;
        setSaved({
          place: cleanPlace(entry.place),
          collapsed: entry.collapsed === true,
        });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [serverId, charId]);
  const persist = (next: MovableBarSaved): void => {
    setSaved(next);
    const store = window.dc?.store;
    if (store === undefined || charId === null) return;
    void store
      .get<MovableBarStore>(MOVABLE_KEY)
      .catch(() => undefined)
      .then((raw) => {
        const all: MovableBarStore = { ...(raw ?? {}) };
        all[String(serverId)] = {
          ...(all[String(serverId)] ?? {}),
          [String(charId)]: next,
        };
        return store.set(MOVABLE_KEY, all);
      })
      .catch(() => undefined);
  };

  useShortcut(
    "toggleMovableBar",
    () => {
      setSetting("display.movableBar", !getSettings().display.movableBar);
    },
    { context: "world" },
  );
  const fighting = state?.fight != null;
  const barTab = fighting ? "spells" : tab;
  const slots =
    state === null || saved.collapsed
      ? []
      : selectMovableBar(state, barTab, size);
  useShortcuts(
    MOVABLE_SLOT_IDS,
    (id) => {
      if (state === null || !shown) return false;
      const slot = slots[Number(id.slice("movableSlot".length)) - 1];
      const content = slot?.content;
      if (content == null) return false;
      if (content.kind === "spell") {
        if (state.fight?.phase !== "active") return false;
        fightCommands.selectSpell(content.spellId, false);
        return;
      }
      if (content.kind !== "quickSet" || quickSetBlocked(state) !== null) {
        return false;
      }
      void send({ type: "quickSetEquip", index: content.index - 1 });
    },
    { context: "world" },
  );

  if (
    state === null ||
    base.props === null ||
    !shown ||
    state.phase !== "world"
  )
    return null;
  return (
    <MovableBar
      key={state.sessionId}
      bar={{
        ...base.props,
        onIntent: send,
        sessionId: state.sessionId,
        tab: barTab,
        page: 1,
        slots,
        onTabChange: (next) => patchBar({ tab: next }),
        onPageChange: () => undefined,
      }}
      place={saved.place}
      onPlace={(place) => persist({ ...saved, place })}
      onToggleCollapsed={() =>
        persist({ ...saved, collapsed: !saved.collapsed })
      }
    />
  );
}

export const ActiveMovableBar = withDeferredSession(ActiveMovableBarBody);

/**
 * Objetos de bonificación para la columna de estado del HUD (sprint 53, H76; `Buff.as`):
 * `display.buffBar` los muestra (y el atajo `toggleBuffs`, `KeyManager.as:630-632`). Pulsar un
 * objeto abre su ficha (`BuffInfos`). En pelea no se pintan: el borde derecho es de la línea de
 * turnos. `null` = nada que pintar.
 */
function useBuffBar(
  state: SessionState | null,
  lang: LangData,
  assetsBaseUrl: string | undefined,
): Omit<BuffBarProps, "sessionId"> | null {
  const shown = useSetting("display.buffBar");
  const iconFor = useItemIconResolver(lang, assetsBaseUrl ?? "");
  useShortcut(
    "toggleBuffs",
    () => {
      setSetting("display.buffBar", !getSettings().display.buffBar);
    },
    { context: "world" },
  );
  const items = useMemo(
    () => (state === null ? [] : selectBuffItems(state)),
    [state],
  );
  if (
    state === null ||
    !shown ||
    state.phase !== "world" ||
    state.fight != null
  ) {
    return null;
  }
  return {
    entries: items.map((item) => ({
      guid: item.guid,
      name: itemName(lang, item.templateId) ?? `#${item.templateId}`,
      iconUrl: assetsBaseUrl === undefined ? null : iconFor(item.templateId),
      position: item.position,
      quantity: item.quantity,
    })),
    onOpen: (guid) => {
      const item = items.find((i) => i.guid === guid);
      if (item === undefined) return;
      showItemSheet({
        templateId: item.templateId,
        effects: item.effects,
        quantity: item.quantity,
        rarity: item.rarity.tier,
      });
    },
  };
}
