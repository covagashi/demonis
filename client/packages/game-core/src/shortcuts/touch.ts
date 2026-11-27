/**
 * Sustituto táctil de cada atajo (sprint 55, T6). En móvil y tableta no hay teclado: toda acción del
 * registro (`SHORTCUT_ACTIONS`) declara aquí cómo se hace con el dedo. Un test falla si se añade un
 * atajo sin su entrada. Sin DOM.
 *
 * - `button`: un botón visible del HUD, de una ventana o de la barra de chat (`where` dice cuál).
 * - `menu`: una entrada del menú del móvil (`PhoneMenu`); `entry` es su `data-entry`.
 * - `gesture`: un gesto (tocar, mantener pulsado) del mundo o de la barra.
 * - `same-action`: la acción ya es un clic o un toque (el atajo era un añadido para el teclado).
 * - `not-applicable`: la acción solo existe para el teclado (autocompletar, mantener tecla) y no
 *   tiene función en la app; el motivo queda en `where`.
 */

import { SHORTCUT_ACTIONS } from "./registry";

export type TouchVia =
  | "button"
  | "menu"
  | "gesture"
  | "same-action"
  | "not-applicable";

export interface TouchSubstitute {
  readonly via: TouchVia;
  /** Qué botón o gesto lo sustituye, en español. */
  readonly where: string;
  /** `data-entry` de la entrada del menú del móvil (solo con `via: "menu"`). */
  readonly entry?: string;
}

function sub(
  via: TouchVia,
  where: string,
  entry?: string,
): Readonly<TouchSubstitute> {
  return Object.freeze(
    entry === undefined ? { via, where } : { via, where, entry },
  );
}

