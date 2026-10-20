import { type ReactElement, useEffect } from "react";

import { Canvas } from "../../stories/Canvas";
import {
  ContextMenuProvider,
  type MenuEntry,
  useContextMenu,
} from "./ContextMenu";

export default { title: "Componentes/ContextMenu" };

const items: MenuEntry[] = [
  { id: "talk", label: "Hablar" },
  {
    id: "trade",
    label: "Intercambiar",
    disabled: true,
    reason: "Está en combate",
  },
  { type: "separator", id: "s1" },
  { id: "invite", label: "Invitar al grupo" },
  {
    id: "more",
    label: "Más",
    submenu: [
      { id: "friend", label: "Añadir a amigos" },
      { id: "ignore", label: "Ignorar" },
    ],
  },
];

function OpenAt(): ReactElement {
  const { openAt } = useContextMenu();
  useEffect(() => {
    openAt(320, 220, items, "Aeren");
  }, [openAt]);
  return <Canvas>{null}</Canvas>;
}

export const Open = (): ReactElement => (
  <ContextMenuProvider>
    <OpenAt />
  </ContextMenuProvider>
);
