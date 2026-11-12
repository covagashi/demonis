import type { ContextHintData } from "@dc/game-core";
import type { ReactElement } from "react";

import { ContextHint } from "./ContextHint";

export default { title: "HUD/ContextHint" };

function Frame({ data }: { data: ContextHintData }): ReactElement {
  return (
    <div style={{ position: "relative", width: 420, height: 240 }}>
      <ContextHint data={data} x={210} y={200} />
    </div>
  );
}

/** Jugador: clase y nivel, y el menú del clic derecho. */
export const Player = (): ReactElement => (
  <Frame
    data={{
      kind: "player",
      name: "Aldebrand",
      className: "Sacrógrito",
      level: 42,
      guild: "Los Jalatós",
    }}
  />
);

export const Npc = (): ReactElement => (
  <Frame data={{ kind: "npc", name: "Boro, el Guardián" }} />
);

/** Grupo de monstruos: número, nivel total y la lista de cada uno. */
export const MonsterGroup = (): ReactElement => (
  <Frame
    data={{
      kind: "monsterGroup",
      members: [
        { name: "Jalató", level: 12 },
        { name: "Jalató", level: 12 },
        { name: "Tofu", level: 3 },
      ],
      totalLevel: 27,
      bonus: 20,
    }}
  />
);

export const InteractiveObject = (): ReactElement => (
  <Frame data={{ kind: "object", name: "Fresno" }} />
);

/** Sin acciones: comerciantes, recaudadores y monturas de cercado. */
export const ReadOnly = (): ReactElement => (
  <Frame data={{ kind: "other", lines: ["Mercader", "Los Jalatós"] }} />
);
