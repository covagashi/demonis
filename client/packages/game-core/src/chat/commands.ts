/**
 * Comandos de barra del chat (sprint 16, T2). VERIFICADO-CLIENTE
 * `dofus/utils/consoleParsers/ChatConsoleParser.as:141-426`. Puro.
 */

export type ChatInputResult =
  | { kind: "send"; dest: string; text: string }
  | { kind: "setDefault"; dest: string }
  /** Comando que no es un mensaje (sprint 52, H30): `/whois`, `/whoami`, `/away`, `/invisible`. */
  | { kind: "command"; command: "whois"; name: string }
  | { kind: "command"; command: "away" | "invisible" }
  | {
      kind: "error";
      reason: "unknownCommand" | "missingName" | "empty";
      /** Comando desconocido tal como lo escribió el jugador, sin `/` (para «Comando desconocido: /x»). */
      command?: string;
    };

/** Comando de canal a destino de `BM`. `/m` (canal `¤`) no existe en Demonis. */
const CHANNEL_COMMANDS: Readonly<Record<string, string>> = {
  s: "*",
  t: "#",
  g: "%",
  p: "$",
  a: "!",
  r: "?",
  b: ":",
  i: "^",
  q: "@",
};
const WHISPER = new Set(["w", "msg", "whisper"]);
const THINK = new Set(["think", "th", "pense", "methink"]);
const EMOTE = new Set(["me", "em", "moi", "emote"]);

const EMPTY: ChatInputResult = { kind: "error", reason: "empty" };

export function parseChatInput(
  input: string,
  defaultChannel: string,
): ChatInputResult {
  const text = input.trim();
  if (text === "") return EMPTY;
  // Comando del servidor: se manda tal cual a `*` (el servidor responde `BN`).
  if (text.startsWith(".")) return { kind: "send", dest: "*", text };
  if (!text.startsWith("/"))
    return { kind: "send", dest: defaultChannel, text };

  const match = /^\/(\S*)\s*([\s\S]*)$/.exec(text);
  const command = (match?.[1] ?? "").toLowerCase();
  const rest = match?.[2] ?? "";

  const channel = CHANNEL_COMMANDS[command];
  if (channel !== undefined) {
    return rest === ""
      ? { kind: "setDefault", dest: channel }
      : { kind: "send", dest: channel, text: rest };
  }
  if (WHISPER.has(command)) {
    const split = /^(\S+)\s*([\s\S]*)$/.exec(rest);
    if (split === null) return { kind: "error", reason: "missingName" };
    const body = split[2] ?? "";
    if (body === "") return EMPTY;
    return { kind: "send", dest: split[1] ?? "", text: body };
  }
  // `ChatConsoleParser.as:197-206,355-360`.
  if (command === "whoami")
    return { kind: "command", command: "whois", name: "" };
  if (command === "whois") {
    const name = rest.trim().split(/\s+/u)[0] ?? "";
    return name === ""
      ? { kind: "error", reason: "missingName" }
      : { kind: "command", command: "whois", name };
  }
  if (command === "away" || command === "invisible") {
    return { kind: "command", command };
  }
  if (THINK.has(command)) {
    return rest === ""
      ? EMPTY
      : { kind: "send", dest: "*", text: `!THINK!${rest}` };
  }
  if (EMOTE.has(command)) {
    return rest === "" ? EMPTY : { kind: "send", dest: "*", text: `*${rest}*` };
  }
  return { kind: "error", reason: "unknownCommand", command };
}
