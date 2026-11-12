import type { ChatLine, ChatPart } from "@dc/game-core";
import { linePrefix } from "@dc/game-core";
import {
  type CSSProperties,
  type ReactElement,
  useEffect,
  useRef,
  useState,
} from "react";

import { t } from "../../i18n";
import { isGroupChecked } from "../Chat/ChatFilters";
import { CHAT_GROUPS, lineColor, lineGroup, onGlass } from "../Chat/groups";
import styles from "./ChatFeed.module.css";

export interface ChatFeedProps {
  /** Líneas ya resueltas (`selectChatLines` mezcladas con las de pelea). */
  lines: readonly ChatLine[];
  /** Letras de canal activas (`state.chat.channels`): los grupos desmarcados no salen. */
  channels: string;
  /** En pelea sube sobre la fila de «Abandonar» (`bottom 136`). */
  fighting?: boolean;
  /** Líneas visibles a la vez; 6 por defecto. */
  maxLines?: number;
  /** Tiempo de vida de cada línea en ms; 9000 por defecto. */
  lifetimeMs?: number;
}

interface Shown {
  key: number;
  line: ChatLine;
}

const EMPTY_SET: ReadonlySet<never> = new Set();

function renderPart(part: ChatPart, key: number): ReactElement {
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
      return <i key={key}>{part.v}</i>;
    case "fightResult":
    case "guildCollectors":
      return <span key={key}>{part.v}</span>;
    case "item":
      return <span key={key}>[{part.name}]</span>;
    case "pos":
      return (
        <span key={key}>
          [{part.x},{part.y}]
        </span>
      );
  }
}

function renderHead(line: ChatLine): ReactElement | null {
  const name = line.senderName;
  if (name === undefined || line.kind === "error") return null;
  if (line.kind === "emote") return <b>{name} </b>;
  if (line.kind === "think") {
    return (
      <>
        <b>{name}</b> {t("hud.chat.thinks")}{" "}
      </>
    );
  }
  if (line.channel === "F" || line.channel === "T") {
    return (
      <>
        {t(
          line.channel === "F" ? "hud.chat.whisperFrom" : "hud.chat.whisperTo",
        )}{" "}
        <b>{name}</b>:{" "}
      </>
    );
  }
  const prefix = linePrefix(line.channel, name);
  return (
    <>
      {prefix === "" ? "" : `${prefix} `}
      <b>{name}</b>:{" "}
    </>
  );
}

/**
 * Registro de chat suelto sobre el mundo (sprint 54, T5; maqueta v16b `.log`): con el chat plegado,
 * los mensajes nuevos salen como texto blanco con sombra sobre un degradado oscuro, hasta 6 a la
 * vez, y cada uno se desvanece a los 9 s. No captura clics ni enseña lo que había antes de
 * montarse (el historial vive en el chat abierto). Con `prefers-reduced-motion` no hay animación y
 * la línea desaparece igual.
 */
export function ChatFeed({
  lines,
  channels,
  fighting = false,
  maxLines = 6,
  lifetimeMs = 9000,
}: ChatFeedProps): ReactElement {
  const [shown, setShown] = useState<readonly Shown[]>([]);
  const known = useRef<ReadonlySet<number> | null>(null);
  const seq = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const before = known.current;
    known.current = new Set(lines.map((l) => l.id));
    if (before === null) return;
    const fresh = lines.filter(
      (l) =>
        !before.has(l.id) &&
        CHAT_GROUPS.some(
          (g) =>
            g.id === lineGroup(l) && isGroupChecked(g, channels, EMPTY_SET),
        ),
    );
    if (fresh.length === 0) return;
    const added = fresh.map((line) => {
      seq.current += 1;
      return { key: seq.current, line };
    });
    setShown((prev) => [...prev, ...added].slice(-maxLines));
    for (const { key } of added) {
      const timer = setTimeout(() => {
        timers.current.delete(timer);
        setShown((prev) => prev.filter((s) => s.key !== key));
      }, lifetimeMs);
      timers.current.add(timer);
    }
  }, [lines, channels, maxLines, lifetimeMs]);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending) clearTimeout(timer);
      pending.clear();
    };
  }, []);

  return (
    <div
      className={styles.feed}
      data-hud="chat-feed"
      data-empty={shown.length === 0 || undefined}
      data-fighting={fighting || undefined}
      role="log"
      aria-live="polite"
      aria-label={t("hud.chat.feed")}
      style={{ "--feed-life": `${lifetimeMs}ms` } as CSSProperties}
    >
      {shown.map(({ key, line }) => (
        <div
          key={key}
          className={styles.line}
          data-group={lineGroup(line)}
          style={{ "--line-color": `var(${lineColor(line)})` } as CSSProperties}
        >
          {renderHead(line)}
          {line.parts.map((part, i) => renderPart(part, i))}
        </div>
      ))}
    </div>
  );
}
