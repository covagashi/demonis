/*
Version: 1.5.1
Script/File: settings.ts
Description: Expose l'ensemble des propriétés réellement présentes dans les configurations Login et Game, y compris les fonctionnalités Demonis 1.5.0 avec validation, sauvegarde, protection des secrets et documentation du pity Smart Loot (port de api-settings.php).
*/

import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { config, type Component } from '../config.ts';
import {
  fail,
  getField,
  InvalidArgument,
  postField,
  requireCsrf,
  requirePost,
  sendJson,
  toInt,
  validateInt,
  wrap,
} from '../http.ts';
import { timestampCompact } from '../ports.ts';
import { RuntimeError } from '../properties.ts';

const router = Router();

interface ParsedRow {
  key: string;
  value: string;
  lineNumber: number;
  description: string;
}

interface Metadata {
  category?: string;
  label?: string;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  featured?: boolean;
  featureOrigin?: string;
  description?: string;
}

interface Setting {
  component: Component;
  category: string;
  key: string;
  label: string;
  value: string;
  hasValue: boolean;
  secret: boolean;
  type: string;
  choices: string[];
  description: string;
  descriptionSource: string;
  restart: Component;
  lineNumber: number;
  min: number | null;
  max: number | null;
  step: number | null;
  suffix: string;
  featured: boolean;
  featureOrigin: string;
}

