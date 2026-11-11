import type { FightResultRow, FightResultView } from "@dc/game-core";
import type { ReactElement } from "react";
import { WindowManager } from "../components/Window";
import { Canvas } from "../stories/Canvas";
import { DuelDialog as DuelDialogView } from "./DuelDialog";
import { FightResultCompact } from "./FightResultCompact";
import { FightResultWindow } from "./FightResultWindow";

export default { title: "Fight" };

const noop = (): void => {};

const drop = (templateId: number, name: string, quantity: number) => ({
  templateId,
  name,
  quantity,
  rarity: null,
});

function row(over: Partial<FightResultRow> & { id: number }): FightResultRow {
  return {
    name: "Aldebrand",
    level: 87,
    dead: false,
    isMe: false,
    xp: { min: 0, value: 6400, max: 10000, gained: 1240 },
    guildXp: 0,
    mountXp: 0,
    kamas: 0,
    drops: [],
    honour: null,
    dishonour: null,
    ...over,
  };
}

const aldebrand = row({
  id: 1,
  isMe: true,
  kamas: 74,
  drops: [
    drop(1, "Pan de Amakna", 3),
    drop(2, "Ortiga", 1),
    drop(3, "Cuero de jalató", 2),
  ],
});
const erasmia = row({
  id: 2,
  name: "Erasmia",
  level: 42,
  xp: { min: 0, value: 3400, max: 10000, gained: 860 },
  kamas: 31,
  guildXp: 120,
  drops: [drop(4, "Raíz de ortiga", 2), drop(5, "Pluma negra", 1)],
});
const enemy = row({
  id: -5,
  name: "Jalató Real",
  level: 30,
  dead: true,
  xp: { min: 0, value: 0, max: 0, gained: 0 },
});

const win: FightResultView = {
  won: true,
  title: "Victoria · Aldebrand",
  durationMs: 125_000,
  stars: 40,
  aggression: false,
  me: {
    xp: aldebrand.xp?.gained ?? 0,
    kamas: aldebrand.kamas,
    guildXp: 0,
    mountXp: 0,
    drops: aldebrand.drops,
  },
  winners: [aldebrand, erasmia],
  losers: [enemy],
  xpBar: aldebrand.xp,
  energyLost: null,
  challenges: [],
};

const lose: FightResultView = {
  ...win,
  won: false,
  title: "Fin del combate · Aldebrand",
  stars: null,
  // `Im034;110` antes del `GE` (maqueta v10: «Pierdes 110 puntos de energía»).
  energyLost: 110,
  me: { xp: 0, kamas: 0, guildXp: 0, mountXp: 0, drops: [] },
  winners: [],
  losers: [
    row({
      id: 1,
      isMe: true,
      dead: true,
      xp: { min: 0, value: 6400, max: 10000, gained: 0 },
    }),
    row({
      id: 2,
      name: "Erasmia",
      level: 42,
      dead: true,
      xp: { min: 0, value: 3400, max: 10000, gained: 0 },
    }),
  ],
};

const aggression: FightResultView = {
  ...win,
  aggression: true,
  stars: null,
  winners: [
    row({
      id: 1,
      isMe: true,
      honour: { min: 0, value: 320, max: 500, gained: 120 },
      dishonour: { value: 4, gained: 1 },
    }),
  ],
  losers: [
    row({
      id: 9,
      name: "Kwakito",
      level: 60,
      dead: true,
      honour: { min: 0, value: 80, max: 500, gained: -40 },
      dishonour: { value: 0, gained: 0 },
    }),
  ],
};

const many: FightResultView = {
  ...win,
  winners: [
    row({
      ...aldebrand,
      drops: Array.from({ length: 11 }, (_, i) =>
        drop(100 + i, `Objeto ${i + 1}`, i + 1),
      ),
    }),
  ],
  losers: [],
};

const withChallenges: FightResultView = {
  ...win,
  challenges: [
    { type: 1, status: "ok", xpBonus: 15, dropBonus: 15 },
    { type: 2, status: "ko", xpBonus: 30, dropBonus: 30 },
    { type: 3, status: "ok", xpBonus: 10, dropBonus: 10 },
  ],
};

const full = (view: FightResultView): ReactElement => (
  <WindowManager>
    <Canvas>
      <FightResultWindow
        sessionId="demo"
        view={view}
        onCompact={noop}
        onClose={noop}
      />
    </Canvas>
  </WindowManager>
);

export const ResultCompact = (): ReactElement => (
  <Canvas>
    <FightResultCompact
      sessionId="demo"
      view={win}
      onExpand={noop}
      onClose={noop}
    />
  </Canvas>
);

export const ResultCompactChallenges = (): ReactElement => (
  <Canvas>
    <FightResultCompact
      sessionId="demo"
      view={withChallenges}
      onExpand={noop}
      onClose={noop}
    />
  </Canvas>
);

export const ResultFull = (): ReactElement => full(win);
export const ResultChallenges = (): ReactElement => full(withChallenges);
export const ResultDefeat = (): ReactElement => full(lose);
export const ResultAggression = (): ReactElement => full(aggression);
export const ResultOnlyLosers = (): ReactElement =>
  full({ ...win, won: false, winners: [], me: null });
export const ResultMoreLoot = (): ReactElement => full(many);

export const DuelDialog = (): ReactElement => (
  <Canvas>
    <DuelDialogView
      sessionId="demo"
      {...{ role: "challenged" as const }}
      otherName="Bellatix"
      onAccept={noop}
      onRefuse={noop}
    />
  </Canvas>
);

export const DuelDialogChallenger = (): ReactElement => (
  <Canvas>
    <DuelDialogView
      sessionId="demo"
      {...{ role: "challenger" as const }}
      otherName="Bellatix"
      onAccept={noop}
      onRefuse={noop}
    />
  </Canvas>
);
