import {
  type ChatItemRef,
  type ChatLine,
  type ChatTab,
  type IntentResult,
  privateTab,
  privateTabName,
  tabForChannel,
} from "@dc/game-core";
import {
  type CSSProperties,
  type ReactElement,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { isTouchDevice, useDeviceMode } from "../../device";
import { t } from "../../i18n";
import { useShortcut } from "../../shortcuts/useShortcut";
import { HudIcon, RoundButton } from "../RoundButton";
import { chatPrefill } from "./bus";
import { ChatFilters, isGroupChecked } from "./ChatFilters";
import {
  type ChatCommand,
  ChatInput,
  type ChatSmileys,
  type SayRequest,
} from "./ChatInput";
import { ChatLog } from "./ChatLog";
import styles from "./ChatPanel.module.css";
import { ChatTabs } from "./ChatTabs";
import { CHAT_GROUPS, type ChatGroupId, isLocalLine } from "./groups";
import { chatPanelBox, useKeyboardBox } from "./keyboard";

export interface ChatPanelProps {
  sessionId: string;
  /** `selectChatLines(state, lang)`. */
  lines: readonly ChatLine[];
  /** Letras de canal activas (`state.chat.channels`). */
  channels: string;
  ownName?: string;
  /** Sin conexión: entrada deshabilitada. */
  connected?: boolean;
  onSay: (request: SayRequest) => IntentResult;
  /** `/whois`, `/whoami`, `/away` e `/invisible` (sprint 52). */
  onCommand?: (command: ChatCommand) => IntentResult;
  onSetChannel: (letter: string, on: boolean) => void;
  onPosition?: (x: number, y: number) => void;
  onInviteToParty?: (name: string) => void;
  onFightResult?: () => void;
  /** Enlace del aviso de ataque a un recaudador (sprint 49). */
  onGuildCollectors?: () => void;
  itemType?: (templateId: number) => string | undefined;
  /** Hora `[hh:mm]` en cada línea (ajuste local, apagado por defecto). */
  showTime?: boolean;
  /** Reloj inyectable (ms); por defecto `Date.now`. */
  now?: () => number;
  /** Ofrece el canal de administración (`/q`). */
  isAdmin?: boolean;
  defaultCollapsed?: boolean;
  /** Tamaño al montar (historias y pruebas); `defaultCollapsed` manda sobre él. */
  defaultSize?: ChatSize;
  /** Búsqueda abierta al montar (historias y pruebas). */
  defaultSearch?: string;
  /** Grupos locales (errores, eventos) ocultos al montar (historias). */
  defaultLocalHidden?: readonly ChatGroupId[];
  generalWarned?: boolean;
  onGeneralWarned?: () => void;
  onEscape?: () => void;
  /** Conversaciones privadas abiertas (`[...state.chat.privates.keys()]`), una pestaña cada una. */
  privates?: readonly string[];
  /** No leídos por pestaña (`state.chat.unread`). */
  unread?: ReadonlyMap<string, number>;
  /** Último envío por canal (`state.chat.lastSendAt`), para el antiflood local. */
  lastSent?: Readonly<Record<string, number>>;
  /** Intención `readChatTab`: la pestaña activa se marca leída. */
  onReadTab?: (tab: ChatTab) => void;
  /** Intención `closePrivateChat` (`x` de la pestaña). */
  onClosePrivate?: (name: string) => void;
  /** Pestaña inicial (historias y pruebas). */
  defaultTab?: ChatTab;
  /** Sprint 51: nombres del autocompletado y selector de caritas (`ChatInput`). */
  names?: () => Iterable<string>;
  smileys?: ChatSmileys;
  /** Sprint 55 (T5): objetos del botón «Objeto» de la barra táctil (ver `ChatInput`). */
  linkableItems?: () => readonly ChatItemRef[];
  /** Sprint 55 (T5): el ✕ de cristal del panel en móvil y tableta (cierra el chat). */
  onClose?: () => void;
}

const NO_UNREAD: ReadonlyMap<string, number> = new Map();

/** Tamaños del chat flotante: plegado, normal (390 por 320) y grande (390 por 560). */
export type ChatSize = "min" | "normal" | "max";

/** ¿Pertenece la línea a la pestaña? Las locales (errores de envío) salen en todas. */
function inTab(line: ChatLine, tab: ChatTab): boolean {
  if (isLocalLine(line)) return true;
  const name = privateTabName(tab);
  if (name !== null) {
    const own = line.senderName?.toLowerCase() === name.toLowerCase();
    return (
      own &&
      (line.kind === "whisperFrom" ||
        line.kind === "whisperTo" ||
        line.kind === "error")
    );
  }
  if (tab === "general") return true;
  if (line.kind === "guild") return tab === "guild";
  return (
    (line.kind === "message" ||
      line.kind === "emote" ||
      line.kind === "think") &&
    tabForChannel(line.channel) === tab
  );
}

/** Destino de `BM` de una pestaña: letra de canal o nombre; `undefined` en general. */
function tabTarget(tab: ChatTab): string | undefined {
  const name = privateTabName(tab);
  if (name !== null) return name;
  switch (tab) {
    case "party":
      return "$";
    case "guild":
      return "%";
    case "trade":
      return ":";
    case "recruit":
      return "?";
    default:
      return undefined;
  }
}

interface LocalLine {
  afterId: number;
  line: ChatLine;
}

/**
 * Chat flotante de 390 por 320 unidades (sprint 16, T5), colocado abajo a la izquierda del
 * contenedor del mundo (a 10 del borde y 10 sobre el banner).
 */
export function ChatPanel({
  sessionId,
  lines,
  channels,
  ownName,
  connected = true,
  onSay,
  onCommand,
  onSetChannel,
  onPosition,
  onInviteToParty,
  onFightResult,
  onGuildCollectors,
  itemType,
  showTime,
  now = Date.now,
  isAdmin = false,
  defaultCollapsed = false,
  defaultSize = "normal",
  defaultSearch,
  defaultLocalHidden,
  generalWarned,
  onGeneralWarned,
  onEscape,
  privates = [],
  unread = NO_UNREAD,
  lastSent,
  onReadTab,
  onClosePrivate,
  defaultTab = "general",
  names,
  smileys,
  linkableItems,
  onClose,
}: ChatPanelProps): ReactElement {
  // Sprint 55 (T5): en móvil y tableta el panel sube con el teclado del sistema (`visualViewport`).
  const touch = isTouchDevice(useDeviceMode());
  const keyboard = useKeyboardBox(touch);
  const panelBox = keyboard === null ? null : chatPanelBox(keyboard);
  useEffect(() => {
    if (keyboard === null) return;
    const root = document.documentElement;
    root.dataset.keyboard = "open";
    return () => {
      delete root.dataset.keyboard;
    };
  }, [keyboard]);
  // Sprint 51 (H33): plegado, normal o grande (`MINI` y `MAXI`, `Banner.as:2870-2883`).
  const [size, setSize] = useState<ChatSize>(
    defaultCollapsed ? "min" : defaultSize,
  );
  const collapsed = size === "min";
  useShortcut(
    "chatMinimize",
    () => setSize((s) => (s === "max" ? "normal" : "min")),
    { context: "world" },
  );
  useShortcut(
    "chatMaximize",
    () => setSize((s) => (s === "min" ? "normal" : "max")),
    { context: "world" },
  );
  const [searchOpen, setSearchOpen] = useState(defaultSearch !== undefined);
  const [query, setQuery] = useState(defaultSearch ?? "");
  const [localHidden, setLocalHidden] = useState<ReadonlySet<ChatGroupId>>(
    () => new Set(defaultLocalHidden ?? []),
  );
  const [locals, setLocals] = useState<readonly LocalLine[]>([]);
  const [clearedBefore, setClearedBefore] = useState(-1);
  const seq = useRef(0);
  const [wanted, setWanted] = useState<ChatTab>(defaultTab);
  // Una pestaña privada cerrada (o aún sin crear) cae a general; el nombre toma la grafía abierta.
  const wantedName = privateTabName(wanted);
  const openName =
    wantedName === null
      ? undefined
      : privates.find((n) => n.toLowerCase() === wantedName.toLowerCase());
  const tab: ChatTab =
    wantedName === null
      ? wanted
      : openName === undefined
        ? "general"
        : privateTab(openName);
  const activeUnread = unread.get(tab) ?? 0;
  useEffect(() => {
    if (activeUnread > 0) onReadTab?.(tab);
  }, [tab, activeUnread, onReadTab]);

  const lastId = lines[lines.length - 1]?.id ?? -1;

  const merged = useMemo(() => {
    const shown = lines.filter((l) => l.id > clearedBefore);
    if (locals.length === 0) return shown;
    const out: ChatLine[] = [];
    const placed = new Set<LocalLine>();
    for (const l of locals) {
      if (l.afterId < (shown[0]?.id ?? Number.POSITIVE_INFINITY)) {
        out.push(l.line);
        placed.add(l);
      }
    }
    for (const line of shown) {
      out.push(line);
      for (const l of locals) {
        if (!placed.has(l) && l.afterId === line.id) {
          out.push(l.line);
          placed.add(l);
        }
      }
    }
    for (const l of locals) if (!placed.has(l)) out.push(l.line);
    return out;
  }, [lines, locals, clearedBefore]);

  const visible = useMemo(
    () => merged.filter((line) => inTab(line, tab)),
    [merged, tab],
  );

  const hiddenGroups = useMemo(() => {
    const set = new Set<ChatGroupId>();
    for (const g of CHAT_GROUPS) {
      if (!isGroupChecked(g, channels, localHidden)) set.add(g.id);
    }
    return set;
  }, [channels, localHidden]);

  const addLocalError = (message: string): void => {
    seq.current += 1;
    const line: ChatLine = {
      id: -seq.current,
      at: now(),
      channel: "",
      kind: "error",
      parts: [{ t: "text", v: message }],
    };
    setLocals((prev) => [...prev, { afterId: lastId, line }]);
  };

  return (
    <aside
      className={styles.panel}
      aria-label={t("hud.chat")}
      data-collapsed={collapsed}
      data-size={size}
      data-touch={touch || undefined}
      data-keyboard={panelBox === null ? undefined : "open"}
      style={
        panelBox === null
          ? undefined
          : ({
              "--kb-top": `${panelBox.top}px`,
              "--kb-height": `${panelBox.height}px`,
            } as CSSProperties)
      }
    >
      {touch && onClose !== undefined && (
        <RoundButton
          size="s"
          className={styles.closeButton}
          aria-label={t("hud.chat.closePanel")}
          data-part="close-panel"
          onClick={onClose}
        >
          <HudIcon name="close" />
        </RoundButton>
      )}
      <ChatTabs
        privates={privates}
        unread={unread}
        active={tab}
        onSelect={setWanted}
        onClose={(name) => {
          if (wantedName?.toLowerCase() === name.toLowerCase())
            setWanted("general");
          onClosePrivate?.(name);
        }}
        channels={channels}
        onSetChannel={onSetChannel}
        maximize={{
          on: size === "max",
          onToggle: () => setSize((s) => (s === "max" ? "normal" : "max")),
        }}
      />
      {panelBox === null && (
        <ChatFilters
          channels={channels}
          localHidden={localHidden}
          onToggleLocal={(group) =>
            setLocalHidden((prev) => {
              const next = new Set(prev);
              if (next.has(group)) next.delete(group);
              else next.add(group);
              return next;
            })
          }
          onSetChannel={onSetChannel}
          searchOpen={searchOpen}
          onToggleSearch={() => {
            setSearchOpen((open) => !open);
            setQuery("");
          }}
          collapsed={collapsed}
          onToggleCollapsed={() =>
            setSize((s) => (s === "min" ? "normal" : "min"))
          }
          onClear={() => {
            setClearedBefore(lastId);
            setLocals([]);
          }}
          {...(generalWarned === undefined ? {} : { generalWarned })}
          {...(onGeneralWarned === undefined ? {} : { onGeneralWarned })}
        />
      )}
      {!collapsed && searchOpen && (
        <div className={styles.search}>
          <input
            className={styles.searchField}
            value={query}
            placeholder={t("hud.chat.searchField")}
            aria-label={t("hud.chat.searchField")}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      )}
      {!collapsed && (
        <ChatLog
          sessionId={sessionId}
          lines={visible}
          hiddenGroups={hiddenGroups}
          query={query}
          {...(ownName === undefined ? {} : { ownName })}
          {...(showTime === undefined ? {} : { showTime })}
          {...(itemType === undefined ? {} : { itemType })}
          {...(onPosition === undefined ? {} : { onPosition })}
          {...(onInviteToParty === undefined ? {} : { onInviteToParty })}
          {...(onFightResult === undefined ? {} : { onFightResult })}
          {...(onGuildCollectors === undefined ? {} : { onGuildCollectors })}
          onWhisper={(name) => chatPrefill(sessionId, `/w ${name} `)}
        />
      )}
      <ChatInput
        sessionId={sessionId}
        onSay={(request) => {
          const result = onSay(request);
          // Un susurro desde la barra o `/w` lleva a su conversación.
          if (result.ok && request.channel.length > 1) {
            setWanted(privateTab(request.channel));
          }
          return result;
        }}
        {...(onCommand === undefined ? {} : { onCommand })}
        target={tabTarget(tab)}
        onChannelChange={(dest) => {
          const next = tabForChannel(dest);
          setWanted(
            next === "general" || tabTarget(next) === dest ? next : "general",
          );
        }}
        {...(lastSent === undefined ? {} : { lastSent })}
        now={now}
        onLocalError={addLocalError}
        connected={connected}
        isAdmin={isAdmin}
        {...(onEscape === undefined ? {} : { onEscape })}
        {...(names === undefined ? {} : { names })}
        {...(smileys === undefined ? {} : { smileys })}
        {...(linkableItems === undefined ? {} : { linkableItems })}
      />
    </aside>
  );
}
