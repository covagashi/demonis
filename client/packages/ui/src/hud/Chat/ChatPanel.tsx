import type { ChatLine, IntentResult } from "@dc/game-core";
import { type ReactElement, useMemo, useRef, useState } from "react";

import { t } from "../../i18n";
import { chatPrefill } from "./bus";
import { ChatFilters, isGroupChecked } from "./ChatFilters";
import { ChatInput, type SayRequest } from "./ChatInput";
import { ChatLog } from "./ChatLog";
import styles from "./ChatPanel.module.css";
import { CHAT_GROUPS, type ChatGroupId } from "./groups";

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
  onSetChannel: (letter: string, on: boolean) => void;
  onPosition?: (x: number, y: number) => void;
  onInviteToParty?: (name: string) => void;
  onFightResult?: () => void;
  itemType?: (templateId: number) => string | undefined;
  /** Hora `[hh:mm]` en cada línea (ajuste local, apagado por defecto). */
  showTime?: boolean;
  /** Reloj inyectable (ms); por defecto `Date.now`. */
  now?: () => number;
  /** Ofrece el canal de administración (`/q`). */
  isAdmin?: boolean;
  defaultCollapsed?: boolean;
  /** Búsqueda abierta al montar (historias y pruebas). */
  defaultSearch?: string;
  /** Grupos locales (errores, eventos) ocultos al montar (historias). */
  defaultLocalHidden?: readonly ChatGroupId[];
  generalWarned?: boolean;
  onGeneralWarned?: () => void;
  onEscape?: () => void;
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
  onSetChannel,
  onPosition,
  onInviteToParty,
  onFightResult,
  itemType,
  showTime,
  now = Date.now,
  isAdmin = false,
  defaultCollapsed = false,
  defaultSearch,
  defaultLocalHidden,
  generalWarned,
  onGeneralWarned,
  onEscape,
}: ChatPanelProps): ReactElement {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [searchOpen, setSearchOpen] = useState(defaultSearch !== undefined);
  const [query, setQuery] = useState(defaultSearch ?? "");
  const [localHidden, setLocalHidden] = useState<ReadonlySet<ChatGroupId>>(
    () => new Set(defaultLocalHidden ?? []),
  );
  const [locals, setLocals] = useState<readonly LocalLine[]>([]);
  const [clearedBefore, setClearedBefore] = useState(-1);
  const seq = useRef(0);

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
    >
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
        onToggleCollapsed={() => setCollapsed((c) => !c)}
        onClear={() => {
          setClearedBefore(lastId);
          setLocals([]);
        }}
        {...(generalWarned === undefined ? {} : { generalWarned })}
        {...(onGeneralWarned === undefined ? {} : { onGeneralWarned })}
      />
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
          lines={merged}
          hiddenGroups={hiddenGroups}
          query={query}
          {...(ownName === undefined ? {} : { ownName })}
          {...(showTime === undefined ? {} : { showTime })}
          {...(itemType === undefined ? {} : { itemType })}
          {...(onPosition === undefined ? {} : { onPosition })}
          {...(onInviteToParty === undefined ? {} : { onInviteToParty })}
          {...(onFightResult === undefined ? {} : { onFightResult })}
          onWhisper={(name) => chatPrefill(sessionId, `/w ${name} `)}
        />
      )}
      <ChatInput
        sessionId={sessionId}
        onSay={onSay}
        onLocalError={addLocalError}
        connected={connected}
        isAdmin={isAdmin}
        {...(onEscape === undefined ? {} : { onEscape })}
      />
    </aside>
  );
}
