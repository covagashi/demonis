import {
  type PlacementView,
  type QuickBarTab,
  selectApMp,
  selectBannerSheet,
  selectDisplayedHp,
  selectMinimap,
  selectQuickBar,
  type TimelineRow,
} from "@dc/game-core";
import { type ReactElement, useState } from "react";
import { Banner } from "../../hud/Banner";
import {
  DEMO_LANG,
  demoItemInfo,
  demoSpellInfo,
  demoState,
} from "../../hud/demoData";
import type { QuickBarAvailability } from "../../hud/QuickBar";
import { HudFrame } from "../../stories/HudFrame";
import type { FighterTooltipData } from "../FighterTooltip";
import { FightHud, type FightHudProps } from "./FightHud";

export default { title: "Fight/HUD" };

/** Reloj congelado de las historias: el turno empezó hace 5 s y la colocación acaba en 45 s. */
const NOW = 100_000;
const now = (): number => NOW;

const ROWS: readonly TimelineRow[] = [
  {
    id: 1,
    name: "Aldebrand",
    level: 87,
    team: 0,
    kind: "player",
    gfxId: null,
    portraitPath: null,
    hp: 890,
    hpMax: 1071,
    current: false,
    hidden: false,
    isPlayed: true,
    controllable: true,
  },
  {
    id: -1,
    name: "Jalató Real",
    level: 43,
    team: 1,
    kind: "monster",
    gfxId: null,
    portraitPath: null,
    hp: 610,
    hpMax: 700,
    current: false,
    hidden: false,
    isPlayed: false,
    controllable: false,
  },
  {
    id: 2,
    name: "Erasmia",
    level: 42,
    team: 0,
    kind: "player",
    gfxId: null,
    portraitPath: null,
    hp: 480,
    hpMax: 480,
    current: false,
    hidden: false,
    isPlayed: false,
    controllable: false,
  },
  {
    id: -2,
    name: "Jalató",
    level: 15,
    team: 1,
    kind: "monster",
    gfxId: null,
    portraitPath: null,
    hp: 120,
    hpMax: 120,
    current: false,
    hidden: false,
    isPlayed: false,
    controllable: false,
  },
  {
    id: -3,
    name: "Jalatín Blanco",
    level: 3,
    team: 1,
    kind: "monster",
    gfxId: null,
    portraitPath: null,
    hp: 14,
    hpMax: 27,
    current: false,
    hidden: false,
    isPlayed: false,
    controllable: false,
  },
  {
    id: -4,
    name: "Jalatín Negro",
    level: 3,
    team: 1,
    kind: "monster",
    gfxId: null,
    portraitPath: null,
    hp: null,
    hpMax: null,
    current: false,
    hidden: true,
    isPlayed: false,
    controllable: false,
  },
];

const COUNTS = new Map([
  [1, { bonus: 1, malus: 0 }],
  [-3, { bonus: 0, malus: 2 }],
]);

const PLACEMENT: PlacementView = {
  myTeam: 1,
  cells: [
    [40, 41],
    [300, 301],
  ],
  free: [301],
  ready: new Set(),
  endsAt: NOW + 45_000,
  canReady: true,
  challenges: [
    { type: 1, targetId: null, xpBonus: 30, dropBonus: 30, status: "running" },
  ],
};

const TOOLTIP: FighterTooltipData = {
  name: "Jalatín Blanco",
  level: 3,
  hp: 14,
  hpMax: 27,
  ap: 5,
  mp: 4,
  resists: [10, 5, -1, -1, 5],
  states: [],
  effects: [{ label: "Presión", turns: 2, positive: false }],
  team: 1,
  ally: false,
};

const AVAILABILITY = new Map<number, QuickBarAvailability>([
  [142, { availability: "ap", cooldownTurns: 0 }],
  [146, { availability: "cooldown", cooldownTurns: 3 }],
  [150, { availability: "perTurn", cooldownTurns: 0 }],
]);

type Variant = "placement" | "mine" | "other" | "controlled";

function rows(variant: Variant): readonly TimelineRow[] {
  const currentId = variant === "other" ? -1 : 1;
  return ROWS.map((r) => ({
    ...r,
    current: r.id === currentId,
    ...(variant === "controlled" && r.id === 1
      ? { name: "Arakne", kind: "monster" as const }
      : {}),
  }));
}

