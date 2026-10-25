/**
 * Sprint 29 T3: navegación, Autopilot y archimonstruos en el núcleo. Líneas reales de
 * `fixtures/golden/demonis/{nav-edges,nav-autopilot,nav-autopilot-cancel,nav-errors,archimonster}.jsonl`
 * (sprint 29 T1). El servidor real manda el id de `GA` del Autopilot como contador (`GA0`, `GA1`...).
 */

import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import { reduce } from "../../src/reduce";
import {
  selectArchimonsterMarkers,
  selectEdgeOverlay,
} from "../../src/selectors/navigation";
import { autoReplies } from "../../src/session/autoReplies";
import {
  AUTOPILOT_IDLE_MS,
  AUTOPILOT_STOP_RULES,
  autopilotStopsOn,
} from "../../src/state/navigation";
import type { SessionState } from "../../src/state/types";
import { makeFight, packet, worldState } from "../helpers";
import { enterWorld, gaMove, OWN_ID, type World } from "../movement/harness";
import { loadMapFixture } from "../rules/mapFixtures";
import { HUD_LANG } from "../selectors/hudLang";

const state = (w: World): SessionState => w.session.getState();
const active = (w: World): boolean => state(w).demonis.autopilot.active;

const GROUP_6 = "GM|+100;7;0;-6;2273;-3;1226^100;42;-1,-1,-1;0,0,0,0";
const GROUP_7 = "GM|+120;1;0;-7;2270;-3;1445^100;80;-1,-1,-1;0,0,0,0";

const withAutopilot = (s: SessionState): SessionState => ({
  ...s,
  demonis: {
    ...s.demonis,
    autopilot: { active: true, target: { x: 4, y: -19 }, since: 0 },
  },
});

describe("YEM state", () => {
  it("drops YEM of another map", () => {
    const w = enterWorld();
    w.emit("YEM|7411|bas:456,droite:376,gauche:247,haut:22");
    expect(state(w).demonis.edges).toBeNull();
    w.emit("YEM|10000|bas:456,bas:457,haut:22");
    expect(state(w).demonis.edges).toEqual({
      mapId: 10000,
      exits: [
        { dir: "bottom", cell: 456 },
        { dir: "bottom", cell: 457 },
        { dir: "top", cell: 22 },
      ],
    });
    expect(selectEdgeOverlay(state(w))).toEqual([
      { dir: "bottom", cell: 456 },
      { dir: "bottom", cell: 457 },
      { dir: "top", cell: 22 },
    ]);
  });

  it("clears edges and archimonsters on a new map", () => {
    const w = enterWorld();
    w.emit("YEM|10000|haut:22");
    w.emit(GROUP_6);
    w.emit("YAM|-6");
    expect(state(w).demonis.archimonsters).toEqual(new Set([-6]));
    const fx = loadMapFixture(10000);
    w.emit(`GDM|10000|${fx.date}|${fx.keyHex}`);
    expect(state(w).demonis.edges).toBeNull();
    expect(state(w).demonis.archimonsters.size).toBe(0);
  });

  it("clears edges and stops the autopilot when a fight starts", () => {
    const w = enterWorld();
    w.emit("YEM|10000|haut:22");
    w.session.do({ type: "autopilotTo", x: 4, y: -17 });
    expect(active(w)).toBe(true);
    w.emit("GJK2|0|1|0|45000|4");
    expect(state(w).fight).not.toBeNull();
    expect(state(w).demonis.edges).toBeNull();
    expect(active(w)).toBe(false);
    expect(selectEdgeOverlay(state(w))).toEqual([]);
  });
});

