import { type ReactElement, useState } from "react";

import { Stage } from "../../stories/Stage";
import { Slider } from "./Slider";

export default { title: "Componentes/Slider" };

function Controlled({
  initial,
  disabled,
}: {
  initial: number;
  disabled?: boolean;
}): ReactElement {
  const [value, setValue] = useState(initial);
  return (
    <Slider
      label="Volumen"
      value={value}
      onValueChange={setValue}
      {...(disabled === undefined ? {} : { disabled })}
    />
  );
}

export const Low = (): ReactElement => (
  <Stage width={300}>
    <Controlled initial={20} />
  </Stage>
);

export const Half = (): ReactElement => (
  <Stage width={300}>
    <Controlled initial={60} />
  </Stage>
);

export const Full = (): ReactElement => (
  <Stage width={300}>
    <Controlled initial={100} />
  </Stage>
);

export const Disabled = (): ReactElement => (
  <Stage width={300}>
    <Controlled initial={60} disabled />
  </Stage>
);
