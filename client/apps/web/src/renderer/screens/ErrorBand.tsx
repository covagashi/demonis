import type { ReactElement, ReactNode } from "react";

import shared from "./preGame.module.css";

/** Banda roja de error de las tarjetas (maqueta `.lg-band`). */
export function ErrorBand({ children }: { children: ReactNode }): ReactElement {
  return (
    <div className={shared.band} role="alert">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 6v8M12 17.5v.5" />
      </svg>
      <span>{children}</span>
    </div>
  );
}
