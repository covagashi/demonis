import type { ReactElement } from "react";

import { Stage } from "../../stories/Stage";
import { Tabs } from "./Tabs";

export default { title: "Componentes/Tabs" };

const items = [
  { value: "effects", label: "Efectos", content: "Efectos del objeto" },
  {
    value: "conditions",
    label: "Condiciones",
    content: "Condiciones para equiparlo",
  },
  { value: "set", label: "Panoplia", content: "Bonus de la panoplia" },
];

export const FirstActive = (): ReactElement => (
  <Stage width={420}>
    <Tabs items={items} />
  </Stage>
);

export const SecondActive = (): ReactElement => (
  <Stage width={420}>
    <Tabs items={items} defaultValue="conditions" />
  </Stage>
);

export const WithDisabled = (): ReactElement => (
  <Stage width={420}>
    <Tabs
      items={items.map((item) =>
        item.value === "set" ? { ...item, disabled: true } : item,
      )}
    />
  </Stage>
);

export const Vertical = (): ReactElement => (
  <Stage width={520}>
    <Tabs items={items} orientation="vertical" />
  </Stage>
);
