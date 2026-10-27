import { type ReactElement, useState } from "react";

import { Stage } from "../../stories/Stage";
import { Select } from "./Select";

export default { title: "Componentes/Select" };

const OPTIONS = [
  { value: "", label: "Cualquiera" },
  { value: "1", label: "Jiva" },
  { value: "2", label: "Pandore" },
];

export const Closed = (): ReactElement => {
  const [value, setValue] = useState("1");
  return (
    <Stage width={408}>
      <Select
        label="Servidor (opcional)"
        options={OPTIONS}
        value={value}
        onValueChange={setValue}
      />
    </Stage>
  );
};

export const Disabled = (): ReactElement => (
  <Stage width={408}>
    <Select
      label="Servidor (opcional)"
      options={OPTIONS}
      value=""
      onValueChange={() => {}}
      disabled
      help="Se rellena tras la primera conexión"
    />
  </Stage>
);

export const Inline = (): ReactElement => (
  <Stage width={400}>
    <Select
      inline
      label="Idioma"
      value="es"
      onValueChange={() => undefined}
      options={[
        { value: "es", label: "Español" },
        { value: "fr", label: "Français" },
      ]}
    />
  </Stage>
);
