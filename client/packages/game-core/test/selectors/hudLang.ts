/**
 * Lang mínimo del HUD con claves y valores reales copiados de `assets-out/lang/es` (maps.json,
 * npc.json, classes.json). Sirve para el minimapa, el nombre de la zona, la ficha del banner y las
 * acciones de PNJ del menú contextual.
 *
 * Mapas: 10258 (-1,3) y 10273 (-2,3) son de Incarnam (superárea 3); 34 (0,2) y 540 (0,3) son de
 * Amakna (superárea 0), vecinas de la anterior pero de otra superárea; 7411 es de Astrub; 20605 es
 * La Bourgade (Frigost, área 48 con nombre "null").
 */
import type { LangData } from "../../src/lang/types";

export const HUD_LANG: LangData = {
  maps: {
    MA: {
      m: {
        "34": { x: 0, y: 2, sa: 10 },
        "540": { x: 0, y: 3, sa: 20 },
        "7411": { x: 4, y: -19, sa: 95 },
        "10258": { x: -1, y: 3, sa: 446 },
        "10273": { x: -2, y: 3, sa: 440 },
        "20605": { x: -78, y: -41, sa: 800 },
      },
      sa: {
        "10": { a: 0, n: "El pueblo" },
        "20": { a: 0, n: "El templo de Ocra" },
        "95": { a: 18, n: "Ciudad de Astrub" },
        "440": { a: 45, n: "Picos Rocosos" },
        "446": { a: 45, n: "Templo" },
        "800": { a: 48, n: "La Bourgade" },
      },
      a: {
        "0": { n: "Amakna", sua: 0 },
        "18": { n: "Astrub", sua: 0 },
        "45": { n: "Incarnam", sua: 3 },
        // Frigost: el lang trae el nombre del área como el texto "null".
        "48": { n: "null", sua: 0 },
      },
    },
  },
  classes: { G: { "8": { sn: "Yopuka" } } },
  npc: {
    N: {
      d: {
        "23": { a: [1, 2, 3], n: "Carlota" },
        "192": { a: [], n: "" },
      },
      a: {
        "1": "Comprar/Vender",
        "2": "Intercambiar",
        "3": "Hablar",
      },
    },
  },
};
