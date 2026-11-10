/**
 * Taller con cliente (sprint 48, H23). Fuentes relativas a `02-game/src/`; formatos reales en
 * `fixtures/golden/exchange/secure-craft.jsonl`.
 *
 * Es un intercambio de tipo 12 (artesano) o 13 (cliente) con `ECK<tipo>|<casillas>;<skill>`
 * (`game/GameClient.java:3309-3321`). Sobre el estado genérico `exchange`:
 * - Los ingredientes son los `EMK`/`EmK` de siempre: `local` lo que pone uno, `distant` el otro.
 * - El pago solo lo toca el cliente (`EP`, `:5153-5172`): `Ep<1|2>;G<total>` a los dos, `Ep<n>;O+`
 *   con plantilla y efectos al artesano y sin ellos al cliente (`entity/exchange/CraftSecure.java:
 *   132-221`). Cualquier cambio quita el «listo» de los dos (`EK0<id>`, ya lo hace el genérico).
 * - Con los dos listos el servidor fabrica (`CraftSecure.apply`, `:47-100`): `ErKO+` con el objeto en la
 *   casilla común y `EcK;<plantilla>;T<cliente>` / `;B<artesano>` (o `EcEI`, `EcEF`). No manda
 *   `EMKO-`: la mesa y el pago se vacían aquí al llegar el `Ec` (AS2 `aks/Exchange.as`, `onCraft`).
 */

import type { ItemEffect, PacketOf, ServerPacket } from "@dc/protocol";

import type { ExchangeState, SessionState } from "./types";

export interface SecurePayItem {
  qty: number;
  /** Solo en el lado del artesano (el cliente la saca de su inventario). */
  templateId: number | null;
  effects: readonly ItemEffect[];
}

export interface SecurePayBar {
  items: ReadonlyMap<number, SecurePayItem>;
  kamas: number;
}

export interface SecureCraftResult {
  ok: boolean;
  templateId: number | null;
  /** Nombre del otro en `EcK;...;T<nombre>`/`;B<nombre>`. */
  peer: string | null;
  reason: "invalid" | "failed" | null;
}

export interface SecureCraftState {
  role: "artisan" | "client";
  slots: number;
  skillId: number;
  pay: SecurePayBar;
  payIfSuccess: SecurePayBar;
  /** Objeto de la casilla común (`ErKO+`). */
  coop: {
    guid: number;
    templateId: number;
    quantity: number;
    effects: readonly ItemEffect[];
  } | null;
  /** Último resultado (`Ec`); cuenta cada uno para que la interfaz lo enseñe aunque se repita. */
  result: SecureCraftResult | null;
  results: number;
}

const emptyBar = (): SecurePayBar => ({ items: new Map(), kamas: 0 });

export const SECURE_CRAFT_ARTISAN = 12;
export const SECURE_CRAFT_CLIENT = 13;

export function isSecureCraftType(type: number): boolean {
  return type === SECURE_CRAFT_ARTISAN || type === SECURE_CRAFT_CLIENT;
}

function withSecure(
  state: SessionState,
  exchange: ExchangeState,
  secureCraft: SecureCraftState,
): SessionState {
  return { ...state, exchange: { ...exchange, secureCraft } };
}

function reducePay(
  bar: SecurePayBar,
  packet: PacketOf<"exchange.payMove">,
): SecurePayBar {
  if (packet.what === "kamas") return { ...bar, kamas: packet.kamas };
  const items = new Map(bar.items);
  if (packet.op === "remove") items.delete(packet.guid);
  else {
    const old = items.get(packet.guid);
    items.set(packet.guid, {
      qty: packet.quantity,
      templateId: packet.templateId ?? old?.templateId ?? null,
      effects: packet.effects ?? old?.effects ?? [],
    });
  }
  return { ...bar, items };
}

function parseOpen(data: string | null): { slots: number; skillId: number } {
  const m = /^(\d+);(\d+)$/.exec(data ?? "");
  return m === null
    ? { slots: 0, skillId: 0 }
    : { slots: Number(m[1]), skillId: Number(m[2]) };
}

export function reduceSecureCraft(
  state: SessionState,
  packet: ServerPacket,
): SessionState {
  const exchange = state.exchange;
  if (exchange === null) return state;
  if (packet.kind === "exchange.create") {
    if (!isSecureCraftType(packet.type)) return state;
    return withSecure(state, exchange, {
      role: packet.type === SECURE_CRAFT_ARTISAN ? "artisan" : "client",
      ...parseOpen(packet.data),
      pay: emptyBar(),
      payIfSuccess: emptyBar(),
      coop: null,
      result: null,
      results: 0,
    });
  }
  const secure = exchange.secureCraft;
  if (secure === undefined) return state;
  switch (packet.kind) {
    case "exchange.payMove":
      return withSecure(
        state,
        exchange,
        packet.bar === 1
          ? { ...secure, pay: reducePay(secure.pay, packet) }
          : { ...secure, payIfSuccess: reducePay(secure.payIfSuccess, packet) },
      );
    case "exchange.coopMove":
      return withSecure(state, exchange, {
        ...secure,
        coop:
          packet.op === "remove"
            ? null
            : {
                guid: packet.guid,
                templateId: packet.templateId,
                quantity: packet.quantity,
                effects: packet.effects,
              },
      });
    case "exchange.localMove":
    case "exchange.distantMove":
      // Tocar la mesa tras un resultado lo borra (como el taller nativo).
      return secure.result === null && secure.coop === null
        ? state
        : withSecure(state, exchange, { ...secure, result: null, coop: null });
    case "job.craftResult": {
      const result: SecureCraftResult = packet.ok
        ? {
            ok: true,
            templateId: packet.templateId,
            peer: packet.peer?.name ?? null,
            reason: null,
          }
        : { ok: false, templateId: null, peer: null, reason: packet.reason };
      return {
        ...state,
        exchange: {
          ...exchange,
          local: { items: new Map(), kamas: 0 },
          distant: { items: new Map(), kamas: 0 },
          secureCraft: {
            ...secure,
            pay: emptyBar(),
            payIfSuccess: emptyBar(),
            coop: packet.ok ? secure.coop : null,
            result,
            results: secure.results + 1,
          },
        },
      };
    }
    default:
      return state;
  }
}
