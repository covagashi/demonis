import type { ChatLine, ChatPart } from "@dc/game-core";
import { linePrefix } from "@dc/game-core";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  type CSSProperties,
  type ReactElement,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { type MenuEntry, useContextMenu } from "../../components/ContextMenu";
import { t } from "../../i18n";
import { useUiScale } from "../../scale";
import styles from "./ChatLog.module.css";
import {
  CHAT_GROUPS,
  type ChatGroupId,
  isLocalLine,
  lineColor,
  lineGroup,
  onGlass,
} from "./groups";
import { ItemLink } from "./ItemLink";

export interface ChatLogProps {
  sessionId: string;
  /** Líneas ya resueltas con `selectChatLines(state, lang)`. */
  lines: readonly ChatLine[];
  /** Grupos de filtro desmarcados. */
  hiddenGroups: ReadonlySet<ChatGroupId>;
  /** Búsqueda (sin distinguir mayúsculas); vacía no filtra. */
  query?: string;
  /** Nombre del personaje: su nombre no abre el menú. */
  ownName?: string;
  showTime?: boolean;
  /** Tipo del objeto en el lang, para el globo. */
  itemType?: (templateId: number) => string | undefined;
  onPosition?: (x: number, y: number) => void;
  onWhisper?: (name: string) => void;
  onInviteToParty?: (name: string) => void;
  /** Enlace «Combate terminado» (sprint 18, T6): reabre el último resultado de pelea. */
  onFightResult?: () => void;
  /** Enlace del aviso de ataque a un recaudador (sprint 49): abre la pestaña Recaudadores. */
  onGuildCollectors?: () => void;
}

/** Margen en unidades lógicas dentro del cual se considera que el registro está abajo. */
const BOTTOM_SLACK = 30;
const ROW_ESTIMATE = 18;

function partText(part: ChatPart): string {
  switch (part.t) {
    case "text":
    case "emote":
    case "think":
    case "fightResult":
    case "guildCollectors":
      return part.v;
    case "item":
      return `[${part.name}]`;
    case "pos":
      return `[${part.x},${part.y}]`;
  }
}

/** Texto plano de una línea, para la búsqueda. */
export function lineText(line: ChatLine): string {
  return `${line.senderName ?? ""} ${line.parts.map(partText).join("")}`;
}

function formatTime(at: number): string {
  const d = new Date(at);
  const two = (n: number): string => String(n).padStart(2, "0");
  return `[${two(d.getHours())}:${two(d.getMinutes())}]`;
}