function parseFile(filePath: string): ParsedRow[] {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    throw new RuntimeError('Fichier de configuration absent : ' + filePath);
  }

  let raw: string;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch {
    throw new RuntimeError('Impossible de lire le fichier de configuration : ' + filePath);
  }
  // file(FILE_IGNORE_NEW_LINES) : pas d'élément vide final après le dernier saut de ligne.
  const lines = raw.split(/\r\n|\n|\r/);
  if (lines.length > 0 && lines[lines.length - 1] === '' && /[\r\n]$/.test(raw)) lines.pop();

  const result: ParsedRow[] = [];
  let comments: string[] = [];
  lines.forEach((line, index) => {
    const comment = /^\s*[#!;]\s?(.*)$/u.exec(line);
    if (comment) {
      const text = comment[1]!.trim();
      if (text !== '') comments.push(text);
      return;
    }

    if (line.trim() === '') {
      comments = [];
      return;
    }

    const matches = /^(\s*)([^=:#\s][^=:#]*?)(\s*[=:]\s*)(.*)$/u.exec(line);
    if (!matches) {
      comments = [];
      return;
    }

    result.push({
      key: matches[2]!.trim(),
      value: matches[4]!,
      lineNumber: index + 1,
      description: comments.slice(-3).join(' ').trim(),
    });
    comments = [];
  });

  return result;
}

function isSecret(key: string): boolean {
  return /(^|[._-])(pass(word)?|secret|token|api[._-]?key|private[._-]?key)([._-]|$)/i.test(key);
}

// Table de métadonnées (copie fidèle de settings_metadata). En PHP, les clés dupliquées
// 'gameplay.combat.turnSeconds' et 'gameplay.player.fullHealAfterPvm' gardent la DERNIÈRE
// définition (section « Fonctionnalites Demonis 1.5.0 ») : seule celle-ci est reproduite ici.
const METADATA: Record<string, Metadata> = {
  // Progression et metiers deja pris en charge nativement par Demonis.
  'rate.xp': {
    category: 'Progression',
    label: 'XP combat',
    min: 0,
    max: 100,
    step: 1,
    suffix: 'x',
    featured: true,
    description: "Multiplicateur d'experience gagnee en combat. 1 conserve le taux normal.",
  },
  'rate.job': {
    category: 'Progression',
    label: 'XP metiers',
    min: 0,
    max: 100,
    step: 1,
    suffix: 'x',
    featured: true,
    description: "Multiplicateur d'experience gagnee par les metiers. 1 conserve le taux normal.",
  },
  'rate.farm': {
    category: 'Progression',
    label: 'Farm / recolte',
    min: 0,
    max: 100,
    step: 1,
    suffix: 'x',
    featured: true,
    description: 'Multiplicateur de farm/recolte expose par Demonis. 1 conserve le comportement normal.',
  },
  'rate.honor': {
    category: 'Progression',
    label: 'Honneur',
    min: 0,
    max: 100,
    step: 1,
    suffix: 'x',
    featured: true,
    description: "Multiplicateur de points d'honneur. 1 conserve le taux normal.",
  },
  'rate.kamas': {
    category: 'Progression',
    label: 'Kamas de combat',
    min: 0,
    max: 100,
    step: 1,
    suffix: 'x',
    featured: true,
    description: 'Multiplicateur de kamas gagnes. 1 conserve le taux normal.',
  },
  'rate.fm': {
    category: 'Metiers & Forgemagie',
    label: 'Forgemagie',
    min: 0,
    max: 100,
    step: 1,
    suffix: 'x',
    featured: true,
    description: 'Multiplicateur de forgemagie expose par Demonis. 1 conserve le reglage normal.',
  },
  'rate.percent-exo': {
    category: 'Metiers & Forgemagie',
    label: 'Reussite exotiques',
    min: 0,
    max: 100,
    step: 0.05,
    suffix: 'x',
    featured: true,
    description: 'Multiplicateur applique au pourcentage de reussite des forgemagies exotiques.',
  },

  // Personnage et confort deja presents dans config.properties.
  'options.start.message': {
    category: 'Personnage & confort',
    label: 'Message de connexion',
    featured: true,
    description: 'Message envoye au personnage lors de son arrivee en jeu.',
  },
  'options.start.level': {
    category: 'Personnage & confort',
    label: 'Niveau de depart',
    min: 1,
    max: 200,
    step: 1,
    featured: true,
    description: 'Niveau attribue a un nouveau personnage.',
  },
  'options.start.kamas': {
    category: 'Personnage & confort',
    label: 'Kamas de depart',
    min: 0,
    max: 2000000000,
    step: 1,
    featured: true,
    description: 'Nombre de kamas attribues a un nouveau personnage.',
  },
  'options.start.map': {
    category: 'Personnage & confort',
    label: 'Map de depart',
    featured: true,
    description: "Identifiant de la map d'arrivee d'un nouveau personnage.",
  },
  'options.start.cell': {
    category: 'Personnage & confort',
    label: 'Cellule de depart',
    featured: true,
    description: "Cellule d'arrivee d'un nouveau personnage.",
  },
  'options.allZaap': {
    category: 'Personnage & confort',
    label: 'Tous les Zaaps connus',
    featured: true,
    description: 'Donne acces a tous les Zaaps selon le comportement natif Demonis.',
  },
  'options.allEmote': {
    category: 'Personnage & confort',
    label: 'Toutes les emotes connues',
    featured: true,
    description: 'Donne acces a toutes les emotes selon le comportement natif Demonis.',
  },
  'options.subscription': {
    category: 'Personnage & confort',
    label: 'Mode abonnement',
    featured: true,
    description: "Active ou desactive les regles liees a l'abonnement exposees par Demonis.",
  },

  // Modes et evenements deja exposes par la configuration Demonis.
  'options.event.active': {
    category: 'Modes & evenements',
    label: 'Evenements automatiques',
    featured: true,
    description: "Active ou desactive le systeme d'evenements automatiques.",
  },
  'options.event.timePerEvent': {
    category: 'Modes & evenements',
    label: 'Delai entre evenements',
    min: 1,
    max: 10080,
    step: 1,
    suffix: 'min',
    featured: true,
    description: 'Delai prevu entre deux evenements automatiques.',
  },
  'mode.halloween': {
    category: 'Modes & evenements',
    label: 'Mode Halloween',
    featured: true,
    description: 'Active ou desactive le mode evenementiel Halloween.',
  },
  'mode.christmas': {
    category: 'Modes & evenements',
    label: 'Mode Noel',
    featured: true,
    description: 'Active ou desactive le mode evenementiel Noel.',
  },
  'mode.heroic': {
    category: 'Modes & evenements',
    label: 'Mode heroique',
    featured: true,
    description: 'Active ou desactive les regles du mode heroique prevues par Demonis.',
  },
  'options.deathMatch': {
    category: 'Modes & evenements',
    label: 'Death Match',
    featured: true,
    description: 'Active ou desactive le mode Death Match expose par Demonis.',
  },
  'options.teamMatch': {
    category: 'Modes & evenements',
    label: 'Team Match',
    featured: true,
    description: 'Active ou desactive le mode Team Match expose par Demonis.',
  },
  'mode.hdvGlobal': {
    category: 'Modes & evenements',
    label: 'HDV global',
    featured: true,
    description: 'Active ou desactive le fonctionnement global des hotels de vente prevu par Demonis.',
  },
  'options.autoReboot': {
    category: 'Serveur & automatisation',
    label: 'Redemarrage automatique',
    featured: true,
    description: 'Active ou desactive le redemarrage automatique prevu par le serveur.',
  },
  'mode.autoClean': {
    category: 'Serveur & automatisation',
    label: 'Nettoyage automatique (désactivé)',
    featured: true,
    description:
      'La purge automatique des comptes et personnages inactifs est neutralisée par Demonis 1.5.1. Conserver false.',
  },
  'options.encryptPacket': {
    category: 'Serveur & automatisation',
    label: 'Chiffrement des paquets',
    featured: true,
    description:
      'Active ou desactive le chiffrement de paquets prevu par Demonis. Ne modifier que si le client est compatible.',
  },

  // Fonctionnalites Demonis 1.5.0 - descriptions fonctionnelles.
  'gameplay.combat.turnSeconds': {
    category: 'Combat',
    label: 'Durée d’un tour',
    min: 5,
    max: 300,
    step: 1,
    suffix: 's',
    featured: true,
    description:
      'Définit la durée maximale d’un tour de combat. La valeur est relue au début de chaque nouveau tour et s’applique donc dès le tour suivant.',
  },
  'gameplay.player.fullHealAfterPvm': {
    category: 'Combat',
    label: 'Soin complet après un combat PvM',
    featured: true,
    description:
      'Si activé, rend tous les points de vie au personnage après une victoire PvM. Si désactivé, les points de vie restants sont conservés normalement.',
  },
  'navigation.edge.enabled': {
    category: 'Navigation',
    label: 'Navigation par les bords',
    featured: true,
    description:
      'Active ou désactive le changement de map en cliquant directement sur les bords du battlefield et la commande de recette .edge.',
  },
  'autopilot.enabled': {
    category: 'Autopilot',
    label: 'Autopilot',
    featured: true,
    description:
      'Active ou désactive le déplacement automatique inter-map depuis la carte du monde, la minimap et les commandes serveur.',
  },
  'autopilot.maxMaps': {
    category: 'Autopilot',
    label: 'Maps maximales par trajet',
    min: 1,
    max: 2000,
    step: 1,
    featured: true,
    description:
      'Définit le nombre maximal de changements de map que le calculateur peut explorer pour trouver un trajet Autopilot.',
  },
  'bots.world.enabled': {
    category: 'Bots',
    label: 'Bots monde vivant',
    featured: true,
    description:
      'Active ou désactive les personnages bots visibles qui se déplacent automatiquement dans le monde.',
  },
  'bots.world.maxGlobal': {
    category: 'Bots',
    label: 'Nombre total de bots',
    min: 0,
    max: 500,
    step: 1,
    featured: true,
    description: 'Définit le nombre maximal de bots monde vivant présents simultanément sur le serveur.',
  },
  'bots.world.maxPerMap': {
    category: 'Bots',
    label: 'Bots maximum par map',
    min: 1,
    max: 20,
    step: 1,
    featured: true,
    description:
      'Définit le nombre maximal de bots monde vivant pouvant être présents simultanément sur une même map.',
  },
  'bots.world.minActionSeconds': {
    category: 'Bots',
    label: 'Délai minimal entre actions',
    min: 1,
    max: 3600,
    step: 1,
    suffix: 's',
    description: 'Définit le délai minimal, en secondes, avant qu’un bot effectue une nouvelle action.',
  },
  'bots.world.maxActionSeconds': {
    category: 'Bots',
    label: 'Délai maximal entre actions',
    min: 1,
    max: 3600,
    step: 1,
    suffix: 's',
    description: 'Définit le délai maximal, en secondes, avant qu’un bot effectue une nouvelle action.',
  },
  'bots.world.intermapPercent': {
    category: 'Bots',
    label: 'Chance de changer de map',
    min: 0,
    max: 100,
    step: 1,
    suffix: '%',
    description:
      'Définit la probabilité qu’un bot choisisse une sortie de map plutôt qu’un déplacement local.',
  },
  'bots.world.allowedMaps': {
    category: 'Bots',
    label: 'Maps autorisées aux bots',
    description:
      'Liste les ID de maps autorisées pour les bots, séparées par des virgules. Une valeur vide ou * laisse le gestionnaire choisir les maps éligibles.',
  },
  'hdv.auto.exoChancePercent': {
    category: 'HDV automatique',
    label: 'Chance de génération exotique',
    min: 0,
    max: 1,
    step: 0.01,
    suffix: '%',
    featured: true,
    description:
      'Probabilité par équipement éligible de recevoir un seul PA, PM ou PO absent de ses bonus natifs. 1 = 1 %. Le plafond de stock reste prioritaire ; aucun nombre exact n’est garanti. Pris en compte au redémarrage Game.',
  },
  'hdv.auto.exoStockPercent': {
    category: 'HDV automatique',
    label: 'Plafond du stock exotique',
    min: 0,
    max: 1,
    step: 0.01,
    suffix: '%',
    featured: true,
    description:
      'Plafond d’objets exotiques automatiques, calculé sur le nombre maximal d’offres et arrondi vers le bas. 1 % de 60 000 = 600 maximum, pas un objectif de remplissage. Pris en compte au redémarrage Game.',
  },
  'hdv.auto.petMinPercent': {
    category: 'HDV automatique',
    label: 'Bonus minimum des familiers',
    min: 1,
    max: 100,
    step: 1,
    suffix: '%',
    description:
      'Minimum du bonus généré pour les familiers à progression, selon leur budget et leurs plafonds natifs. Défaut : 50 %. Doit rester inférieur ou égal au maximum ; ne modifie pas les familiers déjà créés.',
  },
  'hdv.auto.petMaxPercent': {
    category: 'HDV automatique',
    label: 'Bonus maximum des familiers',
    min: 1,
    max: 100,
    step: 1,
    suffix: '%',
    description:
      'Maximum du bonus généré pour les familiers à progression, sans dépasser les plafonds natifs. Défaut : 100 %. Doit rester supérieur ou égal au minimum ; les familiers à bonus fixe conservent leurs règles.',
  },
  'hdv.auto.requireMarketHistory': {
    category: 'HDV automatique',
    label: 'Exiger une référence économique',
    description:
      'Conserve le filtre économique existant du générateur : seuls les objets disposant d’une référence de prix ou de ventes sont retenus. Ce réglage ne commande pas l’enregistrement des reçus ni les courbes du marché.',
  },
  'hdv.auto.enabled': {
    category: 'HDV automatique',
    label: 'Remplissage automatique des HDV',
    featured: true,
    description:
      'Active ou désactive l’ajout automatique d’offres système achetables dans les hôtels de vente.',
  },
  'hdv.auto.maxOffers': {
    category: 'HDV automatique',
    label: 'Nombre maximum d’offres automatiques',
    min: 0,
    max: 100000,
    step: 1,
    featured: true,
    description: "Configure le nombre maximum d'offres automatiques présentes simultanément dans les HDV.",
  },
  'hdv.auto.intervalSeconds': {
    category: 'HDV automatique',
    label: 'Intervalle entre générations',
    min: 10,
    max: 86400,
    step: 1,
    suffix: 's',
    description: 'Définit le nombre de secondes entre deux cycles de remplissage automatique des HDV.',
  },
  'hdv.auto.batchSize': {
    category: 'HDV automatique',
    label: 'Offres ajoutées par cycle',
    min: 1,
    max: 5000,
    step: 1,
    description: 'Définit le nombre maximal de nouvelles offres créées lors de chaque cycle de remplissage.',
  },
  'hdv.auto.priceMinCoefficient': {
    category: 'HDV automatique',
    label: 'Coefficient de prix minimum',
    min: 0.01,
    max: 100,
    step: 0.01,
    description: 'Définit le coefficient minimum appliqué au prix de référence d’un objet automatique.',
  },
  'hdv.auto.priceMaxCoefficient': {
    category: 'HDV automatique',
    label: 'Coefficient de prix maximum',
    min: 0.01,
    max: 100,
    step: 0.01,
    description: 'Définit le coefficient maximum appliqué au prix de référence d’un objet automatique.',
  },
  'hdv.auto.minLevel': {
    category: 'HDV automatique',
    label: 'Niveau minimum des objets',
    min: 0,
    max: 200,
    step: 1,
    description: 'Seuls les objets de ce niveau ou plus peuvent être ajoutés automatiquement aux HDV.',
  },
  'hdv.auto.maxLevel': {
    category: 'HDV automatique',
    label: 'Niveau maximum des objets',
    min: 0,
    max: 200,
    step: 1,
    description: 'Seuls les objets de ce niveau ou moins peuvent être ajoutés automatiquement aux HDV.',
  },
  'hdv.auto.ttlMinutes': {
    category: 'HDV automatique',
    label: 'Durée de vie d’une offre',
    min: 5,
    max: 525600,
    step: 1,
    suffix: 'min',
    description:
      'Définit combien de minutes une offre automatique non achetée reste en vente avant nettoyage.',
  },
  'hdv.auto.allowedCategories': {
    category: 'HDV automatique',
    label: 'Catégories d’objets autorisées',
    description:
      'Liste les types d’objets autorisés, séparés par des virgules. * autorise toutes les catégories compatibles avec les HDV.',
  },
  'hdv.auto.stackableTypes': {
    category: 'HDV automatique',
    label: 'Types vendables par lots',
    description:
      'Liste les types d’objets qui peuvent être proposés automatiquement en lots de 10 ou 100. Les autres restent en lot de 1.',
  },
  // DEMONIS_HDV_DESCRIPTIONS_116
  'hdv.auto.jetRandomWeight': {
    category: 'HDV automatique',
    label: 'Poids des jets aléatoires',
    min: 0,
    max: 100000,
    step: 1,
    description:
      'Poids relatif des offres générées avec un jet naturel aléatoire. Avec 70 / 25 / 5, ce profil représente environ 70 % des offres générées.',
  },
  'hdv.auto.jetPerfectWeight': {
    category: 'HDV automatique',
    label: 'Poids des jets parfaits',
    min: 0,
    max: 100000,
    step: 1,
    description:
      'Poids relatif des offres générées avec toutes les lignes naturelles à leur jet parfait. Avec 70 / 25 / 5, ce profil représente environ 25 % des offres générées.',
  },
  'hdv.auto.jetOverWeight': {
    category: 'HDV automatique',
    label: 'Poids des over-FM',
    min: 0,
    max: 100000,
    step: 1,
    description:
      'Poids relatif des offres over-FM. Une seule ligne naturelle éligible est dépassée ; les autres lignes conservent leur jet normal. Avec 70 / 25 / 5, ce profil représente environ 5 % des offres générées.',
  },
  'hdv.auto.overMinPercent': {
    category: 'HDV automatique',
    label: 'Over-FM minimum',
    min: 0,
    max: 100,
    step: 0.1,
    suffix: '%',
    description:
      'Définit le dépassement minimal appliqué au maximum naturel de la ligne unique choisie pour un over-FM. 5 correspond à +5 %.',
  },
  'hdv.auto.overMaxPercent': {
    category: 'HDV automatique',
    label: 'Over-FM maximum',
    min: 0,
    max: 100,
    step: 0.1,
    suffix: '%',
    description:
      'Définit le dépassement maximal appliqué au maximum naturel de la ligne unique choisie pour un over-FM. 15 correspond à +15 %.',
  },
  'hdv.auto.dofusChancePercent': {
    category: 'HDV automatique',
    label: 'Chance de générer un Dofus',
    min: 0,
    max: 100,
    step: 0.01,
    suffix: '%',
    description:
      'Probabilité pour une nouvelle offre système de tenter de générer un Dofus parmi les templates explicitement autorisés. 0,10 correspond à 0,10 %.',
  },
  'dualclass.enabled': {
    category: 'Double classe',
    label: 'Double classe',
    featured: true,
    description:
      'Active le système de seconde classe permettant à un personnage d’apprendre les sorts d’une autre classe autorisée.',
  },
  'dualclass.forbiddenPairs': {
    category: 'Double classe',
    label: 'Combinaisons interdites',
    description:
      'Liste les couples de classes interdits au format 1-2,3-4. L’interdiction est appliquée dans les deux sens.',
  },
  'stars.persistence.enabled': {
    category: 'Étoiles',
    label: 'Conserver les étoiles après redémarrage',
    featured: true,
    description:
      'Active la sauvegarde et la restauration de l’ancienneté des groupes de monstres afin de conserver leurs étoiles après un restart.',
  },
  'stars.persistence.saveMinutes': {
    category: 'Étoiles',
    label: 'Intervalle de sauvegarde des étoiles',
    min: 1,
    max: 1440,
    step: 1,
    suffix: 'min',
    description:
      'Définit le nombre de minutes entre deux sauvegardes de l’ancienneté des groupes de monstres.',
  },
  // Services exposes par les proprietes prix.* actuelles.
  'prix.prix-changement-classe': {
    category: 'Economie & services',
    label: 'Prix changement de classe',
    min: 0,
    max: 2000000000,
    step: 1,
    featured: true,
    description: 'Prix du service de changement de classe.',
  },
  'prix.prix-changement-couleur': {
    category: 'Economie & services',
    label: 'Prix changement de couleurs',
    min: 0,
    max: 2000000000,
    step: 1,
    featured: true,
    description: 'Prix du service de changement de couleurs.',
  },
  'prix.prix-changement-pseudo': {
    category: 'Economie & services',
    label: 'Prix changement de pseudo',
    min: 0,
    max: 2000000000,
    step: 1,
    featured: true,
    description: 'Prix du service de changement de pseudo.',
  },
  'prix.prix-mimibiote': {
    category: 'Economie & services',
    label: 'Prix Mimibiote',
    min: 0,
    max: 2000000000,
    step: 1,
    featured: true,
    description: 'Prix du service lie au Mimibiote.',
  },
};

function metadata(key: string): Metadata {
  return METADATA[key] ?? {};
}

function category(key: string): string {
  const meta = metadata(key);
  if (meta.category !== undefined) return meta.category;

  const lower = key.toLowerCase();
  if (lower.startsWith('loot.')) return 'Loot global / Smart Loot';
  if (lower.includes('database')) return 'Base de données';
  if (lower.includes('exchange')) return 'Exchange';
  if (/(^|\.)(server|host|port|ip|address)(\.|$)/.test(lower)) return 'Réseau / serveurs';
  if (/(^|\.)(rate|rates|xp|drop|kamas|honor|metier|job)(\.|$)/.test(lower)) return 'Rates / économie';
  if (/(^|\.)(save|backup|autosave)(\.|$)/.test(lower)) return 'Sauvegarde';
  if (/(^|\.)(log|debug|trace)(\.|$)/.test(lower)) return 'Logs / diagnostic';
  if (/(^|\.)(mode|option|options|gameplay|fight|combat|monster|mob|pvp|pvm)(\.|$)/.test(lower))
    return 'Gameplay / options';
  if (/(^|\.)(thread|pool|timeout|cache|memory)(\.|$)/.test(lower)) return 'Performance / technique';
  return 'Avancé / autres';
}

function ucfirst(value: string): string {
  return value.length === 0 ? value : value[0]!.toUpperCase() + value.slice(1);
}

function label(key: string): string {
  const meta = metadata(key);
  if (meta.label !== undefined) return meta.label;
  return ucfirst(key.replace(/[._-]+/g, ' '));
}

const KNOWN: Record<string, string> = {
  'server.id':
    'Identifiant du serveur Game utilisé par Demonis pour distinguer ce serveur des autres serveurs déclarés.',
  'server.key': 'Clé interne utilisée pour identifier le serveur Game lors des échanges avec le Login.',
  'server.host':
    'Adresse du serveur Game transmise aux clients après la sélection du serveur. Elle doit être joignable par les joueurs.',
  'server.name': 'Nom du serveur Game utilisé par Demonis.',
  'server.version': 'Version du client DOFUS attendue par le serveur Game.',
  'server.port': 'Port TCP sur lequel le serveur Game écoute les connexions des clients.',
  'exchange.host':
    'Adresse du canal interne Login ↔ Game. En installation locale, 127.0.0.1 évite de publier cet échange.',
  'exchange.port': 'Port TCP du canal interne Login ↔ Game. Il ne doit pas être exposé sur Internet.',
  'system.server.login.ip': 'Adresse sur laquelle le serveur Login écoute les connexions clientes.',
  'system.server.login.port': 'Port TCP utilisé par le client pour se connecter au serveur Login.',
  'rate.fm': 'Modifie le multiplicateur de forgemagie utilisé par Demonis. 1 conserve le réglage normal.',
  'rate.percent-exo':
    'Modifie le multiplicateur appliqué au pourcentage de réussite des forgemagies exotiques. 1 conserve le réglage normal.',
  'rate.xp': "Modifie le ratio d'expérience gagné. 1 = normal, 2 = expérience x2.",
  'rate.job': "Modifie le ratio d'expérience gagné par les métiers. 1 = normal, 2 = expérience métier x2.",
  'rate.farm': 'Modifie le multiplicateur de farm/récolte utilisé par Demonis. 1 conserve le réglage normal.',
  'rate.honor': "Modifie le ratio de points d'honneur gagnés. 1 = normal, 2 = gain x2.",
  'rate.kamas': 'Modifie le ratio de kamas gagnés. 1 = normal, 2 = kamas x2.',
  'prix.prix-changement-classe': 'Définit le prix du service de changement de classe.',
  'prix.prix-changement-couleur': 'Définit le prix du service de changement de couleurs.',
  'prix.prix-changement-pseudo': 'Définit le prix du service de changement de pseudo.',
  'prix.prix-mimibiote': 'Définit le prix du service lié au Mimibiote.',
  'mode.log': 'Active ou désactive la journalisation prévue par le serveur.',
  'mode.autoClean': 'Active ou désactive le nettoyage automatique prévu par Demonis.',
  'mode.linux': 'Indique au serveur s’il fonctionne dans un environnement Linux.',
  'mode.azuriom':
    'Active ou désactive les intégrations serveur liées à Azuriom. Laisser désactivé si Azuriom n’est pas utilisé.',
  'mode.halloween': 'Active ou désactive le mode événementiel Halloween.',
  'mode.christmas': 'Active ou désactive le mode événementiel Noël.',
  'mode.heroic': 'Active ou désactive les règles du mode héroïque prévues par Demonis.',
  'mode.discordBot': 'Active ou désactive le bot Discord intégré au serveur.',
  'mode.discordWebhooks': 'Active ou désactive l’envoi de notifications par Webhooks Discord.',
  'mode.hdvGlobal': 'Active ou désactive le fonctionnement global des hôtels de vente prévu par Demonis.',
  'discord.key': 'Jeton utilisé par le bot Discord. Cette valeur est un secret.',
  'discord.channelId.log': 'Identifiant du salon Discord qui reçoit les journaux.',
  'discord.channelId.command': 'Identifiant du salon Discord utilisé pour les commandes.',
  'discord.channelId.faille': 'Identifiant du salon Discord utilisé pour les signalements de failles.',
  'discord.channelId.event': 'Identifiant du salon Discord utilisé pour les événements.',
  'discord.channelId.info': 'Identifiant du salon Discord utilisé pour les informations.',
  'options.start.message': 'Message envoyé au personnage lors de son arrivée en jeu.',
  'options.start.map': 'Identifiant de la map d’arrivée d’un nouveau personnage.',
  'options.start.cell': 'Cellule d’arrivée d’un nouveau personnage sur la map de départ.',
  'options.start.kamas': 'Nombre de kamas attribués à un nouveau personnage.',
  'options.start.level': 'Niveau attribué à un nouveau personnage.',
  'options.event.active': 'Active ou désactive le système d’événements automatiques.',
  'options.event.timePerEvent': 'Définit le délai prévu entre deux événements automatiques.',
  'options.autoReboot': 'Active ou désactive le redémarrage automatique du serveur.',
  'options.encryptPacket': 'Active ou désactive le chiffrement de paquets prévu par Demonis.',
  'options.deathMatch': 'Active ou désactive le mode Death Match.',
  'options.teamMatch': 'Active ou désactive le mode Team Match.',
  'options.allZaap': 'Donne accès à tous les Zaaps selon le comportement prévu par le serveur.',
  'options.allEmote': 'Donne accès à toutes les émotes selon le comportement prévu par le serveur.',
  'options.subscription':
    'Active ou désactive les restrictions ou avantages liés à l’abonnement prévus par le serveur.',
  'loot.global.enabled':
    'Active le Smart Loot additif. Les drops natifs restent conservés et les règles actives peuvent ajouter des objets supplémentaires.',
  'loot.global.mode':
    'Définit le mode du Smart Loot. Le mode provenance associe un objet à des monstres cohérents avec les ressources de sa recette.',
  'loot.global.rate': 'Multiplie tous les taux du Smart Loot. 1 = taux configurés, 2 = taux Smart Loot x2.',
  'loot.global.minRate': 'Définit le taux minimal du Smart Loot après application du multiplicateur global.',
  'loot.global.respectProspecting':
    'Si activé, le Smart Loot tient compte de la prospection lors du calcul du drop.',
  'loot.global.respectNativeDrops':
    'Conserve les drops natifs Demonis et ajoute le Smart Loot par-dessus. Cette option doit rester activée.',
  'loot.global.maxQuantity':
    'Limite la quantité maximale qu’une règle Smart Loot peut attribuer en une fois.',
  'loot.global.pity.threshold':
    'Nombre de combats éligibles sans Smart Loot avant de garantir un drop Smart Loot au combat suivant. 0 désactive le pity. 10 garantit au plus tard un Smart Loot au 10e combat éligible sans succès.',
};

function description(key: string, comment: string, value: string): { text: string; source: string } {
  const meta = metadata(key);
  if (meta.description !== undefined) return { text: meta.description, source: 'metadata' };

  const known = KNOWN[key];
  if (known !== undefined) return { text: known, source: 'known' };

  if (comment !== '') return { text: comment, source: 'comment' };

  const lower = key.toLowerCase();
  const lbl = label(key);

  const dbMatch = /^database\.([^.]+)\.(host|port|name|user|pass|password)$/i.exec(key);
  if (dbMatch) {
    const databaseRole = ucfirst(dbMatch[1]!);
    const part = dbMatch[2]!.toLowerCase();
    const parts: Record<string, string> = {
      host: `Adresse du serveur MariaDB utilisé pour la base ${databaseRole}.`,
      port: `Port TCP MariaDB utilisé pour la base ${databaseRole}.`,
      name: `Nom de la base MariaDB ${databaseRole}.`,
      user: `Compte MariaDB utilisé pour accéder à la base ${databaseRole}.`,
      pass: `Mot de passe MariaDB utilisé pour la base ${databaseRole}. Le secret reste masqué dans l'interface.`,
      password: `Mot de passe MariaDB utilisé pour la base ${databaseRole}. Le secret reste masqué dans l'interface.`,
    };
    return { text: parts[part]!, source: 'known' };
  }

  if (/(^|\.)(host|ip|address)$/i.test(key)) {
    return { text: `Définit l'adresse réseau utilisée par « ${lbl} ».`, source: 'pattern' };
  }
  if (/(^|\.)port$/i.test(key)) {
    return { text: `Définit le port TCP utilisé par « ${lbl} ».`, source: 'pattern' };
  }
  if (/(^|\.)(enabled|enable|active|activated)$/i.test(key) || /^(true|false)$/i.test(value.trim())) {
    return { text: `Active ou désactive « ${lbl} ».`, source: 'pattern' };
  }
  if (/(^|\.)(rate|rates|ratio|multiplier|coef|coefficient)(\.|$)/i.test(key)) {
    return {
      text: `Modifie le multiplicateur utilisé par « ${lbl} ». 1 conserve la valeur normale.`,
      source: 'pattern',
    };
  }
  if (lower.startsWith('mode.')) {
    return { text: `Active ou désactive le mode « ${lbl} ».`, source: 'pattern' };
  }
  if (lower.startsWith('options.') || lower.startsWith('option.')) {
    return { text: `Configure l'option « ${lbl} » utilisée par le serveur.`, source: 'pattern' };
  }

  if (isSecret(key)) {
    return {
      text: `Valeur sensible utilisée par « ${lbl} ». Le secret reste masqué dans cette interface et sera modifié uniquement si une nouvelle valeur est saisie.`,
      source: 'fallback-friendly-115',
    };
  }

  if (/^-?\d+(?:[.,]\d+)?$/.test(value.trim())) {
    return {
      text: `Définit la valeur de « ${lbl} » utilisée par le serveur. Ajustez-la en respectant les contraintes affichées dans cette interface.`,
      source: 'fallback-friendly-115',
    };
  }

  return {
    text: `Configure « ${lbl} » pour le fonctionnement du serveur. Conservez la valeur actuelle si vous ne souhaitez pas modifier ce comportement.`,
    source: 'fallback-friendly-115',
  };
}

function settingType(key: string, value: string): string {
  // Keep decimal rates editable even when the saved value is the integer 1.
  if (key === 'hdv.auto.exoChancePercent' || key === 'hdv.auto.exoStockPercent') return 'number';
  if (key === 'loot.global.mode') return 'list';
  const trimmed = value.trim();
  if (/^(true|false)$/i.test(trimmed)) return 'boolean';
  if (/^-?\d+$/.test(trimmed)) return 'integer';
  if (/^-?\d+(?:[.,]\d+)?$/.test(trimmed)) return 'number';
  return 'text';
}

function collect(): Setting[] {
  const result: Setting[] = [];
  const sources: [Component, string][] = [
    ['Login', config.loginConfig],
    ['Game', config.gameConfig],
  ];
  for (const [component, filePath] of sources) {
    for (const row of parseFile(filePath)) {
      const secret = isSecret(row.key);
      const desc = description(row.key, row.description, row.value);
      const meta = metadata(row.key);
      result.push({
        component,
        category: category(row.key),
        key: row.key,
        label: label(row.key),
        value: secret ? '' : row.value,
        hasValue: row.value !== '',
        secret,
        type: settingType(row.key, row.value),
        choices: row.key === 'loot.global.mode' ? ['provenance'] : [],
        description: desc.text,
        descriptionSource: desc.source,
        restart: component,
        lineNumber: row.lineNumber,
        min: meta.min ?? null,
        max: meta.max ?? null,
        step: meta.step ?? null,
        suffix: meta.suffix ?? '',
        featured: Boolean(meta.featured),
        featureOrigin: meta.featureOrigin ?? '',
      });
    }
  }
  return result;
}

function find(component: string, key: string): Setting | null {
  for (const setting of collect()) {
    if (setting.component === component && setting.key === key) return setting;
  }
  return null;
}

function validate(definition: Setting, value: string): void {
  if (/[\r\n]/.test(value)) {
    throw new InvalidArgument('Les retours à la ligne sont interdits dans une valeur de configuration.');
  }

  if (definition.type === 'boolean' && !/^(true|false)$/i.test(value)) {
    throw new InvalidArgument('Valeur booléenne attendue : true ou false.');
  }
  if (definition.type === 'integer' && !/^-?\d+$/.test(value)) {
    throw new InvalidArgument('Valeur entière attendue.');
  }
  if (definition.type === 'number' && !/^-?\d+(?:[.,]\d+)?$/.test(value)) {
    throw new InvalidArgument('Valeur numérique attendue.');
  }
  if (definition.type === 'integer' || definition.type === 'number') {
    const numeric = Number.parseFloat(value.replace(/,/g, '.'));
    if (definition.min !== null && numeric < definition.min) {
      throw new InvalidArgument('Valeur inférieure au minimum autorisé : ' + definition.min + '.');
    }
    if (definition.max !== null && numeric > definition.max) {
      throw new InvalidArgument('Valeur supérieure au maximum autorisé : ' + definition.max + '.');
    }
  }
  if (/\.port$/i.test(definition.key)) {
    const port = validateInt(value);
    if (port === null || port < 1 || port > 65535) {
      throw new InvalidArgument('Port TCP invalide.');
    }
  }
  if (definition.key === 'hdv.auto.petMinPercent' || definition.key === 'hdv.auto.petMaxPercent') {
    const otherKey =
      definition.key === 'hdv.auto.petMinPercent' ? 'hdv.auto.petMaxPercent' : 'hdv.auto.petMinPercent';
    const other = find('Game', otherKey);
    if (
      other !== null &&
      ((definition.key === 'hdv.auto.petMinPercent' && toInt(value) > toInt(other.value)) ||
        (definition.key === 'hdv.auto.petMaxPercent' && toInt(value) < toInt(other.value)))
    ) {
      throw new InvalidArgument('Le minimum des bonus familiers ne peut pas dépasser le maximum.');
    }
  }
  if (definition.type === 'list' && !definition.choices.includes(value)) {
    throw new InvalidArgument('Valeur non autorisée pour cette liste.');
  }
  if (
    definition.key === 'loot.global.enabled' &&
    value.toLowerCase() === 'true' &&
    !fs.existsSync(config.smartLootMarker)
  ) {
    throw new RuntimeError("Activation refusée : le moteur Smart Loot compilé n'est pas disponible.");
  }
  if (definition.key === 'loot.global.respectNativeDrops' && value.toLowerCase() === 'false') {
    throw new InvalidArgument('Demonis conserve toujours les drops natifs. Cette valeur doit rester à true.');
  }
  if (definition.key === 'loot.global.pity.threshold') {
    const threshold = validateInt(value);
    if (threshold === null || threshold < 0 || threshold > 100000) {
      throw new InvalidArgument('Le seuil de pity doit être un entier supérieur ou égal à 0.');
    }
  }
}

function backup(filePath: string): string {
  const directory = path.join(config.configBackupsDir, timestampCompact());
  try {
    fs.mkdirSync(directory, { recursive: true });
  } catch {
    throw new RuntimeError('Impossible de créer le dossier de sauvegarde : ' + directory);
  }
  if (!fs.existsSync(directory)) {
    throw new RuntimeError('Impossible de créer le dossier de sauvegarde : ' + directory);
  }
  const name = filePath === config.loginConfig ? 'Login-config.properties' : 'Game-config.properties';
  const target = path.join(directory, name);
  try {
    fs.copyFileSync(filePath, target);
  } catch {
    throw new RuntimeError('Impossible de sauvegarder la configuration avant écriture.');
  }
  return target;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

function write(filePath: string, key: string, value: string): string {
  if (key === 'hdv.auto.exoChancePercent' || key === 'hdv.auto.exoStockPercent') {
    value = value.replace(/,/g, '.');
  }
  let raw: string;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch {
    throw new RuntimeError('Impossible de lire la configuration.');
  }

  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const lines = raw.split(/\r\n|\n|\r/);

  const pattern = new RegExp('^(\\s*)' + escapeRegex(key) + '(\\s*[=:]\\s*).*$', 'u');
  let found = false;
  for (let index = 0; index < lines.length; index++) {
    const matches = pattern.exec(lines[index]!);
    if (matches) {
      lines[index] = matches[1]! + key + matches[2]! + value;
      found = true;
      break;
    }
  }
  if (!found) {
    throw new RuntimeError('La propriété n’existe plus dans le fichier cible : ' + key);
  }

  const backupPath = backup(filePath);
  const temp = `${filePath}.tmp-${process.pid}`;
  try {
    fs.writeFileSync(temp, lines.join(eol));
  } catch {
    throw new RuntimeError('Impossible d’écrire le fichier temporaire de configuration.');
  }
  try {
    fs.copyFileSync(temp, filePath);
  } catch {
    fs.rmSync(temp, { force: true });
    throw new RuntimeError('Impossible de remplacer le fichier de configuration.');
  }
  fs.rmSync(temp, { force: true });
  return backupPath;
}

router.all(
  '/',
  wrap((req, res) => {
    const action = getField(req, 'action') ?? 'list';

    if (action === 'list') {
      const settings = collect();
      const loginCount = settings.filter((row) => row.component === 'Login').length;
      const gameCount = settings.length - loginCount;
      sendJson(res, {
        ok: true,
        settings,
        counts: { total: settings.length, Login: loginCount, Game: gameCount },
        engineReady: fs.existsSync(config.smartLootMarker),
      });
      return;
    }

    requirePost(req);
    requireCsrf(req);

    if (action !== 'set') {
      fail('Action inconnue.', 404);
    }

    const component = (postField(req, 'component') ?? '').trim();
    const key = (postField(req, 'key') ?? '').trim();
    const value = postField(req, 'value') ?? '';
    if ((component !== 'Login' && component !== 'Game') || key === '') {
      throw new InvalidArgument('Paramètre cible invalide.');
    }

    const definition = find(component, key);
    if (definition === null) {
      throw new InvalidArgument('La propriété demandée n’est pas présente dans la configuration réelle.');
    }
    if (definition.secret && value === '') {
      sendJson(res, { ok: true, message: 'Secret inchangé.', restart: null });
      return;
    }

    validate(definition, value);
    const filePath = component === 'Login' ? config.loginConfig : config.gameConfig;
    const backupPath = write(filePath, key, value);

    sendJson(res, {
      ok: true,
      message: 'Modification enregistrée.',
      restart: component,
      backup: backupPath,
    });
  }),
);

export default router;
