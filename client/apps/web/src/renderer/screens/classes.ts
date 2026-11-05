/**
 * Presentación de las clases en la creación (maqueta v3 aprobada): rol, dificultad y descripción
 * corta en español. El lang `es` trae muchos textos en francés (A §5.2), así que de él solo se toma
 * el nombre (`G[id].sn`, el nombre corto; `ln` es el título largo); las clases modernas salen de
 * `MODERN_CLASSES` (sprint 15 T5).
 */

import { type LangData, modernClassById } from "@dc/game-core";

export interface ClassInfo {
  id: number;
  /** Nombre de la maqueta, si el lang no lo trae. */
  name: string;
  role: string;
  difficulty: 1 | 2 | 3;
  description: string;
}

export const CLASS_INFO: readonly ClassInfo[] = [
  {
    id: 1,
    name: "Feca",
    role: "Protector · escudos y glifos",
    difficulty: 1,
    description:
      "Leales protectores. Sus armaduras mágicas y sus glifos mantienen al grupo en pie.",
  },
  {
    id: 2,
    name: "Osamodas",
    role: "Invocador · bestias",
    difficulty: 2,
    description:
      "Domadores de criaturas que invocan y refuerzan a sus bestias en combate.",
  },
  {
    id: 3,
    name: "Anutrof",
    role: "Buscador · ralentizar",
    difficulty: 1,
    description:
      "Cazadores de tesoros: ralentizan al enemigo y encuentran botín donde nadie más mira.",
  },
  {
    id: 4,
    name: "Sram",
    role: "Asesino · trampas",
    difficulty: 3,
    description:
      "Se vuelven invisibles, siembran trampas y golpean cuando nadie lo espera.",
  },
  {
    id: 5,
    name: "Xelor",
    role: "Mago · tiempo",
    difficulty: 3,
    description:
      "Manipulan el tiempo: roban PA, teletransportan y desesperan a sus rivales.",
  },
  {
    id: 6,
    name: "Zurcarák",
    role: "Jugador · azar",
    difficulty: 2,
    description:
      "Lo fían todo a la suerte. Golpes y curas que pueden salir enormes, o no.",
  },
  {
    id: 7,
    name: "Aniripsa",
    role: "Sanador · palabras",
    difficulty: 1,
    description: "Sus palabras curan a los aliados y castigan a los enemigos.",
  },
  {
    id: 8,
    name: "Yopuka",
    role: "Guerrero · cuerpo a cuerpo",
    difficulty: 1,
    description:
      "Guerreros temerarios. Primeros en entrar al combate y últimos en salir.",
  },
  {
    id: 9,
    name: "Ocra",
    role: "Arquero · distancia",
    difficulty: 2,
    description: "Tiradores de largo alcance que eligen bien a quién apuntan.",
  },
  {
    id: 10,
    name: "Sadida",
    role: "Invocador · naturaleza",
    difficulty: 2,
    description:
      "Hijos del bosque: invocan muñecas y zarzas y envenenan al enemigo.",
  },
  {
    id: 11,
    name: "Sacrógrito",
    role: "Berserker · dolor",
    difficulty: 2,
    description: "Cuanto más daño reciben, más fuerte golpean.",
  },
  {
    id: 12,
    name: "Pandawa",
    role: "Luchador · cargar",
    difficulty: 2,
    description: "Cargan y lanzan a aliados y enemigos entre trago y trago.",
  },
  {
    id: 21,
    name: "Tymador",
    role: "Artificiero · bombas",
    difficulty: 2,
    description:
      "Coloca bombas, las encadena y controla el terreno con explosiones.",
  },
  {
    id: 22,
    name: "Zobal",
    role: "Polivalente · máscaras",
    difficulty: 3,
    description:
      "Cambia de máscara para pasar de proteger a atacar en un mismo combate.",
  },
  {
    id: 23,
    name: "Steamer",
    role: "Mecánico · torretas",
    difficulty: 3,
    description:
      "Ingeniero de las profundidades que despliega torretas y armaduras de vapor.",
  },
  {
    id: 24,
    name: "Selotrop",
    role: "Viajero · portales",
    difficulty: 3,
    description:
      "Abre portales para recolocar el combate y golpear desde donde no se le espera.",
  },
  {
    id: 25,
    name: "Hipermago",
    role: "Mago · runas",
    difficulty: 3,
    description:
      "Encadena runas de los cuatro elementos para potenciar sus hechizos.",
  },
  {
    id: 26,
    name: "Uginak",
    role: "Cazador · presa",
    difficulty: 2,
    description: "Marca a una presa y la persigue hasta acabar con ella.",
  },
  {
    id: 27,
    name: "Forjalanza",
    role: "Lancero · forja",
    difficulty: 2,
    description:
      "Lanza en mano, alterna embestidas y guardia para dominar la primera línea.",
  },
];

export const isModernClass = (id: number): boolean => id >= 21;

export function classInfo(id: number): ClassInfo | undefined {
  return CLASS_INFO.find((c) => c.id === id);
}

function record(value: unknown): Readonly<Record<string, unknown>> | null {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

/** Nombre de la clase: moderna de `MODERN_CLASSES`; clásica de `G[id].sn` o de la maqueta. */
export function className(lang: LangData, id: number): string | null {
  const modern = modernClassById(id);
  if (modern !== undefined) return modern.name;
  const entry = record(record(record(lang.classes)?.G)?.[String(id)]);
  const fromLang = entry?.sn ?? entry?.n;
  if (typeof fromLang === "string" && fromLang !== "") return fromLang;
  return classInfo(id)?.name ?? null;
}

/** Paletas fijas de cada zona (maqueta `PAL`): 8 colores por fila. */
export const PALETTES: readonly (readonly number[])[] = [
  [
    0x5a3a22, 0xc9792e, 0xe8c35a, 0xa83a2a, 0x2b2b2b, 0xd8d2c4, 0x3f6fb0,
    0x6b3f8f,
  ],
  [
    0xf3d1ad, 0xe0a878, 0xb97a4e, 0x7a4b2c, 0xc8b49a, 0x9db88a, 0xb9a6d9,
    0xe9e2d0,
  ],
  [
    0xef6b27, 0x3e7b27, 0x2f6db0, 0x8a2a2a, 0xe09230, 0x4f4a3d, 0x6b3f8f,
    0xd2ceae,
  ],
];

/** `#rrggbb` de un color del protocolo (para el fondo de las muestras). */
export const hexColor = (n: number): string =>
  `#${n.toString(16).padStart(6, "0")}`;
