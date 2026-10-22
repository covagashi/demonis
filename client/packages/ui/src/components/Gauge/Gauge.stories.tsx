import type { ReactElement } from "react";

import { Stage } from "../../stories/Stage";
import { Gauge } from "./Gauge";

export default { title: "Componentes/Gauge" };

export const Bars = (): ReactElement => (
  <Stage width={360}>
    <Gauge kind="hp" value={1176} max={1176} label="PV" />
    <Gauge kind="energy" value={7300} max={10000} label="Energía" />
    <Gauge kind="pods" value={412} max={1500} label="Pods" />
    <Gauge kind="xp" value={52000} max={110000} label="Experiencia" />
  </Stage>
);

export const Empty = (): ReactElement => (
  <Stage width={360}>
    <Gauge kind="hp" value={0} max={1176} label="PV" />
    <Gauge kind="pods" value={0} max={0} label="Pods" />
  </Stage>
);

export const Ring = (): ReactElement => (
  <Stage row>
    <Gauge kind="hp" variant="ring" value={1176} max={1176} ariaLabel="Vida" />
    <Gauge kind="hp" variant="ring" value={430} max={1176} ariaLabel="Vida" />
    <Gauge kind="hp" variant="ring" value={0} max={0} ariaLabel="Vida" />
  </Stage>
);

/** Barra de 6 con el texto encima (tarjetas del panel Héroes, sprint 19). */
export const Slim = (): ReactElement => (
  <Stage width={360}>
    <Gauge kind="hp" variant="slim" value={1176} max={1176} label="PV" />
    <Gauge
      kind="energy"
      variant="slim"
      value={7466}
      max={10000}
      label="Energía"
    />
    <Gauge kind="pods" variant="slim" value={10235} max={11191} label="Pods" />
    <Gauge kind="pods" variant="slim" value={0} max={0} label="Pods" />
  </Stage>
);
