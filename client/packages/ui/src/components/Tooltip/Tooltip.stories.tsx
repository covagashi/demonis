import type { ReactElement } from "react";
import { Stage } from "../../stories/Stage";
import { Button } from "../Button";
import { Tooltip } from "./Tooltip";

export default { title: "Componentes/Tooltip" };

export const Closed = (): ReactElement => (
  <Stage>
    <Tooltip content="Doble clic o Intro para entrar">
      <Button variant="secondary">Pasa el ratón</Button>
    </Tooltip>
  </Stage>
);

export const Rich = (): ReactElement => (
  <Stage>
    <Tooltip
      content={
        <span>
          <strong>Pippop</strong>
          <br />
          Apagado: vuelve a intentarlo en unos minutos.
        </span>
      }
    >
      <Button variant="secondary">Servidor</Button>
    </Tooltip>
  </Stage>
);

export const Open = (): ReactElement => (
  <Stage>
    <div style={{ paddingTop: "calc(40 * var(--u))" }}>
      <Tooltip content="Doble clic o Intro para entrar" open>
        <Button variant="secondary">Pippop</Button>
      </Tooltip>
    </div>
  </Stage>
);
