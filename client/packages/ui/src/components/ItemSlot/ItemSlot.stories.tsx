import type { ReactElement } from "react";

import { Stage } from "../../stories/Stage";
import { ItemSlot } from "./ItemSlot";

export default { title: "Componentes/ItemSlot" };

// Icono de prueba sin assets: un SVG en data URL (los iconos reales salen del pipeline).
const ICON = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M8 26 L16 4 L24 26 Z" fill="#8a6b3f" stroke="#47382d" stroke-width="2"/></svg>',
)}`;

export const Empty = (): ReactElement => (
  <Stage row>
    <ItemSlot size="s" ariaLabel="Vacío" />
    <ItemSlot ariaLabel="Vacío" />
    <ItemSlot size="l" ariaLabel="Vacío" />
  </Stage>
);

export const WithItem = (): ReactElement => (
  <Stage row>
    <ItemSlot size="s" item={{ icon: ICON, name: "Pan", quantity: 12 }} />
    <ItemSlot item={{ icon: ICON, name: "Pan", quantity: 1176 }} />
    <ItemSlot size="l" item={{ icon: ICON, name: "Espada" }} />
  </Stage>
);

export const Rarity = (): ReactElement => (
  <Stage row>
    <ItemSlot item={{ icon: ICON, name: "Común", rarity: "common" }} />
    <ItemSlot item={{ icon: ICON, name: "Raro", rarity: "rare" }} />
    <ItemSlot item={{ icon: ICON, name: "Épico", rarity: "epic" }} />
    <ItemSlot item={{ icon: ICON, name: "Legendario", rarity: "legendary" }} />
  </Stage>
);

export const Selected = (): ReactElement => (
  <Stage row>
    <ItemSlot item={{ icon: ICON, name: "Espada" }} selected />
  </Stage>
);

export const Disabled = (): ReactElement => (
  <Stage row>
    <ItemSlot item={{ icon: ICON, name: "Espada", quantity: 3 }} disabled />
  </Stage>
);
