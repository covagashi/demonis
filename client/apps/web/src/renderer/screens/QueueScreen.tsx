import type { ReactElement } from "react";

import { LoginScreen } from "./LoginScreen";

/**
 * Fase `queue` (sprint 15 T6, paso 5): es el estado «En la cola» de la tarjeta del login, no una
 * pantalla aparte. Existe para el `PhaseRouter`; `LoginScreen` lee la fase y cambia la tarjeta.
 */
export function QueueScreen(): ReactElement {
  return <LoginScreen />;
}
