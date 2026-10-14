/**
 * E2E del sprint 10 (T4, test 9.7 de A §9): paridad del mapa de disco con el mapa de red.
 * PENDIENTE-SERVIDOR: necesita Demonis levantado (`cd ../Demonis && docker compose -p demonis up -d`)
 * y `pnpm bot setup` ejecutado una vez (cuenta `dctest1` con `Dcuno` como MJ). Proyecto Vitest `e2e`
 * (`pnpm test:e2e -- map-parity`); `pnpm check` no lo ejecuta (excluye `**\/e2e/**`).
 *
 * Para cada uno de los 20 mapas de `tools/pipeline/verify/maps-sample.json`:
 *  1. el bot entra con `dctest1` y teletransporta a `Dcuno` con `TP <id> -1` (celda libre al azar,
 *     `CommandAdmin.java:440-500`);
 *  2. el servidor manda `GDM|<id>|<fecha>|<clave>` y, tras el `GD` automático del bot, el `GDM` largo
 *     (`GDM|id|fecha||w|h|bg|música|ambiente|exterior|caps|mapData|1`, `SocketManager.java:332-349`);
 *  3. se descifra el `mapData` del JSON de disco (`assets-out/maps/<id>_<fecha>[X].json`, con X si la
 *     clave del `GDM` corto no está vacía) con esa clave (`decryptMapData`) y se compara con el de red.
 * Cada mapa devuelve al personaje a su sitio con `resetCharacter()`.
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { decryptMapData } from "@dc/game-core/rules";
import { afterEach, describe, expect, it } from "vitest";

import { admin } from "../src/flows/admin";
import { enterWorld } from "../src/flows/enterWorld";
import { resetCharacter } from "../src/flows/resetCharacter";
import { type BotHarness, createBotHarness } from "../src/harness";
import { createBotSession } from "../src/session";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const OUT = process.env.DC_OUT ?? join(ROOT, "assets-out");

interface MapsSample {
  maps: { id: number; group: string; disk: string[] }[];
}

const SAMPLE = JSON.parse(
  readFileSync(
    join(ROOT, "tools", "pipeline", "verify", "maps-sample.json"),
    "utf8",
  ),
) as MapsSample;

const harnesses: BotHarness[] = [];

afterEach(async () => {
  for (const h of harnesses.splice(0)) await h.close();
});

/** `mapData` descifrado del JSON de disco para la fecha y la clave que manda el servidor. */
function diskPlain(
  id: number,
  date: string,
  keyHex: string,
): { plain: string; file: string } {
  const file = `${id}_${date}${keyHex === "" ? "" : "X"}.json`;
  const json = JSON.parse(readFileSync(join(OUT, "maps", file), "utf8")) as {
    mapData: string;
  };
  return { plain: decryptMapData(json.mapData, keyHex), file };
}

describe("map-parity", () => {
  it("GD mapData equals decrypted disk mapData for 20 maps", async () => {
    expect(SAMPLE.maps.length).toBe(20);
    const h = createBotHarness();
    harnesses.push(h);
    const gm = createBotSession(h, "h1");
    await enterWorld(gm, { account: "dctest1", character: "Dcuno" });
    const bad: string[] = [];
    try {
      for (const m of SAMPLE.maps) {
        const mark = gm.mark();
        await admin(gm, `TP ${m.id} -1`, { quietMs: 300 });
        await gm.waitForPacket(
          (p) => p.kind === "map.dataFull" && p.mapId === m.id,
          { since: mark, timeoutMs: 10_000 },
        );
        // las líneas crudas: el `GDM` corto puede llevar la clave vacía (mapas sin X)
        const lines = gm.log.entries.flatMap((e) =>
          e.kind !== "status" &&
          e.sessionId === gm.id &&
          e.seq >= mark &&
          e.dir === "in" &&
          e.line.startsWith(`GDM|${m.id}|`)
            ? [e.line.split("|")]
            : [],
        );
        const short = lines.find((f) => f.length === 4);
        const full = lines.find((f) => f.length === 13);
        if (!short || !full) {
          bad.push(
            `${m.id}: faltan los GDM (corto ${!!short}, largo ${!!full})`,
          );
          continue;
        }
        const date = short[2] as string;
        const key = short[3] as string;
        let disk: { plain: string; file: string };
        try {
          disk = diskPlain(m.id, date, key);
        } catch (e) {
          bad.push(
            `${m.id}: sin JSON de disco para fecha ${date} (${e instanceof Error ? e.message : String(e)})`,
          );
          continue;
        }
        if (disk.plain !== full[11]) {
          bad.push(
            `${m.id} (${disk.file}): mapData distinto (red ${(full[11] as string).length} car., disco ${disk.plain.length})`,
          );
        }
      }
    } finally {
      await resetCharacter(gm, { admin: gm });
    }
    expect(bad).toEqual([]);
  }, 300_000);
});