describe("YEQ after the map loads", () => {
  it("sends YEQ when the map finishes loading outside a fight", () => {
    const w = enterWorld();
    const fx = loadMapFixture(10000);
    w.emit(`GDM|10000|${fx.date}|${fx.keyHex}`);
    w.fake.sent.length = 0;
    w.emit("GDK");
    expect(w.sent()).toEqual(["YEQ"]);
    // Un segundo GDK sin mapa nuevo no repite la consulta.
    w.emit("GDK");
    expect(w.sent()).toEqual(["YEQ"]);
  });

  it("does not ask for edges during a fight", () => {
    const prev = worldState();
    const loading = {
      ...prev,
      map: prev.map === null ? null : { ...prev.map, loaded: false },
    };
    const next = {
      ...reduce(loading, packet("GDK"), 0),
      fight: makeFight(),
    };
    expect(autoReplies(loading, next, packet("GDK"))).toEqual([]);
    const free = reduce(loading, packet("GDK"), 0);
    expect(autoReplies(loading, free, packet("GDK"))).toEqual([
      { type: "send", line: "YEQ" },
    ]);
  });
});

describe("YAM state", () => {
  it("keeps the archimonster ids and marks only the present groups", () => {
    const w = enterWorld();
    w.emit(GROUP_6);
    w.emit(GROUP_7);
    w.emit("YAM|-7,-6,-5");
    expect(state(w).demonis.archimonsters).toEqual(new Set([-7, -6, -5]));
    expect(selectArchimonsterMarkers(state(w))).toEqual([-7, -6]);
    w.emit("YAM|-6");
    expect(selectArchimonsterMarkers(state(w))).toEqual([-6]);
    w.emit("YAM|");
    expect(selectArchimonsterMarkers(state(w))).toEqual([]);
  });

  it("selectArchimonsterMarkers is empty in a fight", () => {
    const w = enterWorld();
    w.emit(GROUP_6);
    w.emit("YAM|-6");
    expect(selectArchimonsterMarkers(state(w))).toEqual([-6]);
    expect(
      selectArchimonsterMarkers({ ...state(w), fight: makeFight() }),
    ).toEqual([]);
  });
});

describe("edge and autopilot intents", () => {
  it("edgeQuery sends YEQ outside a fight", () => {
    const w = enterWorld();
    expect(w.session.do({ type: "edgeQuery" })).toEqual({ ok: true });
    expect(w.sent()).toEqual(["YEQ"]);
    const out = handleIntent(
      { ...state(w), fight: makeFight() },
      { type: "edgeQuery" },
      0,
    );
    expect(out.result).toEqual({ ok: false, reason: "fight" });
  });

  it("edgeGo refuses missing dir", () => {
    const w = enterWorld();
    // Sin YEM ninguna dirección está disponible.
    expect(w.session.do({ type: "edgeGo", dir: "left" })).toEqual({
      ok: false,
      reason: "notFound",
    });
    w.emit("YEM|10000|gauche:15,haut:3");
    expect(w.session.do({ type: "edgeGo", dir: "bottom" })).toEqual({
      ok: false,
      reason: "notFound",
    });
    expect(w.sent()).toEqual([]);
    expect(active(w)).toBe(false);
    expect(w.session.do({ type: "edgeGo", dir: "left" })).toEqual({ ok: true });
    expect(w.sent()).toEqual(["YED|gauche"]);
    expect(active(w)).toBe(true);
  });

  it("autopilotTo sends YAP, activates and validates", () => {
    const w = enterWorld();
    expect(w.session.do({ type: "autopilotTo", x: 4, y: -17 })).toEqual({
      ok: true,
    });
    expect(w.sent()).toEqual(["YAP|4|-17"]);
    expect(state(w).demonis.autopilot).toEqual({
      active: true,
      target: { x: 4, y: -17 },
      since: 1000,
    });
    expect(w.session.do({ type: "autopilotTo", x: 1.5, y: 2 })).toEqual({
      ok: false,
      reason: "invalid",
    });
    const fighting = handleIntent(
      { ...state(w), fight: makeFight() },
      { type: "autopilotTo", x: 1, y: 1 },
      0,
    );
    expect(fighting.result).toEqual({ ok: false, reason: "fight" });
  });

  it("autopilotTo refuses the current coordinates", () => {
    const base = worldState();
    const here =
      base.map === null ? base : { ...base, map: { ...base.map, id: 10258 } };
    const same = handleIntent(
      here,
      { type: "autopilotTo", x: -1, y: 3 },
      0,
      HUD_LANG,
    );
    expect(same.result).toEqual({ ok: false, reason: "current" });
    expect(same.effects).toEqual([]);
    const other = handleIntent(
      here,
      { type: "autopilotTo", x: -2, y: 3 },
      0,
      HUD_LANG,
    );
    expect(other.result).toEqual({ ok: true });
  });

  it("autopilotCancel only works while active", () => {
    const w = enterWorld();
    expect(w.session.do({ type: "autopilotCancel" })).toEqual({
      ok: false,
      reason: "invalid",
    });
    w.session.do({ type: "autopilotTo", x: 4, y: -17 });
    w.fake.sent.length = 0;
    expect(w.session.do({ type: "autopilotCancel" })).toEqual({ ok: true });
    expect(w.sent()).toEqual(["YAC"]);
    expect(active(w)).toBe(false);
  });
});

