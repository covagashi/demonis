/**
 * Menú de aplicación (sprint 31, T1). Pura y sin Electron en tiempo de ejecución.
 *
 * Solo macOS lo necesita: sin menú, `Cmd+C`, `Cmd+V` y `Cmd+Q` no llegan a los campos de texto.
 * En Windows y Linux la ventana no tiene menú (`autoHideMenuBar`), así que devuelve `null`.
 */

import type { MenuItemConstructorOptions } from "electron";

export function appMenuTemplate(
  platform: NodeJS.Platform,
): MenuItemConstructorOptions[] | null {
  if (platform !== "darwin") return null;
  return [{ role: "appMenu" }, { role: "editMenu" }, { role: "windowMenu" }];
}
