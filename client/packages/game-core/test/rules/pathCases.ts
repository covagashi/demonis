/**
 * Casos de `findPath` del sprint 11 (mapa 10000, `cellToCode` de origen y bloques `GA001`). Los
 * resultados se copian aquí para que T3 no dependa de T4; T4 comprueba que `findPath` produce
 * estos mismos caminos (`findPath: map 10000 table`).
 */
export const PATH_CASES: {
  name: string;
  from: number;
  path: number[];
  blocks: string;
}[] = [
  {
    name: "28 -> 100, 8 dir",
    from: 28,
    path: [57, 86, 100],
    blocks: "cbwdbK",
  },
  {
    name: "28 -> 100, 4 dir",
    from: 28,
    path: [42, 56, 70, 85, 100],
    blocks: "dbgbbK",
  },
  {
    name: "100 -> 400, 8 dir",
    from: 100,
    path: [
      114, 128, 142, 156, 170, 184, 198, 212, 226, 255, 284, 313, 342, 371, 400,
    ],
    blocks: "ddIcgq",
  },
  {
    name: "100 -> 400, 4 dir",
    from: 100,
    path: [
      114, 128, 142, 156, 170, 184, 198, 212, 226, 240, 254, 268, 282, 297, 312,
      327, 342, 356, 370, 385, 400,
    ],
    blocks: "deAbfwdfYbgq",
  },
];
