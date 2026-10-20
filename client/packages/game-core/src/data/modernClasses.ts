/**
 * Clases modernas de Demonis (ids 21 a 27), que no están en el lang (sprint 15 T5). Ids según
 * `feature/modernclass/ModernClassRegistry.java:20-26`.
 *
 * Nombres y descripciones PROVISIONALES (pregunta abierta 1 del sprint 15, impacto bajo): se
 * cambian aquí. `original` es el nombre oficial en francés/inglés.
 */

export interface ModernClass {
  id: number;
  original: string;
  name: string;
  /** Descripción corta (equivalente a `G[id].sd` de las clases 1 a 12). */
  description: string;
}

export const MODERN_CLASSES: readonly ModernClass[] = [
  {
    id: 21,
    original: "Roublard",
    name: "Tymador",
    description: "Especialista en bombas y en el combate cuerpo a cuerpo.",
  },
  {
    id: 22,
    original: "Zobal",
    name: "Zobal",
    description: "Guerrero enmascarado que cambia de estilo según su máscara.",
  },
  {
    id: 23,
    original: "Steamer",
    name: "Steamer",
    description: "Maestro de las torretas y del vapor, a media distancia.",
  },
  {
    id: 24,
    original: "Eliotrope",
    name: "Selotrop",
    description: "Manipula portales para desplazarse y golpear a distancia.",
  },
  {
    id: 25,
    original: "Huppermage",
    name: "Hipermago",
    description: "Domina los cuatro elementos con hechizos de gran alcance.",
  },
  {
    id: 26,
    original: "Ouginak",
    name: "Uginak",
    description: "Combatiente salvaje que se vuelve más fuerte con la sangre.",
  },
  {
    id: 27,
    original: "Forgelance",
    name: "Forjalanza",
    description: "Guerrero de lanza que forja su arma durante el combate.",
  },
];

/** Una clase moderna por id, o `undefined` si no lo es. */
export function modernClassById(id: number): ModernClass | undefined {
  return MODERN_CLASSES.find((c) => c.id === id);
}
