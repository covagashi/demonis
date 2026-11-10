/**
 * Selectores de la ventana de montura y del establo y cercado (sprint 24 T4/T6). Leen la familia
 * `rides` del lang (`assets-out/lang/<idioma>/rides.json`: `RI` razas, `RIA` capacidades). Lo que
 * falte en el lang queda a `null`.
 */

import type { GuildEmblemWire, Mount, MountEffect } from "@dc/protocol";

import { formatEffect } from "../items/effectText";
import type { LangData } from "../lang/types";
import type { SessionState } from "../state/types";

export interface MountBar {
  cur: number;
  max: number;
  /** 0 a 100. */
  percent: number;
}

export type SerenityZone = "aggressive" | "balanced" | "serene";

export interface MountSerenity {
  value: number;
  min: number;
  max: number;
  /** Posición del marcador, 0 a 100. */
  percent: number;
  zone: SerenityZone;
}

export interface MountCapacityView {
  id: number;
  name: string | null;
  description: string | null;
}

export interface MountBonus {
  effect: number;
  value: number;
  text: string;
}

export interface MountView {
  id: number;
  name: string;
  /** `RI[color].n`; `null` si el lang no conoce la raza. */
  raceName: string | null;
  /** Colores `c1`, `c2` y `c3` de `RI` (`-1` = color original); `null` sin raza en el lang. */
  raceColors: readonly [number, number, number] | null;
  /** Gfx del muñeco (`RI[color].g`). */
  raceGfx: number | null;
  sex: "male" | "female";
  level: number;
  xp: { cur: number; min: number; max: number; percent: number };
  energy: MountBar;
  maturity: MountBar;
  love: MountBar;
  stamina: MountBar;
  tiredness: MountBar;
  reproductions: MountBar & { castrated: boolean };
  serenity: MountSerenity;
  capacities: readonly MountCapacityView[];
  effects: readonly MountEffect[];
  /**
   * Bonus al montarla: los `effects` de la cadena (`Mount.java:1124-1134`, `<id hex>#<valor hex>#0#0`,
   * solo valores positivos) con el texto de `lang.effects.E[id].d`. Los efectos sin plantilla se omiten.
   */
  bonuses: readonly MountBonus[];
  podsMax: number;
  mountable: boolean;
  wild: boolean;
  fecund: boolean;
  fecundHours: number | null;
  /**
   * Los 14 antepasados de la cadena (`Mount.kt:121-128`): padre y madre (0 y 1), abuelos (2 a 5) y
   * bisabuelos (6 a 13), cada nivel con la rama del padre delante.
   */
  ancestors: readonly MountAncestor[];
}

/**
 * Antepasado de una montura (sprint 49, H40; `MountAncestorsViewer.as`). `model` es el color (raza)
 * del antepasado; `null` si se desconoce (`?` en la cadena, o `0` en el Flash).
 */
export interface MountAncestor {
  model: number | null;
  raceName: string | null;
  raceColors: readonly [number, number, number] | null;
}

export interface MountWindowView {
  mount: MountView | null;
  riding: boolean;
  /** Porcentaje de XP donada (0 a 90). */
  xpShare: number;
  /** `true` si montar tiene sentido: hay montura equipada y es montable. */
  canRide: boolean;
}

interface RidesFamily {
  RI?: Record<
    string,
    { n?: string; c1?: string; c2?: string; c3?: string; g?: string }
  >;
  RIA?: Record<string, { n?: string; d?: string }>;
}

function ridesOf(lang: LangData): RidesFamily {
  const rides = lang.rides;
  return typeof rides === "object" && rides !== null
    ? (rides as RidesFamily)
    : {};
}

const percentOf = (cur: number, max: number): number =>
  max <= 0 ? 0 : Math.max(0, Math.min(100, (cur / max) * 100));

const bar = (g: { cur: number; max: number }): MountBar => ({
  cur: g.cur,
  max: g.max,
  percent: percentOf(g.cur, g.max),
});

