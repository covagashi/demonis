/**
 * Consola y `whois` (sprint 52, H30). `BAT` guarda la respuesta de un comando de MJ en
 * `world.gmConsole` (la ventana «Herramientas de MJ» la enseña, `Debug.as`); `BWK` escribe en el
 * chat lo que escribe `Basics.onWhoIs` (`dofus/aks/Basics.as:476-516`): `I_AM_IN_SINGLE_GAME` o
 * `IS_IN_SINGLE_GAME` (o los de pelea) con el nombre, la cuenta y el área.
 */

import type { PacketOf } from "@dc/protocol";

import { pushInfoLangLine } from "../chat/reducer";
import type { SessionState } from "../state/types";
import { GM_CONSOLE_MAX } from "../state/world";

export function reduceGmConsole(
  state: SessionState,
  packet: PacketOf<"basic.console">,
  now: number,
): SessionState {
  const list = state.world.gmConsole;
  const seq = (list[list.length - 1]?.seq ?? 0) + 1;
  const next = [
    ...list,
    { seq, at: now, level: packet.level, text: packet.text },
  ];
  return {
    ...state,
    world: {
      ...state.world,
      gmConsole:
        next.length > GM_CONSOLE_MAX
          ? next.slice(next.length - GM_CONSOLE_MAX)
          : next,
    },
  };
}

/** Plantillas en español por si el lang no las tiene (las del lang mandan). */
const FALLBACKS: Readonly<Record<string, string>> = {
  I_AM_IN_SINGLE_GAME: "Me llamo %1 (%2) y estoy en %3.",
  I_AM_IN_GAME: "Estoy %1 (%2) en un combate.",
  IS_IN_SINGLE_GAME: "%1 (%2) está en %3.",
  IS_IN_GAME: "%1 se encuentra en juego en %2 (%3).",
};

export function reduceWhoIs(
  state: SessionState,
  packet: PacketOf<"basic.whois">,
  now: number,
): SessionState {
  if (packet.state !== 1 && packet.state !== 2) return state;
  // `_loc5_.toLowerCase() == Basics.login` (`Basics.as:494`): el servidor manda el apodo y el Flash lo
  // compara con la cuenta escrita al entrar, así que con apodo distinto sale la forma de tercera persona.
  const self =
    state.account !== null &&
    packet.account.toLowerCase() === state.account.name.toLowerCase();
  const key = self
    ? packet.state === 1
      ? "I_AM_IN_SINGLE_GAME"
      : "I_AM_IN_GAME"
    : packet.state === 1
      ? "IS_IN_SINGLE_GAME"
      : "IS_IN_GAME";
  return pushInfoLangLine(
    state,
    {
      key,
      params: [packet.name, packet.account, { area: packet.area }],
      fallback: FALLBACKS[key] ?? "",
    },
    now,
  );
}
