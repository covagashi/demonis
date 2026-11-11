/**
 * Emisores básicos del game. Fuentes relativas a `02-game/src/`.
 * Tabla exacta: sprints/sprint-02-protocolo-base.md, T5.
 */
export interface BasicOut {
  /** `ping` (`game/GameClient.java:178-181`). */
  ping(): string;
  /** `qping` (`game/GameClient.java:182-185`). */
  qping(): string;
  /** `rpong<payload>` (`game/GameClient.java:186-188`). */
  rpong(payload: string): string;
  /** `BA<cmd>`, sin validar el comando (`game/GameClient.java:2193-2194,2224-2237`). */
  adminCommand(cmd: string): string;
  /** `BD`: pide la fecha; el servidor contesta `BD...` y `BT...` (`game/GameClient.java:2255-2261`). */
  date(): string;
  /** `eU<id>`: gesto (sentarse es el 1); el servidor lo difunde con `eUK` (`game/GameClient.java:6106-6130`). */
  emote(id: number): string;
  /** `HS`: pide cambiar de personaje; el game contesta `HS<ticket>` y cierra (`game/GameClient.java:312-318`). */
  switchCharacter(): string;
  /** `dV`: cierra un documento; el servidor contesta `dV` (`game/GameClient.java:3212-3218`). */
  closeDocument(): string;
  /**
   * `TV<lista>[|<celda>|<dir>]`: fin del minijuego (sprint 52, H17). `lista` 1 a 3 aplica ese
   * premio; 0 o 4, ninguno. El servidor quita el ausente y, con celda y dirección, coloca al
   * personaje (`game/GameClient.java:279-281,10210-10241`, `dofus/aks/Tutorial.as:15-30`).
   */
  tutorialEnd(actionList: number, cell?: number, dir?: number): string;
  /**
   * `eD<dir>`: cambia la orientación del personaje; el servidor la difunde con `eD<id>|<dir>`
   * (sprint 52, H51; `game/GameClient.java:6083-6084`, `dofus/aks/Emotes.as:23-25`).
   */
  direction(dir: number): string;
  /**
   * `BW<nombre>`: ¿quién es? (`/whois`); sin nombre, uno mismo (`/whoami`). El servidor contesta
   * `BWK` o `PIEn<nombre>` (sprint 52, H30; `game/GameClient.java:2549-2572`, `dofus/aks/Basics.as:27-34`).
   */
  whoIs(name: string): string;
  /** `BYA`: ausente sí/no (`/away`); el servidor contesta `Im037` o `Im038` (`dofus/aks/Basics.as:39-42`). */
  away(): string;
  /** `BYI`: invisible sí/no (`/invisible`); `Im050` o `Im051` (`dofus/aks/Basics.as:43-46`). */
  invisible(): string;
  /**
   * `BaM<x>,<y>`: teletransporte de MJ a unas coordenadas (Ctrl + doble clic en el mapa;
   * `dofus/aks/Basics.as:19-22`, `MapExplorer.as:742-745`). El servidor solo lo atiende con grupo
   * de MJ (`game/handler/BasicsPackets.kt:400-425`).
   */
  gmMove(x: number, y: number): string;
  /** `GF`: libera el alma de la tumba (`game/GameClient.java:6412-6413`, `dofus/aks/Game.as:91-94`). */
  freeSoul(): string;
  /**
   * `GA618<id>`: sí a la boda que pregunta el sacerdote; `id` es el del `GA;617`
   * (`game/GameClient.java:6574-6583`, `dofus/aks/GameActions.as:83-86`).
   */
  acceptMarriage(id: number): string;
  /** `GA619<id>`: no a la boda (`game/GameClient.java:6584-6593`, `dofus/aks/GameActions.as:87-90`). */
  refuseMarriage(id: number): string;
  /**
   * `GA034<id>`: «Ponerse en busca de…» de un pergamino (sprint 53, H73); `id` es la misión del
   * enlace `asfunction:onHref,34|<id>` (`dofus/graphics/gapi/ui/DocumentParchment.as:83-93`,
   * `dofus/aks/GameActions.as:21-25`; `game/GameClient.java:6548-6549`).
   */
  signQuest(id: number): string;
}

