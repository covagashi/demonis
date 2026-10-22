/**
 * Datos de la tarjeta de un héroe (sprint 19, T3). Firma congelada por T1 (`docs/heroes.md`).
 */

import { modernClassById } from "../data/modernClasses";
import { selectDisplayedHp, selectMapInfo } from "../selectors/hud";
import type { SessionState } from "../state/types";
import type { HeroCard, HeroCardContext } from "./types";

type Rec = Readonly<Record<string, unknown>>;

function rec(value: unknown): Rec | null {
  return typeof value === "object" && value !== null ? (value as Rec) : null;
}

function nonEmpty(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

/** Clase: `modernClasses.ts` (21 a 27, de Demonis) y si no `G[id].sn` (o `.n`) del lang `classes`. */
function classNameOf(
  classId: number,
  lang: HeroCardContext["lang"],
): string | null {
  const modern = modernClassById(classId);
  if (modern !== undefined) return modern.name;
  const entry = rec(rec(rec(lang.classes)?.G)?.[String(classId)]);
  return nonEmpty(entry?.sn) ?? nonEmpty(entry?.n);
}

/** Servidor: `SR[id].n` del lang `servers`. */
function serverNameOf(
  id: number,
  lang: HeroCardContext["lang"],
): string | null {
  return nonEmpty(rec(rec(rec(lang.servers)?.SR)?.[String(id)])?.n);
}

/**
 * Vida de `selectDisplayedHp`, energía del bloque 6 de `As`, kamas del bloque 1, pods de `Ow`
 * (`SocketManager.java:305-309`, ya en `inventory.pods`), coordenadas de `MA.m[mapId]`, clase de
 * `G[id]` (o `modernClasses.ts`) y servidor de `SR[id].n`. Lo que falte es `null`; nunca lanza.
 */
export function selectHeroCard(
  state: SessionState,
  ctx: HeroCardContext,
): HeroCard {
  const character = state.character;
  const hp = selectDisplayedHp(state, ctx.now);
  const stats = state.stats;
  const { used, max } = state.inventory.pods;
  const info = selectMapInfo(state, ctx.lang);
  const serverId = state.account?.selectedServerId ?? null;
  return {
    phase: state.phase,
    name: character?.name ?? null,
    className:
      character === null ? null : classNameOf(character.classId, ctx.lang),
    level: character?.level ?? null,
    serverName: serverId === null ? null : serverNameOf(serverId, ctx.lang),
    mapId: state.map?.id ?? null,
    coords: info === null ? null : { x: info.x, y: info.y },
    hp: hp === null ? null : { value: hp.current, max: hp.max },
    energy:
      stats === null
        ? null
        : { value: stats.energy.current, max: stats.energy.max },
    // `Ow` aún no llegó mientras el máximo es 0.
    pods: max > 0 ? { value: used, max } : null,
    // Sin `As` (y sin kamas por otra vía) no se conoce el dato.
    kamas:
      stats === null && state.inventory.kamas === 0
        ? null
        : state.inventory.kamas,
    inFight: state.fight !== null,
  };
}
