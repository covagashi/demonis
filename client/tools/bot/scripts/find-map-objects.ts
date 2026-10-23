/**
 * find-map-objects <condición SQL sobre maps> [gfx,gfx,...]  (sprint 24, T1)
 *
 * Lista, de los mapas de `demonis_game.maps` que cumplan la condición, las celdas con un objeto
 * interactivo (capa 2 con el bit de interactividad) y su gfx, con una `w` si la celda es caminable
 * para el servidor. Sirve para elegir celdas de habilidades: `GameCase.canDoAction`
 * (`Demonis/02-game/src/area/map/GameCase.java:760-905`) exige un gfx concreto por habilidad
 * (zaap 7000/7026/7029/4287, zaapi 7030/7031, cercado 6763/6766/6767/6772, casa 6700-6776,
 * horno de panadero 7001, cofre 7350/7351/7353, trigo 7511, ...).
 *
 *   pnpm exec tsx tools/bot/scripts/find-map-objects.ts "id between 10290 and 10360" 7000,7511
 *   pnpm exec tsx tools/bot/scripts/find-map-objects.ts "id in (select mapid from mountpark_data where owner=-1)" 6767
 *
 * Requiere el Docker de `server/` (lee la BD con `docker exec`).
 */
import { spawnSync } from "node:child_process";

import { decodeMapData, decryptMapData } from "@dc/game-core/rules";

const where = process.argv[2];
if (where === undefined) {
  console.error("uso: find-map-objects <condición SQL> [gfx,gfx,...]");
  process.exit(2);
}
const gfxs = new Set(
  (process.argv[3] ?? "").split(",").filter(Boolean).map(Number),
);
const r = spawnSync(
  "docker",
  [
    "exec",
    "demonis-mariadb",
    "sh",
    "-c",
    `mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" demonis_game -N -B -e 'select id,width,\`key\`,mapData,mappos from maps where ${where}'`,
  ],
  { maxBuffer: 1 << 28 },
);
for (const row of r.stdout.toString().split("\n").filter(Boolean)) {
  const [id, width, key, data, pos] = row.split("\t") as [
    string,
    string,
    string,
    string,
    string,
  ];
  try {
    const hits: string[] = [];
    decodeMapData(decryptMapData(data, key)).forEach((cell, i) => {
      if (
        cell.layerObject2Interactive === 1 &&
        (gfxs.size === 0 || gfxs.has(cell.layerObject2Num))
      ) {
        hits.push(
          `${i}:${cell.layerObject2Num}${cell.serverWalkable ? "w" : ""}`,
        );
      }
    });
    if (hits.length > 0) console.log(id, pos, `w=${width}`, hits.join(" "));
  } catch (err) {
    console.log(id, "ERR", (err as Error).message);
  }
}