describe("autopilot rules", () => {
  it("autopilot stops on own GA001", () => {
    const w = enterWorld();
    w.session.do({ type: "autopilotTo", x: 4, y: -17 });
    expect(active(w)).toBe(true);
    w.fake.sent.length = 0;
    expect(w.session.do({ type: "moveTo", cell: 100 })).toEqual({ ok: true });
    expect(w.sent()).toEqual(["YAC", "GA001cbwdbK"]);
    expect(active(w)).toBe(false);
  });

  it("autopilot stops after 15s idle", () => {
    const w = enterWorld();
    w.session.do({ type: "autopilotTo", x: 4, y: -17 });
    w.clock.advance(AUTOPILOT_IDLE_MS - 1);
    expect(active(w)).toBe(true);
    w.clock.advance(1);
    expect(active(w)).toBe(false);
    expect(w.clock.pending()).toBe(0);
  });

  it("an own server GA restarts the idle window", () => {
    const w = enterWorld();
    w.session.do({ type: "autopilotTo", x: 4, y: -17 });
    w.clock.advance(10_000);
    // Primer salto del servidor (id de contador) y su GKK.
    w.emit(gaMove(1, OWN_ID, 28, "cbwdbK"));
    w.clock.advance(AUTOPILOT_IDLE_MS - 1);
    expect(active(w)).toBe(true);
    w.clock.advance(1);
    expect(active(w)).toBe(false);
  });

  it("a new map restarts the idle window", () => {
    const w = enterWorld();
    w.session.do({ type: "autopilotTo", x: 4, y: -17 });
    w.clock.advance(10_000);
    const fx = loadMapFixture(10000);
    w.emit(`GDM|10000|${fx.date}|${fx.keyHex}`);
    w.clock.advance(AUTOPILOT_IDLE_MS - 1);
    expect(active(w)).toBe(true);
    w.clock.advance(1);
    expect(active(w)).toBe(false);
  });

  it("sends GKK for server initiated own move", () => {
    const w = enterWorld();
    w.session.do({ type: "autopilotTo", x: 4, y: -17 });
    w.fake.sent.length = 0;
    // `GA0` y `GA1` reales del Autopilot: el id es un contador del servidor, no `001`.
    w.emit(gaMove(0, OWN_ID, 28, "cbwdbK"));
    expect(state(w).pending.move).toMatchObject({ status: "moving", gaId: 0 });
    w.clock.advance(559);
    expect(w.sent()).toEqual(["GKK0"]);
    w.emit(gaMove(1, OWN_ID, 100, "cbwdbK"));
    w.clock.advance(559);
    expect(w.sent()).toEqual(["GKK0", "GKK1"]);
  });
});

