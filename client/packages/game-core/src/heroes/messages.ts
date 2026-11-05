/**
 * Traducción de los mensajes en francés de `YHT` y de los `cs` de `YHQ` (sprint 20, T3). Firma
 * congelada por T1 (`docs/heroes.md` §11). Coincidencia exacta o por prefijo; lo que no está en
 * la tabla vuelve tal cual con `SERVER_MESSAGE_SUFFIX`.
 *
 * Fuentes (en `Demonis/02-game/src/`): `feature/heroes/HeroTeamActions.java` (`unavailable`
 * `:29-35`, `travel` `:39-54`, `grant` `:84-90`, destinatarios `:92-133`),
 * `feature/heroes/HeroTeamProtocol.java:25-37`, `feature/heroes/HeroTeamJournal.java`,
 * `feature/heroes/HeroQuestSync.java:78-86` y, para `quickset` y `consume`,
 * `game/GameClient.java:1287-1358`.
 */

import { SERVER_MESSAGE_SUFFIX } from "./types";

const EXACT_ENTRIES: ReadonlyArray<readonly [string, string]> = [
  // unavailable (HeroTeamActions.java:29-35)
  ["Personnage déconnecté", "Personaje desconectado"],
  ["Personnage en combat", "Personaje en combate"],
  ["Personnage occupé", "Personaje ocupado"],
  ["Personnage indisponible", "Personaje no disponible"],
  // world-follow (:73)
  ["Préférence de suivi reçue", "Preferencia de seguimiento recibida"],
  // grant (:85-90)
  ["Plan invalide", "Plan no válido"],
  ["Destinataires invalides", "Destinatarios no válidos"],
  ["Trop de plans en attente", "Demasiados planes pendientes"],
  ["Plan autorisé pendant 30 secondes", "Plan autorizado durante 30 segundos"],
  // destinatario (:93-100)
  ["Autorisation absente", "Falta la autorización"],
  [
    "Autorisation absente, périmée ou déjà consommée",
    "Autorización ausente, caducada o ya usada",
  ],
  ["Maître du plan", "Maestro del plan"],
  [
    "Restriction native : adresses différentes",
    "Restricción del servidor: direcciones IP distintas",
  ],
  // group (:103-109)
  ["Déjà dans ce groupe", "Ya está en este grupo"],
  [
    "Déjà dans un autre groupe ; aucune sortie automatique",
    "Ya está en otro grupo; no se le saca automáticamente",
  ],
  ["Groupe complet", "Grupo completo"],
  ["Groupe rejoint", "Se ha unido al grupo"],
  // grupo y botín (:44, :111-117)
  ["Même groupe requis", "Tiene que estar en el mismo grupo"],
  [
    "Suivi du maître requis pour le butin",
    "Para el botín tiene que seguir al maestro",
  ],
  ["Butin échangeable vers le maître", "Botín al maestro"],
  ["Butin conservé par ce personnage", "El personaje conserva su botín"],
  // unfollow (:120-121)
  ["Suivi actuel compatible", "El seguimiento actual ya es compatible"],
  [
    "Ancien suivi interrompu pour ce personnage sélectionné",
    "Seguimiento anterior interrumpido",
  ],
  // travel (:39-54; D18)
  ["Déjà sur la carte du maître", "Ya está en el mapa del maestro"],
  [
    "Téléportation interdite sur ces cartes",
    "Teletransporte prohibido en estos mapas",
  ],
  ["Destination non praticable", "Destino no transitable"],
  [
    "Regroupement interdit en prison ou pendant un événement",
    "Reunirse está prohibido en la cárcel o durante un evento",
  ],
  [
    "Gladiatrool : utilisez le parcours de la partie",
    "Gladiatrool: usa el recorrido de la partida",
  ],
  [
    "Carte du maître rejointe (règle native .tp, sans coût)",
    "Ha llegado al mapa del maestro (regla .tp, sin coste)",
  ],
  [
    "Carte du maître rejointe (sans coût)",
    "Ha llegado al mapa del maestro (sin coste)",
  ],
  ["Téléportation non confirmée", "Teletransporte sin confirmar"],
  [
    "Téléportation non confirmée ; vérifier avant toute nouvelle action",
    "Teletransporte sin confirmar; revisa antes de repetir",
  ],
  // follow (:126-131)
  [
    "Même carte requise pour le suivi",
    "Para seguir hay que estar en el mismo mapa",
  ],
  [
    "Le maître prévu suit déjà un autre maître",
    "El maestro previsto ya sigue a otro maestro",
  ],
  ["Suivi déjà actif", "El seguimiento ya está activo"],
  [
    "Ce personnage dirige déjà des suiveurs ; aucun changement implicite",
    "Este personaje ya dirige seguidores; no se cambia nada",
  ],
  // secuencia y errores (:61-81)
  ["Séquence périmée ; aucune répétition", "Secuencia caducada; no se repite"],
  [
    "Reçu incompatible ou action encore en cours ; aucune répétition",
    "Recibo incompatible o acción en curso; no se repite",
  ],
  ["Action ou paramètres non autorisés", "Acción o parámetros no permitidos"],
  [
    "Résultat non confirmé ; vérifier l'état du personnage avant toute nouvelle action",
    "Resultado sin confirmar; revisa el personaje antes de repetir",
  ],
  // HeroTeamProtocol.java:25-37
  ["Ensembles natifs relus", "Conjuntos del servidor releídos"],
  ["Consommables autorisés relus", "Consumibles permitidos releídos"],
  [
    "Réponse indisponible ; ne pas répéter automatiquement",
    "Respuesta no disponible; no se repite",
  ],
  ["État temporairement indisponible", "Estado no disponible por ahora"],
  // HeroTeamJournal.java
  ["Journal natif en lecture seule", "Diario del servidor, solo lectura"],
  ["Journal périmé", "Diario caducado"],
  ["Page absente", "Página inexistente"],
  ["Catalogue absent", "Catálogo no disponible"],
  // quickset (GameClient.java:1287-1325)
  [
    "Client Demonis à mettre à jour ; aucun équipement modifié",
    "Hay que actualizar el cliente Demonis; no se ha cambiado el equipo",
  ],
  [
    "Client Demonis à mettre à jour avant d'équiper cet ensemble.",
    "Hay que actualizar el cliente Demonis antes de equipar este conjunto",
  ],
  ["Session Héros requise", "Hace falta una sesión de Héroes"],
  ["Ensemble absent ou ambigu", "Conjunto inexistente o ambiguo"],
  [
    "Ensemble modifié depuis le récapitulatif",
    "El conjunto cambió desde el resumen",
  ],
  [
    "Définition native de l'ensemble invalide",
    "Definición del conjunto no válida en el servidor",
  ],
  [
    "Objet de l'ensemble absent du sac ; aucun équipement modifié",
    "Falta un objeto del conjunto en la mochila; no se ha cambiado el equipo",
  ],
  [
    "Même objet référencé plusieurs fois ; aucun équipement modifié",
    "El mismo objeto aparece varias veces; no se ha cambiado el equipo",
  ],
  [
    "Objet incompatible avec l'emplacement enregistré ; aucun équipement modifié",
    "Objeto incompatible con su casilla; no se ha cambiado el equipo",
  ],
  ["Équipement interdit au Gladiatrool", "Equipo prohibido en el Gladiatrool"],
  [
    "Impossible de modifier son équipement au Gladiatrool",
    "No se puede cambiar el equipo en el Gladiatrool",
  ],
  [
    "Équipement vérifié emplacement par emplacement",
    "Equipo verificado casilla por casilla",
  ],
  [
    "Application partielle : objets ou conditions incompatibles ; voir les emplacements",
    "Aplicación parcial: objetos o condiciones incompatibles; mira las casillas",
  ],
  // consume (GameClient.java:1327-1358)
  [
    "Consommable ou quantité non autorisé",
    "Consumible o cantidad no permitidos",
  ],
  ["Quantité insuffisante", "Cantidad insuficiente"],
  [
    "Jauge déjà pleine ; aucun objet consommé",
    "El indicador ya está lleno; no se ha consumido nada",
  ],
  [
    "Débit et valeurs incohérents ; vérifier avant toute nouvelle utilisation",
    "Gasto y valores incoherentes; revisa antes de volver a usar",
  ],
  [
    "Aucune consommation autorisée par les règles natives",
    "El servidor no permite consumir nada",
  ],
  // Textos que el servidor manda ya en el español final (sprint 46, T4): se muestran tal cual,
  // sin la marca «(servidor)».
  ["Personaje no disponible", "Personaje no disponible"],
  ["Tiene que estar en el mismo grupo", "Tiene que estar en el mismo grupo"],
  [
    "Restricción del servidor: direcciones IP distintas",
    "Restricción del servidor: direcciones IP distintas",
  ],
  [
    "Reunirse está prohibido en la cárcel o durante un evento",
    "Reunirse está prohibido en la cárcel o durante un evento",
  ],
  ["Destino no transitable", "Destino no transitable"],
  [
    "Gladiatrool: usa el recorrido de la partida",
    "Gladiatrool: usa el recorrido de la partida",
  ],
  ["Ya está en el mapa del maestro", "Ya está en el mapa del maestro"],
  [
    "Ha llegado al mapa del maestro (sin coste)",
    "Ha llegado al mapa del maestro (sin coste)",
  ],
  [
    "Teletransporte sin confirmar; revisa antes de repetir",
    "Teletransporte sin confirmar; revisa antes de repetir",
  ],
  ["Destinatarios no válidos", "Destinatarios no válidos"],
  [
    "El seguimiento actual ya es compatible",
    "El seguimiento actual ya es compatible",
  ],
  [
    "Diario del servidor, solo lectura",
    "Diario del servidor, solo lectura",
  ],
  ["Conjuntos del servidor releídos", "Conjuntos del servidor releídos"],
  ["Consumibles permitidos releídos", "Consumibles permitidos releídos"],
  [
    "Hay que actualizar el cliente Demonis; no se ha cambiado el equipo",
    "Hay que actualizar el cliente Demonis; no se ha cambiado el equipo",
  ],
  ["Conjunto inexistente o ambiguo", "Conjunto inexistente o ambiguo"],
  ["Estado no disponible por ahora", "Estado no disponible por ahora"],
  // Textos que el servidor Kotlin ya manda en español (informe de T2, punto 1; en
  // `server/game/src/feature/heroes/*.kt` y `game/GameClient.kt`). Se corrigen y se muestran sin
  // la marca «(servidor)». El espacio antes de « ;» y « :» se normaliza antes de buscar.
  ["Personaje desconectado", "Personaje desconectado"],
  ["Personaje ocupado", "Personaje ocupado"],
  ["Personaje en combate", "Personaje en combate"],
  ["Plan inválido", "Plan no válido"],
  ["Demasiados planes pendientes", "Demasiados planes pendientes"],
  [
    "Plan autorizado durante 30 segundos",
    "Plan autorizado durante 30 segundos",
  ],
  [
    "Preferencia de seguimiento recibida",
    "Preferencia de seguimiento recibida",
  ],
  [
    "Autorización ausente, caducada o ya consumida",
    "Autorización ausente, caducada o ya usada",
  ],
  ["Maestro del plano", "Maestro del plan"],
  ["Ya en este grupo", "Ya está en este grupo"],
  [
    "Ya en otro grupo ; ninguna salida automática",
    "Ya está en otro grupo; no se le saca automáticamente",
  ],
  ["Grupo completo", "Grupo completo"],
  ["Grupo unido", "Se ha unido al grupo"],
  ["Mismo grupo requerido", "Tiene que estar en el mismo grupo"],
  [
    "Seguimiento del maestro requerido para el botín",
    "Para el botín tiene que seguir al maestro",
  ],
  ["Botín intercambiable hacia el maestro", "Botín al maestro"],
  ["Botín conservado por este personaje", "El personaje conserva su botín"],
  [
    "Antiguo seguimiento interrumpido para este personaje seleccionado",
    "Seguimiento anterior interrumpido",
  ],
  [
    "Mismo mapa requerido para el seguimiento",
    "Para seguir hay que estar en el mismo mapa",
  ],
  ["Seguimiento ya activo", "El seguimiento ya está activo"],
  [
    "Este personaje ya dirige seguidores ; ningún cambio implícito",
    "Este personaje ya dirige seguidores; no se cambia nada",
  ],
  [
    "Secuencia caducada ; ninguna repetición",
    "Secuencia caducada; no se repite",
  ],
  [
    "Recibo incompatible o acción aún en curso ; ninguna repetición",
    "Recibo incompatible o acción en curso; no se repite",
  ],
  ["Acción o parámetros no autorizados", "Acción o parámetros no permitidos"],
  [
    "Resultado no confirmado ; verificar el estado del personaje antes de cualquier nueva acción",
    "Resultado sin confirmar; revisa el personaje antes de repetir",
  ],
  [
    "Respuesta no disponible ; no repetir automáticamente",
    "Respuesta no disponible; no se repite",
  ],
  ["Autorización ausente", "Falta la autorización"],
  ["Diario caducado", "Diario caducado"],
  ["Página ausente", "Página inexistente"],
  [
    "Conjunto modificado desde el resumen",
    "El conjunto cambió desde el resumen",
  ],
  [
    "Definición nativa del conjunto inválida",
    "Definición del conjunto no válida en el servidor",
  ],
  [
    "Objeto del conjunto ausente del saco ; ningún equipo modificado",
    "Falta un objeto del conjunto en la mochila; no se ha cambiado el equipo",
  ],
  [
    "Mismo objeto referenciado varias veces ; ningún equipo modificado",
    "El mismo objeto aparece varias veces; no se ha cambiado el equipo",
  ],
  [
    "Objeto incompatible con la ubicación registrada ; ningún equipo modificado",
    "Objeto incompatible con su casilla; no se ha cambiado el equipo",
  ],
  ["Equipo prohibido en el Gladiatrool", "Equipo prohibido en el Gladiatrool"],
  [
    "Imposible modificar tu equipo en el Gladiatrool",
    "No se puede cambiar el equipo en el Gladiatrool",
  ],
  [
    "Equipo verificado ubicación por ubicación",
    "Equipo verificado casilla por casilla",
  ],
  [
    "Aplicación parcial : objetos o condiciones incompatibles ; ver los emplazamientos",
    "Aplicación parcial: objetos o condiciones incompatibles; mira las casillas",
  ],
  ["Cantidad insuficiente", "Cantidad insuficiente"],
  [
    "Medidor ya lleno ; ningún objeto consumido",
    "El indicador ya está lleno; no se ha consumido nada",
  ],
  [
    "Débito y valores incoherentes ; verificar antes de cualquier nuevo uso",
    "Gasto y valores incoherentes; revisa antes de volver a usar",
  ],
  // YHQ en español (HeroQuestSync.kt:86-94)
  [
    "Misión Héroe sincronizada con tus propios prerrequisitos y recompensas.",
    "Misión sincronizada con tus propios requisitos y recompensas",
  ],
];

