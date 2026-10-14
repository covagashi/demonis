/**
 * Escenario de entrada al mundo con datos sintéticos (`syntheticEnterRecords`), que tienen la
 * forma del fichero que graba `pnpm bot enter --account dctest1 --record ...`. Mientras ese
 * fichero no exista (PENDIENTE-SERVIDOR), esto cubre la misma lógica; el test sobre el fichero
 * real es `bot-enter.golden.test.ts`.
 */

import { describe, expect, it } from "vitest";

import {
  ENTER_SENT_PREFIXES,
  runEnterScenario,
  syntheticEnterRecords,
  toPlain,
} from "./enterRecords";

const run = () =>
  runEnterScenario(syntheticEnterRecords(), {
    sessionId: "h1",
    characterId: 38,
  });

describe("scenario synthetic bot-enter", () => {
  it("scenario synthetic bot-enter reaches world deterministically", async () => {
    const first = await run();
    expect(first.state.phase).toBe("world");
    expect(first.state.map).toEqual({
      id: 10298,
      date: "0802221745",
      keyHex: "3a045c1f",
      loaded: true,
      objectFrames: new Map(),
      objectInteractive: new Map(),
    });
    expect(first.state.character?.name).toBe("Dcuno");
    expect(first.phases).toEqual(["login", "serverPick", "entering", "world"]);
    expect(first.finished).toBe(true);
    expect(first.sent).toHaveLength(ENTER_SENT_PREFIXES.length);
    ENTER_SENT_PREFIXES.forEach((prefix, i) => {
      expect(first.sent[i], `línea ${i}`).toMatch(
        new RegExp(`^${prefix.replace(/[|.]/g, "\\$&")}`),
      );
    });
    // Sin la contraseña en lo enviado ni en el estado.
    expect(JSON.stringify(first)).not.toContain('"xxx"');
    // Dos ejecuciones dan el mismo estado final.
    const second = await run();
    expect(toPlain(second.state)).toEqual(toPlain(first.state));
    expect(second.sent).toEqual(first.sent);
  });

  it("scenario synthetic bot-enter matches snapshot", async () => {
    const { state } = await run();
    expect(toPlain(state)).toMatchSnapshot();
  });
});