function colorNumber(text: string | undefined): number | null {
  if (text === undefined || !/^-?\d+$/.test(text)) return null;
  return Number(text);
}

export function serenityZone(value: number): SerenityZone {
  if (value < -2000) return "aggressive";
  if (value > 2000) return "serene";
  return "balanced";
}

function bonusesOf(
  effects: readonly MountEffect[],
  lang: LangData,
): MountBonus[] {
  const table = (
    lang.effects as { E?: Record<string, { d?: unknown }> } | undefined
  )?.E;
  const out: MountBonus[] = [];
  for (const e of effects) {
    const pattern = table?.[String(e.effect)]?.d;
    if (typeof pattern !== "string") continue;
    out.push({
      effect: e.effect,
      value: e.value,
      text: formatEffect(pattern, [e.value, undefined, undefined, undefined]),
    });
  }
  return out;
}

/** Vista de una montura con los nombres del lang. */
/** Número de antepasados que guarda el servidor (`Mount.kt:69`). */
const MOUNT_ANCESTOR_COUNT = 14;

function ancestorsOf(
  wire: readonly string[],
  rides: RidesFamily,
): MountAncestor[] {
  return Array.from({ length: MOUNT_ANCESTOR_COUNT }, (_, i) => {
    const model = colorNumber(wire[i]);
    const known = model !== null && model !== 0;
    const race = known ? rides.RI?.[String(model)] : undefined;
    const c1 = colorNumber(race?.c1);
    const c2 = colorNumber(race?.c2);
    const c3 = colorNumber(race?.c3);
    return {
      model: known ? model : null,
      raceName: race?.n ?? null,
      raceColors:
        c1 === null || c2 === null || c3 === null ? null : [c1, c2, c3],
    };
  });
}

export function buildMountView(mount: Mount, lang: LangData): MountView {
  const rides = ridesOf(lang);
  const race = rides.RI?.[String(mount.color)];
  const c1 = colorNumber(race?.c1);
  const c2 = colorNumber(race?.c2);
  const c3 = colorNumber(race?.c3);
  const gfx = colorNumber(race?.g);
  const { cur, min, max } = mount.serenity;
  return {
    id: mount.id,
    name: mount.name,
    raceName: race?.n ?? null,
    raceColors: c1 === null || c2 === null || c3 === null ? null : [c1, c2, c3],
    raceGfx: gfx,
    sex: mount.sex === 1 ? "female" : "male",
    level: mount.level,
    xp: {
      cur: mount.xp.cur,
      min: mount.xp.min,
      max: mount.xp.max,
      percent: percentOf(
        mount.xp.cur - mount.xp.min,
        mount.xp.max - mount.xp.min,
      ),
    },
    energy: bar(mount.energy),
    maturity: bar(mount.maturity),
    love: bar(mount.love),
    stamina: bar(mount.stamina),
    tiredness: bar(mount.tiredness),
    reproductions: {
      ...bar({
        cur: Math.max(0, mount.reproductions.cur),
        max: mount.reproductions.max,
      }),
      castrated: mount.reproductions.cur === -1,
    },
    serenity: {
      value: cur,
      min,
      max,
      percent: percentOf(cur - min, max - min),
      zone: serenityZone(cur),
    },
    capacities: mount.capacities.map((id) => {
      const capacity = rides.RIA?.[String(id)];
      return {
        id,
        name: capacity?.n ?? null,
        description: capacity?.d ?? null,
      };
    }),
    effects: mount.effects,
    bonuses: bonusesOf(mount.effects, lang),
    podsMax: mount.podsMax,
    mountable: mount.mountable,
    wild: mount.wild,
    fecund: mount.fecund,
    fecundHours: mount.fecundHours < 0 ? null : mount.fecundHours,
    ancestors: ancestorsOf(mount.ancestors, rides),
  };
}

