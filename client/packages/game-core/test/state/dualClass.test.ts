/**
 * Sprint 28 T2: estado e intenciones de la doble clase. Líneas reales de
 * `fixtures/golden/demonis/dualclass-choose-remove.jsonl` (Dcuno, clase 8, charId 38).
 */

import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import type { Intent, IntentOutcome } from "../../src/intents/types";
import { reduce } from "../../src/reduce";
import type { SessionState } from "../../src/state/types";
import { feed, makeFight, worldState } from "../helpers";

const ALLOWED = "1,2,3,4,5,6,7,9,10,11,12,21,22,23,24,25,26,27";
const NONE = `YDC|8|0|${ALLOWED}`;
const CHOSEN = `YDC|8|22|${ALLOWED}`;
const CS_OK =
  "cs<font color='#B9121B'><b>Double classe active :</b> 8 / 22.</font>";
const CS_TWICE =
  "cs<font color='#B9121B'><b>Doble clase :</b> ya hay una clase secundaria definida.</font>";
const CS_REMOVED =
  "cs<font color='#B9121B'><b>Double classe supprimee :</b> 0 punto(s) de hechizos reembolsado(s).</font>";

const run = (state: SessionState, intent: Intent): IntentOutcome =>
  handleIntent(state, intent, 5000);

const withDual = (lines: readonly string[]): SessionState =>
  feed(reduce, worldState(), lines);

describe("dual class reducer", () => {
  it("is null until the first YDC", () => {
    expect(worldState().demonis.dualClass).toBeNull();
    expect(withDual([NONE]).demonis.dualClass).toEqual({
      primary: 8,
      secondary: 0,
      allowed: [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 21, 22, 23, 24, 25, 26, 27],
      pending: null,
      error: null,
    });
  });

  it("choose sets pending and the next YDC clears it", () => {
    const base = withDual([NONE]);
    const o = run(base, { type: "dualClassChoose", classId: 22 });
    expect(o.result).toEqual({ ok: true });
    expect(o.effects).toEqual([{ type: "send", line: "YDS|22" }]);
    expect(o.state.demonis.dualClass?.pending).toBe("choose");
    // La respuesta real: `cs` de éxito y `YDC` con la secundaria.
    const done = feed(reduce, o.state, [CS_OK, CHOSEN]);
    expect(done.demonis.dualClass).toMatchObject({
      secondary: 22,
      pending: null,
      error: null,
    });
  });

  it("keeps the last rejection cs until a YDC changes something", () => {
    const base = withDual([CHOSEN]);
    // Rechazo real con `YDS|23` tras tener secundaria (el cliente lo impide, pero el estado
    // debe poder recibirlo si la petición salió de otro sitio): se fuerza `pending`.
    const sent = {
      ...base,
      demonis: {
        ...base.demonis,
        dualClass: { ...base.demonis.dualClass!, pending: "choose" as const },
      },
    };
    const rejected = feed(reduce, sent, [CS_TWICE, CHOSEN]);
    expect(rejected.demonis.dualClass?.pending).toBeNull();
    expect(rejected.demonis.dualClass?.error).toBe(
      "Doble clase : ya hay una clase secundaria definida.",
    );
    // Un YDC idéntico (`YDQ`) no lo limpia.
    expect(
      feed(reduce, rejected, [CHOSEN]).demonis.dualClass?.error,
    ).not.toBeNull();
    // Uno que cambia algo, sí.
    expect(feed(reduce, rejected, [NONE]).demonis.dualClass?.error).toBeNull();
    // Enviar una petición nueva lo limpia.
    const again = run(rejected, { type: "dualClassRemove" });
    expect(again.state.demonis.dualClass?.error).toBeNull();
  });

  it("ignores cs without a pending request and unrelated cs", () => {
    const base = withDual([CHOSEN]);
    expect(feed(reduce, base, [CS_TWICE]).demonis.dualClass?.error).toBeNull();
    const pending = run(base, { type: "dualClassRemove" }).state;
    const after = feed(reduce, pending, [
      "cs<font color='#B9121B'>Otro aviso cualquiera</font>",
      CS_REMOVED,
      NONE,
    ]);
    expect(after.demonis.dualClass).toMatchObject({
      secondary: 0,
      pending: null,
      error: null,
    });
  });

  it("clears on a new character selection", () => {
    const s = feed(reduce, withDual([NONE]), [
      "ASK|38|Dcuno|1|8|0|80|-1|-1|-1|",
    ]);
    expect(s.demonis.dualClass).toBeNull();
  });
});

describe("dual class intents", () => {
  it("dualClassQuery sends YDQ", () => {
    const o = run(worldState(), { type: "dualClassQuery" });
    expect(o.result).toEqual({ ok: true });
    expect(o.effects).toEqual([{ type: "send", line: "YDQ" }]);
  });

  it("dualClassChoose refuses class not allowed", () => {
    const base = withDual(["YDC|8|0|1,2,3"]);
    const bad = run(base, { type: "dualClassChoose", classId: 22 });
    expect(bad.result).toEqual({ ok: false, reason: "invalid" });
    expect(bad.effects).toEqual([]);
    expect(bad.state).toBe(base);
    expect(run(base, { type: "dualClassChoose", classId: 2 }).result.ok).toBe(
      true,
    );
    // Con secundaria ya definida.
    const has = withDual([CHOSEN]);
    expect(run(has, { type: "dualClassChoose", classId: 23 }).result).toEqual({
      ok: false,
      reason: "invalid",
    });
    // Sin YDC todavía.
    expect(
      run(worldState(), { type: "dualClassChoose", classId: 22 }).result,
    ).toEqual({ ok: false, reason: "unavailable" });
  });

  it("dualClassChoose refuses in fight and while pending", () => {
    const base = withDual([NONE]);
    const fighting = { ...base, fight: makeFight() };
    expect(
      run(fighting, { type: "dualClassChoose", classId: 22 }).result,
    ).toEqual({
      ok: false,
      reason: "fight",
    });
    const sent = run(base, { type: "dualClassChoose", classId: 22 }).state;
    expect(run(sent, { type: "dualClassChoose", classId: 21 }).result).toEqual({
      ok: false,
      reason: "busy",
    });
  });

  it("dualClassRemove refuses in fight", () => {
    const base = withDual([CHOSEN]);
    const o = run({ ...base, fight: makeFight() }, { type: "dualClassRemove" });
    expect(o.result).toEqual({ ok: false, reason: "fight" });
    expect(o.effects).toEqual([]);
    const ok = run(base, { type: "dualClassRemove" });
    expect(ok.effects).toEqual([{ type: "send", line: "YDR" }]);
    expect(ok.state.demonis.dualClass?.pending).toBe("remove");
  });

  it("dualClassRemove refuses without a secondary class", () => {
    expect(run(withDual([NONE]), { type: "dualClassRemove" }).result).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
});
