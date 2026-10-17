import { describe, expect, it } from "vitest";

import { reduce } from "../../src/reduce";
import { autoReplies, type Effect } from "../../src/session/autoReplies";
import type { SessionState } from "../../src/state/types";
import {
  charPickState,
  KEY,
  loginState,
  packet,
  serverPickState,
  worldState,
} from "../helpers";

/** Aplica una línea al estado y devuelve lo que `autoReplies` ordena. */
function step(prev: SessionState, line: string): Effect[] {
  const p = packet(line);
  return autoReplies(prev, reduce(prev, p, 0), p);
}

const send = (line: string): Effect => ({ type: "send", line });

/** `serverPick` con el ticket ya recibido (como tras `AYK`). */
function afterAyk(): SessionState {
  return reduce(serverPickState(), packet("AYK127.0.0.1:15555;17"), 0);
}

describe("autoReplies", () => {
  it("autoReplies: HC sends version, credentials and Af in order", () => {
    expect(step(loginState({ language: "fr" }), `HC${KEY}`)).toEqual([
      send("1.43.7e|fr"),
      { type: "sendCredentials", key: KEY },
      send("Af"),
    ]);
    expect(step(loginState(), `HC${KEY}`)[0]).toEqual(send("1.43.7e|es"));
    // Fuera de la fase `login` no contesta.
    expect(step(charPickState(), `HC${KEY}`)).toEqual([]);
  });

  it("autoReplies: AlK sends Ax", () => {
    expect(step(loginState(), "AlK1")).toEqual([send("Ax")]);
    expect(step(loginState(), "AlK0")).toEqual([send("Ax")]);
  });

  it("autoReplies: AxK with autoSelect sends AX once", () => {
    const lines = ["AH1;0;110;1|2;1;110;1", "AlK1"];
    let state = loginState({ serverId: 2 });
    for (const line of lines) state = reduce(state, packet(line), 0);
    expect(step(state, "AxK86400000|2,1")).toEqual([send("AX2")]);
    // Con el servidor ya elegido, un segundo `AxK` no repite `AX`.
    const picked = reduce(state, packet("AxK86400000|2,1"), 0);
    expect(step(picked, "AxK86400000|2,1")).toEqual([]);
    // Sin autoselección no contesta.
    expect(step(serverPickState(), "AxK86400000|2,1")).toEqual([]);
    // Servidor fuera de línea: no se elige.
    let offline = loginState({ serverId: 1 });
    for (const line of lines) offline = reduce(offline, packet(line), 0);
    expect(step(offline, "AxK86400000|2,1")).toEqual([]);
  });

  it("autoReplies: AYK closes login and opens game", () => {
    expect(step(serverPickState(), "AYK127.0.0.1:15555;17")).toEqual([
      { type: "closeLink" },
      { type: "openGame", host: "127.0.0.1", port: 15555 },
    ]);
  });

  it("autoReplies: HG sends AT with the ticket", () => {
    expect(step(afterAyk(), "HG")).toEqual([send("AT17")]);
    // Sin ticket no contesta.
    expect(step(loginState(), "HG")).toEqual([]);
  });

  it("autoReplies: ATK0 sends AV, Ages and AL", () => {
    expect(step(afterAyk(), "ATK0")).toEqual([
      send("AV"),
      send("Ages"),
      send("AL"),
    ]);
    const english = reduce(
      loginState({ language: "en" }),
      packet("AYK127.0.0.1:15555;17"),
      0,
    );
    expect(step(english, "ATK0")[1]).toEqual(send("Agen"));
  });

  it("autoReplies: ATK1 closes the link", () => {
    expect(step(afterAyk(), "ATK1abcdef")).toEqual([{ type: "closeLink" }]);
  });

  it("autoReplies: ALK with autoSelect sends AS", () => {
    const base = reduce(
      serverPickState({ serverId: 2, characterId: 38 }),
      packet("AYK127.0.0.1:15555;17"),
      0,
    );
    expect(
      step(base, "ALK86400000|1|38;Dcuno;1;80;-1;-1;-1;,,,,;0;2;0"),
    ).toEqual([send("AS38")]);
    // Personaje ausente o muerto: se queda en la lista.
    expect(
      step(base, "ALK86400000|1|39;Dcdos;1;80;-1;-1;-1;,,,,;0;2;0"),
    ).toEqual([]);
    expect(
      step(base, "ALK86400000|1|38;Dcuno;1;80;-1;-1;-1;,,,,;0;2;1;3"),
    ).toEqual([]);
    // Sin autoselección tampoco.
    expect(
      step(afterAyk(), "ALK86400000|1|38;Dcuno;1;80;-1;-1;-1;,,,,;0;2;0"),
    ).toEqual([]);
  });

  it("autoReplies: ASK before world sends YSS1 then GC1 and in world sends nothing", () => {
    const line = "ASK|38|Dcuno|1|8|0|80|-1|-1|-1|";
    expect(step(charPickState(), line)).toEqual([send("YSS1"), send("GC1")]);
    const entering: SessionState = { ...charPickState(), phase: "entering" };
    expect(step(entering, line)).toEqual([send("YSS1"), send("GC1")]);
    expect(step(afterAyk(), line)).toEqual([send("YSS1"), send("GC1")]);
    expect(step(worldState(), line)).toEqual([]);
  });

  it("autoReplies: each GDM sends GD then one GI", () => {
    const entering = reduce(
      charPickState(),
      packet("ASK|38|Dcuno|1|8|0|80|-1|-1|-1|"),
      0,
    );
    // Sprint 11: `GD` (mapa completo) antes del `GI`.
    expect(step(entering, "GDM|10298|0802221745|3a045c1f")).toEqual([
      send("GD"),
      send("GI"),
    ]);
    expect(step(worldState(), "GDM|7423|0802221745|aa11")).toEqual([
      send("GD"),
      send("GI"),
    ]);
    // `GDK` y los paquetes sin regla no contestan.
    expect(step(entering, "GDK")).toEqual([]);
    expect(step(entering, "fC0")).toEqual([]);
  });

  it("autoReplies: rping answers rpong", () => {
    expect(step(worldState(), "rping123")).toEqual([send("rpong123")]);
  });

  it("autoReplies: unknown prefixes get no answer", () => {
    expect(step(worldState(), "ZZZ-nada")).toEqual([]);
    expect(step(worldState(), "Af1|1|1|1|2")).toEqual([]);
  });
});