/** Ventana de montura (D): la equipada, si está montado y la XP donada. Siempre existe. */
export function selectMountView(
  state: SessionState,
  lang: LangData,
): MountWindowView {
  const { equipped, riding, xpShare } = state.world.mount;
  return {
    mount: equipped === null ? null : buildMountView(equipped, lang),
    riding,
    xpShare,
    canRide: equipped?.mountable === true,
  };
}

export interface ParkMountRow {
  id: number;
  name: string;
  raceName: string | null;
  /** Colores de la raza (`-1` = color original); `null` sin raza en el lang. */
  raceColors: readonly [number, number, number] | null;
  level: number;
  sex: "male" | "female";
  fecund: boolean;
  mountable: boolean;
  /** Nombres de las capacidades (`lang.rides.RIA`), sprint 47 H68. */
  capacities: readonly string[];
}

export interface ParkView {
  mapId: number;
  ownership: "public" | "forSale" | "owned";
  owner: number;
  price: number;
  size: number;
  maxObjects: number;
  guild: { name: string; emblem: GuildEmblemWire | null } | null;
  /** Monturas en el cercado y capacidad (`size`). */
  occupancy: { used: number; capacity: number };
  stable: readonly ParkMountRow[];
  paddock: readonly ParkMountRow[];
  equipped: ParkMountRow | null;
  saleDialog: { mapId: number; price: number } | null;
  /** `true` si hay un `ECK16` abierto. */
  open: boolean;
}

function row(mount: Mount, lang: LangData): ParkMountRow {
  const race = ridesOf(lang).RI?.[String(mount.color)];
  const c1 = colorNumber(race?.c1);
  const c2 = colorNumber(race?.c2);
  const c3 = colorNumber(race?.c3);
  return {
    id: mount.id,
    name: mount.name,
    raceName: race?.n ?? null,
    raceColors: c1 === null || c2 === null || c3 === null ? null : [c1, c2, c3],
    level: mount.level,
    sex: mount.sex === 1 ? "female" : "male",
    fecund: mount.fecund,
    mountable: mount.mountable,
    capacities: mount.capacities.map(
      (id) => ridesOf(lang).RIA?.[String(id)]?.n ?? `#${id}`,
    ),
  };
}

/** Establo y cercado del mapa; `null` si el mapa no tiene cercado (sin `Rp`). */
export function selectParkView(
  state: SessionState,
  lang: LangData,
): ParkView | null {
  const park = state.world.park;
  if (park === null) return null;
  const equipped = state.world.mount.equipped;
  return {
    mapId: park.mapId,
    ownership:
      park.owner === -1 ? "public" : park.owner === 0 ? "forSale" : "owned",
    owner: park.owner,
    price: park.price,
    size: park.size,
    maxObjects: park.maxObjects,
    guild: park.guild,
    occupancy: { used: park.paddock.length, capacity: park.size },
    stable: park.stable.map((m) => row(m, lang)),
    paddock: park.paddock.map((m) => row(m, lang)),
    equipped: equipped === null ? null : row(equipped, lang),
    saleDialog: park.saleDialog,
    open: state.exchange?.type === 16,
  };
}

/**
 * Objeto de crianza en `cell` del cercado del gremio propio (sprint 49, H40): el Flash solo ofrece
 * «Retirar» (`Ro`) si el objeto trae durabilidad y el cercado es del gremio
 * (`DofusBattlefield.as:2386-2394`, `MountPark.isMine`). `null` en cualquier otro caso.
 */
export function selectParkObjectAt(
  state: SessionState,
  cell: number,
): {
  cell: number;
  templateId: number;
  durability: readonly [number, number];
} | null {
  if (state.fight !== null) return null;
  const park = state.world.park;
  const guild = state.social.guild;
  if (
    park === null ||
    guild === null ||
    park.mapId !== state.map?.id ||
    park.guild?.name !== guild.name
  ) {
    return null;
  }
  const obj = state.world.mapScene.groundObjects.get(cell);
  if (obj?.durability === undefined) return null;
  return { cell, templateId: obj.templateId, durability: obj.durability };
}
