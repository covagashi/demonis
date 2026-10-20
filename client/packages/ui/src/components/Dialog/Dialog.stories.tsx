import type { ReactElement } from "react";

import { Canvas } from "../../stories/Canvas";
import { TextField } from "../TextField";
import { Dialog } from "./Dialog";

export default { title: "Componentes/Dialog" };

const noop = (): void => {};

export const Confirm = (): ReactElement => (
  <Canvas>
    <Dialog
      open
      onCancel={noop}
      onConfirm={noop}
      title="¿Salir del juego?"
      description="Tu personaje se desconectará del servidor."
      confirmLabel="Salir"
    />
  </Canvas>
);

export const Danger = (): ReactElement => (
  <Canvas>
    <Dialog
      open
      tone="danger"
      onCancel={noop}
      onConfirm={noop}
      title="¿Borrar a Aeren?"
      description="Aeren es de nivel 42. Responde a tu pregunta secreta para borrarlo."
      confirmLabel="Borrar"
    >
      <TextField label="¿Cómo se llamaba tu primera mascota?" />
    </Dialog>
  </Canvas>
);

export const Loading = (): ReactElement => (
  <Canvas>
    <Dialog
      open
      tone="danger"
      onCancel={noop}
      onConfirm={noop}
      title="¿Borrar a Aeren?"
      confirmLabel="Borrar"
      confirmLoading
    />
  </Canvas>
);
