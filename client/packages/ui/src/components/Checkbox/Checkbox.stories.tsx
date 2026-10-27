import type { ReactElement } from "react";

import { Stage } from "../../stories/Stage";
import { Checkbox } from "./Checkbox";

export default { title: "Componentes/Checkbox" };

export const Unchecked = (): ReactElement => (
  <Stage>
    <Checkbox label="Recordar la cuenta" />
  </Stage>
);

export const Checked = (): ReactElement => (
  <Stage>
    <Checkbox label="Recordar la cuenta" defaultChecked />
  </Stage>
);

export const Disabled = (): ReactElement => (
  <Stage>
    <Checkbox label="Recordar la cuenta" disabled />
    <Checkbox label="Recordar la cuenta" defaultChecked disabled />
  </Stage>
);

export const Large = (): ReactElement => (
  <Stage>
    <Checkbox size="l" label="Recordar la cuenta" defaultChecked />
    <Checkbox size="l" label="Recordar la cuenta" />
  </Stage>
);

export const Switch = (): ReactElement => (
  <Stage>
    <Checkbox
      size="switch"
      label="Pedir confirmación al salir"
      defaultChecked
    />
    <Checkbox size="switch" label="Mostrar consejos al cargar" />
  </Stage>
);