/** Registro virtualizado del chat con altura de fila por medición. */
export function ChatLog({
  sessionId,
  lines,
  hiddenGroups,
  query = "",
  ownName,
  showTime = false,
  itemType,
  onPosition,
  onWhisper,
  onInviteToParty,
  onFightResult,
  onGuildCollectors,
}: ChatLogProps): ReactElement {
  const scale = useUiScale();
  const menu = useContextMenu();
  const scrollRef = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  const prevCount = useRef(0);
  const filterKey = useRef("");
  const [unseen, setUnseen] = useState(0);

  const q = query.trim().toLowerCase();
  const visible = lines.filter(
    (l) =>
      (isLocalLine(l) || !hiddenGroups.has(lineGroup(l))) &&
      (q === "" || lineText(l).toLowerCase().includes(q)),
  );

  const virtualizer = useVirtualizer({
    count: visible.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_ESTIMATE * scale,
    overscan: 8,
    initialRect: { width: 0, height: 240 * scale },
  });

  // Al cambiar la escala cambia el alto en px de cada fila: se vuelve a medir.
  // biome-ignore lint/correctness/useExhaustiveDependencies: scale no se lee aquí, pero su cambio obliga a medir
  useEffect(() => {
    virtualizer.measure();
  }, [scale, virtualizer]);

  const total = virtualizer.getTotalSize();
  // biome-ignore lint/correctness/useExhaustiveDependencies: total cambia al medir filas y obliga a re-pegarse al fondo
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const count = visible.length;
    const key = `${q}|${[...hiddenGroups].sort().join(",")}`;
    // Un cambio de filtros o de búsqueda reordena lo visible: no son mensajes nuevos.
    const added = key === filterKey.current ? count - prevCount.current : 0;
    filterKey.current = key;
    prevCount.current = count;
    if (el === null) return;
    if (stuck.current) {
      el.scrollTop = el.scrollHeight;
    } else if (added > 0) {
      setUnseen((n) => n + added);
    }
  }, [visible.length, total, q, hiddenGroups]);

  const onScroll = (): void => {
    const el = scrollRef.current;
    if (el === null) return;
    const atBottom =
      el.scrollHeight - el.scrollTop - el.clientHeight < BOTTOM_SLACK * scale;
    stuck.current = atBottom;
    if (atBottom) setUnseen(0);
  };

  const toBottom = (): void => {
    const el = scrollRef.current;
    if (el === null) return;
    stuck.current = true;
    el.scrollTop = el.scrollHeight;
    setUnseen(0);
  };

  const openSender = (name: string, x: number, y: number): void => {
    const entries: MenuEntry[] = [
      {
        id: "whisper",
        label: t("hud.chat.menu.whisper"),
        onSelect: () => onWhisper?.(name),
      },
      {
        id: "invite",
        label: t("hud.chat.menu.invite"),
        onSelect: () => onInviteToParty?.(name),
      },
    ];
    menu.openAt(x, y, entries, name);
  };

  const sender = (name: string): ReactElement =>
    name === ownName ? (
      <b className={styles.name}>{name}</b>
    ) : (
      <button
        type="button"
        className={`${styles.name} ${styles.nameLink}`}
        data-who={name}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          openSender(name, r.left, r.bottom);
        }}
      >
        {name}
      </button>
    );

  const renderPart = (part: ChatPart, key: number): ReactElement => {
    switch (part.t) {
      case "text": {
        const style: CSSProperties = {
          ...(part.color === undefined ? {} : { color: onGlass(part.color) }),
          ...(part.bold === true ? { fontWeight: "var(--fw-bold)" } : {}),
          ...(part.italic === true ? { fontStyle: "italic" } : {}),
          ...(part.underline === true ? { textDecoration: "underline" } : {}),
        };
        return (
          <span key={key} style={style}>
            {part.v}
          </span>
        );
      }
      case "emote":
      case "think":
        return (
          <span key={key} className={styles.em}>
            {part.v}
          </span>
        );
      case "fightResult":
        // Sprint 18, T6: botón que reabre el resultado; sin manejador, texto.
        return onFightResult === undefined ? (
          <span key={key}>{part.v}</span>
        ) : (
          <button
            key={key}
            type="button"
            className={styles.pos}
            title={t("hud.chat.fightResult")}
            onClick={onFightResult}
          >
            {part.v}
          </button>
        );
      case "guildCollectors":
        return onGuildCollectors === undefined ? (
          <span key={key}>{part.v}</span>
        ) : (
          <button
            key={key}
            type="button"
            className={styles.pos}
            title={t("hud.chat.guildCollectors")}
            onClick={onGuildCollectors}
          >
            {part.v}
          </button>
        );
      case "item":
        return (
          <ItemLink
            key={key}
            sessionId={sessionId}
            item={part}
            {...(itemType === undefined
              ? {}
              : { typeName: itemType(part.templateId) ?? "" })}
          />
        );
      case "pos":
        return (
          <button
            key={key}
            type="button"
            className={styles.pos}
            aria-label={t("hud.chat.position", { x: part.x, y: part.y })}
            onClick={() => onPosition?.(part.x, part.y)}
          >
            [{part.x},{part.y}]
          </button>
        );
    }
  };

  const renderLine = (line: ChatLine): ReactElement => {
    const name = line.senderName;
    const hasSender = name !== undefined && line.kind !== "error";
    let head: ReactElement | null = null;
    if (hasSender) {
      if (line.kind === "emote") {
        head = <>{sender(name)} </>;
      } else if (line.kind === "think") {
        head = (
          <>
            {sender(name)} {t("hud.chat.thinks")}{" "}
          </>
        );
      } else if (line.channel === "F" || line.channel === "T") {
        head = (
          <>
            {t(
              line.channel === "F"
                ? "hud.chat.whisperFrom"
                : "hud.chat.whisperTo",
            )}{" "}
            {sender(name)}:{" "}
          </>
        );
      } else {
        const prefix = linePrefix(line.channel, name);
        head = (
          <>
            {prefix === "" ? "" : `${prefix} `}
            {sender(name)}:{" "}
          </>
        );
      }
    }
    return (
      <>
        {showTime && (
          <span className={styles.time}>{formatTime(line.at)} </span>
        )}
        {head}
        {line.parts.map((part, i) => renderPart(part, i))}
      </>
    );
  };

  let emptyText: string | null = null;
  if (lines.length === 0) emptyText = t("hud.chat.empty");
  else if (visible.length === 0) {
    emptyText =
      hiddenGroups.size >= CHAT_GROUPS.length
        ? t("hud.chat.allHidden")
        : t("hud.chat.noMatch");
  }

  return (
    <div className={styles.wrap}>
      <div
        ref={scrollRef}
        className={styles.log}
        role="log"
        aria-live="polite"
        aria-label={t("hud.chat.log")}
        onScroll={onScroll}
      >
        {emptyText !== null ? (
          <div className={styles.empty}>{emptyText}</div>
        ) : (
          <div className={styles.inner} style={{ height: total }}>
            {virtualizer.getVirtualItems().map((row) => {
              const line = visible[row.index];
              if (line === undefined) return null;
              return (
                <p
                  key={line.id}
                  ref={virtualizer.measureElement}
                  data-index={row.index}
                  data-group={lineGroup(line)}
                  className={styles.row}
                  style={
                    {
                      transform: `translateY(${row.start}px)`,
                      "--line-color": `var(${lineColor(line)})`,
                    } as CSSProperties
                  }
                >
                  {renderLine(line)}
                </p>
              );
            })}
          </div>
        )}
      </div>
      {unseen > 0 && (
        <button type="button" className={styles.newMessages} onClick={toBottom}>
          {t("hud.chat.newMessages", { count: unseen })}
        </button>
      )}
    </div>
  );
}
