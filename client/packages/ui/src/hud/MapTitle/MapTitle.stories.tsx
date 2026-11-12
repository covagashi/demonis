import { type ReactElement, useState } from "react";

import { MapTitle } from "./MapTitle";

export default { title: "HUD/MapTitle" };

const INFO = {
  areaName: "Astrub",
  subareaName: "Ciudad de Astrub",
  x: 4,
  y: -19,
};

function Frame({
  fight,
  open = false,
}: {
  fight?: "turn" | "wait";
  open?: boolean;
}): ReactElement {
  const [on, setOn] = useState(open);
  return (
    <div
      style={{
        position: "relative",
        width: 640,
        height: 120,
        background: "var(--c-wood-800)",
      }}
    >
      <MapTitle
        sessionId="demo"
        info={INFO}
        open={on}
        onToggle={() => setOn((v) => !v)}
        {...(fight === undefined ? {} : { fight })}
      />
    </div>
  );
}

export const World = (): ReactElement => <Frame />;
/** En pelea el nombre se oculta y queda la pastilla. */
export const Fight = (): ReactElement => <Frame fight="wait" />;
