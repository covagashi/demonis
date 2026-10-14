import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  createFakeClock,
  createReplayTransport,
  createSession,
  EMPTY_LANG,
} from "@dc/game-core";
import { decodeMapData } from "@dc/game-core/rules";
import { parseRecord, serializeRecord } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import {
  buildScenario,
  withAnimatedObjects,
} from "../scripts/make-map-scenario";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const fixture = JSON.parse(
  readFileSync(resolve(root, "fixtures/maps/7411.json"), "utf8"),
);

describe("map replay scenario", () => {
  it("map scenario 7411 reaches the world with the zaap interactive", async () => {
    const records = buildScenario(fixture, {
      backgroundId: 71,
      gdf: ["297;1;1"],
      animated: 0,
    });
    const clock = createFakeClock();
    const replay = createReplayTransport(records, { clock, speed: 0 });
    const session = createSession({
      id: "h1",
      transport: replay,
      lang: EMPTY_LANG,
      clock,
    });
    expect(
      session.do({
        type: "login",
        account: "replay",
        password: "replay",
        serverId: 2,
        characterId: 38,
      }).ok,
    ).toBe(true);
    await clock.runUntilIdle();
    const state = session.getState();
    session.dispose();
    expect(state.phase).toBe("world");
    expect(state.map).toMatchObject({
      id: 7411,
      loaded: true,
      width: 15,
      height: 17,
      backgroundId: 71,
      cellCount: 479,
    });
    expect(state.map && "objectFrames" in state.map).toBe(true);
    expect(state.map?.objectFrames.get(297)).toBe(1);
    expect(state.map?.objectInteractive.get(297)).toBe(true);
    expect(state.map && "error" in state.map && state.map.error).toBeFalsy();
  });

  it("map scenario file fixtures/scenarios/map-7411.jsonl is the generated one", () => {
    const generated = buildScenario(fixture, {
      backgroundId: 71,
      gdf: ["297;1;1"],
      animated: 0,
    })
      .map(serializeRecord)
      .join("\n");
    const onDisk = readFileSync(
      resolve(root, "fixtures/scenarios/map-7411.jsonl"),
      "utf8",
    ).trimEnd();
    expect(onDisk).toBe(generated);
    for (const line of onDisk.split("\n")) parseRecord(line);
  });

  it("map scenario can put animated objects on the map", () => {
    const records = buildScenario(fixture, {
      backgroundId: 71,
      gdf: [],
      animated: 15,
    });
    const full = records.find((r) =>
      r.line.startsWith("GDM|7411|0711291819||"),
    );
    const data = full?.line.split("|")[11] ?? "";
    expect(data).toHaveLength(479 * 10);
    const animated = decodeMapData(data).filter((c) =>
      [26, 242, 448, 591, 208, 563, 210, 564].includes(c.layerObject2Num),
    );
    expect(animated).toHaveLength(15);
    expect(animated.every((c) => c.active === 1)).toBe(true);
    expect(withAnimatedObjects(data, 0)).toBe(data);
  });
});