// game/GameClient.java:178-181
function ping(): string {
  return "ping";
}

// game/GameClient.java:182-185
function qping(): string {
  return "qping";
}

// game/GameClient.java:186-188
function rpong(payload: string): string {
  return `rpong${payload}`;
}

// game/GameClient.java:2193-2194,2224-2237
function adminCommand(cmd: string): string {
  return `BA${cmd}`;
}

// game/GameClient.java:2255-2261
function date(): string {
  return "BD";
}

// game/GameClient.java:6081-6130
function emote(id: number): string {
  if (!Number.isSafeInteger(id)) throw new RangeError(`emote: ${id}`);
  return `eU${String(id)}`;
}

// game/GameClient.java:312-318
function switchCharacter(): string {
  return "HS";
}

// game/GameClient.java:3212-3218
function closeDocument(): string {
  return "dV";
}

// game/GameClient.java:279-281,10210-10241; dofus/aks/Tutorial.as:15-30
function tutorialEnd(actionList: number, cell?: number, dir?: number): string {
  if (!Number.isSafeInteger(actionList) || actionList < 0 || actionList > 9) {
    throw new RangeError(`TV.actionList: ${actionList}`);
  }
  if (cell === undefined || dir === undefined) return `TV${actionList}`;
  if (!Number.isSafeInteger(cell) || !Number.isSafeInteger(dir)) {
    throw new RangeError(`TV: celda ${cell}, dirección ${dir}`);
  }
  return `TV${actionList}|${cell}|${dir}`;
}

// game/GameClient.java:6083-6084; dofus/aks/Emotes.as:23-25
function direction(dir: number): string {
  if (!Number.isSafeInteger(dir) || dir < 0 || dir > 7) {
    throw new RangeError(`eD.dir: ${dir}`);
  }
  return `eD${dir}`;
}

// game/GameClient.java:2549-2572; dofus/aks/Basics.as:27-34
function whoIs(name: string): string {
  if (/[|\n\r\0]/u.test(name)) throw new RangeError("BW: nombre no válido");
  return `BW${name}`;
}

// dofus/aks/Basics.as:39-42
function away(): string {
  return "BYA";
}

// dofus/aks/Basics.as:43-46
function invisible(): string {
  return "BYI";
}

// server/game/src/game/handler/BasicsPackets.kt:400-425; dofus/aks/Basics.as:19-22
function gmMove(x: number, y: number): string {
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) {
    throw new RangeError(`BaM: ${x},${y}`);
  }
  return `BaM${x},${y}`;
}

// game/GameClient.java:6412-6413
function freeSoul(): string {
  return "GF";
}

// game/GameClient.java:6574-6583; dofus/aks/GameActions.as:21-25,83-86
function acceptMarriage(id: number): string {
  if (!Number.isSafeInteger(id)) throw new RangeError(`GA618.id: ${id}`);
  return `GA618${id}`;
}

// game/GameClient.java:6584-6593; dofus/aks/GameActions.as:87-90
function refuseMarriage(id: number): string {
  if (!Number.isSafeInteger(id)) throw new RangeError(`GA619.id: ${id}`);
  return `GA619${id}`;
}

// game/GameClient.java:6548-6549,6880-6887; dofus/aks/GameActions.as:21-25
function signQuest(id: number): string {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new RangeError(`GA034.id: ${id}`);
  }
  return `GA034${id}`;
}

export const basic: BasicOut = Object.freeze({
  ping,
  qping,
  rpong,
  adminCommand,
  date,
  emote,
  switchCharacter,
  closeDocument,
  tutorialEnd,
  direction,
  whoIs,
  away,
  invisible,
  gmMove,
  freeSoul,
  acceptMarriage,
  refuseMarriage,
  signQuest,
});