const FIXED: Readonly<Record<string, Readonly<TouchSubstitute>>> = {
  escape: sub(
    "button",
    "✕ de cada ventana, de la hoja y del chat; tocar el mundo cierra el chat",
  ),
  acceptDialog: sub("button", "Botón de confirmar del diálogo"),
  showTriggers: sub("menu", "Entrada «Salidas» del menú", "triggers"),
  monsterTooltips: sub(
    "gesture",
    "Mantener pulsado un monstruo o un jugador (nombres y ficha)",
  ),
  hideSprites: sub(
    "not-applicable",
    "Sin función en la app: el atajo del Flash (E, mantener) no tiene manejador",
  ),
  mounting: sub(
    "button",
    "Botón Montar / Desmontar de la ventana Montura (menú)",
  ),
  fullscreen: sub("menu", "Entrada «Pantalla completa» del menú", "fullscreen"),
  chatSend: sub("button", "Botón Enviar de la barra del chat"),
  chatTeam: sub("button", "Botón de canal (/g) y pestaña Grupo del chat"),
  chatGuild: sub("button", "Botón de canal (/g) y pestaña Gremio del chat"),
  chatHistoryUp: sub("button", "Botón ↑ de la barra del chat"),
  chatHistoryDown: sub("button", "Botón ↓ de la barra del chat"),
  whisperHistoryUp: sub("button", "Botón Privado de la barra del chat"),
  whisperHistoryDown: sub("button", "Botón Privado de la barra del chat"),
  autocomplete: sub(
    "not-applicable",
    "El teclado del sistema ya autocompleta; los nombres se eligen en las pestañas privadas",
  ),
  focusChat: sub("button", "Botón Chat arriba a la derecha"),
  replyLastWhisper: sub("button", "Botón Privado de la barra del chat"),
  chatMinimize: sub("button", "✕ del panel del chat"),
  chatMaximize: sub(
    "same-action",
    "El panel ocupa el área visible sobre el teclado",
  ),
  toggleGrid: sub(
    "menu",
    "Entrada «Rejilla» del menú (en pelea, la de la fila «Combate»)",
    "grid",
  ),
  toggleCoords: sub(
    "menu",
    "Fila «Mostrar coordenadas» de Opciones (entrada «Opciones» del menú)",
    "options",
  ),
  toggleTransparency: sub(
    "menu",
    "Entrada «Transparencia» del menú",
    "transparency",
  ),
  toggleBuffs: sub("menu", "Entrada «Bonificaciones» del menú", "buffs"),
  toggleTurnIllustration: sub(
    "menu",
    "Entrada «Turnos» del menú, en pelea",
    "turn-illustration",
  ),
  toggleSpriteInfos: sub(
    "not-applicable",
    "Sin función en la app: el atajo del Flash no tiene manejador",
  ),
  toggleFightInfos: sub(
    "menu",
    "Fila «Combate» del menú (Luchadores)",
    "fight-info",
  ),
  quickBarSwap: sub("button", "Primer botón de la barra (Hechizos / Objetos)"),
  toggleSpellWheel: sub(
    "same-action",
    "La rueda de hechizos es un ajuste de PC; en táctil la barra de casillas hace lo mismo",
  ),
  toggleMinimap: sub("button", "Pastilla del nombre del mapa"),
  toggleMovableBar: sub(
    "menu",
    "Entrada «Barra móvil» del menú",
    "movable-bar",
  ),
  toggleQuickItems: sub(
    "button",
    "Botón de objetos rápidos en la esquina inferior derecha",
  ),
  openInventory: sub(
    "menu",
    "Botón Inventario arriba a la derecha y entrada del menú",
    "inventory",
  ),
  openCharacteristics: sub("menu", "Entrada «Ficha» del menú", "character"),
  openSpells: sub("menu", "Entrada «Hechizos» del menú", "spells"),
  openQuests: sub("menu", "Entrada «Misiones» del menú", "quests"),
  openWorldMap: sub("menu", "Entrada «Mapa del mundo» del menú", "worldMap"),
  openFriends: sub("menu", "Entrada «Amigos» del menú", "friends"),
  openGuild: sub("menu", "Entrada «Gremio» del menú", "guild"),
  openMount: sub("menu", "Entrada «Montura» del menú", "mount"),
  openJobs: sub("menu", "Entrada «Oficios» del menú", "jobs"),
  openConsole: sub(
    "menu",
    "Entrada «Consola» del menú, solo para MJ",
    "console",
  ),
  openOptions: sub("menu", "Entrada «Opciones» del menú", "options"),
  passTurn: sub("button", "Botón redondo de turno, abajo a la derecha"),
  weaponAttack: sub("button", "Casilla del arma, primera de la barra en pelea"),
  toggleTactic: sub(
    "menu",
    "Fila «Combate» del menú (Modo táctico)",
    "fight-tactic",
  ),
  showCell: sub(
    "gesture",
    "Mantener pulsada la casilla (ficha y número de celda)",
  ),
  codeNext: sub("button", "Teclado numérico de la puerta con código"),
  codePrevious: sub("button", "Teclado numérico de la puerta con código"),
  codeClear: sub("button", "Botón Borrar del teclado de la puerta con código"),
  mergeRune: sub("button", "Botón Fusionar del taller de forjamagia"),
};

/** Sustituto táctil de una acción del registro, o `undefined` si no lo declara. */
export function touchSubstituteOf(
  actionId: string,
): Readonly<TouchSubstitute> | undefined {
  const fixed = FIXED[actionId];
  if (fixed !== undefined) return fixed;
  if (/^quickSlot\d+$/.test(actionId)) {
    return sub("gesture", "Tocar la casilla de la barra (se desliza de lado)");
  }
  if (/^movableSlot\d+$/.test(actionId)) {
    return sub("gesture", "Tocar la casilla de la barra móvil");
  }
  return undefined;
}

/** Acciones del registro sin sustituto táctil declarado (la prueba exige que sea una lista vacía). */
export function actionsWithoutTouchSubstitute(): readonly string[] {
  return SHORTCUT_ACTIONS.filter(
    (a) => touchSubstituteOf(a.id) === undefined,
  ).map((a) => a.id);
}
