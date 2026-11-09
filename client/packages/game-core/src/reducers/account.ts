/**
 * Reducer de cuenta: paquetes del login (`login.*`, `account.*`) y de la lista de personajes
 * (`char.list`, `char.created`, errores). Tabla exacta: sprints/sprint-04-login-entrada.md,
 * «Máquina de fases». Puro: devuelve copias superficiales y el mismo objeto si no cambia nada.
 */

import type { PacketOf, ServerPacket } from "@dc/protocol";

import type {
  AccountState,
  LoginErrorInfo,
  Phase,
  SessionState,
} from "../state/types";

/** Fases con cuenta en curso: tiene sentido guardar los datos que manda el login. */
const BEFORE_WORLD: ReadonlySet<Phase> = new Set([
  "login",
  "queue",
  "serverPick",
  "charPick",
  "entering",
]);

function patch(
  state: SessionState,
  account: Partial<AccountState>,
  phase: Phase = state.phase,
): SessionState {
  if (state.account === null) return state;
  return { ...state, phase, account: { ...state.account, ...account } };
}

function errorInfo(packet: PacketOf<"login.error">): LoginErrorInfo {
  const info: LoginErrorInfo = { code: packet.code };
  if (packet.version !== undefined) info.version = packet.version;
  if (packet.ban !== undefined) info.ban = { ...packet.ban };
  return info;
}

function isIn(phase: Phase, ...phases: Phase[]): boolean {
  return phases.includes(phase);
}

// 01-login/.../login/packet/AccountQueue.java:130; 02-game/src/common/SocketManager.java:120-122
function reduceQueue(
  state: SessionState,
  packet: PacketOf<"login.queue">,
): SessionState {
  if (!isIn(state.phase, "login", "queue")) return state;
  return patch(
    state,
    { queuePosition: packet.position },
    packet.position > 0 ? "queue" : "login",
  );
}

// AccountQueue.java:46,72,93,97,104,115,122; ChooseNickName.java:19,31,37
function reduceLoginError(
  state: SessionState,
  packet: PacketOf<"login.error">,
): SessionState {
  const lastError = errorInfo(packet);
  const needsNickname =
    (packet.code === "r" || packet.code === "s") && state.phase === "login";
  return patch(
    state,
    needsNickname ? { needsNickname: true, lastError } : { lastError },
  );
}

// AccountQueue.java:134
function reduceLoginOk(
  state: SessionState,
  packet: PacketOf<"login.ok">,
): SessionState {
  if (!isIn(state.phase, "login", "queue")) return state;
  return patch(
    state,
    {
      isGm: packet.isGm,
      needsNickname: false,
      queuePosition: null,
      lastError: null,
    },
    "login",
  );
}

// ServerList.java:11-28
function reduceServerCharacters(
  state: SessionState,
  packet: PacketOf<"login.serverCharacters">,
): SessionState {
  const account = state.account;
  if (account === null || !isIn(state.phase, "login", "serverPick")) {
    return state;
  }
  const wanted = account.autoSelect.serverId;
  const pick =
    wanted !== null &&
    account.selectedServerId === null &&
    account.servers.some((s) => s.id === wanted && s.state === 1);
  return patch(
    state,
    {
      serverCharacters: packet.servers.map((s) => ({ ...s })),
      subscriptionMs: packet.subscriptionMs,
      ...(pick
        ? {
            selectedServerId: wanted,
            autoSelect: { ...account.autoSelect, serverId: null },
          }
        : {}),
    },
    "serverPick",
  );
}

// ALK: SocketManager.java:151-163; Player.java:2336-2366
function reduceCharList(
  state: SessionState,
  packet: PacketOf<"char.list">,
): SessionState {
  const account = state.account;
  if (
    account === null ||
    !isIn(state.phase, "serverPick", "charPick", "entering")
  ) {
    return state;
  }
  const wanted = account.autoSelect.characterId;
  const auto =
    wanted !== null &&
    packet.characters.some((c) => c.id === wanted && !c.dead);
  return patch(
    state,
    {
      characters: packet.characters.map((c) => ({ ...c })),
      subscriptionMs: packet.subscriptionMs,
      ...(auto
        ? {
            autoSelect: { ...account.autoSelect, characterId: null },
            lastSelectError: false,
          }
        : {}),
    },
    auto ? "entering" : "charPick",
  );
}

export function reduceAccount(
  state: SessionState,
  packet: ServerPacket,
): SessionState {
  switch (packet.kind) {
    case "login.queue":
      return reduceQueue(state, packet);
    case "login.error":
      return reduceLoginError(state, packet);
    case "login.ok":
      return reduceLoginOk(state, packet);
    case "account.nickname":
      return BEFORE_WORLD.has(state.phase)
        ? patch(state, { nickname: packet.nickname })
        : state;
    case "account.community":
      return BEFORE_WORLD.has(state.phase)
        ? patch(state, { community: packet.id })
        : state;
    case "account.secretQuestion":
      return BEFORE_WORLD.has(state.phase)
        ? patch(state, { secretQuestion: packet.question })
        : state;
    case "account.gifts":
      return patch(state, {
        gifts:
          packet.gifts.length === 0
            ? null
            : { title: packet.title, text: packet.text, items: packet.gifts },
      });
    case "account.giftDone":
      return state;
    case "account.randomName":
      return state.phase === "charPick"
        ? patch(state, { randomName: packet.name })
        : state;
    case "login.servers":
      return BEFORE_WORLD.has(state.phase)
        ? patch(state, { servers: packet.servers.map((s) => ({ ...s })) })
        : state;
    case "login.serverCharacters":
      return reduceServerCharacters(state, packet);
    case "login.serverError":
      return state.phase === "serverPick"
        ? patch(state, {
            serverError: { code: packet.code, servers: [...packet.servers] },
            selectedServerId: null,
          })
        : state;
    case "login.gameServer":
      return state.phase === "serverPick"
        ? patch(state, {
            gameEndpoint: { host: packet.host, port: packet.port },
            ticket: packet.ticket,
            serverError: null,
          })
        : state;
    case "account.ticketAccepted":
      return state.phase === "serverPick" && packet.encrypted
        ? patch(state, { lastError: { code: "encrypted" } })
        : state;
    case "account.ticketRejected":
      return state.phase === "serverPick"
        ? patch(state, {
            lastError: {
              code: packet.reason === "ipLimit" ? "ipLimit" : "ATE",
            },
          })
        : state;
    case "char.list":
      return reduceCharList(state, packet);
    case "char.created":
      return state.phase === "charPick"
        ? patch(state, { lastCreateError: null })
        : state;
    case "char.createError":
      return state.phase === "charPick"
        ? patch(state, { lastCreateError: packet.code })
        : state;
    case "char.deleteError":
      return state.phase === "charPick"
        ? patch(state, { lastDeleteError: true })
        : state;
    case "char.selectError":
      return isIn(state.phase, "entering", "charPick")
        ? patch(state, { lastSelectError: true }, "charPick")
        : state;
    default:
      return state;
  }
}
