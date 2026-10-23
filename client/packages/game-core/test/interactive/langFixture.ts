/**
 * Lang mínimo para los tests del sprint 14 T4: claves reales copiadas de
 * `assets-out/lang/es/{interactiveobjects,skills}.json` (VERIFICADO el 21-oct-2026). El lang `es`
 * usa «Utilizar» y «Guardar la posición» (el sprint cita los textos franceses).
 */
import type { LangData } from "../../src/lang/types";

export const LANG_ES: LangData = {
  interactiveobjects: {
    IO: {
      g: {
        "7500": 1,
        "7003": 2,
        "7000": 16,
        "7017": 60,
        "6700": 70,
        "7350": 85,
        "6763": 120,
        "9999": 999,
      },
      d: {
        "1": { n: "Fresno", sk: [6], t: 1 },
        "2": { n: "Sierra", sk: [101], t: 2 },
        "16": { n: "Zaap", sk: [114, 44], t: 3 },
        "60": { n: "Marmita", sk: [111], t: 7 },
        "70": { n: "Puerta", sk: [98, 100, 81, 108, 84, 97], t: 5 },
        "85": { n: "Cofre", sk: [106, 105, 104], t: 6 },
        "120": { n: "Cercado", sk: [177, 178, 176, 175], t: 13 },
        // Sintético: solo la skill 44 (el atajo no la usa).
        "999": { n: "Solo guardar", sk: [44], t: 3 },
      },
    },
  },
  skills: {
    SK: {
      "6": { c: "J?V:-", d: "Talar", io: 1, j: 2 },
      "101": { c: "J?V:-", d: "Serrar", io: 2, j: 2 },
      "114": { d: "Utilizar", io: 16, j: 1 },
      "44": { d: "Guardar la posición", io: 16, j: 1 },
      "111": { d: "Regenerarse", io: 60, j: 1 },
      "98": { c: "O&!S?V:X", d: "Vender", io: 70, j: 1 },
      "84": { d: "Entrar", io: 70, j: 1 },
      "104": { d: "Abrir", io: 85, j: 1 },
      "105": { c: "O&!L?V:X", d: "Poner el cerrojo", io: 85, j: 1 },
      "175": { c: "L?V:-", d: "Acceder", io: 120, j: 1 },
      "176": { c: "!N&!O&S?V:X", d: "Comprar", io: 120, j: 1 },
    },
  },
};