describe("autopilot server texts", () => {
  const STOPS = [
    "cs<font color='#B9121B'><b>Autopilot :</b> destination atteinte.</font>",
    "cs<font color='#B9121B'><b>Autopilot :</b> ningún mapa accesible en [999,999].</font>",
    "cs<font color='#B9121B'><b>Autopilot :</b> ya estás en [4,-19].</font>",
    "cs<font color='#B9121B'><b>Autopilot :</b> coordonnees invalides.</font>",
    "cs<font color='#B9121B'><b>Navegación :</b> ninguna salida accesible en este borde. Usa .navinfo para mostrar las transiciones detectadas.</font>",
    "cs<font color='#B9121B'><b>Navigation :</b> aucune sortie accessible sur ce bord.</font>",
    "cs<font color='#B9121B'><b>Autopilot :</b> annulé.</font>",
    "cs<font color='#B9121B'><b>Autopilot :</b> indisponible depuis un donjon.</font>",
    "cs<font color='#B9121B'><b>Autopilot :</b> ruta imposible.</font>",
    "cs<font color='#B9121B'><b>Autopilot :</b> llegada al destino.</font>",
    // Revisión final: paradas reales del Kotlin (`AutopilotManager.kt:104, 233, 317-463`).
    "cs<font color='#B9121B'><b>Autopilot :</b> ya hay un cálculo de ruta en curso. Reintenta en unos segundos.</font>",
    "cs<font color='#B9121B'><b>Autopilot :</b> el cálculo de la ruta fue interrumpido por un error interno.</font>",
    "cs<font color='#B9121B'><b>Autopilot :</b> combate iniciado.</font>",
    "cs<font color='#B9121B'><b>Autopilot :</b> acuse de fin de movimiento no recibido.</font>",
    "cs<font color='#B9121B'><b>Autopilot :</b> carga del nuevo mapa no confirmada por el cliente.</font>",
    "cs<font color='#B9121B'><b>Autopilot :</b> map inattendue.</font>",
    "cs<font color='#B9121B'><b>Autopilot :</b> route desynchronisee.</font>",
    "cs<font color='#B9121B'><b>Autopilot :</b> sortie inaccessible.</font>",
    "cs<font color='#B9121B'><b>Autopilot :</b> transition interrompue.</font>",
    "cs<font color='#B9121B'><b>Autopilot :</b> la celda no ha cambiado de mapa.</font>",
    "cs<font color='#B9121B'><b>Autopilot :</b> mouvement interrompu.</font>",
  ];
  const KEEPS = [
    "cs<font color='#B9121B'><b>Autopilot activo :</b> 2 cambio(s) de mapa previsto(s).</font>",
    "cs<font color='#B9121B'><b>Navigation :</b> sortie haut selectionnee.</font>",
    "cs<font color='#B9121B'>Búsqueda terminada : llegada de 1 acción.</font>",
    "cs<b>Autopilot :</b> ningún mapa accesible",
  ];

  for (const line of STOPS) {
    it(`stops on ${line.slice(0, 60)}`, () => {
      const s = reduce(withAutopilot(worldState()), packet(line), 0);
      expect(s.demonis.autopilot.active).toBe(false);
    });
  }

  for (const line of KEEPS.slice(0, 3)) {
    it(`keeps going on ${line.slice(0, 60)}`, () => {
      const s = reduce(withAutopilot(worldState()), packet(line), 0);
      expect(s.demonis.autopilot.active).toBe(true);
    });
  }

  it("autopilotStopsOn folds accents and case and ignores other texts", () => {
    expect(AUTOPILOT_STOP_RULES.prefixes.length).toBeGreaterThan(0);
    expect(autopilotStopsOn("<b>AUTOPILOT :</b> Destination ATTEINTE.")).toBe(
      true,
    );
    expect(autopilotStopsOn("<b>Navegación :</b> Ninguna salida")).toBe(true);
    expect(autopilotStopsOn("Hola, destination atteinte")).toBe(false);
    expect(autopilotStopsOn("<b>Autopilot activo :</b> 2 cambio(s)")).toBe(
      false,
    );
  });
});
