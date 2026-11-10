/**
 * Actores del mapa (contrato C4, ampliación del sprint 13, T1). Solo datos planos: sin clases,
 * sin Pixi y sin DOM. Los produce el reducer (`actors/reducer.ts`, T3) a partir de `actor.list`
 * (`GM`) y `actor.direction` (`eD`); la apariencia (`ActorLook`) y la etiqueta (`ActorLabel`) se
 * resuelven contra el lang con selectores memoizados (`actors/look.ts`, `actors/label.ts`).
 *
 * `ActorLook`, `FollowerLook` y `ActorLabel` no llevan nada de `@dc/protocol`: son lo que ve
 * `@dc/world` (que no puede importar el protocolo). Semántica completa:
 * `sprints/sprint-13-actores.md` y `packages/world/README.md`, sección «Actores».
 */

import type { ActorType, ActorWire } from "@dc/protocol";

import type { MoveMode, MoveTimeline } from "../rules/movement";

/** Tipo de actor: el `type` de su `ActorWire`. */
export type ActorKind = ActorType;

/**
 * Actor del mapa de una sesión (`SessionState.actors`, clave = `id`).
 *
 * - `cell` y `dir` son los vigentes: los de `wire` son los de la última alta y no se actualizan
 *   (un `eD` cambia `dir`; el sprint 14 cambia `cell` al moverse).
 * - `cell` puede valer `-1` solo mientras no ha llegado el actor del personaje local (entrada con
 *   celda `-1`; se corrige cuando llega, ver T3).
 * - `addedSeq` ordena las altas: `1 +` el mayor `addedSeq` de los actores presentes (0 si no hay
 *   ninguno), asignado al aplicar la entrada (de la última a la primera). Una re-creación (`~`)
 *   recibe uno nuevo. Solo importa el orden relativo (profundidad dentro de una celda: el que llega
 *   antes queda detrás).
 */
export interface Actor {
  id: number;
  cell: number;
  dir: number;
  kind: ActorKind;
  wire: ActorWire;
  addedSeq: number;
  /** Movimiento en curso o el último terminado (sprint 14); `null` si nunca se movió. */
  movement: ActorMovement | null;
  /** Animación forzada por una acción (`GA...;501`, sprint 14); `null` = ninguna. */
  anim: ActorAnim | null;
  /**
   * Último gesto difundido por `eUK` (sprint 32, T4.2); `0` si terminó (sprint 51) y ausente si no
   * hubo ninguno desde el alta o desde el último movimiento.
   */
  emote?: number;
}

/**
 * Movimiento difundido por el servidor (`GA<gaId>;1;...`). `cells` es el camino completo con la
 * celda de origen; `startedAt` el `now` de la sesión al recibirlo; `timeline` en ms desde
 * `startedAt` (`rules/movement.ts`). `gaId` es `null` si el `GA` no traía id.
 */
export interface ActorMovement {
  gaId: number | null;
  cells: readonly number[];
  startedAt: number;
  mode: MoveMode;
  mounted: boolean;
  timeline: MoveTimeline;
}

/** Animación pedida por una acción (`until` en ms de la sesión; `null` = sin fin). */
export interface ActorAnim {
  name: string;
  loop: boolean;
  until: number | null;
}

/** Color `0xRRGGBB`, o `null` = conservar el color original del clip (textura sin tinte). */
export type LookColor = number | null;
export type LookColors = readonly [LookColor, LookColor, LookColor];

/**
 * Accesorio resuelto con el lang `items` (`dofus/datacenter/Accessory.as`):
 * `type = tipoDelObvijevan ?? I.u[id].t`, `gfx = I.u[id].g`, `symbol = "<type>_<gfx>"`
 * (carpeta `accessories/<symbol>/`). `frame` solo en obvijevan (etiqueta `side + frame`).
 */
export interface ResolvedAccessory {
  templateId: number;
  symbol: string;
  frame: number | null;
}

/**
 * Montura de un jinete (`dofus/datacenter/Mount.as:28-112`). `gfxId = RI[modelo].g` (sprite de la
 * montura, `sprites/<gfxId>/`, animaciones `_Back` y `_Front`); `colors` = colores camaleón del
 * paquete (cada `null` sustituido por el color del propio jugador) o, sin ellos, `RI[modelo].c1..c3`
 * (`-1` = `null`); `riderGfxId` = gfx del jugador (jinete `riders/<riderGfxId>/`).
 */
export interface MountLook {
  modelId: number;
  gfxId: number;
  colors: LookColors;
  riderGfxId: number;
}

