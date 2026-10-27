import {
  ANTIFLOOD_MS,
  type ChatItemRef,
  type IntentResult,
  parseChatInput,
} from "@dc/game-core";
import {
  type CSSProperties,
  type ReactElement,
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import { t } from "../../i18n";
import { useShortcut } from "../../shortcuts/useShortcut";
import { subscribeChatInput } from "./bus";
import styles from "./ChatInput.module.css";
import { CHAT_CHANNELS } from "./groups";

export interface SayRequest {
  channel: string;
  text: string;
  items?: ChatItemRef[];
}

export interface ChatInputProps {
  sessionId: string;
  /** Envía con la intención `say`; el pegamento la despacha a la sesión. */
  onSay: (request: SayRequest) => IntentResult;
  /** Línea local de error (comando desconocido, motivo del rechazo de `say`). */
  onLocalError: (message: string) => void;
  /** Sin conexión: la entrada queda deshabilitada. */
  connected?: boolean;
  /** Ofrece el canal de administración (`/q`) en el menú. */
  isAdmin?: boolean;
  /** Quita el foco de la entrada (devuelve el teclado al mundo). */
  onEscape?: () => void;
  /**
   * Destino de la pestaña activa (sprint 23, T10): una letra de canal o el nombre de la
   * conversación privada. Sin él, manda el canal elegido en el selector.
   */
  target?: string | undefined;
  /** El jugador elige otro canal en el selector: la pestaña puede seguirlo. */
  onChannelChange?: (dest: string) => void;
  /** Último envío por canal (`ChatState.lastSendAt`), para la cuenta atrás del antiflood. */
  lastSent?: Readonly<Record<string, number>>;
  /** Reloj inyectable (ms); por defecto `Date.now`. */
  now?: () => number;
}

const MAX_LENGTH = 200;
const COUNTER_FROM = 180;
const HISTORY = 20;
/** El antiflood del general (0,5 s) no bloquea la entrada; los de 30 s o más sí. */
const BLOCK_FROM_MS = 1000;
const TICK_MS = 250;

/** Milisegundos que faltan para poder escribir en `dest` (0 si ya se puede). */
export function antifloodRemaining(
  dest: string,
  lastSent: Readonly<Record<string, number>>,
  now: number,
): number {
  const wait = ANTIFLOOD_MS[dest];
  const last = lastSent[dest];
  if (wait === undefined || last === undefined) return 0;
  return Math.max(0, wait - (now - last));
}

/** Entrada del chat (42 de alto): canal, texto, historial de 20 y contador. */
export function ChatInput({
  sessionId,
  onSay,
  onLocalError,
  connected = true,
  isAdmin = false,
  onEscape,
  target,
  onChannelChange,
  lastSent,
  now = Date.now,
}: ChatInputProps): ReactElement {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [letter, setLetter] = useState("s");
  const [menuOpen, setMenuOpen] = useState(false);
  const blockedRef = useRef(false);
  const history = useRef<string[]>([]);
  const cursor = useRef(-1);
  const refs = useRef<ChatItemRef[]>([]);
  const valueRef = useRef("");
  const draft = useRef("");
  valueRef.current = value;

  useEffect(
    () =>
      subscribeChatInput(sessionId, (command) => {
        if (command.type === "item") {
          const tag = `[${command.item.name}]`;
          const v = valueRef.current;
          const next =
            v === "" || v.endsWith(" ") ? `${v}${tag}` : `${v} ${tag}`;
          if (next.length <= MAX_LENGTH) {
            refs.current.push(command.item);
            valueRef.current = next;
            setValue(next);
          }
        } else {
          setValue(command.text.slice(0, MAX_LENGTH));
        }
        inputRef.current?.focus();
      }),
    [sessionId],
  );

  // La pestaña manda: una letra de canal elige el selector; un nombre es una conversación privada.
  const targetLetter =
    target !== undefined && target.length === 1
      ? CHAT_CHANNELS.find((c) => c.dest === target)?.letter
      : undefined;
  // Al volver a una pestaña sin canal propio (General), el selector que fijó la anterior vuelve a
  // `/s`; si el jugador ya eligió otro canal a mano, se respeta.
  const prevTargetLetter = useRef(targetLetter);
  useEffect(() => {
    const prev = prevTargetLetter.current;
    prevTargetLetter.current = targetLetter;
    if (targetLetter !== undefined) setLetter(targetLetter);
    else if (prev !== undefined) setLetter((cur) => (cur === prev ? "s" : cur));
  }, [targetLetter]);
  const whisperTo = target !== undefined && target.length > 1 ? target : null;
  const channel = CHAT_CHANNELS.find((c) => c.letter === letter);
  const dest = whisperTo ?? channel?.dest ?? "*";

  // Antiflood local: cuenta atrás que bloquea la entrada y vuelve a habilitarla sola.
  const [clock, setClock] = useState(() => now());
  const remaining = antifloodRemaining(dest, lastSent ?? {}, clock);
  const blocked =
    remaining >= BLOCK_FROM_MS || (remaining > 0 && blockedRef.current);
  blockedRef.current = blocked;
  useEffect(() => {
    setClock(now());
    if (lastSent?.[dest] === undefined) return;
    const timer = setInterval(() => {
      const current = now();
      setClock(current);
      if (antifloodRemaining(dest, lastSent, current) === 0) {
        clearInterval(timer);
      }
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [dest, lastSent, now]);
  const wasBlocked = useRef(false);
  useEffect(() => {
    if (wasBlocked.current && !blocked) inputRef.current?.focus();
    wasBlocked.current = blocked;
  }, [blocked]);
  const seconds = Math.ceil(remaining / 1000);

  /** Envía el texto; `channelDest` fuerza el canal (equipo o gremio) sin cambiar el selector. */
  const submit = (channelDest?: string): void => {
    const raw = value;
    if (raw.trim() === "" || blocked) return;
    history.current = [raw, ...history.current].slice(0, HISTORY);
    cursor.current = -1;
    const parsed = parseChatInput(raw, channelDest ?? dest);
    if (parsed.kind === "error") {
      if (parsed.reason === "unknownCommand") {
        onLocalError(
          t("hud.chat.error.unknownCommand", { command: parsed.command ?? "" }),
        );
      } else if (parsed.reason === "missingName") {
        onLocalError(t("hud.chat.error.missingName"));
      }
      return;
    }
    if (parsed.kind === "setDefault") {
      const next = CHAT_CHANNELS.find((c) => c.dest === parsed.dest);
      if (next !== undefined) setLetter(next.letter);
      onChannelChange?.(parsed.dest);
      setValue("");
      refs.current = [];
      return;
    }
    const items = refs.current.filter((r) =>
      parsed.text.includes(`[${r.name}]`),
    );
    const result = onSay({
      channel: parsed.dest,
      text: parsed.text,
      ...(items.length > 0 ? { items } : {}),
    });
    if (result.ok) {
      setValue("");
      refs.current = [];
    } else {
      const key = `hud.chat.error.${result.reason}`;
      const text = t(key);
      const wait = antifloodRemaining(parsed.dest, lastSent ?? {}, now());
      onLocalError(
        result.reason === "tooFast" && wait > 0
          ? t("hud.chat.error.wait", { seconds: Math.ceil(wait / 1000) })
          : text === key
            ? t("hud.chat.error.generic")
            : text,
      );
    }
  };

  const browseHistory = (step: 1 | -1): void => {
    const before = cursor.current;
    const after = Math.max(
      -1,
      Math.min(history.current.length - 1, before + step),
    );
    if (after === before) return;
    if (before === -1) draft.current = value;
    cursor.current = after;
    setValue(after === -1 ? draft.current : (history.current[after] ?? ""));
  };

  // Atajos del campo (sprint 30, T6b): solo disparan con el foco en él (`data-shortcut-context`).
  useShortcut(
    "chatSend",
    (e) => {
      if (e.isComposing) return false;
      submit();
    },
    { context: "chatInput" },
  );
  useShortcut(
    "chatTeam",
    (e) => {
      if (e.isComposing) return false;
      submit("$");
    },
    { context: "chatInput" },
  );
  useShortcut(
    "chatGuild",
    (e) => {
      if (e.isComposing) return false;
      submit("%");
    },
    { context: "chatInput" },
  );
  useShortcut("chatHistoryUp", () => browseHistory(1), {
    context: "chatInput",
  });
  useShortcut("chatHistoryDown", () => browseHistory(-1), {
    context: "chatInput",
  });

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "Escape") {
      // Con el menú de canales abierto, el `Esc` sube al contenedor, que lo cierra.
      if (menuOpen) return;
      inputRef.current?.blur();
      onEscape?.();
    }
  };

  // `Esc` con el menú de canales abierto, esté el foco en el botón, en un canal o en el campo: lo
  // cierra él solo (sin que una ventana abierta lo reciba antes).
  const onBarKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== "Escape" || !menuOpen) return;
    event.preventDefault();
    event.stopPropagation();
    setMenuOpen(false);
    inputRef.current?.focus();
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: solo recoge el `Esc` de sus hijos interactivos
    <div className={styles.bar} onKeyDown={onBarKeyDown}>
      <button
        type="button"
        className={styles.channel}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-label={t("hud.chat.channelButton")}
        disabled={!connected}
        onClick={() => setMenuOpen((o) => !o)}
      >
        {whisperTo === null ? `/${letter}` : "/w"}
      </button>
      <input
        ref={inputRef}
        className={styles.field}
        value={value}
        maxLength={MAX_LENGTH}
        autoComplete="off"
        spellCheck={false}
        disabled={!connected || blocked}
        data-blocked={blocked}
        placeholder={
          !connected
            ? t("hud.chat.offline")
            : blocked
              ? t("hud.chat.error.wait", { seconds })
              : whisperTo !== null
                ? t("hud.chat.whisperPlaceholder", { name: whisperTo })
                : t("hud.chat.inputPlaceholder")
        }
        aria-label={t("hud.chat.input")}
        data-shortcut-context="chatInput"
        onChange={(e) => {
          setValue(e.target.value);
          cursor.current = -1;
          if (e.target.value === "") refs.current = [];
        }}
        onKeyDown={onKeyDown}
      />
      {value.length > COUNTER_FROM && (
        <span className={styles.counter} aria-live="polite">
          {value.length}/{MAX_LENGTH}
        </span>
      )}
      {menuOpen && (
        <div
          className={styles.menu}
          role="menu"
          aria-label={t("hud.chat.channels")}
        >
          {CHAT_CHANNELS.filter(
            (c) => c.letter !== "t" && (isAdmin || c.admin !== true),
          ).map((c) => (
            <button
              key={c.letter}
              type="button"
              role="menuitem"
              className={styles.menuItem}
              style={{ "--c": `var(${c.color})` } as CSSProperties}
              onClick={() => {
                setLetter(c.letter);
                onChannelChange?.(c.dest);
                setMenuOpen(false);
                inputRef.current?.focus();
              }}
            >
              <i className={styles.swatch} />
              {t(`hud.chat.channel.${c.letter}`)}
              <code className={styles.command}>/{c.letter}</code>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