function hudProps(variant: Variant): Omit<FightHudProps, "sessionId"> {
  const noop = (): void => undefined;
  if (variant === "placement") {
    return {
      phase: "placement",
      placement: {
        view: PLACEMENT,
        duel: false,
        spectator: false,
        ready: false,
        waiting: false,
        now,
        challengeInfo: () => ({
          name: "Zombi",
          objective: "Utiliza sólo un punto de movimiento en cada turno.",
        }),
        onReady: noop,
        onLeave: noop,
      },
      timeline: null,
      centerText: "Colócate en una casilla azul",
      centerTone: "mine",
    };
  }
  const mine = variant !== "other";
  return {
    phase: "active",
    placement: null,
    timeline: {
      rows: rows(variant),
      turnStartedAt: NOW - 5000,
      turnDurationMs: 30_000,
      now,
      buffCounts: COUNTS,
      // Juega Aldebrand (equipo 0): su equipo azul y el rival rojo (maqueta v10).
      ownTeam: 0,
    },
    centerText: variant === "mine" ? "¡Te toca!" : null,
    controls: {
      myTurn: mine,
      passing: false,
      turnStartedAt: NOW - 5000,
      turnDurationMs: 30_000,
      now,
      weaponActive: false,
      onPassTurn: noop,
      onWeapon: noop,
    },
    effects: mine ? [{ label: "Potencia", turns: 2, positive: true }] : [],
    onLeave: noop,
    tooltip:
      variant === "other"
        ? { data: TOOLTIP, screen: { x: 900, y: 360 } }
        : null,
  };
}

function Demo({ variant }: { variant: Variant }): ReactElement {
  const state = demoState({ fighting: true });
  const [page, setPage] = useState<1 | 2>(1);
  const tab: QuickBarTab = "spells";
  const mine = variant === "mine" || variant === "controlled";
  return (
    <HudFrame
      world={<FightHud sessionId={state.sessionId} {...hudProps(variant)} />}
      banner={
        <Banner
          sessionId={state.sessionId}
          sheet={selectBannerSheet(state, DEMO_LANG)}
          hp={selectDisplayedHp(state, 0)}
          apMp={selectApMp(state)}
          xp={null}
          fighting
          mpCost={variant === "mine" ? 2 : null}
          minimap={{ cells: selectMinimap(state, DEMO_LANG, []) }}
          menu={{ availablePanels: [], onOpenPanel: () => undefined }}
          quickBar={{
            tab,
            page,
            slots: selectQuickBar(state, tab, page),
            onTabChange: () => undefined,
            onPageChange: setPage,
            onIntent: () => undefined,
            spellInfo: demoSpellInfo(true),
            itemInfo: demoItemInfo(true),
            mode: "fight",
            availability: (id) =>
              mine
                ? AVAILABILITY.get(id)
                : { availability: "notMyTurn", cooldownTurns: 0 },
            controlledName: variant === "controlled" ? "Arakne" : null,
          }}
        />
      }
    />
  );
}

/** Colocación: casillas, aviso, cuenta atrás, «Listo», bandera y reto (captura `fight-hud-placement`). */
export const Placement = (): ReactElement => <Demo variant="placement" />;

/** Mi turno: línea de turnos, «¡Te toca!», reloj, «Pasar turno» y coste en PM (`fight-hud-turn-mine`). */
export const TurnMine = (): ReactElement => <Demo variant="mine" />;

/** Turno ajeno: «Pasar turno» deshabilitado, barra al 70 % y ficha de un rival (`fight-hud-turn-other`). */
export const TurnOther = (): ReactElement => <Demo variant="other" />;

/** Entidad controlada (`AI`/`Aa`): cabecera «Juegas: Arakne» (`fight-hud-controlled`). */
export const Controlled = (): ReactElement => <Demo variant="controlled" />;

/** «No listo» y «Esperando a los demás…». */
export const PlacementWaiting = (): ReactElement => {
  const props = hudProps("placement");
  const state = demoState({ fighting: true });
  return (
    <HudFrame
      world={
        <FightHud
          sessionId={state.sessionId}
          {...props}
          centerText={null}
          placement={
            props.placement === null
              ? null
              : { ...props.placement, ready: true, waiting: true }
          }
        />
      }
      banner={null}
    />
  );
};

/** Duelo: sin cuenta atrás. */
export const PlacementDuel = (): ReactElement => {
  const props = hudProps("placement");
  const state = demoState({ fighting: true });
  return (
    <HudFrame
      world={
        <FightHud
          sessionId={state.sessionId}
          {...props}
          placement={
            props.placement === null ? null : { ...props.placement, duel: true }
          }
        />
      }
      banner={null}
    />
  );
};

/** «Pasando…» con `passTurn` en cola. */
export const Passing = (): ReactElement => {
  const props = hudProps("mine");
  const state = demoState({ fighting: true });
  return (
    <HudFrame
      world={
        <FightHud
          sessionId={state.sessionId}
          {...props}
          centerText={null}
          controls={
            props.controls == null ? null : { ...props.controls, passing: true }
          }
        />
      }
      banner={null}
    />
  );
};
