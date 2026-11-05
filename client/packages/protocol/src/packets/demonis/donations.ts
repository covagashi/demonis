import type { FamilyEntry } from "../../entry";
import { fail, int } from "../../fields";
import { type ItemEffect, parseItemEffects } from "../../items/itemString";

/**
 * Donaciones de Pippop (sprint 42). Paquetes nuevos de Pippop que el Flash no conocía. Fuentes:
 * `kernel/Boutique.kt:21-48` (`open`, `getObjectList`: `ECK20|1` y `EY...`, relativo a
 * `server/game/src/`) y `docs/donaciones.md`, sección «Protocolo» (`EYP`, `EYD`, `EYC`; el
 * servidor vive en `feature/donations/`). `EY` va seguido de un dígito (id de plantilla) y `EYP`,
 * `EYD` y `EYC` de una letra: el registro despacha por el prefijo más largo, así que `EYP12`
 * nunca llega al parser de `EY`.
 */

/** Artículo de la tienda de puntos: `<plantilla decimal>;<efectos>;<puntos>`. */
export interface PointsShopEntry {
  templateId: number;
  effects: ItemEffect[];
  /** Precio en puntos de cuenta. */
  points: number;
}

/** `EY<id>;<efectos>;<puntos>|...`: lista de la tienda (el último `|` sobra). */
export interface PointsShopListPacket {
  kind: "donations.shopList";
  entries: PointsShopEntry[];
}

/** `EYP<saldo>`: saldo de puntos de la cuenta; puede ser negativo (devolución). */
export interface PointsBalancePacket {
  kind: "donations.balance";
  balance: number;
}

/** `EYD<puntos>|<saldo>`: llegó una donación. */
export interface DonationReceivedPacket {
  kind: "donations.received";
  points: number;
  balance: number;
}

/** `EYC<código>|<url>`: código de apoyo (`PIP-XXXXX`) y URL de Ko-fi. */
export interface SupportInfoPacket {
  kind: "donations.support";
  code: string;
  url: string;
}

export type DonationsPacket =
  | PointsShopListPacket
  | PointsBalancePacket
  | DonationReceivedPacket
  | SupportInfoPacket;

// kernel/Boutique.kt:44-47 (`id;efectos;puntos|`); la tienda vacía manda `EY` a secas.
function parseShopList(line: string): PointsShopListPacket {
  const body = line.slice(2);
  if (body !== "" && !/^\d/.test(body))
    fail("EY: se esperaba un id de plantilla");
  const entries: PointsShopEntry[] = [];
  for (const chunk of body.split("|")) {
    if (chunk === "") continue;
    const parts = chunk.split(";");
    if (parts.length !== 3) {
      fail(`EY: se esperaban 3 campos, llegaron ${parts.length} en ${chunk}`);
    }
    entries.push({
      templateId: int(parts[0], "EY.templateId"),
      effects: parseItemEffects(parts[1] ?? "", "EY.effects"),
      points: int(parts[2], "EY.points"),
    });
  }
  return { kind: "donations.shopList", entries };
}

// docs/donaciones.md, «Protocolo» (EYP)
function parseBalance(line: string): PointsBalancePacket {
  return {
    kind: "donations.balance",
    balance: int(line.slice(3), "EYP.balance"),
  };
}

// docs/donaciones.md, «Protocolo» (EYD)
function parseReceived(line: string): DonationReceivedPacket {
  const parts = line.slice(3).split("|");
  if (parts.length !== 2)
    fail(`EYD: se esperaban 2 campos, llegaron ${parts.length}`);
  return {
    kind: "donations.received",
    points: int(parts[0], "EYD.points"),
    balance: int(parts[1], "EYD.balance"),
  };
}

// docs/donaciones.md, «Protocolo» (EYC). La URL no contiene `|`; si lo tuviera, se une de nuevo.
function parseSupport(line: string): SupportInfoPacket {
  const body = line.slice(3);
  const sep = body.indexOf("|");
  if (sep <= 0) fail("EYC: se esperaban <código>|<url>");
  return {
    kind: "donations.support",
    code: body.slice(0, sep),
    url: body.slice(sep + 1),
  };
}

/** Entradas de la familia. */
export const DONATIONS_ENTRIES: readonly FamilyEntry<DonationsPacket>[] = [
  {
    prefix: "EY",
    kind: "donations.shopList",
    source: "kernel/Boutique.kt:21-48",
    parse: parseShopList,
  },
  {
    prefix: "EYP",
    kind: "donations.balance",
    source: "docs/donaciones.md (Protocolo); feature/donations/",
    parse: parseBalance,
  },
  {
    prefix: "EYD",
    kind: "donations.received",
    source: "docs/donaciones.md (Protocolo); feature/donations/",
    parse: parseReceived,
  },
  {
    prefix: "EYC",
    kind: "donations.support",
    source: "docs/donaciones.md (Protocolo); feature/donations/",
    parse: parseSupport,
  },
];
