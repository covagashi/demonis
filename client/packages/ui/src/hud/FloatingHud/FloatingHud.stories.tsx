import { selectMapInfo } from "@dc/game-core";
import type { ReactElement } from "react";

import { HudFrame } from "../../stories/HudFrame";
import { DEMO_LANG, type DemoStateOptions, demoState } from "../demoData";
import { MapInfo } from "../MapInfo";
import { type DemoFloatingHudOptions, demoFloatingHud } from "./demo";
import { FloatingHud } from "./FloatingHud";

export default { title: "HUD/FloatingHud" };

function Demo({
  options = {},
  noCharacter = false,
  withIcons = true,
  initialTab = "spells",
  hud = {},
}: {
  options?: DemoStateOptions;
  noCharacter?: boolean;
  withIcons?: boolean;
  initialTab?: "spells" | "items";
  hud?: DemoFloatingHudOptions;
}): ReactElement {
  const state = demoState({ ...options, noCharacter });
  return (
    <HudFrame
      world={
        <MapInfo
          sessionId={state.sessionId}
          info={selectMapInfo(state, DEMO_LANG)}
          {...(state.fight !== null ? { fight: "turn" as const } : {})}
        />
      }
      banner={
        <FloatingHud
          {...demoFloatingHud(state, { tab: initialTab, withIcons, ...hud })}
        />
      }
    />
  );
}

export const World = (): ReactElement => <Demo />;

export const Fight = (): ReactElement => <Demo options={{ fighting: true }} />;

/** Pelea, mi turno: el arma en la primera casilla, un hechizo elegido y otro sin PA suficientes. */
export const FightWithWeapon = (): ReactElement => (
  <Demo
    options={{ fighting: true }}
    hud={{ weapon: true, selectedSpellId: 141 }}
  />
);

/** Rueda de hechizos abierta sobre el mundo (ajuste `display.spellWheel`). */
export const SpellWheelOpen = (): ReactElement => (
  <Demo hud={{ wheel: true }} />
);

/** Rueda de hechizos en pelea: el hechizo sin PA suficientes se oscurece. */
export const SpellWheelFight = (): ReactElement => (
  <Demo options={{ fighting: true }} hud={{ weapon: true, wheel: true }} />
);

/** Barra vacía: huecos vacíos con borde punteado. */
export const Empty = (): ReactElement => <Demo options={{ emptyBar: true }} />;

export const NoCharacter = (): ReactElement => <Demo noCharacter />;

/** Error de assets: sin iconos se ven las iniciales. */
export const AssetsError = (): ReactElement => <Demo withIcons={false} />;

export const Items = (): ReactElement => <Demo initialTab="items" />;
