import { type ReactElement, useState } from "react";

import { SystemButtons } from "./SystemButtons";

export default { title: "HUD/SystemButtons" };

const noop = (): undefined => undefined;

export const Default = (): ReactElement => {
  const [muted, setMuted] = useState(false);
  return (
    <div style={{ position: "relative", width: 240, height: 80 }}>
      <SystemButtons
        onToggleOptions={noop}
        muted={muted}
        onToggleMute={() => setMuted((value) => !value)}
        onExit={noop}
      />
    </div>
  );
};

export const Muted = (): ReactElement => (
  <div style={{ position: "relative", width: 240, height: 80 }}>
    <SystemButtons onToggleOptions={noop} muted onToggleMute={noop} />
  </div>
);
