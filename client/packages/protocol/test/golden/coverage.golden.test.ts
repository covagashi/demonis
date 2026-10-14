import { expect, it } from "vitest";

import { coverageTable } from "./coverage";
import { goldenFiles } from "./files";

// PENDIENTE-USUARIO: falla mientras fixtures/golden/ no tenga las capturas del sprint 01.
// Proyecto Vitest `protocol-golden` (`pnpm test:golden`); `pnpm check` lo excluye.
it("golden coverage lists every prefix", () => {
  const { table, missing } = coverageTable(goldenFiles);
  console.log(`\n${table}\n`);
  expect(
    missing,
    `faltan en los goldens (problema de captura del sprint 01): ${missing.join(" ")}`,
  ).toEqual([]);
});
