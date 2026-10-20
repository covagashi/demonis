import type { ReactElement } from "react";

import { Stage } from "../../stories/Stage";
import { List } from "./List";

export default { title: "Componentes/List" };

type Row = { id: number; name: string };
const none: Row[] = [];
const rows: Row[] = Array.from({ length: 10000 }, (_, i) => ({
  id: i,
  name: `Objeto número ${i + 1}`,
}));
const base = {
  ariaLabel: "Objetos",
  getKey: (row: Row) => row.id,
  rowHeight: 30,
  height: 240,
  renderRow: (row: Row) => row.name,
};

export const Rows = (): ReactElement => (
  <Stage width={360}>
    <List {...base} items={rows} />
  </Stage>
);

export const Selected = (): ReactElement => (
  <Stage width={360}>
    <List
      {...base}
      items={rows}
      selectionMode="multiple"
      selected={new Set([1, 3])}
    />
  </Stage>
);

export const Empty = (): ReactElement => (
  <Stage width={360}>
    <List {...base} items={none} emptyText="Aún no tienes personajes" />
  </Stage>
);

export const Loading = (): ReactElement => (
  <Stage width={360}>
    <List {...base} items={none} status="loading" />
  </Stage>
);

export const ErrorState = (): ReactElement => (
  <Stage width={360}>
    <List
      {...base}
      items={none}
      status="error"
      errorText="Servidor no disponible"
      onRetry={() => {}}
    />
  </Stage>
);
