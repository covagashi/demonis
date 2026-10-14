/**
 * E2E del sprint 11 contra Demonis REAL en docker. PENDIENTE-SERVIDOR: necesita el servidor
 * levantado (`cd ../Demonis && docker compose -p demonis up -d`) y `pnpm bot setup` ejecutado una
 * vez (cuenta `dctest1` con `Dcuno` como MJ). Proyecto Vitest `e2e` (`pnpm test:e2e -- sprint11`);
 * `pnpm check` no lo ejecuta (excluye `**\/e2e/**`).
 *
 * Comprueba que `GD` devuelve el mapa descifrado: el sha1 del `mapData` recibido coincide con el
 * de `fixtures/maps/<id>.json` (sprint 11 T1) y la sesión construye la rejilla de 479 celdas.
 * Cada test devuelve al personaje a su sitio con `resetCharacter()`.
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { selectMapGrid } from "@dc/game-core";
import { afterEach, describe, expect, it } from "vitest";

import { admin } from "../src/flows/admin";
import { enterWorld } from "../src/flows/enterWorld";
import { resetCharacter } from "../src/flows/resetCharacter";
import { type BotHarness, createBotHarness } from "../src/harness";
import { createBotSession } from "../src/session";

const FIXTURES = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "fixtures",
  "maps",
);

const harnesses: BotHarness[] = [];

afterEach(async () => {
  for (const h of harnesses.splice(0)) await h.close();
});

function sha1Fixture(id: number): string {
  const fx = JSON.parse(readFileSync(join(FIXTURES, `${id}.json`), "utf8")) as {
    sha1Plain: string;
  };
  return fx.sha1Plain;
}

/** Teletransporta a `Dcuno` con la consola (`BA` + `TP <mapa> <celda>`) y mide el `GDM` completo. */
async function gdFullAt(mapId: number, cellId: number) {
  const h = createBotHarness();
  harnesses.push(h);
  const gm = createBotSession(h, "h1");
  await enterWorld(gm, { account: "dctest1", character: "Dcuno" });
  try {
    const mark = gm.mark();
    // El comando es `TP <mapID> <cellID>` (CommandAdmin.java:440-500); sin respuesta de texto
    // fiable, se espera el paquete del mapa.
    await admin(gm, `TP ${mapId} ${cellId}`, { quietMs: 300 });
    const packet = await gm.waitForPacket(
      (p) => p.kind === "map.dataFull" && p.mapId === mapId,
      { since: mark, timeoutMs: 10_000 },
    );
    if (packet.kind !== "map.dataFull") throw new Error("paquete inesperado");
    await gm.waitForState((st) => selectMapGrid(st)?.id === mapId, {
      timeoutMs: 5_000,
    });
    return {
      sha1: createHash("sha1").update(packet.mapData, "latin1").digest("hex"),
      length: packet.mapData.length,
      cellCount: selectMapGrid(gm.state)?.cellCount,
      irregular: selectMapGrid(gm.state)?.irregular,
    };
  } finally {
    await resetCharacter(gm, { admin: gm });
  }
}

describe("sprint11", () => {
  it("sprint11: GD returns decrypted map 10000", async () => {
    const r = await gdFullAt(10000, 400);
    expect(r.sha1).toBe(sha1Fixture(10000));
    expect(r.length).toBe(4790);
    expect(r.cellCount).toBe(479);
    expect(r.irregular).toBe(false);
  });

  it("sprint11: GD returns decrypted map 7411", async () => {
    const r = await gdFullAt(7411, 311);
    expect(r.sha1).toBe(sha1Fixture(7411));
    expect(r.length).toBe(4790);
    expect(r.cellCount).toBe(479);
  });
});
