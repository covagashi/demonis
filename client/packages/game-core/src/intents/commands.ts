/**
 * Cola de comandos de chat (sprint 27, T2). Los comandos `.xxx` viajan como chat general
 * (`BM*|<texto>|`, igual que `say`) y el servidor descarta con `M10` todo mensaje a `*` que llegue
 * a menos de 500 ms del anterior (`02-game/src/game/GameClient.java:2262-2266`); además
 * `AchievementRuntime.java:190` ignora en silencio un `.succes` a menos de 150 ms del anterior.
 * La cola separa todos los envíos a `*` al menos `COMMAND_SPACING_MS` y comparte
 * `ChatState.lastSendAt["*"]` con `say`, así que un mensaje reciente también retrasa el comando.
 */

import { out } from "@dc/protocol";

import { MAX_MESSAGE_LENGTH } from "../chat/rules";
import type { Clock, TimerHandle } from "../clock";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type { IntentOutcome, RunCommandIntent } from "./types";

/** Separación mínima entre envíos a `*`: 500 ms del servidor más margen. */
export const COMMAND_SPACING_MS = 550;
/** Tope de un comando (mismo que un mensaje de chat, `Constants.MAX_MESSAGE_LENGTH`). */
export const COMMAND_MAX_LENGTH = MAX_MESSAGE_LENGTH;

export interface CommandQueueDeps {
  clock: Clock;
  /** Envía una línea de red ya armada (`BM*|…|`). */
  send(line: string): void;
  /** `ChatState.lastSendAt["*"]` actual. */
  lastSentAt(): number | undefined;
  /** Anota el instante del envío en `ChatState.lastSendAt["*"]`. */
  markSent(at: number): void;
  /** Falso (fuera del mundo, canal `*` apagado...) descarta lo pendiente. Por defecto, siempre. */
  canSend?(): boolean;
}

interface Pending {
  text: string;
  key: string | undefined;
}

/**
 * Cola FIFO por sesión. Con `key`, un comando pendiente con la misma clave se sustituye por el
 * nuevo, que ocupa el último puesto (el del momento en que se pidió).
 */
export class CommandQueue {
  private readonly pending: Pending[] = [];
  private timer: TimerHandle | null = null;
  private disposed = false;

  constructor(private readonly deps: CommandQueueDeps) {}

  /** Comandos que aún no han salido. */
  get size(): number {
    return this.pending.length;
  }

  enqueue(text: string, opts?: { key?: string | undefined }): void {
    if (this.disposed) return;
    const key = opts?.key;
    // El pendiente con la misma clave se quita y el nuevo va al final: sale después de todo lo
    // pedido antes que él. Conservar el sitio del viejo adelantaría la relista de
    // `achievementClaim` a su `recuperer`, que deja al servidor en la página 0 de Síntesis.
    const at =
      key === undefined ? -1 : this.pending.findIndex((p) => p.key === key);
    if (at !== -1) this.pending.splice(at, 1);
    this.pending.push({ text, key });
    this.pump();
  }

  dispose(): void {
    this.disposed = true;
    this.pending.length = 0;
    this.cancelTimer();
  }

  private cancelTimer(): void {
    if (this.timer === null) return;
    this.deps.clock.clearTimeout(this.timer);
    this.timer = null;
  }

  private pump(): void {
    if (this.timer !== null) return;
    const next = this.pending[0];
    if (next === undefined) return;
    if (this.deps.canSend?.() === false) {
      this.pending.length = 0;
      return;
    }
    const now = this.deps.clock.now();
    const last = this.deps.lastSentAt();
    const wait =
      last === undefined ? 0 : Math.max(0, last + COMMAND_SPACING_MS - now);
    if (wait > 0) {
      // Se vuelve a comprobar al vencer: un `say` intermedio mueve `lastSendAt`.
      this.timer = this.deps.clock.setTimeout(() => {
        this.timer = null;
        this.pump();
      }, wait);
      return;
    }
    this.pending.shift();
    this.deps.markSent(now);
    this.deps.send(out.chat.say("*", next.text, ""));
    // El siguiente espera 550 ms desde este envío.
    this.pump();
  }
}

/** Valida un `runCommand`; el envío lo hace la cola de la sesión al ejecutar el efecto `command`. */
export function runCommandIntent(
  state: SessionState,
  intent: RunCommandIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  const { text, key } = intent;
  if (
    typeof text !== "string" ||
    !text.startsWith(".") ||
    (key !== undefined && typeof key !== "string")
  ) {
    return refuse(state, "invalid");
  }
  // `|` y `ù` los trocea el protocolo; `<` y `>` los quita el servidor de todo el paquete
  // (`GameClient.java:2253-2256`).
  if (/[|ù<>]/.test(text)) return refuse(state, "charset");
  if (text.length > COMMAND_MAX_LENGTH) return refuse(state, "length");
  if (!state.chat.channels.includes("*")) return refuse(state, "channelOff");
  return {
    result: { ok: true },
    state,
    effects: [
      key === undefined
        ? { type: "command", text }
        : { type: "command", text, key },
    ],
  };
}

/**
 * Parte `"<prefix> " + ids.join(",")` en comandos de como mucho `max` caracteres sin cortar ningún
 * id. Un id que no cabe solo en un comando se devuelve igualmente en el suyo.
 */
export function splitIdList(
  prefix: string,
  ids: readonly (number | string)[],
  max: number = COMMAND_MAX_LENGTH,
): string[] {
  const parts: string[] = [];
  let current: string[] = [];
  let length = prefix.length + 1;
  for (const raw of ids) {
    const id = String(raw);
    if (current.length > 0 && length + 1 + id.length > max) {
      parts.push(`${prefix} ${current.join(",")}`);
      current = [];
      length = prefix.length + 1;
    }
    length += id.length + (current.length > 0 ? 1 : 0);
    current.push(id);
  }
  if (current.length > 0) parts.push(`${prefix} ${current.join(",")}`);
  return parts;
}
