import type { PlacementView, TimelineRow } from "@dc/game-core";
import type { ReactElement } from "react";
import { demoState } from "../../hud/demoData";
import { FloatingHud } from "../../hud/FloatingHud";
import { demoFloatingHud } from "../../hud/FloatingHud/demo";
import type { QuickBarAvailability } from "../../hud/QuickBar";
import { HudFrame } from "../../stories/HudFrame";
import { FightSquareButton } from "../FightActions";
import type { FighterTooltipData } from "../FighterTooltip";
import { FightStatus } from "../FightStatus";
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
  myTeam: 0,
  cells: [
    [40, 41],
    [300, 301],
  ],
  free: [41],
  ready: new Set(),
  endsAt: NOW + 28_000,
  canReady: true,
  challenges: [
    { type: 1, targetId: null, xpBonus: 35, dropBonus: 35, status: "running" },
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
  dodge: { ap: 5, mp: 3 },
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

type Variant =
  | "placement"
  | "mine"
  | "other"
  | "controlled"
  | "many"
  | "spectator";

function rows(variant: Variant): readonly TimelineRow[] {
  if (variant === "placement") {
    return ROWS.map((r) => ({ ...r, current: false }));
  }
  const currentId = variant === "other" || variant === "spectator" ? -1 : 1;
  const base = ROWS.map((r) => ({
    ...r,
    current: r.id === currentId,
    ...(variant === "controlled" && r.id === 1
      ? { name: "Arakne", kind: "monster" as const }
      : {}),
    ...(variant === "spectator" ? { isPlayed: false } : {}),
  }));
  if (variant !== "many") return base;
  // 16 luchadores: la línea enseña 12 y deja las flechas.
  const extra = Array.from({ length: 10 }, (_, i) => ({
    ...(ROWS[3] as TimelineRow),
    id: -10 - i,
    name: `Jalató ${i + 1}`,
    current: false,
  }));
  return [...base, ...extra];
}

const noop = (): void => undefined;

/** Botones de la app al final de la fila (en la app, `FightOptionsButton`). */
function AppButtons({ placement }: { placement: boolean }): ReactElement {
  return (
    <>
      <FightSquareButton
        icon="tactic"
        label="Modo táctico"
        pressed={false}
        onClick={noop}
      />
      <FightSquareButton
        icon="grid"
        label="Rejilla"
        pressed={false}
        onClick={noop}
      />
      {!placement && (
        <FightSquareButton
          icon="info"
          label="Información de los luchadores"
          pressed={false}
          onClick={noop}
        />
      )}
      <FightSquareButton
        icon="flag"
        label="Enseñar una celda"
        pressed={false}
        onClick={noop}
      />
      <FightSquareButton
        icon="more"
        label="Opciones del combate"
        expanded={false}
        onClick={noop}
      />
    </>
  );
}

function hudProps(variant: Variant): Omit<FightHudProps, "sessionId"> {
  const spectator = variant === "spectator";
  const timeline = {
    rows: rows(variant),
    turnStartedAt: variant === "placement" ? null : NOW - 7000,
    turnDurationMs: variant === "placement" ? null : 30_000,
    now,
    buffCounts: COUNTS,
    label: variant === "placement" ? "Colocación" : "Ronda 1",
    // Juega Aldebrand (equipo 0): su equipo azul y el rival rojo.
    ownTeam: spectator ? null : (0 as const),
  };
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
        onReady: noop,
        onLeave: noop,
        options: {
          state: {
            lock: false,
            partyOnly: false,
            help: false,
            spectators: true,
          },
          inParty: true,
          onToggle: noop,
        },
      },
      timeline,
      centerText: null,
      options: <AppButtons placement />,
    };
  }
  const mine =
    variant === "mine" || variant === "controlled" || variant === "many";
  const current = rows(variant).find((r) => r.current);
  return {
    phase: "active",
    placement: null,
    timeline,
    centerText: variant === "mine" ? "¡Te toca!" : null,
    controls: {
      myTurn: mine,
      passing: false,
      turnStartedAt: NOW - 7000,
      turnDurationMs: 30_000,
      now,
      current:
        current === undefined
          ? null
          : {
              name: current.name,
              side: spectator ? null : current.team === 0 ? "own" : "rival",
            },
      spectator,
      onPassTurn: noop,
    },
    options: <AppButtons placement={false} />,
    ...(spectator ? {} : { onLeave: noop }),
    tooltip: variant === "other" ? { data: TOOLTIP } : null,
  };
}

function Demo({
  variant,
  hud: override,
}: {
  variant: Variant;
  hud?: Partial<Omit<FightHudProps, "sessionId">>;
}): ReactElement {
  const state = demoState({ fighting: true });
  const hud = demoFloatingHud(state);
  const mine =
    variant === "mine" || variant === "controlled" || variant === "many";
  return (
    <HudFrame
      world={
        <FightHud
          sessionId={state.sessionId}
          {...hudProps(variant)}
          {...override}
        />
      }
      banner={
        <FloatingHud
          {...hud}
          mpCost={variant === "mine" ? 2 : null}
          fightStatus={
            <FightStatus
              challenges={variant === "placement" ? PLACEMENT.challenges : []}
              challengeInfo={() => ({
                name: "Focus",
                objective: "Mata primero al objetivo marcado.",
              })}
              effects={
                mine ? [{ label: "Potencia", turns: 2, positive: true }] : []
              }
            />
          }
          quickBar={{
            ...hud.quickBar,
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

/** Colocación: «Colocación» en la línea, reto en la columna, opciones y «Listo» verde (`54-combate-colocacion`). */
export const Placement = (): ReactElement => <Demo variant="placement" />;

/** Mi turno: «Ronda 1», «¡Te toca!», «Tu turno · 23 s» y «Pasar turno» naranja (`54-combate-mi-turno`). */
export const TurnMine = (): ReactElement => <Demo variant="mine" />;

/** Turno ajeno: «Esperando» gris, anillo rojo y la ficha de un rival (`54-combate-turno-ajeno`). */
export const TurnOther = (): ReactElement => <Demo variant="other" />;

/** Muchos luchadores: 12 a la vista y flechas para el resto. */
export const ManyFighters = (): ReactElement => <Demo variant="many" />;

/** Espectador: sin «Abandonar» ni «Enseñar una celda»; el botón de turno no hace nada. */
export const Spectator = (): ReactElement => <Demo variant="spectator" />;

/** Entidad controlada (`AI`/`Aa`): cabecera «Juegas: Arakne» de la barra. */
export const Controlled = (): ReactElement => <Demo variant="controlled" />;

/** «No listo» y «Esperando a los demás…». */
export const PlacementWaiting = (): ReactElement => {
  const props = hudProps("placement");
  return (
    <Demo
      variant="placement"
      hud={{
        placement:
          props.placement === null
            ? null
            : { ...props.placement, ready: true, waiting: true },
      }}
    />
  );
};

/** Duelo: sin cuenta atrás. */
export const PlacementDuel = (): ReactElement => {
  const props = hudProps("placement");
  return (
    <Demo
      variant="placement"
      hud={{
        placement:
          props.placement === null ? null : { ...props.placement, duel: true },
      }}
    />
  );
};

/** «Pasando…» con `passTurn` en cola. */
export const Passing = (): ReactElement => {
  const props = hudProps("mine");
  return (
    <Demo
      variant="mine"
      hud={{
        centerText: null,
        controls:
          props.controls == null ? null : { ...props.controls, passing: true },
      }}
    />
  );
};
