/**
 * Escenario `fixtures/scenarios/sprint29-companion-fight.jsonl` (sprint 29, T7), grabado contra
 * Demonis real con `tools/bot/scripts/record-sprint29-companion.ts`: Dcuno (nivel 30, Inferno
 * activo) contra un grupo de `SPAWN 31,2,2`. El servidor mete al compañero tras `GS`
 * (`GA;181`, id -2, `QuestCompanionCombat.java:59-80`) y, en su turno, le pasa el control al dueño
 * con `SC`, `AB-2`, `GM`, `AI-2`, `As`, `SL` (6 hechizos 27242 a 27247), `Aa-2`, `SL` y `XC`
 * (`fight/Fight.java:2025-2055`). La sesión lo pilota con lo del sprint 17 (`fight/control.ts`) y
 * pasa su turno con `Gt` (`GameClient.java:6389-6398`); al acabar vuelve `AI38`/`Aa38`.
 */

import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import {
  selectIsMyTurn,
  selectPlayedFighter,
  selectPlayedId,
} from "../../src/selectors/fight";
import { selectSpellBar } from "../../src/selectors/fightView";
import { selectQuickBar } from "../../src/selectors/hud";
import type { SessionState } from "../../src/state/types";
import { FIGHT_LANG, parseRecords, runFightScenario } from "./fightRecords";

const raw = import.meta.glob(
  "../../../../fixtures/scenarios/sprint29-companion-fight.jsonl",
  { query: "?raw", import: "default", eager: true },
);
const text = Object.values(raw)[0];

const COMPANION = -2;
const OWNER = 38;
const SPELLS = [27242, 27243, 27244, 27245, 27246, 27247];

describe("scenario sprint29-companion-fight", () => {
  it("companion turn is controlled by the session", async () => {
    expect(
      text,
      "falta fixtures/scenarios/sprint29-companion-fight.jsonl",
    ).toBeDefined();
    const records = parseRecords(text);
    let companionTurn: SessionState | null = null;
    let afterCompanion: SessionState | null = null;
    let joined = false;
    const [outcome] = await runFightScenario(records, (_id, s) => {
      const f = s.fight;
      if (f === null) return;
      if (f.fighters.has(COMPANION)) joined = true;
      if (
        companionTurn === null &&
        f.phase === "active" &&
        f.turn?.actorId === COMPANION
      ) {
        companionTurn = s;
      }
      if (
        companionTurn !== null &&
        afterCompanion === null &&
        f.turn !== null &&
        f.turn.actorId !== COMPANION
      ) {
        afterCompanion = s;
      }
    });
    expect(outcome).toBeDefined();
    if (outcome === undefined) return;
    expect(joined, "el compañero entra en la pelea (GA;181)").toBe(true);

    // Turno del compañero: la sesión lo pilota.
    const turn = companionTurn as SessionState | null;
    expect(turn, "llega el turno del compañero").not.toBeNull();
    if (turn === null) return;
    expect(turn.fight?.controlledId).toBe(COMPANION);
    expect(turn.fight?.controlledInfo?.name).toBe("Inferno");
    expect(selectPlayedId(turn)).toBe(COMPANION);
    expect(selectPlayedFighter(turn)?.id).toBe(COMPANION);
    expect(selectIsMyTurn(turn)).toBe(true);
    // Barra de hechizos: los 6 del compañero, en los huecos 1 a 6.
    expect([...turn.spells.byId.keys()].sort()).toEqual(SPELLS);
    expect(
      selectQuickBar(turn, "spells", 1)
        .slice(0, 6)
        .map((slot) =>
          slot.content?.kind === "spell" ? slot.content.spellId : null,
        ),
    ).toEqual(SPELLS);
    expect(
      selectSpellBar(turn, FIGHT_LANG, 0)
        .map((e) => e.spellId)
        .sort(),
    ).toEqual(SPELLS);
    // `Gt` en ese turno es para el compañero.
    const pass = handleIntent(turn, { type: "passTurn" }, 0);
    expect(pass.result.ok).toBe(true);

    // Tras su turno, el control vuelve al dueño.
    const back = afterCompanion as SessionState | null;
    expect(back).not.toBeNull();
    expect(back?.fight?.controlledId ?? null).toBeNull();
    expect(back === null ? null : selectPlayedId(back)).toBe(OWNER);

    // Lo enviado coincide con lo grabado: dos `Gt` (el del dueño y el del compañero).
    expect(outcome.sent).toEqual(outcome.recorded);
    expect(outcome.sent.filter((l) => l === "Gt")).toHaveLength(2);
    expect(outcome.state.phase).toBe("world");
    expect(outcome.state.fight).toBeNull();
  });
});
