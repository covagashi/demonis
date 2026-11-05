/**
 * Estado y reducer de las donaciones de Pippop (sprint 42). Paquetes `EY`, `EYP`, `EYD` y `EYC`
 * (`kernel/Boutique.kt:21-48` y `docs/donaciones.md`, «Protocolo»).
 *
 * La tienda de puntos es un intercambio de tipo 20 (`ECK20|1`): que esté abierta lo dice
 * `SessionState.exchange`; aquí solo se guarda lo que traen `EY` (artículos) y `EYP` (saldo).
 * El saldo llega también fuera de la tienda (tras una donación) y puede ser negativo (una
 * devolución). `EYC` llega al entrar al juego, así que `char.selected` borra todo y el código se
 * rellena después; sin `EYC` (donaciones apagadas) `support` queda en `null`.
 */

import type { PointsShopEntry, ServerPacket } from "@dc/protocol";

import type { SessionState } from "./types";

export type { PointsShopEntry };

/** Tipo de intercambio de la tienda de puntos (`ECK20`). */
export const POINTS_SHOP_EXCHANGE = 20;

export interface SupportInfo {
  /** Código de apoyo de la cuenta (`PIP-XXXXX`). */
  code: string;
  /** Página de Ko-fi. */
  url: string;
}

export interface LastDonation {
  points: number;
  balance: number;
  /** Número de avisos recibidos: permite avisar dos veces con los mismos puntos. */
  count: number;
}

export interface DonationsState {
  /** Artículos del último `EY`; `null` hasta recibirlo (y mientras se reabre la tienda). */
  readonly shop: readonly PointsShopEntry[] | null;
  /** Último saldo conocido (`EYP`, `EYD`); `null` si aún no llegó ninguno. */
  readonly balance: number | null;
  /** `EYC`; `null` con las donaciones apagadas. */
  readonly support: SupportInfo | null;
  /** Último `EYD`, para el aviso de agradecimiento. */
  readonly lastDonation: LastDonation | null;
}

export function createDonationsState(): DonationsState {
  return { shop: null, balance: null, support: null, lastDonation: null };
}

function withDonations(
  state: SessionState,
  donations: DonationsState,
): SessionState {
  return { ...state, demonis: { ...state.demonis, donations } };
}

/** Reducer de `EY`, `EYP`, `EYD`, `EYC`. Se aplica después del reducer principal. */
export function reduceDonations(
  state: SessionState,
  packet: ServerPacket,
): SessionState {
  const current = state.demonis.donations;
  switch (packet.kind) {
    case "char.selected":
      return withDonations(state, createDonationsState());
    case "exchange.create":
      // Cada apertura empieza sin lista: el `EY` llega justo detrás.
      return packet.type === POINTS_SHOP_EXCHANGE && current.shop !== null
        ? withDonations(state, { ...current, shop: null })
        : state;
    case "donations.shopList":
      return withDonations(state, { ...current, shop: packet.entries });
    case "donations.balance":
      return withDonations(state, { ...current, balance: packet.balance });
    case "donations.received":
      return withDonations(state, {
        ...current,
        balance: packet.balance,
        lastDonation: {
          points: packet.points,
          balance: packet.balance,
          count: (current.lastDonation?.count ?? 0) + 1,
        },
      });
    case "donations.support":
      return withDonations(state, {
        ...current,
        support: { code: packet.code, url: packet.url },
      });
    default:
      return state;
  }
}
