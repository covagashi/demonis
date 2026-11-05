import {
  createInitialState,
  type MapGridData,
  type MapHeader,
  type SessionState,
} from "@dc/game-core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { WorldHost } from "../src/renderer/world/WorldHost";
import { worldStatus } from "../src/renderer/world/worldStatus";

const header: MapHeader = {
  id: 7411,
  date: "0711291819",
  keyHex: "3a045c1f",
  loaded: true,
  objectFrames: new Map(),
  objectInteractive: new Map(),
};

const grid: MapGridData = {
  width: 15,
  height: 17,
  cellCount: 0,
  irregular: false,
  backgroundId: 71,
  musicId: 0,
  ambianceId: 0,
  outdoor: false,
  capabilities: 0,
  cells: [],
};

function session(
  phase: SessionState["phase"],
  map: SessionState["map"],
): SessionState {
  return { ...createInitialState("h1"), phase, map };
}

const html = (state: SessionState | null): string =>
  renderToStaticMarkup(
    <WorldHost
      state={state}
      assetsBaseUrl="dca://assets/"
      onRetry={() => {}}
    />,
  );

describe("WorldHost", () => {
  it("WorldHost shows empty/loading/error states", () => {
    const empty = html(null);
    expect(empty).toContain('data-world-status="empty"');
    expect(empty).toContain("Sin personaje conectado");
    expect(html(session("closed", { ...header, ...grid }))).toContain(
      "Sin personaje conectado",
    );

    // Sesión en el mundo sin rejilla todavía: rueda de carga.
    const loading = html(session("entering", { ...header, loaded: false }));
    expect(loading).toContain('data-world-status="loading"');
    expect(loading).toContain('role="status"');
    expect(loading).toContain('aria-label="Cargando el mapa"');
    expect(loading).not.toContain("Sin personaje conectado");
    expect(html(session("login", null))).toContain(
      'data-world-status="loading"',
    );

    // `GDM` completo que no se pudo decodificar: texto con el mapa y botón.
    const error = html(session("world", { ...header, error: "mapData roto" }));
    expect(error).toContain('data-world-status="error"');
    expect(error).toContain("No se pudo cargar el mapa 7411");
    expect(error).toContain("mapData roto");
    expect(error).toMatch(/<button[^>]*>Reintentar<\/button>/);

    // Con mapa: sin textos de estado ni botón (el lienzo lo pinta `WorldView`).
    const ready = html(session("world", { ...header, ...grid }));
    expect(ready).toContain('data-world-status="ready"');
    expect(ready).not.toContain("Reintentar");
    expect(ready).not.toContain("Sin personaje conectado");
  });

  it("WorldHost: status follows the session phase and the map", () => {
    expect(worldStatus(null)).toEqual({ kind: "empty" });
    expect(worldStatus(session("idle", null))).toEqual({ kind: "empty" });
    expect(worldStatus(session("serverPick", null))).toEqual({
      kind: "loading",
    });
    expect(worldStatus(session("world", { ...header, error: "x" }))).toEqual({
      kind: "error",
      mapId: 7411,
      detail: "x",
    });
    expect(worldStatus(session("world", { ...header, ...grid }))).toEqual({
      kind: "ready",
    });
  });

  it("WorldHost: perf badge only when asked", () => {
    const state = session("world", { ...header, ...grid });
    const off = html(state);
    const on = renderToStaticMarkup(
      <WorldHost
        state={state}
        assetsBaseUrl="dca://assets/"
        onRetry={() => {}}
        showPerf
      />,
    );
    expect(off).not.toContain('data-testid="perf"');
    expect(on).toContain('data-testid="perf"');
    expect(on).toContain("fps");
  });
});
