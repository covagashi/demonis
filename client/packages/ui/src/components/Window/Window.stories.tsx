import type { ReactElement } from "react";

import { Canvas } from "../../stories/Canvas";
import { Button } from "../Button";
import { TextField } from "../TextField";
import { Window } from "./Window";
import { WindowManager } from "./WindowManager";

export default { title: "Componentes/Window" };

const noop = (): void => {};

export const Single = (): ReactElement => (
  <WindowManager>
    <Canvas>
      <Window
        id="ficha"
        title="Ficha de personaje"
        shortcut="C"
        width={380}
        height={300}
        onClose={noop}
      >
        <TextField label="Nombre" defaultValue="Aeren" />
      </Window>
    </Canvas>
  </WindowManager>
);

export const WithFooter = (): ReactElement => (
  <WindowManager>
    <Canvas>
      <Window
        id="banco"
        title="Banco"
        width={420}
        onClose={noop}
        footer={
          <>
            <Button variant="secondary">Cancelar</Button>
            <Button variant="primary">Aceptar</Button>
          </>
        }
      >
        <p>Coste de apertura: 12 kamas.</p>
      </Window>
    </Canvas>
  </WindowManager>
);

export const Stacked = (): ReactElement => (
  <WindowManager>
    <Canvas>
      <Window
        id="inv"
        title="Inventario"
        shortcut="I"
        width={360}
        height={260}
        initialPosition={{ x: 180, y: 140 }}
        onClose={noop}
      >
        <p>Debajo</p>
      </Window>
      <Window
        id="hechizos"
        title="Hechizos"
        shortcut="S"
        width={360}
        height={260}
        initialPosition={{ x: 380, y: 240 }}
        onClose={noop}
      >
        <p>Encima (la última abierta)</p>
      </Window>
    </Canvas>
  </WindowManager>
);
