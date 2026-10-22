import {
  type QuickBarTab,
  selectApMp,
  selectBannerSheet,
  selectDisplayedHp,
  selectMapInfo,
  selectMinimap,
  selectQuickBar,
  selectXpProgress,
} from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { HudFrame } from "../../stories/HudFrame";
import {
  DEMO_LANG,
  type DemoStateOptions,
  demoItemInfo,
  demoSpellInfo,
  demoState,
} from "../demoData";
import { MapInfo } from "../MapInfo";
import type { QuickBarIntent } from "../QuickBar";
import { Banner } from "./Banner";

export default { title: "HUD/Banner" };

/** Pega los selectores de `@dc/game-core` con el banner, como hará `apps/desktop` (T6). */
function Demo({
  options = {},
  noCharacter = false,
  withIcons = true,
  initialTab = "spells",
  forcePending = [],
}: {
  options?: DemoStateOptions;
  noCharacter?: boolean;
  withIcons?: boolean;
  initialTab?: QuickBarTab;
  /** Huecos a la espera de confirmación del servidor. */
  forcePending?: readonly number[];
}): ReactElement {
  const state = demoState({ ...options, noCharacter });
  const [tab, setTab] = useState<QuickBarTab>(initialTab);
  const [page, setPage] = useState<1 | 2>(1);
  const fighting = state.fight !== null;
  const xp = state.stats?.xp;
  return (
    <HudFrame
      world={
        <MapInfo
          sessionId={state.sessionId}
          info={selectMapInfo(state, DEMO_LANG)}
          {...(fighting ? { fight: "turn" as const } : {})}
        />
      }
      banner={
        <Banner
          sessionId={state.sessionId}
          sheet={selectBannerSheet(state, DEMO_LANG)}
          hp={selectDisplayedHp(state, 0)}
          apMp={selectApMp(state)}
          xp={
            xp === undefined
              ? null
              : {
                  current: xp.current,
                  max: xp.max,
                  progress: selectXpProgress(state),
                }
          }
          fighting={fighting}
          minimap={{ cells: selectMinimap(state, DEMO_LANG, []) }}
          menu={{ availablePanels: [], onOpenPanel: () => undefined }}
          quickBar={{
            tab,
            page,
            slots: selectQuickBar(state, tab, page),
            onTabChange: setTab,
            onPageChange: setPage,
            onIntent: (_intent: QuickBarIntent) => undefined,
            spellInfo: demoSpellInfo(withIcons),
            itemInfo: demoItemInfo(withIcons),
            forcePending,
          }}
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

/** Destino de un arrastre sin confirmar todavía: opacidad 0,5. */
export const Pending = (): ReactElement => <Demo forcePending={[3, 12]} />;
