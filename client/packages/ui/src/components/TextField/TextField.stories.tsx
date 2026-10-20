import type { ReactElement } from "react";

import { Stage } from "../../stories/Stage";
import { TextField } from "./TextField";

export default { title: "Componentes/TextField" };

export const Normal = (): ReactElement => (
  <Stage width={360}>
    <TextField label="Cuenta" defaultValue="dctest1" />
  </Stage>
);

export const Placeholder = (): ReactElement => (
  <Stage width={360}>
    <TextField label="Cuenta" placeholder="Tu nombre de cuenta" />
  </Stage>
);

export const Focus = (): ReactElement => (
  <Stage width={360}>
    <TextField label="Cuenta" defaultValue="dctest1" autoFocus />
  </Stage>
);

export const WithHelp = (): ReactElement => (
  <Stage width={360}>
    <TextField
      label="Apodo"
      help="Es el nombre que verán los demás en el chat."
    />
  </Stage>
);

export const WithError = (): ReactElement => (
  <Stage width={360}>
    <TextField
      label="Contraseña"
      type="password"
      defaultValue="secreto"
      error="Cuenta o contraseña incorrectas"
    />
  </Stage>
);

export const Password = (): ReactElement => (
  <Stage width={360}>
    <TextField
      label="Contraseña"
      type="password"
      defaultValue="secreto"
      maxLength={32}
      showCounter
    />
  </Stage>
);

export const Disabled = (): ReactElement => (
  <Stage width={360}>
    <TextField label="Cuenta" defaultValue="dctest1" disabled />
  </Stage>
);

export const Large = (): ReactElement => (
  <Stage width={360}>
    <TextField appearance="large" label="Cuenta" defaultValue="dctest1" />
    <TextField
      appearance="large"
      label="Contraseña"
      type="password"
      defaultValue="secreto"
    />
  </Stage>
);

export const LargeError = (): ReactElement => (
  <Stage width={360}>
    <TextField
      appearance="large"
      label="Cuenta"
      defaultValue="dc test"
      error="Solo letras, números y _ @ . -"
    />
  </Stage>
);
