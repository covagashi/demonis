import "../src/tokens.css";
import "../src/base.css";
import "./catalog.css";

import type { GlobalProvider } from "@ladle/react";
import { useLayoutEffect } from "react";
import { ContextMenuProvider } from "../src/components/ContextMenu";
import { WindowManager } from "../src/components/Window";
import { setUiScale } from "../src/scale";

/** Todas las historias a escala 1, con el gestor de ventanas y el menú contextual montados. */
export const Provider: GlobalProvider = ({ children }) => {
  useLayoutEffect(() => {
    setUiScale(1);
  }, []);
  return (
    <WindowManager>
      <ContextMenuProvider>{children}</ContextMenuProvider>
    </WindowManager>
  );
};
