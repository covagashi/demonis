/**
 * Estado de una skill de objeto interactivo según su criterio del lang (`SK[id].c`), sprint 14 T4.
 * Fuente: `dofus/datacenter/Skill.as:107-190` (VERIFICADO-CLIENTE).
 */

/** Condiciones que el criterio puede consultar; las letras desconocidas se ignoran. */
export interface SkillFlags {
  /** `J`: la skill está entre las del oficio de la herramienta equipada. */
  job: boolean;
  /** `O`: el personaje es dueño. */
  owner: boolean;
  /** `S`: en venta. */
  forSale: boolean;
  /** `L`: cerrado con cerrojo. */
  locked: boolean;
  /** `I`: interior. */
  indoor: boolean;
  /** `N`: novato (`nivel <= NOVICE_LEVEL`). */
  novice: boolean;
}

/** `"X"` oculta, `"V"` habilitada, cualquier otro valor (normalmente `"-"`) visible y deshabilitada. */
export type SkillStateCode = string;

const FLAG_OF_LETTER: Readonly<Record<string, keyof SkillFlags>> = {
  J: "job",
  O: "owner",
  S: "forSale",
  L: "locked",
  I: "indoor",
  N: "novice",
};

/**
 * `criterion = "<condiciones>?<sí>:<no>"`, condiciones separadas por `&`, cada una una letra con
 * `!` opcional delante. La primera condición falsa devuelve `<no>`. Sin criterio (`undefined` o
 * `""`): `"V"`.
 */
export function skillState(
  criterion: string | undefined,
  flags: SkillFlags,
): SkillStateCode {
  if (criterion === undefined || criterion === "") return "V";
  const q = criterion.indexOf("?");
  if (q < 0) return "V";
  const conditions = criterion.slice(0, q);
  const branches = criterion.slice(q + 1);
  const colon = branches.indexOf(":");
  const yes = colon < 0 ? branches : branches.slice(0, colon);
  const no = colon < 0 ? "" : branches.slice(colon + 1);
  for (const term of conditions.split("&")) {
    const negated = term.startsWith("!");
    const key = FLAG_OF_LETTER[negated ? term.slice(1) : term];
    if (key === undefined) continue;
    if (flags[key] === negated) return no;
  }
  return yes;
}
