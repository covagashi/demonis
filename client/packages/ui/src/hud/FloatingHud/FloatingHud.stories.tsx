import { selectMapInfo } from "@dc/game-core";
import type { ReactElement } from "react";

import { HudFrame } from "../../stories/HudFrame";
import { DEMO_LANG, type DemoStateOptions, demoState } from "../demoData";
import { MapInfo } from "../MapInfo";
import { demoFloatingHud } from "./demo";
import { FloatingHud } from "./FloatingHud";

export default { title: "HUD/FloatingHud" };

function Demo({
  options = {},
  noCharacter = false,
  withIcons = true,
  initialTab = "spells",
}: {
  options?: DemoStateOptions;
  noCharacter?: boolean;
  withIcons?: boolean;
  initialTab?: "spells" | "items";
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
          {...demoFloatingHud(state, { tab: initialTab, withIcons })}
        />
      }
    />
  );
}

export const World = (): ReactElement => <Demo />;

export const Fight = (): ReactElement => <Demo options={{ fighting: true }} />;

/** Barra vacía: huecos vacíos con borde punteado. */
export const Empty = (): ReactElement => <Demo options={{ emptyBar: true }} />;

export const NoCharacter = (): ReactElement => <Demo noCharacter />;

/** Error de assets: sin iconos se ven las iniciales. */
export const AssetsError = (): ReactElement => <Demo withIcons={false} />;

export const Items = (): ReactElement => <Demo initialTab="items" />;