/** «Maître : x» y «Maître: x» valen igual: el servidor deja un espacio antes de « ;» y « :». */
function normalize(text: string): string {
  return text
    .replace(/<[^>]*>/g, "")
    .replace(/\s+([;:])/g, "$1")
    .trim();
}

const EXACT: ReadonlyMap<string, string> = new Map(
  EXACT_ENTRIES.map(([key, value]) => [normalize(key), value]),
);

/** Prefijo francés, su traducción y si se conserva el resto del texto (el nombre del maestro). */
const PREFIXES: ReadonlyArray<readonly [string, string, boolean]> = [
  [
    "Suivi et entrée en combat activés vers ",
    "Seguimiento y entrada en combate activados hacia ",
    true,
  ],
  [
    "Seguimiento y entrada en combate activados hacia ",
    "Seguimiento y entrada en combate activados hacia ",
    true,
  ],
  // YHQ (HeroQuestSync.java:78-86): los cuatro `cs`
  [
    "Quête Héros synchronisée",
    "Misión sincronizada con sus propios requisitos y recompensas",
    false,
  ],
  ["Quête Héros inchangée", "Misión sin cambios", false],
  // YHQ en español: se conserva el motivo (`: misión ya tomada...`)
  ["Misión Héroe sin cambios", "Misión sin cambios", true],
  ["Misión Héroe no sincronizada", "Misión no sincronizada", true],
  [
    "Quête Héros non synchronisée",
    "Misión no sincronizada: personaje ocupado o lejos del PNJ",
    false,
  ],
];

const CONSUMED_RE = /^(\d+) objet\(s\) consommé\(s\), valeurs relues$/;
const MASTER_PREFIXES = ["Maître: ", "Maestro: "] as const;

/**
 * Pura. Para `Maître : <x>` traduce `<x>` con la misma tabla. Sin traducción conocida devuelve
 * `fr + SERVER_MESSAGE_SUFFIX`.
 */
export function translateServerMessage(fr: string): string {
  const text = normalize(fr);
  const exact = EXACT.get(text);
  if (exact !== undefined) return exact;
  for (const prefix of MASTER_PREFIXES) {
    if (text.startsWith(prefix)) {
      return `Maestro: ${translateServerMessage(text.slice(prefix.length))}`;
    }
  }
  const consumed = CONSUMED_RE.exec(text);
  if (consumed !== null) {
    return `${consumed[1]} objeto(s) consumido(s), valores releídos`;
  }
  for (const [french, spanish, keepTail] of PREFIXES) {
    if (text.startsWith(french)) {
      return keepTail ? spanish + text.slice(french.length) : spanish;
    }
  }
  return `${fr}${SERVER_MESSAGE_SUFFIX}`;
}
