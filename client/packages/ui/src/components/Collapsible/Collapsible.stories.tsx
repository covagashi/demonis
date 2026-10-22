import type { ReactElement } from "react";

import { Stage } from "../../stories/Stage";
import { Collapsible } from "./Collapsible";

export default { title: "Componentes/Collapsible" };

const body = <p>Contenido de la sección, visible al abrirla.</p>;

export const Open = (): ReactElement => (
  <Stage width={408}>
    <Collapsible title="Conexiones y ajustes" defaultOpen>
      {body}
    </Collapsible>
  </Stage>
);

export const Closed = (): ReactElement => (
  <Stage width={408}>
    <Collapsible title="Conexiones y ajustes">{body}</Collapsible>
  </Stage>
);
