import type { ReactElement } from "react";

import { Stage } from "../../stories/Stage";
import { NumberInput } from "./NumberInput";

export default { title: "Componentes/NumberInput" };

export const Normal = (): ReactElement => (
  <Stage>
    <NumberInput label="Cantidad" defaultValue={1176} min={0} max={100000} />
  </Stage>
);

export const AtMinimum = (): ReactElement => (
  <Stage>
    <NumberInput label="Cantidad" defaultValue={1} min={1} max={10} />
  </Stage>
);

export const Disabled = (): ReactElement => (
  <Stage>
    <NumberInput label="Cantidad" defaultValue={12} disabled />
  </Stage>
);
