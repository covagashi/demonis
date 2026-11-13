import {
  ANTIFLOOD_MS,
  autoCompleteName,
  type ChatInputResult,
  type ChatItemRef,
  type IntentResult,
  parseChatInput,
} from "@dc/game-core";
import {
  type CSSProperties,
  type ReactElement,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import { isTouchDevice, useDeviceMode } from "../../device";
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

/** Comando que no es un mensaje (`/whois`, `/whoami`, `/away`, `/invisible`, sprint 52). */
export type ChatCommand = Extract<ChatInputResult, { kind: "command" }>;

export interface ChatInputProps {
  sessionId: string;
  /** Envía con la intención `say`; el pegamento la despacha a la sesión. */
  onSay: (request: SayRequest) => IntentResult;
  /** Comandos que no son mensajes; sin ella, «comando desconocido». */
  onCommand?: (command: ChatCommand) => IntentResult;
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
  /**
   * Sprint 51 (H33): nombres para el autocompletado (`autocomplete`, Ctrl+→ o Tab): grupo,
   * amigos, gremio y personajes del mapa.
   */
  names?: () => Iterable<string>;
  /** Sprint 51 (H34): selector de caritas junto al campo; sin la prop no hay botón. */
  smileys?: ChatSmileys;
  /**
   * Sprint 55 (T5): objetos que se pueden enlazar con el botón «Objeto» de la barra táctil (sin
   * `Mayús`+clic en el móvil). Sin la prop no hay botón.
   */
  linkableItems?: () => readonly ChatItemRef[];
}

/** Caritas del chat (`Smileys.as`): de la 1 a `count`, cada una con su icono. */
export interface ChatSmileys {
  count: number;
  url: (smiley: number) => string | null;
  onPick: (smiley: number) => void;
}

/** Destinatarios de privados recordados (`ChatConsoleParser.pushWhisper`, tope de 50). */
const WHISPER_HISTORY = 50;
/** Lo que dura el aviso del autocompletado con los nombres posibles. */
const HINT_MS = 4000;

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
  onCommand,
  onLocalError,
  connected = true,
  isAdmin = false,
  onEscape,
  target,
  onChannelChange,
  lastSent,
  now = Date.now,
  names,
  smileys,
  linkableItems,
}: ChatInputProps): ReactElement {
  // Sprint 55 (T5): en móvil y tableta no hay teclas de atajo; las acciones van en botones.
  const touch = isTouchDevice(useDeviceMode());
  const [itemsOpen, setItemsOpen] = useState(false);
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
  // Sprint 51 (H33): `/w <nombre> ` de los privados enviados y su puntero (`ChatConsoleParser.as:556-589`).
  const whispers = useRef<string[]>([]);
  const whisperAt = useRef(0);
  const [hint, setHint] = useState<string | null>(null);
  const [smileysOpen, setSmileysOpen] = useState(false);
  useEffect(() => {
    if (hint === null) return;
    const timer = setTimeout(() => setHint(null), HINT_MS);
    return () => clearTimeout(timer);
  }, [hint]);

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
    if (parsed.kind === "command") {
      if (onCommand === undefined) {
        onLocalError(
          t("hud.chat.error.unknownCommand", { command: parsed.command }),
        );
        return;
      }
      const result = onCommand(parsed);
      if (result.ok) setValue("");
      else onLocalError(t("hud.chat.error.generic"));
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
      if (parsed.dest.length > 1) {
        const entry = `/w ${parsed.dest} `;
        const list = whispers.current;
        if (list[list.length - 1] !== entry) {
          list.push(entry);
          if (list.length > WHISPER_HISTORY) list.shift();
        }
        whisperAt.current = list.length;
      }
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
  // `getWhisperHistoryUp` y `getWhisperHistoryDown`: el puntero no pasa de los extremos y, fuera
  // de la lista, el campo queda vacío.
  const browseWhispers = (step: 1 | -1): void => {
    const list = whispers.current;
    const at = Math.max(0, Math.min(list.length, whisperAt.current + step));
    whisperAt.current = at;
    const next = list[at] ?? "";
    setValue(next);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      el?.setSelectionRange(next.length, next.length);
    });
  };
  useShortcut("whisperHistoryUp", () => browseWhispers(-1), {
    context: "chatInput",
  });
  useShortcut("whisperHistoryDown", () => browseWhispers(1), {
    context: "chatInput",
  });
  useShortcut(
    "autocomplete",
    () => {
      if (names === undefined) return false;
      const result = autoCompleteName(valueRef.current, names());
      setValue(result.text.slice(0, MAX_LENGTH));
      setHint(
        result.full
          ? null
          : result.candidates.length === 0
            ? t("hud.chat.autocomplete.none")
            : t("hud.chat.autocomplete.list", {
                names: result.candidates.join(", "),
              }),
      );
    },
    { context: "chatInput" },
  );
  useShortcut("chatHistoryDown", () => browseHistory(-1), {
    context: "chatInput",
  });

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "Escape") {
      // Con el menú de canales abierto, el `Esc` sube al contenedor, que lo cierra.
      if (menuOpen || smileysOpen) return;
      inputRef.current?.blur();
      onEscape?.();
    }
  };

  // `Esc` con el menú de canales abierto, esté el foco en el botón, en un canal o en el campo: lo
  // cierra él solo (sin que una ventana abierta lo reciba antes).
  const onBarKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== "Escape" || (!menuOpen && !smileysOpen)) return;
    event.preventDefault();
    event.stopPropagation();
    setMenuOpen(false);
    setSmileysOpen(false);
    inputRef.current?.focus();
  };

  /** Los botones táctiles no roban el foco al campo: así el teclado del sistema no se cierra. */
  const keepFocus = (event: ReactPointerEvent<HTMLElement>): void => {
    if (touch) event.preventDefault();
  };
  const insertItem = (item: ChatItemRef): void => {
    const tag = `[${item.name}]`;
    const v = valueRef.current;
    const next = v === "" || v.endsWith(" ") ? `${v}${tag}` : `${v} ${tag}`;
    if (next.length <= MAX_LENGTH) {
      refs.current.push(item);
      valueRef.current = next;
      setValue(next);
    }
    setItemsOpen(false);
    inputRef.current?.focus();
  };
  const items = touch && itemsOpen ? (linkableItems?.() ?? []) : [];
  const privateStep = (): void => {
    // «Privado»: el último destinatario de `/w`; sin historial, deja `/w ` para escribir el nombre.
    if (whispers.current.length > 0) browseWhispers(-1);
    else setValue("/w ");
    inputRef.current?.focus();
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: solo recoge el `Esc` de sus hijos interactivos
    <div
      className={styles.bar}
      data-touch={touch || undefined}
      onKeyDown={onBarKeyDown}
    >
      <button
        type="button"
        className={styles.channel}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-label={t("hud.chat.channelButton")}
        disabled={!connected}
        onPointerDown={keepFocus}
        onClick={() => setMenuOpen((o) => !o)}
      >
        {whisperTo === null ? `/${letter}` : "/w"}
      </button>
      {touch && (
        <button
          type="button"
          className={styles.touchButton}
          aria-label={t("hud.chat.private")}
          disabled={!connected}
          data-part="private"
          onPointerDown={keepFocus}
          onClick={privateStep}
        >
          {t("hud.chat.privateShort")}
        </button>
      )}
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
      {smileys !== undefined && (
        <button
          type="button"
          className={styles.smileyButton}
          aria-haspopup="menu"
          aria-expanded={smileysOpen}
          aria-label={t("hud.chat.smileys")}
          disabled={!connected}
          data-part="smileys"
          onPointerDown={keepFocus}
          onClick={() => setSmileysOpen((o) => !o)}
        >
          <SmileyIcon url={smileys.url(1)} />
        </button>
      )}
      {touch && linkableItems !== undefined && (
        <button
          type="button"
          className={styles.touchButton}
          aria-label={t("hud.chat.linkItem")}
          aria-haspopup="menu"
          aria-expanded={itemsOpen}
          disabled={!connected}
          data-part="item"
          onPointerDown={keepFocus}
          onClick={() => {
            setItemsOpen((o) => !o);
            setMenuOpen(false);
            setSmileysOpen(false);
          }}
        >
          {t("hud.chat.linkItemShort")}
        </button>
      )}
      {touch && (
        <>
          <button
            type="button"
            className={styles.touchButton}
            aria-label={t("hud.chat.historyUp")}
            disabled={!connected}
            data-part="history-up"
            onPointerDown={keepFocus}
            onClick={() => browseHistory(1)}
          >
            ↑
          </button>
          <button
            type="button"
            className={styles.touchButton}
            aria-label={t("hud.chat.historyDown")}
            disabled={!connected}
            data-part="history-down"
            onPointerDown={keepFocus}
            onClick={() => browseHistory(-1)}
          >
            ↓
          </button>
          <button
            type="button"
            className={`${styles.touchButton} ${styles.send}`}
            aria-label={t("hud.chat.send")}
            disabled={!connected || blocked}
            data-part="send"
            onPointerDown={keepFocus}
            onClick={() => submit()}
          >
            {t("hud.chat.send")}
          </button>
        </>
      )}
      {touch && itemsOpen && (
        <div
          className={styles.itemList}
          role="menu"
          aria-label={t("hud.chat.linkItem")}
        >
          {items.length === 0 ? (
            <span className={styles.itemEmpty}>{t("hud.chat.noItems")}</span>
          ) : (
            items.map((item) => (
              <button
                key={`${item.templateId}-${item.effects ?? ""}`}
                type="button"
                role="menuitem"
                className={styles.touchButton}
                data-part="item-option"
                onPointerDown={keepFocus}
                onClick={() => insertItem(item)}
              >
                {item.name}
              </button>
            ))
          )}
        </div>
      )}
      {hint !== null && (
        <span className={styles.hint} role="status" data-part="hint">
          {hint}
        </span>
      )}
      {smileys !== undefined && smileysOpen && (
        <div
          className={styles.smileys}
          role="menu"
          aria-label={t("hud.chat.smileys")}
        >
          {Array.from({ length: smileys.count }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              role="menuitem"
              className={styles.smiley}
              aria-label={t("hud.chat.smiley", { n })}
              data-smiley={n}
              onClick={() => {
                smileys.onPick(n);
                setSmileysOpen(false);
                inputRef.current?.focus();
              }}
            >
              <SmileyIcon url={smileys.url(n)} />
            </button>
          ))}
        </div>
      )}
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

function SmileyIcon({ url }: { url: string | null }): ReactElement {
  if (url === null) return <span className={styles.smileyFallback}>:)</span>;
  return (
    <img className={styles.smileyIcon} src={url} alt="" draggable={false} />
  );
}
