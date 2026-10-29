/**
 * Selector de casas para la capa del mundo, el diálogo de compra o venta y el teclado de código
 * (sprint 24 T6 y T10). Nombre por `lang.houses.H`: `H.m[mapa]` da el tipo de casa del mapa y
 * `H.h[tipo].n` su nombre (el `id` de `hP` es de la casa en la BD, no un tipo, así que no sirve de
 * clave de `H.h`). Lo que falte → `null`.
 */

import type { LangData } from "../lang/types";
import type { CodePadState } from "../state/house";
import type { SessionState } from "../state/types";

export interface HouseRow {
  houseId: number;
  name: string | null;
  ownerPseudo: string | null;
  forSale: boolean;
  guildName: string | null;
  /** La casa es del personaje (`hL+` o el pseudónimo coincide). */
  own: boolean;
  /** Precio de venta, si `hL+` lo dio. */
  price: number | null;
}

export interface HouseDialogView {
  houseId: number;
  name: string | null;
  price: number;
  /** `sell` si la casa es del jugador (puede ponerla en venta); si no, `buy`. */
  mode: "buy" | "sell";
  ownerPseudo: string | null;
  guildName: string | null;
}

export interface HouseView {
  houses: readonly HouseRow[];
  dialog: HouseDialogView | null;
  codePad: CodePadState | null;
  /** Veces que el servidor dijo `KKE`: la UI vibra cuando cambia. */
  codeWrongCount: number;
}

interface HousesFamily {
  h?: Record<string, { n?: string }>;
  m?: Record<string, number>;
}

function housesOf(lang: LangData): HousesFamily | undefined {
  const fam = lang.houses;
  if (typeof fam !== "object" || fam === null) return undefined;
  const h = (fam as { H?: unknown }).H;
  return typeof h === "object" && h !== null ? (h as HousesFamily) : undefined;
}

/** `null` si no hay casas, ni diálogo, ni teclado. */
export function selectHouseView(
  state: SessionState,
  lang: LangData,
): HouseView | null {
  const w = state.world;
  if (w.houses.size === 0 && w.houseDialog === null && w.codePad === null) {
    return null;
  }
  const fam = housesOf(lang);
  const mapId = state.map?.id;
  const type = mapId === undefined ? undefined : fam?.m?.[String(mapId)];
  // `H.h[id]` con el id de `hP`/`hCK` (`House.as:181`); `H.m[mapa]` solo sirve dentro de la casa.
  const nameOf = (houseId: number | undefined): string | null =>
    (houseId === undefined ? undefined : fam?.h?.[String(houseId)]?.n) ??
    (type === undefined ? null : (fam?.h?.[String(type)]?.n ?? null));
  const me = state.account?.nickname ?? null;
  const rowOf = (houseId: number): HouseRow | null => {
    const h = w.houses.get(houseId);
    if (h === undefined) return null;
    return {
      houseId,
      name: nameOf(houseId),
      ownerPseudo: h.ownerPseudo,
      forSale: h.forSale,
      guildName: h.guild?.name ?? null,
      own: h.owned !== null || (me !== null && h.ownerPseudo === me),
      price: h.owned?.price ?? null,
    };
  };
  const houses = [...w.houses.keys()]
    .map(rowOf)
    .filter((r): r is HouseRow => r !== null);
  const d = w.houseDialog;
  const row = d === null ? null : rowOf(d.houseId);
  return {
    houses,
    dialog:
      d === null
        ? null
        : {
            houseId: d.houseId,
            name: nameOf(d.houseId),
            price: d.price,
            mode: row?.own === true ? "sell" : "buy",
            ownerPseudo: row?.ownerPseudo ?? null,
            guildName: row?.guildName ?? null,
          },
    codePad: w.codePad,
    codeWrongCount: w.codeWrongCount,
  };
}
