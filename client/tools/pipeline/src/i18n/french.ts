/**
 * Detector de texto en francés (sprint 46, T1 y T5). Dos pruebas:
 *
 * 1. Marcas: palabras que solo existen en francés (no en español) y letras o elisiones que el
 *    español no usa (`è`, `ç`, `l'`...). Un texto con 2 puntos o más es francés; las letras y las
 *    elisiones cuentan 2.
 * 2. Diccionario: el texto es exactamente una cadena del lang francés cuya traducción oficial
 *    española es distinta («Larve Bleue», «Bombes»): así salen los nombres sueltos, que no llevan
 *    marcas.
 *
 * Lo usan el inventario (`textos-frances`) y la guardia del pipeline (`french-guard.rc.test.ts`).
 */

/** Palabras francesas que no son palabras españolas (se comparan en minúsculas, sin puntuación). */
export const FRENCH_WORDS: ReadonlySet<string> = new Set([
  "au",
  "aux",
  "des",
  "du",
  "et",
  "est",
  "ou",
  "où",
  "pour",
  "avec",
  "dans",
  "pas",
  "vous",
  "votre",
  "vos",
  "nous",
  "notre",
  "être",
  "sont",
  "cette",
  "ces",
  "il",
  "ils",
  "elle",
  "elles",
  "qui",
  "mais",
  "très",
  "peut",
  "fait",
  "sans",
  "chaque",
  "tous",
  "toutes",
  "tout",
  "toute",
  "leur",
  "leurs",
  "avez",
  "êtes",
  "suis",
  "été",
  "déjà",
  "encore",
  "aussi",
  "quand",
  "lors",
  "après",
  "avant",
  "pendant",
  "jusqu",
  "dommages",
  "dégâts",
  "lanceur",
  "cible",
  "cibles",
  "tour",
  "tours",
  "niveau",
  "joueur",
  "joueurs",
  "personnage",
  "vie",
  "sort",
  "sorts",
  "points",
  "ennemi",
  "ennemis",
  "ennemie",
  "allié",
  "alliés",
  "zone",
  "salle",
  "donjon",
  "bombe",
  "bombes",
  "boucliers",
  "bouclier",
  "tourelle",
  "tourelles",
  "soutien",
  "mobilite",
  "mobilité",
  "placement",
  "coût",
  "combat",
  "terrain",
  "lancer",
  "chaque",
  "invoque",
  "invocations",
  "retire",
  "gagne",
  "perd",
  "subit",
  "occasionne",
  "lancé",
  "déclenche",
  "pendant",
  "impossible",
  "commande",
  "joueuse",
  "erreur",
  "introuvable",
  "connecté",
  "inconnu",
  "inconnue",
  "case",
  "cases",
  "cellule",
  "portée",
  "ciblée",
  "ciblé",
  "attire",
  "recule",
  "téléporte",
  "rembourse",
  "vole",
  "soigne",
  "soins",
  "pousse",
  "repousse",
  "état",
  "états",
  "fuite",
  "tacle",
  "puissance",
  "dommage",
  "lanceurs",
  "relance",
  "invocation",
  "meilleur",
  "élément",
  "feu",
  "eau",
  "terre",
  "air",
  "neutre",
]);

/** Palabras españolas que no son francesas: restan, para que un nombre propio con «ï» o «Qu'» no baste. */
export const SPANISH_WORDS: ReadonlySet<string> = new Set([
  "el",
  "los",
  "las",
  "del",
  "al",
  "con",
  "para",
  "por",
  "una",
  "unos",
  "unas",
  "y",
  "es",
  "está",
  "están",
  "su",
  "sus",
  "tu",
  "tus",
  "muy",
  "pero",
  "más",
  "como",
  "cuando",
  "este",
  "esta",
  "eso",
  "hay",
  "puedes",
  "tienes",
  "has",
  "hacia",
  "sobre",
  "daños",
  "turno",
  "turnos",
  "hechizo",
  "objetivo",
  "lanzador",
  "casilla",
  "casillas",
]);

/** Letras, terminaciones («-ée») y elisiones que el español no usa. */
const FRENCH_MARKS =
  /[èêëçœàùûôîï]|\p{L}ées?(?!\p{L})|(?:^|[^\p{L}])(?:l|d|qu|n|s|j|c|m|t)['’](?=\p{L})/iu;

const WORD_RE = /[\p{L}]+/gu;

/** Puntos de francés del texto según las marcas (prueba 1), menos las palabras españolas. */
export function frenchScore(text: string): number {
  let score = 0;
  let words = 0;
  if (FRENCH_MARKS.test(text)) score += 2;
  for (const m of text.toLowerCase().matchAll(WORD_RE)) {
    words++;
    if (FRENCH_WORDS.has(m[0])) score++;
    else if (SPANISH_WORDS.has(m[0])) score--;
  }
  // Un texto corto («-2 Portée», «Rembourse 1 PA») no reúne dos marcas: basta una.
  return words <= 4 && score === 1 ? 2 : score;
}

/** Diccionario de la prueba 2: textos del lang francés cuya traducción oficial es distinta. */
export type FrenchDictionary = ReadonlySet<string>;

/**
 * Recorre dos árboles del lang en paralelo (misma familia en `fr` y `es`) y guarda los textos
 * franceses cuyo español es otro. Se descartan los de menos de 4 letras (siglas, «PA»).
 */
export function addLangPairs(fr: unknown, es: unknown, out: Set<string>): void {
  if (typeof fr === "string") {
    if (
      typeof es === "string" &&
      es !== fr &&
      fr.replace(/[^\p{L}]/gu, "").length >= 4
    ) {
      out.add(normalize(fr));
    }
    return;
  }
  if (Array.isArray(fr)) {
    if (!Array.isArray(es)) return;
    fr.forEach((v, i) => {
      addLangPairs(v, es[i], out);
    });
    return;
  }
  if (typeof fr === "object" && fr !== null) {
    if (typeof es !== "object" || es === null || Array.isArray(es)) return;
    const esObj = es as Record<string, unknown>;
    for (const [k, v] of Object.entries(fr)) addLangPairs(v, esObj[k], out);
  }
}

const normalize = (s: string): string => s.trim().toLowerCase();

export type FrenchHit = { reason: "marks" | "dictionary"; score: number };

/**
 * Excepciones (`tools/pipeline/i18n/french-exceptions.json`): `texts`, textos enteros que no son
 * francés para el jugador (siglas, notas que no se muestran); `names`, nombres propios con letras o
 * elisiones del francés («Qu'Tan», «Sakaï») que se quitan del texto antes de puntuarlo.
 */
export type FrenchExceptions = {
  texts: ReadonlySet<string>;
  names: readonly string[];
};

export const NO_EXCEPTIONS: FrenchExceptions = { texts: new Set(), names: [] };

export function isException(text: string, ex: FrenchExceptions): boolean {
  return ex.texts.has(text.trim());
}

/** `null` si el texto no parece francés; si no, la prueba que lo delata. */
export function detectFrench(
  text: string,
  dictionary?: FrenchDictionary,
  ex: FrenchExceptions = NO_EXCEPTIONS,
): FrenchHit | null {
  if (isException(text, ex)) return null;
  let scored = text;
  for (const n of ex.names) scored = scored.split(n).join(" ");
  const score = frenchScore(scored);
  if (score >= 2) return { reason: "marks", score };
  if (dictionary?.has(normalize(text))) return { reason: "dictionary", score };
  return null;
}
