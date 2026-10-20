import type { ReactElement } from "react";

import { Stage } from "../../stories/Stage";
import { Button } from "./Button";

export default { title: "Componentes/Button" };

const Gear = (): ReactElement => (
  <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <circle cx="8" cy="8" r="5" />
  </svg>
);

export const Variants = (): ReactElement => (
  <Stage row>
    <Button variant="primary">Conectar</Button>
    <Button variant="confirm">Validar</Button>
    <Button variant="secondary">Volver</Button>
    <Button variant="ghost">Saltar</Button>
    <Button variant="danger">Borrar</Button>
  </Stage>
);

export const Sizes = (): ReactElement => (
  <Stage row>
    <Button variant="primary" size="s">
      Pequeño
    </Button>
    <Button variant="primary" size="m">
      Mediano
    </Button>
    <Button variant="primary" size="l">
      Grande
    </Button>
    <Button variant="confirm" size="l">
      Jugar
    </Button>
  </Stage>
);

export const Normal = (): ReactElement => (
  <Stage>
    <Button variant="primary">Conectar</Button>
  </Stage>
);

export const Hover = (): ReactElement => (
  <Stage row>
    <Button variant="primary" data-hover>
      Conectar
    </Button>
    <Button variant="secondary" data-hover>
      Volver
    </Button>
    <Button variant="ghost" data-hover>
      Saltar
    </Button>
  </Stage>
);

export const Focus = (): ReactElement => (
  <Stage>
    <Button variant="primary" autoFocus>
      Conectar
    </Button>
  </Stage>
);

export const Pressed = (): ReactElement => (
  <Stage row>
    <Button variant="primary" data-pressed>
      Conectar
    </Button>
    <Button variant="secondary" data-pressed>
      Volver
    </Button>
  </Stage>
);

export const Disabled = (): ReactElement => (
  <Stage row>
    <Button variant="primary" disabled>
      Conectar
    </Button>
    <Button variant="confirm" disabled>
      Jugar
    </Button>
    <Button variant="secondary" disabled>
      Volver
    </Button>
    <Button variant="danger" disabled>
      Borrar
    </Button>
  </Stage>
);

export const Loading = (): ReactElement => (
  <Stage row>
    <Button variant="primary" loading>
      Conectando
    </Button>
    <Button variant="confirm" size="l" loading>
      Creando
    </Button>
  </Stage>
);

export const WithIcon = (): ReactElement => (
  <Stage row>
    <Button variant="secondary" icon={<Gear />}>
      Opciones
    </Button>
    <Button variant="primary" size="s" icon={<Gear />}>
      Ajustes
    </Button>
  </Stage>
);