/**
 * Lo necesario para dibujar un actor (lo usan `@dc/world` y la UI del sprint 15). Para un jugador
 * montado, `gfxId` sigue siendo el del jugador (el jinete) y lo que se carga como cuerpo es
 * `mount.gfxId`.
 */
export interface ActorLook {
  gfxId: number;
  /** En %, 100 = 1. Van en el contenedor gráfico (el espejo, en el exterior). */
  scaleX: number;
  scaleY: number;
  colors: LookColors;
  /** Longitud 5, índice = hueco (0 arma, 1 sombrero, 2 capa, 3 mascota, 4 escudo). */
  accessories: readonly (ResolvedAccessory | null)[];
  mount: MountLook | null;
  /** `*` final del campo gfx: la escala X es siempre +1. */
  noFlip: boolean;
}

/**
 * Sprite enlazado a un actor (`SpriteHandler.as:91-128`): seguidores del campo gfx (mascota PNJ,
 * escoltas de Frigost) y miembros extra de un grupo de monstruos.
 *
 * - `role: "follower"`: elemento `i >= 1` del campo gfx. Forma `circle`: `childIndex = i - 1`,
 *   `linkedTo: "actor"`. Forma `line`: `childIndex = 2`, `linkedTo: "previous"` (el anterior de la
 *   lista; el primero, el actor). Colores `null`, sin accesorios ni montura, 4 direcciones.
 * - `role: "groupMember"`: miembro `i >= 1` de un grupo (`i` = posición en `members`):
 *   `childIndex = (i - 1) % 8`, `linkedTo: "actor"`; solo se dibuja con `viewAllMonstersInGroup`.
 *   Su dirección la fija `@dc/world` (`groupMemberDir`, T4), sin azar.
 */
export interface FollowerLook {
  look: ActorLook;
  childIndex: number;
  linkedTo: "actor" | "previous";
  role: "follower" | "groupMember";
}

/**
 * Texto al pasar el ratón (`DofusBattlefield.as:1953-2180`), sin HTML. `lines` de arriba abajo;
 * `title` (grupo de monstruos: `"<LEVEL> <suma de niveles>"`) se pinta encima de las líneas en
 * `LABEL_TITLE_COLOR`; `stars` = bonus de estrellas del grupo en %. `color` = color de las líneas.
 */
export interface ActorLabel {
  lines: readonly string[];
  title?: string;
  stars?: number;
  color: number;
}

/** Colores de `dofus/Constants.as:184-195`. */
export const LABEL_COLOR_CHARACTER = 0xffffff;
export const LABEL_COLOR_OTHER = 0xffff99;
export const LABEL_TITLE_COLOR = 0xffffff;
/** Índice de alineación 0, 1 y 2 (neutro, Bonta, Brakmar); otro índice = `LABEL_COLOR_OTHER`. */
export const NPC_ALIGNMENT_COLORS: readonly number[] = [
  0x66ff99, 0x00ffff, 0xff6666,
];

/**
 * Lo que los selectores de actores leen del lang (adaptador sobre `LangData`, T3). Todo es
 * síncrono, nunca lanza y devuelve `null` si la entrada no existe.
 */
export interface ActorLang {
  /** `I.u[id].t` y `I.u[id].g` (familia `items`). */
  itemLook(templateId: number): { type: number; gfx: number } | null;
  /** `N.d[t].n` (familia `npc`). */
  npcName(templateId: number): string | null;
  /**
   * `M[t].n`, `M[t].a` y los niveles por grado `M[t].g1.l .. M[t].g5.l` (familia `monsters`):
   * `alignment` = `-1` si no tiene; `levels[g - 1]` = nivel del grado `g` (los grados que falten no
   * están: la longitud puede ser menor que 5).
   */
  monster(
    templateId: number,
  ): { name: string; alignment: number; levels: readonly number[] } | null;
  /** `RI[id].g`, `RI[id].c1..c3` (decimal; `-1` = `null`) y `RI[id].n` (familia `rides`). */
  mountModel(
    modelId: number,
  ): { gfxId: number; colors: LookColors; name: string } | null;
  /** `NF.f[first] + " " + NF.n[last]` (familia `names`; INFERIDO, `Collector.java:73-107`). */
  collectorName(first: number, last: number): string | null;
  /**
   * Texto de la familia `lang` con `%1`, `%2`... sustituidos en orden (`DofusTranslator.getText`);
   * `null` si la clave no existe.
   */
  text(key: string, params?: readonly (string | number)[]): string | null;
}
