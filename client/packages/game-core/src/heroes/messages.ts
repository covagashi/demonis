/**
 * Traducción de los mensajes en francés de `YHT` y de los `cs` de `YHQ` (sprint 20, T3). Firma
 * congelada por T1 (`docs/heroes.md` §11). Coincidencia exacta o por prefijo; lo que no está en
 * la tabla vuelve tal cual con `SERVER_MESSAGE_SUFFIX`.
 *
 * Fuentes (en `Demonis/02-game/src/`): `feature/heroes/HeroTeamActions.java` (`unavailable`
 * `:29-35`, `travel` `:39-54`, `grant` `:84-90`, destinatarios `:92-133`),
 * `feature/heroes/HeroTeamProtocol.java:25-37`, `feature/heroes/HeroTeamJournal.java`,
 * `feature/heroes/HeroQuestSync.java:78-86` y, para `quickset` y `consume`,
 * `game/GameClient.java:1274-1345`.
 */

import { SERVER_MESSAGE_SUFFIX } from "./types";

const EXACT: ReadonlyMap<string, string> = new Map([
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
  // quickset (GameClient.java:1274-1312)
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
  // consume (GameClient.java:1314-1345)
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
]);

/** Prefijo francés, su traducción y si se conserva el resto del texto (el nombre del maestro). */
const PREFIXES: ReadonlyArray<readonly [string, string, boolean]> = [
  [
    "Suivi et entrée en combat activés vers ",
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
  [
    "Quête Héros non synchronisée",
    "Misión no sincronizada: personaje ocupado o lejos del PNJ",
    false,
  ],
];

const CONSUMED_RE = /^(\d+) objet\(s\) consommé\(s\), valeurs relues$/;
const MASTER_PREFIX = "Maître : ";

/**
 * Pura. Para `Maître : <x>` traduce `<x>` con la misma tabla. Sin traducción conocida devuelve
 * `fr + SERVER_MESSAGE_SUFFIX`.
 */
export function translateServerMessage(fr: string): string {
  const exact = EXACT.get(fr);
  if (exact !== undefined) return exact;
  if (fr.startsWith(MASTER_PREFIX)) {
    return `Maestro: ${translateServerMessage(fr.slice(MASTER_PREFIX.length))}`;
  }
  const consumed = CONSUMED_RE.exec(fr);
  if (consumed !== null) {
    return `${consumed[1]} objeto(s) consumido(s), valores releídos`;
  }
  for (const [french, spanish, keepTail] of PREFIXES) {
    if (fr.startsWith(french)) {
      return keepTail ? spanish + fr.slice(french.length) : spanish;
    }
  }
  return `${fr}${SERVER_MESSAGE_SUFFIX}`;
}
