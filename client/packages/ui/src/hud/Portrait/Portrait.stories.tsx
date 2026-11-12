import {
  selectApMp,
  selectBannerSheet,
  selectDisplayedHp,
} from "@dc/game-core";
import type { ReactElement } from "react";

import { DEMO_LANG, demoState } from "../demoData";
import { Portrait } from "./Portrait";

export default { title: "HUD/Portrait" };

function Frame({
  fighting = false,
  prestige = false,
}: {
  fighting?: boolean;
  prestige?: boolean;
}): ReactElement {
  const state = demoState({ fighting });
  return (
    <div style={{ position: "relative", width: 420, height: 260 }}>
      <Portrait
        sheet={selectBannerSheet(state, DEMO_LANG)}
        hp={selectDisplayedHp(state, 0)}
        apMp={selectApMp(state)}
        xp={{
          current: 24,
          max: 110,
          progress: 0.22,
          ...(prestige ? { mode: "prestige" as const, rank: 2 } : {}),
        }}
        fighting={fighting}
        mpCost={fighting ? 2 : null}
      />
    </div>
  );
}

export const World = (): ReactElement => <Frame />;
export const Fight = (): ReactElement => <Frame fighting />;
export const Prestige = (): ReactElement => <Frame prestige />;

/** Sin personaje: anillo vacío y sin ficha rápida. */
export const NoCharacter = (): ReactElement => (
  <div style={{ position: "relative", width: 420, height: 260 }}>
    <Portrait sheet={null} hp={null} apMp={null} xp={null} fighting={false} />
  </div>
);
