package kernel
import area.map.GameCase
import area.map.GameMap
import client.Player
import client.other.Stats
import entity.monster.Monster
import entity.mount.Mount
import fight.spells.EffectConstant
import fight.spells.SpellGrade
import feature.modernclass.ModernSpellRegistry
import game.world.World
import `object`.ObjectTemplate
import org.apache.commons.lang3.ArrayUtils
import util.RandomStats
import java.util.*
import client.teleport
import client.learnSpell

object Constant {
    //DEBUG
    const val DEBUG_MAP_LIMIT: Int = 30000
    //DEBUG
    const val AUTO_CLEAN_MONTH: Int = 9
    //Pelea
    const val TIME_START_FIGHT: Int = 45000
    @JvmField val TIME_BY_TURN: Int = GameplayOptions.getTurnDurationMillis()
    //Phoenix
    const val ALL_PHOENIX: String = "-11;-54|2;-12|-41;-17|5;-9|25;-4|36;5|12;12|10;19|-10;13|-14;31|-43;0|-60;-3|-58;18|24;-43|27;-33"
    const val ETAT_DIFFICILE: Int = 101
    const val ETAT_TRESDIFFICILE: Int = 102
    const val ETAT_MONSTREUX: Int = 103
    const val ETAT_HOTOMANI: Int = 104
    const val SPELL_BOOSTBYDIFF: Int = 999
    const val MAX_SPAWN_IN_ARENA: Int = 3
    const val FIGHT_MAXIMAL_TURN: Int = 666
    const val FIGHT_MAXIMAL_TURN_DECO: Int = 20
    const val FIGHT_TYPE_CHALLENGE: Int = 0
    //Défies
    const val FIGHT_TYPE_AGRESSION: Int = 1
    //Aggros
    const val FIGHT_TYPE_CONQUETE: Int = 2
    //Conquete
    const val FIGHT_TYPE_DOPEUL: Int = 3
    //Dopeuls de templo
    const val FIGHT_TYPE_PVM: Int = 4
    //PvM
    const val FIGHT_TYPE_PVT: Int = 5
    const val FIGHT_TYPE_GLADIATROOL: Int = 8
    //Recaudador
    const val FIGHT_STATE_INIT: Int = 1
    const val FIGHT_STATE_PLACE: Int = 2
    const val FIGHT_STATE_ACTIVE: Int = 3
    const val FIGHT_STATE_FINISHED: Int = 4
    //Objetos
    //Posiciones
    const val ITEM_POS_NO_EQUIPED: Int = -1
    const val ITEM_POS_AMULETTE: Int = 0
    const val ITEM_POS_ARME: Int = 1
    const val ITEM_POS_ANNEAU1: Int = 2
    const val ITEM_POS_CEINTURE: Int = 3
    const val ITEM_POS_ANNEAU2: Int = 4
    const val ITEM_POS_BOTTES: Int = 5
    const val ITEM_POS_COIFFE: Int = 6
    const val ITEM_POS_CAPE: Int = 7
    const val ITEM_POS_FAMILIER: Int = 8
    const val ITEM_POS_DOFUS1: Int = 9
    const val ITEM_POS_DOFUS2: Int = 10
    const val ITEM_POS_DOFUS3: Int = 11
    const val ITEM_POS_DOFUS4: Int = 12
    const val ITEM_POS_DOFUS5: Int = 13
    const val ITEM_POS_DOFUS6: Int = 14
    const val ITEM_POS_BOUCLIER: Int = 15
    const val ITEM_POS_DRAGODINDE: Int = 16
    // Upstream 1.8.102 (Constant.java:73): casilla dedicada a la piedra de alma.
    const val ITEM_POS_PIERRE_AME: Int = 17
    //Objetos dons, mutations, maldición, ..
    const val ITEM_POS_MUTATION: Int = 20
    const val ITEM_POS_ROLEPLAY_BUFF: Int = 21
    const val ITEM_POS_PNJ_SUIVEUR: Int = 24
    const val ITEM_POS_BENEDICTION: Int = 23
    const val ITEM_POS_MALEDICTION: Int = 22
    const val ITEM_POS_BONBON: Int = 25
    // Tonique para gladiatrool
    const val ITEM_POS_TONIQUE_EQUILIBRAGE: Int = 65
    const val ITEM_POS_TONIQUE1: Int = 66
    const val ITEM_POS_TONIQUE2: Int = 67
    const val ITEM_POS_TONIQUE3: Int = 68
    const val ITEM_POS_TONIQUE4: Int = 69
    const val ITEM_POS_TONIQUE5: Int = 70
    const val ITEM_POS_TONIQUE6: Int = 71
    const val ITEM_POS_TONIQUE7: Int = 72
    const val ITEM_POS_TONIQUE8: Int = 73
    const val ITEM_POS_TONIQUE9: Int = 74
    // SE POSICIÓN LOS WEBHOOK URL !
    @JvmField var moderatorWebhook: String = "https://discord.com/api/webhooks/YOUR_WEBHOOK_ID/CHANGE_ME"
    //Tipos
    @JvmField val ITEM_TYPE_TO_SELL: MutableList<Int> = mutableListOf(1,9,12,14,26,43,44,45,66,70,71,86,18,72,77,90,97,113,116,63,64,69,33,42,84,93,112,114,38,95,96,98,108,10,11,13,25,73,75,76,5,6,7,8,19,20,21,22,39,40,50,51,88,87,34,52,60,41,49,62,15,35,36,46,47,48,53,54,55,56,57,58,59,65,68,103,105,106,107,109,110,111,78,2,3,4,16,17,81,83,85)
    @JvmField val ITEM_TYPE_OBJ_BLACK: IntArray = intArrayOf(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 16, 17, 19, 21, 22, 81)
    @JvmField val ITEM_TYPE_OBJ_BLACK2: Array<Int> = arrayOf(1,2,3,4,5,6,7,8,9,10,11,16,17,19,21,22,81)
    // 1,2,3,4,5,6,7,8,9,10,11,16,17,19,21,22,81
    @JvmField val ITEM_TYPE_WITH_RARITY: IntArray = intArrayOf(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 16, 17, 19, 21, 22, 23, 81)
    @JvmField val SUPERTYPE_NOT_EQUIPABLE: IntArray = intArrayOf(9, 14, 15, 16, 17, 18, 6, 19, 21, 20, 8, 22)
    @JvmField val ITEM_SUPERTYPE_AMU: IntArray = intArrayOf(1)
    @JvmField val ITEM_SUPERTYPE_ARME: IntArray = intArrayOf(2, 3, 4, 5, 6, 7, 8, 19, 20, 21, 22, 102, 114)
    @JvmField val ITEM_SUPERTYPE_ANNEAU: IntArray = intArrayOf(9)
    @JvmField val ITEM_SUPERTYPE_CEINTURE: IntArray = intArrayOf(10)
    @JvmField val ITEM_SUPERTYPE_BOTTE: IntArray = intArrayOf(11)
    @JvmField val ITEM_SUPERTYPE_LAUNCHABLE: IntArray = intArrayOf(12, 13, 14, 25, 33, 42, 43, 44, 45, 49, 69, 70, 72, 73, 74, 75, 76, 77, 79, 80, 85, 86, 87, 88, 89, 93, 94, 97, 100, 112, 115, 116)
    @JvmField val ITEM_SUPERTYPE_BOUCLIER: IntArray = intArrayOf(82)
    @JvmField val ITEM_SUPERTYPE_CAPTURE: IntArray = intArrayOf(83, 99)
    @JvmField val ITEM_SUPERTYPE_RESSOURCES: IntArray = intArrayOf(15, 26, 34, 35, 36, 37, 38, 39, 40, 41, 46, 47, 48, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 68, 71, 78, 84, 90, 95, 96, 98, 103, 104, 105, 106, 107, 108, 109, 110, 111)
    @JvmField val ITEM_SUPERTYPE_COIFFE: IntArray = intArrayOf(16)
    @JvmField val ITEM_SUPERTYPE_CAPE: IntArray = intArrayOf(17, 81)
    @JvmField val ITEM_SUPERTYPE_FAMI: IntArray = intArrayOf(18)
    @JvmField val ITEM_SUPERTYPE_DOFUS: IntArray = intArrayOf(23)
    @JvmField val ITEM_SUPERTYPE_QUEST: IntArray = intArrayOf(24)
    @JvmField val ITEM_SUPERTYPE_MUTATION: IntArray = intArrayOf(27)
    @JvmField val ITEM_SUPERTYPE_BOOSTFOOD: IntArray = intArrayOf(28)
    @JvmField val ITEM_SUPERTYPE_BENE: IntArray = intArrayOf(29)
    @JvmField val ITEM_SUPERTYPE_MALE: IntArray = intArrayOf(30)
    @JvmField val ITEM_SUPERTYPE_RPBUFF: IntArray = intArrayOf(31)
    @JvmField val ITEM_SUPERTYPE_SUIVEUR: IntArray = intArrayOf(32)
    @JvmField val ITEM_SUPERTYPE_MONTURE: IntArray = intArrayOf(91, 92)
    @JvmField val ITEM_SUPERTYPE_OBVJ: IntArray = intArrayOf(113)
    @JvmField val FILTER_EQUIPEMENT_1: IntArray = ITEM_SUPERTYPE_AMU + ITEM_SUPERTYPE_ARME
    @JvmField val FILTER_EQUIPEMENT_2: IntArray = ITEM_SUPERTYPE_ANNEAU + ITEM_SUPERTYPE_CEINTURE
    @JvmField val FILTER_EQUIPEMENT_3: IntArray = ITEM_SUPERTYPE_BOTTE + ITEM_SUPERTYPE_BOUCLIER
    @JvmField val FILTER_EQUIPEMENT_4: IntArray = ITEM_SUPERTYPE_CAPTURE + ITEM_SUPERTYPE_COIFFE
    //ArrayUtils.addAll(ITEM_SUPERTYPE_CAPTURE,ITEM_SUPERTYPE_COIFFE);
    @JvmField val FILTER_EQUIPEMENT_5: IntArray = ITEM_SUPERTYPE_CAPE + ITEM_SUPERTYPE_FAMI
    @JvmField val FILTER_EQUIPEMENT_6: IntArray = ITEM_SUPERTYPE_AMU + ITEM_SUPERTYPE_ARME
    @JvmField val FILTER_EQUIPEMENT_1_1: IntArray = FILTER_EQUIPEMENT_1 + FILTER_EQUIPEMENT_2
    @JvmField val FILTER_EQUIPEMENT_1_2: IntArray = FILTER_EQUIPEMENT_3 + FILTER_EQUIPEMENT_4
    @JvmField val FILTER_EQUIPEMENT_1_3: IntArray = FILTER_EQUIPEMENT_5 + FILTER_EQUIPEMENT_6
    @JvmField val FILTER_EQUIPEMENT_2_4: IntArray = FILTER_EQUIPEMENT_1_1 + FILTER_EQUIPEMENT_1_2
    @JvmField val FILTER_EQUIPEMENT_2_5: IntArray = FILTER_EQUIPEMENT_1_3 + ITEM_SUPERTYPE_DOFUS
    @JvmField val FILTER_EQUIPEMENT: IntArray = FILTER_EQUIPEMENT_2_4 + FILTER_EQUIPEMENT_2_5
    @JvmField val FILTER_NONEQUIPEMENT: IntArray = ITEM_SUPERTYPE_LAUNCHABLE
    @JvmField val FILTER_RESSOURCES: IntArray = ITEM_SUPERTYPE_RESSOURCES
    @JvmField val FILTER_QUEST: IntArray = ITEM_SUPERTYPE_QUEST
    const val ITEM_TYPE_AMULETTE: Int = 1
    const val ITEM_TYPE_ARC: Int = 2
    const val ITEM_TYPE_BAGUETTE: Int = 3
    const val ITEM_TYPE_BATON: Int = 4
    const val ITEM_TYPE_DAGUES: Int = 5
    const val ITEM_TYPE_EPEE: Int = 6
    const val ITEM_TYPE_MARTEAU: Int = 7
    const val ITEM_TYPE_PELLE: Int = 8
    const val ITEM_TYPE_ANNEAU: Int = 9
    const val ITEM_TYPE_CEINTURE: Int = 10
    const val ITEM_TYPE_BOTTES: Int = 11
    const val ITEM_TYPE_POTION: Int = 12
    const val ITEM_TYPE_PARCHO_EXP: Int = 13
    const val ITEM_TYPE_DONS: Int = 14
    const val ITEM_TYPE_RESSOURCE: Int = 15
    const val ITEM_TYPE_COIFFE: Int = 16
    const val ITEM_TYPE_CAPE: Int = 17
    const val ITEM_TYPE_FAMILIER: Int = 18
    const val ITEM_TYPE_HACHE: Int = 19
    const val ITEM_TYPE_OUTIL: Int = 20
    const val ITEM_TYPE_PIOCHE: Int = 21
    const val ITEM_TYPE_FAUX: Int = 22
    const val ITEM_TYPE_DOFUS: Int = 23
    const val ITEM_TYPE_QUETES: Int = 24
    const val ITEM_TYPE_DOCUMENT: Int = 25
    const val ITEM_TYPE_FM_POTION: Int = 26
    const val ITEM_TYPE_TRANSFORM: Int = 27
    const val ITEM_TYPE_BOOST_FOOD: Int = 28
    const val ITEM_TYPE_BENEDICTION: Int = 29
    const val ITEM_TYPE_MALEDICTION: Int = 30
    const val ITEM_TYPE_RP_BUFF: Int = 31
    const val ITEM_TYPE_PERSO_SUIVEUR: Int = 32
    const val ITEM_TYPE_PAIN: Int = 33
    const val ITEM_TYPE_CEREALE: Int = 34
    const val ITEM_TYPE_FLEUR: Int = 35
    const val ITEM_TYPE_PLANTE: Int = 36
    const val ITEM_TYPE_BIERE: Int = 37
    const val ITEM_TYPE_BOIS: Int = 38
    const val ITEM_TYPE_MINERAIS: Int = 39
    const val ITEM_TYPE_ALLIAGE: Int = 40
    const val ITEM_TYPE_POISSON: Int = 41
    const val ITEM_TYPE_BONBON: Int = 42
    const val ITEM_TYPE_POTION_OUBLIE: Int = 43
    const val ITEM_TYPE_POTION_METIER: Int = 44
    const val ITEM_TYPE_POTION_SORT: Int = 45
    const val ITEM_TYPE_FRUIT: Int = 46
    const val ITEM_TYPE_OS: Int = 47
    const val ITEM_TYPE_POUDRE: Int = 48
    const val ITEM_TYPE_COMESTI_POISSON: Int = 49
    const val ITEM_TYPE_PIERRE_PRECIEUSE: Int = 50
    const val ITEM_TYPE_PIERRE_BRUTE: Int = 51
    const val ITEM_TYPE_FARINE: Int = 52
    const val ITEM_TYPE_PLUME: Int = 53
    const val ITEM_TYPE_POIL: Int = 54
    const val ITEM_TYPE_ETOFFE: Int = 55
    const val ITEM_TYPE_CUIR: Int = 56
    const val ITEM_TYPE_LAINE: Int = 57
    const val ITEM_TYPE_GRAINE: Int = 58
    const val ITEM_TYPE_PEAU: Int = 59
    const val ITEM_TYPE_HUILE: Int = 60
    const val ITEM_TYPE_PELUCHE: Int = 61
    const val ITEM_TYPE_POISSON_VIDE: Int = 62
    const val ITEM_TYPE_VIANDE: Int = 63
    const val ITEM_TYPE_VIANDE_CONSERVEE: Int = 64
    const val ITEM_TYPE_QUEUE: Int = 65
    const val ITEM_TYPE_METARIA: Int = 66
    const val ITEM_TYPE_LEGUME: Int = 68
    const val ITEM_TYPE_VIANDE_COMESTIBLE: Int = 69
    const val ITEM_TYPE_TEINTURE: Int = 70
    const val ITEM_TYPE_EQUIP_ALCHIMIE: Int = 71
    const val ITEM_TYPE_OEUF_FAMILIER: Int = 72
    const val ITEM_TYPE_MAITRISE: Int = 73
    const val ITEM_TYPE_FEE_ARTIFICE: Int = 74
    const val ITEM_TYPE_PARCHEMIN_SORT: Int = 75
    const val ITEM_TYPE_PARCHEMIN_CARAC: Int = 76
    const val ITEM_TYPE_CERTIFICAT_CHANIL: Int = 77
    const val ITEM_TYPE_RUNE_FORGEMAGIE: Int = 78
    const val ITEM_TYPE_BOISSON: Int = 79
    const val ITEM_TYPE_OBJET_MISSION: Int = 80
    const val ITEM_TYPE_SAC_DOS: Int = 81
    const val ITEM_TYPE_BOUCLIER: Int = 82
    const val ITEM_TYPE_PIERRE_AME: Int = 83
    const val ITEM_TYPE_CLEFS: Int = 84
    const val ITEM_TYPE_PIERRE_AME_PLEINE: Int = 85
    const val ITEM_TYPE_POPO_OUBLI_PERCEP: Int = 86
    const val ITEM_TYPE_PARCHO_RECHERCHE: Int = 87
    const val ITEM_TYPE_PIERRE_MAGIQUE: Int = 88
    const val ITEM_TYPE_CADEAUX: Int = 89
    const val ITEM_TYPE_FANTOME_FAMILIER: Int = 90
    const val ITEM_TYPE_DRAGODINDE: Int = 91
    const val ITEM_TYPE_BOUFTOU: Int = 92
    const val ITEM_TYPE_OBJET_ELEVAGE: Int = 93
    const val ITEM_TYPE_OBJET_UTILISABLE: Int = 94
    const val ITEM_TYPE_PLANCHE: Int = 95
    const val ITEM_TYPE_ECORCE: Int = 96
    const val ITEM_TYPE_CERTIF_MONTURE: Int = 97
    const val ITEM_TYPE_RACINE: Int = 98
    const val ITEM_TYPE_FILET_CAPTURE: Int = 99
    const val ITEM_TYPE_SAC_RESSOURCE: Int = 100
    const val ITEM_TYPE_ARBALETE: Int = 102
    const val ITEM_TYPE_PATTE: Int = 103
    const val ITEM_TYPE_AILE: Int = 104
    const val ITEM_TYPE_OEUF: Int = 105
    const val ITEM_TYPE_OREILLE: Int = 106
    const val ITEM_TYPE_CARAPACE: Int = 107
    const val ITEM_TYPE_BOURGEON: Int = 108
    const val ITEM_TYPE_OEIL: Int = 109
    const val ITEM_TYPE_GELEE: Int = 110
    const val ITEM_TYPE_COQUILLE: Int = 111
    const val ITEM_TYPE_PRISME: Int = 112
    const val ITEM_TYPE_OBJET_VIVANT: Int = 113
    const val ITEM_TYPE_ARME_MAGIQUE: Int = 114
    const val ITEM_TYPE_FRAGM_AME_SHUSHU: Int = 115
    const val ITEM_TYPE_POTION_FAMILIER: Int = 116
    const val ITEM_TYPE_CARTE_COMMUNE: Int = 119
    const val ITEM_TYPE_CARTE_RARE: Int = 120
    const val ITEM_TYPE_CARTE_EPIQUE: Int = 121
    const val ITEM_TYPE_CARTE_ULTIME: Int = 122
    const val ITEM_TYPE_PACKET_CARTE: Int = 123
    const val ITEM_TYPE_PIERRE_AME_PLEINE_BOSS: Int = 124
    const val ITEM_TYPE_PIERRE_AME_PLEINE_ARCHI: Int = 125
    const val ITEM_TYPE_TONIQUE: Int = 126
    const val ITEM_TYPE_SPECIAL: Int = 127
    //Monstruo
    @JvmField val MONSTRE_TYPE_DIVERS: IntArray = intArrayOf(-1, 29, 32, 18, 28, 27, 0, 1, 68, 50, 79)
    @JvmField val MONSTRE_TYPE_CHAMPS: IntArray = intArrayOf(11, 47, 9, 10, 45, 46)
    @JvmField val MONSTRE_TYPE_MONTAGNE: IntArray = intArrayOf(16, 12, 52, 6, 13, 5)
    @JvmField val MONSTRE_TYPE_FORET: IntArray = intArrayOf(38, 37, 49, 39, 4, 22, 7)
    @JvmField val MONSTRE_TYPE_PLAINE: IntArray = intArrayOf(24, 23, 51, 21, 2)
    @JvmField val MONSTRE_TYPE_LANDES: IntArray = intArrayOf(25)
    @JvmField val MONSTRE_TYPE_ILE_MOON: IntArray = intArrayOf(43, 42, 41, 20, 40)
    @JvmField val MONSTRE_TYPE_ILE_WABBIT: IntArray = intArrayOf(3)
    @JvmField val MONSTRE_TYPE_PANDALA: IntArray = intArrayOf(36, 35, 34, 57, 56, 55, 59)
    @JvmField val MONSTRE_TYPE_HUMAIN: IntArray = intArrayOf(26, 30, 19)
    @JvmField val MONSTRE_TYPE_NUIT: IntArray = intArrayOf(8, 53, 54, 17)
    @JvmField val MONSTRE_TYPE_MARECAGE: IntArray = intArrayOf(48, 44)
    @JvmField val MONSTRE_TYPE_VILLE: IntArray = intArrayOf(33, 31)
    @JvmField val MONSTRE_TYPE_VILLAGE_ELEVEUR: IntArray = intArrayOf(60, 61)
    @JvmField val MONSTRE_TYPE_RESSOURCE_PROTECTEUR: IntArray = intArrayOf(62, 63, 64, 65, 66)
    @JvmField val MONSTRE_TYPE_ILE_MINO: IntArray = intArrayOf(67)
    @JvmField val MONSTRE_TYPE_PLAGES: IntArray = intArrayOf(69)
    @JvmField val MONSTRE_TYPE_INCARNAM: IntArray = intArrayOf(70)
    @JvmField val MONSTRE_TYPE_ILE_OTO: IntArray = intArrayOf(71, 72, 73, 74, 75, 76, 77)
    @JvmField val MONSTRE_TYPE_ARCHI: IntArray = intArrayOf(78)
    @JvmField val FILTER_MONSTRE_SPE1: IntArray = MONSTRE_TYPE_DIVERS + MONSTRE_TYPE_ARCHI
    @JvmField val FILTER_MONSTRE_SPE2: IntArray = FILTER_MONSTRE_SPE1 + MONSTRE_TYPE_HUMAIN
    @JvmField val FILTER_MONSTRE_SPE: IntArray = FILTER_MONSTRE_SPE2 + MONSTRE_TYPE_RESSOURCE_PROTECTEUR
    @JvmField val EXCLUDE_MOBID_TODROP: IntArray = intArrayOf(404, 1088)
    const val MONSTRES_NON_CLASSE: Int = -1
    const val MONSTRES_INVOCATIONS_DE_CLASSE: Int = 0
    const val MONSTRES_BOSS: Int = 1
    const val MONSTRES_BANDITS: Int = 2
    const val MONSTRES_WABBITS: Int = 3
    const val MONSTRES_DRAGOEUFS: Int = 4
    const val MONSTRES_BWORKS: Int = 5
    const val MONSTRES_GOBELINS: Int = 6
    const val MONSTRES_GELEES: Int = 7
    const val MONSTRES_DE_LA_NUIT: Int = 8
    const val MONSTRES_BOUFTOUS: Int = 9
    const val MONSTRES_PLANTES_DES_CHAMPS: Int = 10
    const val MONSTRES_LARVES: Int = 11
    const val MONSTRES_KWAKS: Int = 12
    const val MONSTRES_CRAQUELEURS: Int = 13
    const val MONSTRES_COCHONS: Int = 16
    const val MONSTRES_CHAFERS: Int = 17
    const val MONSTRES_DOPEULS_TEMPLE: Int = 18
    const val MONSTRES_PNJS: Int = 19
    const val MONSTRES_KANNIBOULS_DE_ILE_DE_MOON: Int = 20
    const val MONSTRES_DRAGODINDE: Int = 21
    const val MONSTRES_ABRAKNYDIEN: Int = 22
    const val MONSTRES_BLOP: Int = 23
    const val MONSTRES_DES_PLAINES_DE_CANIA: Int = 24
    const val MONSTRES_DES_LANDES: Int = 25
    const val MONSTRES_GARDES: Int = 26
    const val MONSTRES_DES_CONQUETES_DE_TERRITOIRES: Int = 27
    const val MONSTRES_DU_VILLAGE_DES_DOPEULS: Int = 28
    const val MONSTRES_TUTORIAL: Int = 29
    const val MONSTRES_BRIGANDINS: Int = 30
    const val MONSTRE_DES_EGOUTS: Int = 31
    const val MONSTRES_AVIS_DE_RECHERCHE: Int = 32
    const val MONSTRES_PIOUS: Int = 33
    const val MONSTRES_DU_VILLAGE_DE_PANDALA: Int = 34
    const val MONSTRES_DE_PANDALA: Int = 35
    const val MONSTRES_FANTOME_DE_PANDALA: Int = 36
    const val MONSTRES_SCARAFEUILLE: Int = 37
    const val MONSTRES_ARAKNE: Int = 38
    const val MONSTRES_MULOU: Int = 39
    const val MONSTRES_TORTUES_DE_MOON: Int = 40
    const val MONSTRES_PIRATES_DE_MOON: Int = 41
    const val MONSTRES_PLANTES_DE_MOON: Int = 42
    const val MONSTRES_DE_MOON: Int = 43
    const val MONSTRES_CROCODAILLES: Int = 44
    const val MONSTRES_CHAMPIGNONS: Int = 45
    const val MONSTRES_TOFUS: Int = 46
    const val MONSTRES_MOSKITOS: Int = 47
    const val MONSTRES_DES_MARECAGES: Int = 48
    const val MONSTRES_ANIMAUX_DE_LA_FORET: Int = 49
    const val MONSTRES_DE_QUETE: Int = 50
    const val MONSTRES_CORBACS: Int = 51
    const val MONSTRES_GARDIENS_DES_VILLAGES_DE_KWAKS: Int = 52
    const val MONSTRES_FANTOMES: Int = 53
    const val MONSTRES_FAMILIERS_FANTOMES: Int = 54
    const val MONSTRES_PLANTES_DE_PANDALA: Int = 55
    const val MONSTRES_KITSOUS: Int = 56
    const val MONSTRES_PANDAWAS: Int = 57
    const val MONSTRES_FIREFOUX: Int = 59
    const val MONSTRES_KOALAKS: Int = 60
    const val MONSTRES_DES_CAVERNES: Int = 61
    const val MONSTRES_PROTECTEURS_DES_CEREALES: Int = 62
    const val MONSTRES_PROTECTEURS_DES_MINERAIS: Int = 63
    const val MONSTRES_PROTECTEURS_DES_ARBRES: Int = 64
    const val MONSTRES_PROTECTEURS_DES_POISSONS: Int = 65
    const val MONSTRES_PROTECTEURS_DES_PLANTES: Int = 66
    const val MONSTRES_MINOS: Int = 67
    const val MONSTRES_DE_NOWEL: Int = 68
    const val MONSTRES_DES_PLAGES: Int = 69
    const val MONSTRES_DE_LA_ZONE_DES_DEBUTANTS: Int = 70
    const val MONSTRES_DES_PLAINES_HERBEUSES: Int = 71
    const val MONSTRES_DE_LA_PLAGE_DE_CORAIL: Int = 72
    const val MONSTRES_DE_LA_TOURBIERE_SANS_FOND: Int = 73
    const val MONSTRES_DE_LA_JUNGLE_SOMBRE: Int = 74
    const val MONSTRES_DE_ARBRE_HAKAM: Int = 75
    const val MONSTRES_DE_ARCHE_DOTOMAI: Int = 76
    const val MONSTRES_DE_LA_CANOPEE_EMBRUMEE: Int = 77
    const val MONSTRES_LES_ARCHIMONSTRES: Int = 78
    const val MONSTRES_TO_VERIF: Int = 79
    @JvmField var BOSS_ID: IntArray = intArrayOf(58, 85, 86, 107, 113, 121, 147, 173, 180, 226, 230, 232, 251, 257, 289, 295, 382, 404, 423, 430, 457, 478, 568, 605, 612, 669, 670, 780, 792, 797, 799, 800, 827, 854, 865, 866, 926, 939, 940, 943, 1015, 1027, 1045, 1051, 1071, 1072, 1085, 1086, 1087, 1159, 1170, 1184, 1185, 1186, 1187, 1188, 1195)
    @JvmField var BOSS_HOTOMANI_ID: IntArray = intArrayOf(58, 85, 86, 107, 113, 121, 147, 173, 180, 225, 226, 230, 232, 251, 252, 257, 289, 295, 374, 375, 377, 382, 404, 423, 430, 457, 478, 568, 605, 612, 669, 670, 673, 675, 677, 681, 780, 792, 797, 799, 800, 827, 854, 926, 939, 940, 943, 1015, 1027, 1045, 1051, 1071, 1072, 1085, 1086, 1087, 1159, 1170, 1184, 1185, 1186, 1187, 1188, 1195)
    @JvmField var EXCEPTION_HOTOMANI_BOSS: IntArray = intArrayOf(251, 295, 404, 423, 450, 1159, 865, 866, 1195, 1170)
    @JvmField var EXCEPTION_HOTOMANI_ARCHI: IntArray = intArrayOf(251, 404, 423, 450, 1159)
    @JvmField var EXCEPTION_HOTOMANI_MONSTRES: IntArray = intArrayOf(258, 260, 251, 404, 424, 450, 1090, 1091, 1092, 1094, 1088)
    @JvmField var EXCEPTION_GLADIATROOL_BOSS: IntArray = intArrayOf(295, 404, 423, 1159)
    @JvmField var EXCEPTION_GLADIATROOL_ARCHI: IntArray = intArrayOf(404, 423, 1159)
    @JvmField var EXCEPTION_GLADIATROOL_MONSTRES: IntArray = intArrayOf(258, 260, 404, 424, 1090, 1091, 1092, 1094, 1088)
    @JvmField val GLADIATROOL_FULLMORPHID: MutableList<Int> = mutableListOf(101,102,103,104,105,106,107,108,109,110,111,112)
    @JvmField var HOTOMANI_MAPID: IntArray = intArrayOf(12012, 12023, 12001, 12006, 12007, 12008, 12004, 12009)
    @JvmField var HOTOMANIDJ_MAPID: IntArray = intArrayOf(12010, 12017, 12000, 12015, 12014, 12028)
    //public static int[] GLADIATROOL_MAPID = {12012,12023,12001,12006,12007,12008,12004,12009};
    @JvmField var ARENA_MAPID: IntArray = intArrayOf(10131, 10132, 10133, 10134, 10135, 10136, 10137, 10138)
    // Escudo excepción arma a dos mano
    @JvmField var SHIELD_HANDLING_EXCEPTIONS: IntArray = intArrayOf(11621, 11714)
    // Dégat de empujado
    const val DO_POU_DOMMAGE: String = "1d8+8"
    //Alineación
    const val ALIGNEMENT_NEUTRE: Int = -1
    const val ALIGNEMENT_BONTARIEN: Int = 1
    const val ALIGNEMENT_BRAKMARIEN: Int = 2
    const val ALIGNEMENT_MERCENAIRE: Int = 3
    //Elements
    const val ELEMENT_NULL: Int = -1
    const val ELEMENT_NEUTRE: Int = 0
    const val ELEMENT_TERRE: Int = 1
    const val ELEMENT_EAU: Int = 2
    const val ELEMENT_FEU: Int = 3
    const val ELEMENT_AIR: Int = 4
    //Clases
    const val CLASS_FECA: Int = 1
    const val CLASS_OSAMODAS: Int = 2
    const val CLASS_ENUTROF: Int = 3
    const val CLASS_SRAM: Int = 4
    const val CLASS_XELOR: Int = 5
    const val CLASS_ECAFLIP: Int = 6
    const val CLASS_ENIRIPSA: Int = 7
    const val CLASS_IOP: Int = 8
    const val CLASS_CRA: Int = 9
    const val CLASS_SADIDA: Int = 10
    const val CLASS_SACRIEUR: Int = 11
    const val CLASS_PANDAWA: Int = 12
    const val CLASS_MULTIMAN: Int = 13
    //Sexes
    const val SEX_MALE: Int = 0
    const val SEX_FEMALE: Int = 1
    //GamePlay
    const val MAX_EFFECTS_ID: Int = 2500
    //Buff a verificar al inicio de turno
    @JvmField val BEGIN_TURN_BUFF: IntArray = intArrayOf(91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 108)
    //Buff de Armas
    @JvmField val ARMES_EFFECT_IDS: IntArray = intArrayOf(91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 108)
    //Buff a no e booster en caso de CC
    @JvmField val NO_BOOST_CC_IDS: IntArray = intArrayOf(101)
    //Panoplia de Clase
    @JvmField val BUFF_SET_CLASSE: IntArray = intArrayOf(281, 282, 283, 284, 285, 286, 287, 288, 289, 290, 291, 292, 293)
    //Invocación Estáticos
    @JvmField val STATIC_INVOCATIONS: IntArray = intArrayOf(282, 556, 2750, 7000)
    //Árbol y Cawotte se todo :p
    //Buff disparado en caso de frappe
    @JvmField val ON_HIT_BUFFS: IntArray = intArrayOf(9, 79, 107, 788, 606, 607, 608, 609, 611)
    //OBJETO ID SPECIFIC ELIMINA DROP
    @JvmField val ITEMS_EXCLUDE_DROP: IntArray = intArrayOf(12782, 12783, 12784, 12785, 12786, 12787, 12788, 12789, 12790, 12791, 12792, 12793, 11745, 11746, 11761)
    @JvmField val SPELLEFFECT_DAMMAGE: IntArray = intArrayOf(5, 6, 8, 82, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 130, 131, 141, 671, 672, 776, 275, 276, 277, 278, 279, 2127)
    @JvmField val SPELLEFFECT_DEBUFF: IntArray = intArrayOf(77, 84, 101, 116, 122, 127, 132, 140, 144, 145, 152, 153, 154, 155, 156, 157, 162, 163, 168, 169, 171, 177, 179, 186, 215, 216, 217, 218, 219, 245, 246, 247, 248, 249, 266, 267, 268, 269, 270, 271, 320, 781, 172)
    @JvmField val SPELLEFFECT_BUFF: IntArray = intArrayOf(9, 78, 79, 105, 106, 107, 110, 111, 112, 114, 115, 117, 118, 119, 120, 121, 123, 124, 125, 126, 128, 138, 142, 150, 160, 161, 164, 165, 176, 178, 182, 183, 184, 202, 210, 211, 212, 213, 214, 220, 240, 241, 242, 243, 244, 265, 284, 285, 287, 290, 293, 765, 782, 787, 788, 950, 951, 135, 136, 606, 607, 608, 609, 610, 611)
    @JvmField val SPELLEFFECT_HEAL: IntArray = intArrayOf(81, 90, 108, 143, 786)
    @JvmField val SPELLEFFECT_INVO: IntArray = intArrayOf(180, 181, 185, 200, 405, 780, 201)
    @JvmField val SPELLEFFECT_MOUVEMENT: IntArray = intArrayOf(4, 50, 51, 783, 784)
    @JvmField val SPELLEFFECT_USELESS: IntArray = intArrayOf(149, 666, 333, 750, 751, 109)
    @JvmField val SPELLEFFECT_TRAP: IntArray = intArrayOf(400, 401, 402, 1000, 1001, 1002)
    @JvmField val STATIC_INVO: IntArray = intArrayOf(556, 2818, 2817, 2816, 2815, 282)
    @JvmField val ISSPIRITGEM: ArrayList<Int> = getGemmesSpritiuelsID()
    @JvmField val SPIRITGEMID: IntArray = ISSPIRITGEM.toIntArray()
    const val COULEUR_SUCCES: String = "009404"
    const val COULEUR_ECHEC: String = "A82214"
    const val COULEUR_INFO: String = "095DAB"
    //Efectos ID & Buffs
    const val EFFECT_PASS_TURN: Int = 140
    const val STATS_FORGET_ONE_LEVEL_SPELL: Int = 616
    //Capture
    const val CAPTURE_MONSTRE1: Int = 621
    const val CAPTURE_MONSTRE: Int = 623
    const val CAPTURE_MONSTRE2: Int = 628
    //Mascota
    const val STATS_PETS_PDV: Int = 800
    const val STATS_PETS_POIDS: Int = 806
    const val STATS_PETS_REPAS: Int = 807
    const val STATS_PETS_DATE: Int = 808
    const val STATS_PETS_EPO: Int = 940
    const val STATS_PETS_SOUL: Int = 717
    // Objeto de élevage
    const val STATS_RESIST: Int = 812
    const val STATS_DD_ID: Int = 995
    const val STATS_DD_OWNER: Int = 996
    const val STATS_DD_NAME: Int = 997
    // Other
    const val STATS_TURN: Int = 811
    const val STATS_EXCHANGE_IN: Int = 983
    const val STATS_CHANGE_BY: Int = 985
    const val STATS_OWNER_1: Int = 987
    //#4
    const val STATS_BUILD_BY: Int = 988
    const val STATS_NAME_TRAQUE: Int = 989
    const val STATS_GRADE_TRAQUE: Int = 961
    const val STATS_ALIGNEMENT_TRAQUE: Int = 960
    const val STATS_NIVEAU_TRAQUE: Int = 962
    const val STATS_DATE: Int = 805
    const val STATS_NIVEAU: Int = 962
    const val OBVIJEVANT_APPARENCE: Int = 970
    const val OBVIJEVANT_HUMOR: Int = 971
    const val OBVIJEVANT_SKIN: Int = 972
    const val OBVIJEVANT_TYPE: Int = 973
    //public static final int OBVIJEVANT_TYPE = 974;
    const val STATS_NAME_DJ: Int = 814
    //public static final int MIMIBIOTE = 915;
    const val STATS_SIGNATURE: Int = 988
    const val ERR_STATS_XP: Int = 1000
    const val COMPATIBLE_AVEC: Int = 1003
    const val APPARAT_ITEM: Int = 915
    const val APPARAT_NAME2: Int = 916
    const val APPARAT_NAME: Int = 969
    //ZAAPI <alignID,{mapID,mapID,...,mapID}>
    @JvmField var ZAAPI: MutableMap<Int, String> = HashMap()
    //ZAAP <mapID,cellID>
    @JvmField var ZAAPS: MutableMap<Int, Int> = HashMap()
    //Valor de derechos de gremio
    @JvmField var G_RIGHTS: IntArray = intArrayOf(2, 4, 8, 16, 32, 64, 128, 256, 512, 4096, 8192, 16384, 32768, 65536, 131072, 262144)
    @JvmField var G_BOOST: Int = 2
    //Gestionar los boost
    @JvmField var G_RIGHT: Int = 4
    //Gestionar los derechos
    @JvmField var G_INVITE: Int = 8
    //Inviter de nuevos miembros
    @JvmField var G_BAN: Int = 16
    //Banear
    @JvmField var G_ALLXP: Int = 32
    //Gestionar los reparticiones de xp
    @JvmField var G_HISXP: Int = 256
    //Gestionar su repartición de xp
    @JvmField var G_RANK: Int = 64
    //Gestionar los rangos
    @JvmField var G_POSPERCO: Int = 128
    //Colocar un recaudador
    @JvmField var G_COLLPERCO: Int = 512
    //Collecter los recaudadores
    @JvmField var G_USEENCLOS: Int = 4096
    //Usar los cercado
    @JvmField var G_AMENCLOS: Int = 8192
    //Aménager los cercado
    @JvmField var G_OTHDINDE: Int = 16384
    //Gestionar las monturas de otros miembros
    @JvmField var G_DEFEND_TAX_PRIORITY: Int = 32768
    // Ser prioritaire para defendre los recaudadores
    @JvmField var G_COLLECT_OWN: Int = 65536
    // Recolter sus limpias recaudadores
    @JvmField var G_EDIT_NOTES: Int = 131072
    // Modificar las notas de gremio
    @JvmField var G_EDIT_INFOS: Int = 262144
    // Modificar las informaciones de gremio    //Valor de derechos de casa
    @JvmField var H_GBLASON: Int = 2
    //Cartelar blason para miembro de la gremio
    @JvmField var H_OBLASON: Int = 4
    //Cartelar blason para los otros
    @JvmField var H_GNOCODE: Int = 8
    //Entrar sin código para la gremio
    @JvmField var H_OCANTOPEN: Int = 16
    //Entrar imposible para los no-guildeux
    @JvmField var C_GNOCODE: Int = 32
    //Cofre sin código para la gremio
    @JvmField var C_OCANTOPEN: Int = 64
    //Cofre imposible para los no-guildeux
    @JvmField var H_GREPOS: Int = 256
    //Gremio derecho al descanso
    @JvmField var H_GTELE: Int = 128
    //Gremio derecho a la TP
    // Número de documents (swfs) : Documents de opinión de recherche
    @JvmField var HUNT_DETAILS_DOC: String = "71_0706251229"
    // PanMap de explicaciones
    @JvmField var HUNT_FRAKACIA_DOC: String = "63_0706251124"
    // Frakacia Leukocythine
    @JvmField var HUNT_AERMYNE_DOC: String = "100_0706251214"
    // Aermyne 'Braco' Scalptaras
    @JvmField var HUNT_MARZWEL_DOC: String = "96_0706251201"
    // Marzwel el Trasgo
    @JvmField var HUNT_BRUMEN_DOC: String = "68_0706251126"
    // Brumen Tinctorias
    @JvmField var HUNT_MUSHA_DOC: String = "94_0706251138"
    // Musha el Oni
    @JvmField var HUNT_OGIVOL_DOC: String = "69_0706251058"
    // Ogivol Scarlacin
    @JvmField var HUNT_PADGREF_DOC: String = "61_0802081743"
    // Padgref Demoel
    @JvmField var HUNT_QILBIL_DOC: String = "67_0706251223"
    // Qil Bil
    @JvmField var HUNT_ROK_DOC: String = "93_0706251135"
    // Rok Gnorok
    @JvmField var HUNT_ZATOISHWAN_DOC: String = "98_0706251211"
    // Zatoïshwan
    @JvmField var HUNT_LETHALINE_DOC: String = "65_0706251123"
    // Léthaline Sigisbul
    //public static String HUNT_NERVOES_DOC    = "64_0706251123";  // Nervoes Brakdoun
    @JvmField var HUNT_FOUDUGLEN_DOC: String = "70_0706251122"
    // Fouduglen el ardilla
    // {(int)BorneId, (int)CellId, (str)SwfDocName, (int)MobId, (int)ItemFollow, (int)QuestId, (int)reponseID
    @JvmField var HUNTING_QUESTS: Array<Array<String>> = arrayOf(arrayOf("1988", "234", HUNT_DETAILS_DOC, "-1", "-1", "-1", "-1"), arrayOf("1986", "161", HUNT_LETHALINE_DOC, "-1", "-1", "-1", "-1"), arrayOf("1985", "119", HUNT_MARZWEL_DOC, "554", "7353", "117", "2552"), arrayOf("1986", "120", HUNT_PADGREF_DOC, "459", "6870", "29", "2108"), arrayOf("1985", "149", HUNT_FRAKACIA_DOC, "460", "6871", "30", "2109"), arrayOf("1986", "150", HUNT_QILBIL_DOC, "481", "6873", "32", "2111"), arrayOf("1986", "179", HUNT_BRUMEN_DOC, "464", "6874", "33", "2112"), arrayOf("1986", "180", HUNT_OGIVOL_DOC, "462", "6876", "35", "2114"), arrayOf("1985", "269", HUNT_MUSHA_DOC, "552", "7352", "116", "2551"), arrayOf("1986", "270", HUNT_FOUDUGLEN_DOC, "463", "6875", "34", "2113"), arrayOf("1985", "299", HUNT_ROK_DOC, "550", "7351", "115", "2550"), arrayOf("1986", "300", HUNT_AERMYNE_DOC, "446", "7350", "119", "2554"), arrayOf("1985", "329", HUNT_ZATOISHWAN_DOC, "555", "7354", "118", "2553"))
    // SpellPlaces
    @JvmField var SPELL_PLACES: MutableList<Char> = mutableListOf('a','b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q')
    const val DISPLAY_WIDTH: Int = 742
    const val DISPLAY_HEIGHT: Int = 432
    const val CELL_WIDTH: Int = 53
    const val CELL_HEIGHT: Int = 27
    const val CELL_HALF_WIDTH: Double = 26.5
    const val CELL_HALF_HEIGHT: Double = 13.5
    const val LEVEL_HEIGHT: Int = 20
    const val HALF_LEVEL_HEIGHT: Int = 10
    const val DEFAULT_MAP_WIDTH: Int = 15
    const val DEFAULT_MAP_HEIGHT: Int = 17
    const val MAX_DEPTH_IN_MAP: Int = 100000
    @JvmField val CELL_COORD: Array<Array<DoubleArray>> = arrayOf(arrayOf<DoubleArray>(), arrayOf(doubleArrayOf(-26.5, 0.0), doubleArrayOf(0.0, -13.5), doubleArrayOf(26.5, 0.0), doubleArrayOf(0.0, 13.5)), arrayOf(doubleArrayOf(-26.5, -20.0), doubleArrayOf(0.0, -13.5), doubleArrayOf(26.5, 0.0), doubleArrayOf(0.0, 13.5)), arrayOf(doubleArrayOf(-26.5, 0.0), doubleArrayOf(0.0, -33.5), doubleArrayOf(26.5, 0.0), doubleArrayOf(0.0, 13.5)), arrayOf(doubleArrayOf(-26.5, -20.0), doubleArrayOf(0.0, -33.5), doubleArrayOf(26.5, 0.0), doubleArrayOf(0.0, 13.5)), arrayOf(doubleArrayOf(-26.5, 0.0), doubleArrayOf(0.0, -13.5), doubleArrayOf(26.5, -20.0), doubleArrayOf(0.0, 13.5)), arrayOf(doubleArrayOf(-26.5, -20.0), doubleArrayOf(0.0, -13.5), doubleArrayOf(26.5, -20.0), doubleArrayOf(0.0, 13.5)), arrayOf(doubleArrayOf(-26.5, 0.0), doubleArrayOf(0.0, -33.5), doubleArrayOf(26.5, -20.0), doubleArrayOf(0.0, 13.5)), arrayOf(doubleArrayOf(-26.5, -20.0), doubleArrayOf(0.0, -33.5), doubleArrayOf(26.5, -20.0), doubleArrayOf(0.0, 13.5)), arrayOf(doubleArrayOf(-26.5, 0.0), doubleArrayOf(0.0, -13.5), doubleArrayOf(26.5, 0.0), doubleArrayOf(0.0, -6.5)), arrayOf(doubleArrayOf(-26.5, -20.0), doubleArrayOf(0.0, -13.5), doubleArrayOf(26.5, 0.0), doubleArrayOf(0.0, -6.5)), arrayOf(doubleArrayOf(-26.5, 0.0), doubleArrayOf(0.0, -33.5), doubleArrayOf(26.5, 0.0), doubleArrayOf(0.0, -6.5)), arrayOf(doubleArrayOf(-26.5, -20.0), doubleArrayOf(0.0, -33.5), doubleArrayOf(26.5, 0.0), doubleArrayOf(0.0, -6.5)), arrayOf(doubleArrayOf(-26.5, 0.0), doubleArrayOf(0.0, -13.5), doubleArrayOf(26.5, -20.0), doubleArrayOf(0.0, -6.5)), arrayOf(doubleArrayOf(-26.5, -20.0), doubleArrayOf(0.0, -13.5), doubleArrayOf(26.5, -20.0), doubleArrayOf(0.0, -6.5)), arrayOf(doubleArrayOf(-26.5, 0.0), doubleArrayOf(0.0, -33.5), doubleArrayOf(26.5, -20.0), doubleArrayOf(0.0, -6.5)))
    @JvmField val TONIQUE1: IntArray = intArrayOf(16002, 16003, 16004, 16005, 16006, 16007, 16008, 16009, 16010, 16011, 16012)
    @JvmField val TONIQUE2: IntArray = intArrayOf(16013, 16014, 16015, 16016, 16017, 16018, 16019, 16020, 16021, 16022, 16023)
    @JvmStatic
    fun GetNameByPos(pos: Int): String {
        var equipement =""
        when (pos){
            ITEM_POS_NO_EQUIPED -> {
                equipement = "No equipado"
            }
            ITEM_POS_AMULETTE -> {
                equipement = "Amuleto"
            }
            ITEM_POS_ARME -> {
                equipement = "Arma"
            }
            ITEM_POS_ANNEAU1 -> {
                equipement = "Anillo 1"
            }
            ITEM_POS_CEINTURE -> {
                equipement = "Cinturón"
            }
            ITEM_POS_ANNEAU2 -> {
                equipement = "Anillo 2"
            }
            ITEM_POS_BOTTES -> {
                equipement = "Botas"
            }
            ITEM_POS_COIFFE -> {
                equipement = "Sombrero"
            }
            ITEM_POS_CAPE -> {
                equipement = "Capa"
            }
            ITEM_POS_FAMILIER -> {
                equipement = "Mascota"
            }
            ITEM_POS_DOFUS1 -> {
                equipement = "Dofus 1"
            }
            ITEM_POS_DOFUS2 -> {
                equipement = "Dofus 2"
            }
            ITEM_POS_DOFUS3 -> {
                equipement = "Dofus 3"
            }
            ITEM_POS_DOFUS4 -> {
                equipement = "Dofus 4"
            }
            ITEM_POS_DOFUS5 -> {
                equipement = "Dofus 5"
            }
            ITEM_POS_DOFUS6 -> {
                equipement = "Dofus 6"
            }
            ITEM_POS_BOUCLIER -> {
                equipement = "Bouclier"
            }
            ITEM_POS_DRAGODINDE -> {
                equipement = "Dragodinde"
            }
            ITEM_POS_PIERRE_AME -> {
                equipement = "Pierre d'âme"
            }
        }
        return equipement
    }

    @JvmStatic
    fun getQuestByMobSkin(mobSkin: Int): Int {
        for (v in 0 until HUNTING_QUESTS.size)
            if (World.world.getMonstre(Integer.parseInt(HUNTING_QUESTS[v][3])) != null
                    && World.world.getMonstre(Integer.parseInt(HUNTING_QUESTS[v][3]))!!.getGfxId() == mobSkin)
                return Integer.parseInt(HUNTING_QUESTS[v][5])
        return -1
    }

    @JvmStatic
    fun getSkinByHuntMob(mobId: Int): Int {
        for (v in 0 until HUNTING_QUESTS.size)
            if (Integer.parseInt(HUNTING_QUESTS[v][3]) == mobId)
                return World.world.getMonstre(mobId)!!.getGfxId()
        return -1
    }

    @JvmStatic
    fun getItemByHuntMob(mobId: Int): Int {
        for (v in 0 until HUNTING_QUESTS.size)
            if (Integer.parseInt(HUNTING_QUESTS[v][3]) == mobId)
                return Integer.parseInt(HUNTING_QUESTS[v][4])
        return -1
    }

    @JvmStatic
    fun getItemByMobSkin(mobSkin: Int): Int {
        for (v in 0 until HUNTING_QUESTS.size)
            if (World.world.getMonstre(Integer.parseInt(HUNTING_QUESTS[v][3])) != null
                    && World.world.getMonstre(Integer.parseInt(HUNTING_QUESTS[v][3]))!!.getGfxId() == mobSkin)
                return Integer.parseInt(HUNTING_QUESTS[v][4])
        return -1
    }

    @JvmStatic
    fun getDocNameByBornePos(borneId: Int, cellid: Int): String {
        for (v in 0 until HUNTING_QUESTS.size)
            if (Integer.parseInt(HUNTING_QUESTS[v][0]) == borneId
                    && Integer.parseInt(HUNTING_QUESTS[v][1]) == cellid)
                return HUNTING_QUESTS[v][2]
        return ""
    }

    @JvmStatic
    fun getEffectSetClasse(effectID: Int): Int {
        for (i in 0 until BUFF_SET_CLASSE.size)
        {
            if(BUFF_SET_CLASSE[i] == effectID)
            {
                return BUFF_SET_CLASSE[i]
            }
            else
            {
                return 0
            }
        }
        return 0
    }

    @JvmStatic
    fun getClassStatueMap(classID: Int): Short {
        val pos = 10298
        when ((classID).toInt()) {
            1 -> {
                return (7398).toShort()
            }
            2 -> {
                return (7545).toShort()
            }
            3 -> {
                return (7442).toShort()
            }
            4 -> {
                return (7392).toShort()
            }
            5 -> {
                return (7332).toShort()
            }
            6 -> {
                return (7446).toShort()
            }
            7 -> {
                return (7361).toShort()
            }
            8 -> {
                return (7427).toShort()
            }
            9 -> {
                return (7378).toShort()
            }
            10 -> {
                return (7395).toShort()
            }
            11 -> {
                return (7336).toShort()
            }
            12 -> {
                return (8035).toShort()
            }
            13 -> {
                return (7427).toShort()
            }
        }
        return (pos).toShort()
    }

    @JvmStatic
    fun getClassStatueCell(classID: Int): Int {
        val pos = 314
        when ((classID).toInt()) {
            1 -> {
                return 299
            }
            2 -> {
                return 311
            }
            3 -> {
                return 255
            }
            4 -> {
                return 282
            }
            5 -> {
                return 326
            }
            6 -> {
                return 300
            }
            7 -> {
                return 207
            }
            8 -> {
                return 282
            }
            9 -> {
                return 368
            }
            10 -> {
                return 370
            }
            11 -> {
                return 197
            }
            12 -> {
                return 384
            }
            13 -> {
                return 282
            }
        }
        return pos
    }

    @JvmStatic
    fun getStartMap(classID: Int): Short {
        var pos = 10298
        when (classID) {
            Constant.CLASS_FECA -> {
                pos = 10300
            }
            Constant.CLASS_OSAMODAS -> {
                pos = 10284
            }
            Constant.CLASS_ENUTROF -> {
                pos = 10299
            }
            Constant.CLASS_SRAM -> {
                pos = 10285
            }
            Constant.CLASS_XELOR -> {
                pos = 10298
            }
            Constant.CLASS_ECAFLIP -> {
                pos = 10276
            }
            Constant.CLASS_ENIRIPSA -> {
                pos = 10283
            }
            Constant.CLASS_IOP -> {
                pos = 10294
            }
            Constant.CLASS_CRA -> {
                pos = 10292
            }
            Constant.CLASS_SADIDA -> {
                pos = 10279
            }
            Constant.CLASS_SACRIEUR -> {
                pos = 10296
            }
            Constant.CLASS_PANDAWA -> {
                pos = 10289
            }
        }

        return (pos).toShort()
    }

    @JvmStatic
    fun getStartCell(classID: Int): Int {
        var pos = 314
        when (classID) {
            Constant.CLASS_FECA -> {
                pos = 323
            }
            Constant.CLASS_OSAMODAS -> {
                pos = 372
            }
            Constant.CLASS_ENUTROF -> {
                pos = 271
            }
            Constant.CLASS_SRAM -> {
                pos = 263
            }
            Constant.CLASS_XELOR -> {
                pos = 300
            }
            Constant.CLASS_ECAFLIP -> {
                pos = 296
            }
            Constant.CLASS_ENIRIPSA -> {
                pos = 299
            }
            Constant.CLASS_IOP -> {
                pos = 280
            }
            Constant.CLASS_CRA -> {
                pos = 284
            }
            Constant.CLASS_SADIDA -> {
                pos = 254
            }
            Constant.CLASS_SACRIEUR -> {
                pos = 243
            }
            Constant.CLASS_PANDAWA -> {
                pos = 236
            }
        }
        return pos
    }

    @JvmStatic
    fun getStartSortsPlaces(classID: Int): HashMap<Int, Char> {
        if (ModernSpellRegistry.hasSpellSet(classID)) {
            return ModernSpellRegistry.getStartSpellPlaces(classID)
        }

        val start: HashMap<Int, Char> = HashMap()
        when (classID) {
            CLASS_FECA -> {
                start[3] = 'b' //Ataque Naturelle
                start[6] = 'c' //Armadura Terrestre
                start[17] = 'd' //Glifo Agresivo
            }
            CLASS_SRAM -> {
                start[61] = 'b' //Sournoiserie
                start[72] = 'c' //Invisibilité
                start[65] = 'd' //Piege sournois
            }
            CLASS_ENIRIPSA -> {
                start[125] = 'b' //Palabra Prohibido
                start[128] = 'c' //Palabra de Susto
                start[121] = 'd' //Palabra Curatif
            }
            CLASS_ECAFLIP -> {
                start[102] = 'b' //Pila o Cara
                start[103] = 'c' //Suerte de ecaflip
                start[105] = 'd' //Bond del felin
            }
            CLASS_CRA -> {
                start[161] = 'b' //Fleche Mágico
                start[169] = 'c' //Fleche de Recul
                start[164] = 'd' //Fleche Empoisonnée(ex Fleche chercheuse)
            }
            CLASS_IOP -> {
                start[143] = 'b' //Intimidation
                start[141] = 'c' //Pression
                start[142] = 'd' //Bond
            }
            CLASS_SADIDA -> {
                start[183] = 'b' //Ronce
                start[200] = 'c' //Veneno Paralysant
                start[193] = 'd' //La bloqueuse
            }
            CLASS_OSAMODAS -> {
                start[34] = 'b' //Invocación de tofu
                start[21] = 'c' //Garra Spectrale
                start[23] = 'd' //Grito de el oso
            }
            CLASS_XELOR -> {
                start[82] = 'b' //Contre
                start[81] = 'c' //Ralentissement
                start[83] = 'd' //Aiguille
            }
            CLASS_PANDAWA -> {
                start[686] = 'b' //Picole
                start[692] = 'c' //Gueule de bosque
                start[687] = 'd' //Puño enflammé
            }
            CLASS_ENUTROF -> {
                start[51] = 'b' //Lanzar de Piece
                start[43] = 'c' //Lanzar de Pala
                start[41] = 'd' //Mochila animé
            }
            CLASS_SACRIEUR -> {
                start[432] = 'b' //Pie del Sacrieur
                start[431] = 'c' //Chatiment Osé
                start[434] = 'd' //Attirance
            }
        }
        return start
    }

    @JvmStatic
    fun getStartSorts(classID: Int): HashMap<Int, SpellGrade> {
        if (ModernSpellRegistry.hasSpellSet(classID)) {
            return ModernSpellRegistry.getStartSpells(classID)
        }

        val start: HashMap<Int, SpellGrade> = HashMap()
        when (classID) {
            CLASS_FECA -> {
                start.put(3, World.world.getSort(3)!!.getStatsByLevel(1)!!) //Ataque Naturelle
                start.put(6, World.world.getSort(6)!!.getStatsByLevel(1)!!) //Armadura Terrestre
                start.put(17, World.world.getSort(17)!!.getStatsByLevel(1)!!) //Glifo Agresivo
            }
            CLASS_SRAM -> {
                start.put(61, World.world.getSort(61)!!.getStatsByLevel(1)!!) //Sournoiserie
                start.put(72, World.world.getSort(72)!!.getStatsByLevel(1)!!) //Invisibilité
                start.put(65, World.world.getSort(65)!!.getStatsByLevel(1)!!) //Piege sournois
            }
            CLASS_ENIRIPSA -> {
                start.put(125, World.world.getSort(125)!!.getStatsByLevel(1)!!) //Palabra Prohibido
                start.put(128, World.world.getSort(128)!!.getStatsByLevel(1)!!) //Palabra de Susto
                start.put(121, World.world.getSort(121)!!.getStatsByLevel(1)!!) //Palabra Curatif
            }
            CLASS_ECAFLIP -> {
                start.put(102, World.world.getSort(102)!!.getStatsByLevel(1)!!) //Pila o Cara
                start.put(103, World.world.getSort(103)!!.getStatsByLevel(1)!!) //Suerte de ecaflip
                start.put(105, World.world.getSort(105)!!.getStatsByLevel(1)!!) //Bond del felin
            }
            CLASS_CRA -> {
                start.put(161, World.world.getSort(161)!!.getStatsByLevel(1)!!) //Fleche Mágico
                start.put(169, World.world.getSort(169)!!.getStatsByLevel(1)!!) //Fleche de Recul
                start.put(164, World.world.getSort(164)!!.getStatsByLevel(1)!!) //Fleche Empoisonnée(ex Fleche chercheuse)
            }
            CLASS_IOP -> {
                start.put(143, World.world.getSort(143)!!.getStatsByLevel(1)!!) //Intimidation
                start.put(141, World.world.getSort(141)!!.getStatsByLevel(1)!!) //Pression
                start.put(142, World.world.getSort(142)!!.getStatsByLevel(1)!!) //Bond
            }
            CLASS_SADIDA -> {
                start.put(183, World.world.getSort(183)!!.getStatsByLevel(1)!!) //Ronce
                start.put(200, World.world.getSort(200)!!.getStatsByLevel(1)!!) //Veneno Paralysant
                start.put(193, World.world.getSort(193)!!.getStatsByLevel(1)!!) //La bloqueuse
            }
            CLASS_OSAMODAS -> {
                start.put(34, World.world.getSort(34)!!.getStatsByLevel(1)!!) //Invocación de tofu
                start.put(21, World.world.getSort(21)!!.getStatsByLevel(1)!!) //Garra Spectrale
                start.put(23, World.world.getSort(23)!!.getStatsByLevel(1)!!) //Grito de el oso
            }
            CLASS_XELOR -> {
                start.put(82, World.world.getSort(82)!!.getStatsByLevel(1)!!) //Contre
                start.put(81, World.world.getSort(81)!!.getStatsByLevel(1)!!) //Ralentissement
                start.put(83, World.world.getSort(83)!!.getStatsByLevel(1)!!) //Aiguille
            }
            CLASS_PANDAWA -> {
                start.put(686, World.world.getSort(686)!!.getStatsByLevel(1)!!) //Picole
                start.put(692, World.world.getSort(692)!!.getStatsByLevel(1)!!) //Gueule de bosque
                start.put(687, World.world.getSort(687)!!.getStatsByLevel(1)!!) //Puño enflammé
            }
            CLASS_ENUTROF -> {
                start.put(51, World.world.getSort(51)!!.getStatsByLevel(1)!!) //Lanzar de Piece
                start.put(43, World.world.getSort(43)!!.getStatsByLevel(1)!!) //Lanzar de Pala
                start.put(41, World.world.getSort(41)!!.getStatsByLevel(1)!!) //Mochila animé
            }
            CLASS_SACRIEUR -> {
                start.put(432, World.world.getSort(432)!!.getStatsByLevel(1)!!) //Pie del Sacrieur
                start.put(431, World.world.getSort(431)!!.getStatsByLevel(1)!!) //Chatiment Forzado
                start.put(434, World.world.getSort(434)!!.getStatsByLevel(1)!!) //Attirance
            }
        }
        return start
    }

    @JvmStatic
    fun getSortsByClasse(classID: Int, level: Int): HashMap<Int, SpellGrade> {
        val start: HashMap<Int, SpellGrade> = HashMap()
        when (classID) {
            CLASS_FECA -> {
                if(level > 0) {
                    start.put(3, World.world.getSort(3)!!.getStatsByLevel(1)!!) //Ataque Naturelle
                    start.put(17, World.world.getSort(17)!!.getStatsByLevel(1)!!) //Glifo Agresivo
                    start.put(6, World.world.getSort(6)!!.getStatsByLevel(1)!!) //Armadura Terrestre
                } else if(level >= 3) {
                    start.put(4, World.world.getSort(4)!!.getStatsByLevel(1)!!) //Devuelve de Hechizo
                } else if(level >= 6) {
                    start.put(2, World.world.getSort(2)!!.getStatsByLevel(1)!!) //Aveuglement
                } else if(level >= 9) {
                    start.put(1, World.world.getSort(1)!!.getStatsByLevel(1)!!) //Armadura Incandescente
                } else if(level >= 13) {
                    start.put(9, World.world.getSort(9)!!.getStatsByLevel(1)!!) //Ataque Nuageuse
                } else if(level >= 17) {
                start.put(18, World.world.getSort(18)!!.getStatsByLevel(1)!!) //Armadura Aqueuse
                } else if(level >= 21) {
                start.put(20, World.world.getSort(20)!!.getStatsByLevel(1)!!) //Inmunidad
                } else if(level >= 26) {
                start.put(14, World.world.getSort(14)!!.getStatsByLevel(1)!!) //Armadura Venteuse
                } else if(level >= 31) {
                start.put(19, World.world.getSort(19)!!.getStatsByLevel(1)!!) //Bulle
                } else if(level >= 36) {
                start.put(5, World.world.getSort(5)!!.getStatsByLevel(1)!!) //Trêve
                } else if(level >= 42) {
                start.put(16, World.world.getSort(16)!!.getStatsByLevel(1)!!) //Science del Bastón
                } else if(level >= 48) {
                start.put(8, World.world.getSort(8)!!.getStatsByLevel(1)!!) //Regreso del Bastón
                } else if(level >= 54) {
                start.put(12, World.world.getSort(12)!!.getStatsByLevel(1)!!) //Glifo Aveuglement
                } else if(level >= 60) {
                start.put(11, World.world.getSort(11)!!.getStatsByLevel(1)!!) //Téléportation
                } else if(level >= 70) {
                start.put(10, World.world.getSort(10)!!.getStatsByLevel(1)!!) //Glifo Enflammée
                } else if(level >= 80) {
                start.put(7, World.world.getSort(7)!!.getStatsByLevel(1)!!) //Escudo Féca
                } else if(level >= 90) {
                start.put(15, World.world.getSort(15)!!.getStatsByLevel(1)!!) //Glifo Immobilisation
                } else if(level >= 100) {
                start.put(13, World.world.getSort(13)!!.getStatsByLevel(1)!!) //Glifo Silence
                } else if(level == 200) {
                start.put(1901, World.world.getSort(1901)!!.getStatsByLevel(1)!!) //Dopeul Féca
                }
            }
            CLASS_SRAM -> {
                if(level > 0) {
                    start.put(65, World.world.getSort(65)!!.getStatsByLevel(1)!!)
                    start.put(72, World.world.getSort(72)!!.getStatsByLevel(1)!!)
                    start.put(61, World.world.getSort(61)!!.getStatsByLevel(1)!!)
                } else if(level >= 3) {
                    start.put(66, World.world.getSort(66)!!.getStatsByLevel(1)!!)
                } else if(level >= 6) {
                    start.put(68, World.world.getSort(68)!!.getStatsByLevel(1)!!)
                } else if(level >= 9) {
                    start.put(63, World.world.getSort(63)!!.getStatsByLevel(1)!!)
                } else if(level >= 13) {
                    start.put(74, World.world.getSort(74)!!.getStatsByLevel(1)!!)
                } else if(level >= 17) {
                    start.put(64, World.world.getSort(64)!!.getStatsByLevel(1)!!)
                } else if(level >= 21) {
                    start.put(79, World.world.getSort(79)!!.getStatsByLevel(1)!!)
                } else if(level >= 26) {
                    start.put(78, World.world.getSort(14)!!.getStatsByLevel(1)!!)
                } else if(level >= 31) {
                    start.put(71, World.world.getSort(71)!!.getStatsByLevel(1)!!)
                } else if(level >= 36) {
                    start.put(62, World.world.getSort(62)!!.getStatsByLevel(1)!!)
                } else if(level >= 42) {
                    start.put(69, World.world.getSort(69)!!.getStatsByLevel(1)!!)
                } else if(level >= 48) {
                    start.put(77, World.world.getSort(77)!!.getStatsByLevel(1)!!)
                } else if(level >= 54) {
                    start.put(73, World.world.getSort(73)!!.getStatsByLevel(1)!!)
                } else if(level >= 60) {
                    start.put(67, World.world.getSort(67)!!.getStatsByLevel(1)!!)
                } else if(level >= 70) {
                    start.put(70, World.world.getSort(70)!!.getStatsByLevel(1)!!)
                } else if(level >= 80) {
                    start.put(75, World.world.getSort(75)!!.getStatsByLevel(1)!!)
                } else if(level >= 90) {
                    start.put(76, World.world.getSort(76)!!.getStatsByLevel(1)!!)
                } else if(level >= 100) {
                    start.put(80, World.world.getSort(80)!!.getStatsByLevel(1)!!)
                } else if(level == 200) {
                    start.put(1904, World.world.getSort(1904)!!.getStatsByLevel(1)!!)
                }
            }
            CLASS_ENIRIPSA -> {
                if(level > 0) {
                    start.put(125, World.world.getSort(125)!!.getStatsByLevel(1)!!)
                    start.put(128, World.world.getSort(128)!!.getStatsByLevel(1)!!)
                    start.put(121, World.world.getSort(121)!!.getStatsByLevel(1)!!)
                } else if(level >= 3) {
                    start.put(124, World.world.getSort(124)!!.getStatsByLevel(1)!!)
                } else if(level >= 6) {
                    start.put(122, World.world.getSort(122)!!.getStatsByLevel(1)!!)
                } else if(level >= 9) {
                    start.put(126, World.world.getSort(126)!!.getStatsByLevel(1)!!)
                } else if(level >= 13) {
                    start.put(127, World.world.getSort(127)!!.getStatsByLevel(1)!!)
                } else if(level >= 17) {
                    start.put(123, World.world.getSort(123)!!.getStatsByLevel(1)!!)
                } else if(level >= 21) {
                    start.put(130, World.world.getSort(130)!!.getStatsByLevel(1)!!)
                } else if(level >= 26) {
                    start.put(131, World.world.getSort(131)!!.getStatsByLevel(1)!!)
                } else if(level >= 31) {
                    start.put(132, World.world.getSort(132)!!.getStatsByLevel(1)!!)
                } else if(level >= 36) {
                    start.put(133, World.world.getSort(133)!!.getStatsByLevel(1)!!)
                } else if(level >= 42) {
                    start.put(134, World.world.getSort(134)!!.getStatsByLevel(1)!!)
                } else if(level >= 48) {
                    start.put(135, World.world.getSort(135)!!.getStatsByLevel(1)!!)
                } else if(level >= 54) {
                    start.put(129, World.world.getSort(129)!!.getStatsByLevel(1)!!)
                } else if(level >= 60) {
                    start.put(136, World.world.getSort(136)!!.getStatsByLevel(1)!!)
                } else if(level >= 70) {
                    start.put(137, World.world.getSort(137)!!.getStatsByLevel(1)!!)
                } else if(level >= 80) {
                    start.put(138, World.world.getSort(138)!!.getStatsByLevel(1)!!)
                } else if(level >= 90) {
                    start.put(139, World.world.getSort(139)!!.getStatsByLevel(1)!!)
                } else if(level >= 100) {
                    start.put(140, World.world.getSort(140)!!.getStatsByLevel(1)!!)
                } else if(level == 200) {
                    start.put(1907, World.world.getSort(1907)!!.getStatsByLevel(1)!!)
                }
            }
            CLASS_ECAFLIP -> {
                if(level > 0) {
                    start.put(102, World.world.getSort(102)!!.getStatsByLevel(1)!!)
                    start.put(103, World.world.getSort(103)!!.getStatsByLevel(1)!!)
                    start.put(105, World.world.getSort(105)!!.getStatsByLevel(1)!!)
                } else if(level >= 3) {
                    start.put(109, World.world.getSort(109)!!.getStatsByLevel(1)!!)
                } else if(level >= 6) {
                    start.put(113, World.world.getSort(113)!!.getStatsByLevel(1)!!)
                } else if(level >= 9) {
                    start.put(111, World.world.getSort(111)!!.getStatsByLevel(1)!!)
                } else if(level >= 13) {
                    start.put(104, World.world.getSort(104)!!.getStatsByLevel(1)!!)
                } else if(level >= 17) {
                    start.put(119, World.world.getSort(119)!!.getStatsByLevel(1)!!)
                } else if(level >= 21) {
                    start.put(101, World.world.getSort(101)!!.getStatsByLevel(1)!!)
                } else if(level >= 26) {
                    start.put(107, World.world.getSort(107)!!.getStatsByLevel(1)!!)
                } else if(level >= 31) {
                    start.put(116, World.world.getSort(116)!!.getStatsByLevel(1)!!)
                } else if(level >= 36) {
                    start.put(106, World.world.getSort(106)!!.getStatsByLevel(1)!!)
                } else if(level >= 42) {
                    start.put(117, World.world.getSort(117)!!.getStatsByLevel(1)!!)
                } else if(level >= 48) {
                    start.put(108, World.world.getSort(108)!!.getStatsByLevel(1)!!)
                } else if(level >= 54) {
                    start.put(115, World.world.getSort(115)!!.getStatsByLevel(1)!!)
                } else if(level >= 60) {
                    start.put(118, World.world.getSort(118)!!.getStatsByLevel(1)!!)
                } else if(level >= 70) {
                    start.put(110, World.world.getSort(110)!!.getStatsByLevel(1)!!)
                } else if(level >= 80) {
                    start.put(112, World.world.getSort(112)!!.getStatsByLevel(1)!!)
                } else if(level >= 90) {
                    start.put(114, World.world.getSort(114)!!.getStatsByLevel(1)!!)
                } else if(level >= 100) {
                    start.put(120, World.world.getSort(120)!!.getStatsByLevel(1)!!)
                } else if(level == 200) {
                    start.put(1906, World.world.getSort(1906)!!.getStatsByLevel(1)!!)
                }
            }
            CLASS_CRA -> {
                if(level > 0) {
                    start.put(169, World.world.getSort(169)!!.getStatsByLevel(1)!!)
                    start.put(164, World.world.getSort(164)!!.getStatsByLevel(1)!!)
                    start.put(161, World.world.getSort(161)!!.getStatsByLevel(1)!!)
                } else if(level >= 3) {
                    start.put(163, World.world.getSort(163)!!.getStatsByLevel(1)!!)
                } else if(level >= 6) {
                    start.put(165, World.world.getSort(165)!!.getStatsByLevel(1)!!)
                } else if(level >= 9) {
                    start.put(172, World.world.getSort(172)!!.getStatsByLevel(1)!!)
                } else if(level >= 13) {
                    start.put(167, World.world.getSort(167)!!.getStatsByLevel(1)!!)
                } else if(level >= 17) {
                    start.put(168, World.world.getSort(168)!!.getStatsByLevel(1)!!)
                } else if(level >= 21) {
                    start.put(162, World.world.getSort(162)!!.getStatsByLevel(1)!!)
                } else if(level >= 26) {
                    start.put(170, World.world.getSort(170)!!.getStatsByLevel(1)!!)
                } else if(level >= 31) {
                    start.put(171, World.world.getSort(171)!!.getStatsByLevel(1)!!)
                } else if(level >= 36) {
                    start.put(166, World.world.getSort(166)!!.getStatsByLevel(1)!!)
                } else if(level >= 42) {
                    start.put(173, World.world.getSort(173)!!.getStatsByLevel(1)!!)
                } else if(level >= 48) {
                    start.put(174, World.world.getSort(174)!!.getStatsByLevel(1)!!)
                } else if(level >= 54) {
                    start.put(175, World.world.getSort(175)!!.getStatsByLevel(1)!!)
                } else if(level >= 60) {
                    start.put(176, World.world.getSort(176)!!.getStatsByLevel(1)!!)
                } else if(level >= 70) {
                    start.put(177, World.world.getSort(177)!!.getStatsByLevel(1)!!)
                } else if(level >= 80) {
                    start.put(178, World.world.getSort(178)!!.getStatsByLevel(1)!!)
                } else if(level >= 90) {
                    start.put(179, World.world.getSort(179)!!.getStatsByLevel(1)!!)
                } else if(level >= 100) {
                    start.put(180, World.world.getSort(180)!!.getStatsByLevel(1)!!)
                } else if(level == 200) {
                    start.put(1909, World.world.getSort(1909)!!.getStatsByLevel(1)!!)
                }
            }
            CLASS_IOP -> {
                if(level > 0) {
                    start.put(142, World.world.getSort(142)!!.getStatsByLevel(1)!!)
                    start.put(143, World.world.getSort(143)!!.getStatsByLevel(1)!!)
                    start.put(141, World.world.getSort(141)!!.getStatsByLevel(1)!!)
                } else if(level >= 3) {
                    start.put(144, World.world.getSort(144)!!.getStatsByLevel(1)!!)
                } else if(level >= 6) {
                    start.put(145, World.world.getSort(145)!!.getStatsByLevel(1)!!)
                } else if(level >= 9) {
                    start.put(146, World.world.getSort(146)!!.getStatsByLevel(1)!!)
                } else if(level >= 13) {
                    start.put(147, World.world.getSort(147)!!.getStatsByLevel(1)!!)
                } else if(level >= 17) {
                    start.put(148, World.world.getSort(148)!!.getStatsByLevel(1)!!)
                } else if(level >= 21) {
                    start.put(154, World.world.getSort(154)!!.getStatsByLevel(1)!!)
                } else if(level >= 26) {
                    start.put(150, World.world.getSort(150)!!.getStatsByLevel(1)!!)
                } else if(level >= 31) {
                    start.put(151, World.world.getSort(151)!!.getStatsByLevel(1)!!)
                } else if(level >= 36) {
                    start.put(155, World.world.getSort(155)!!.getStatsByLevel(1)!!)
                } else if(level >= 42) {
                    start.put(152, World.world.getSort(152)!!.getStatsByLevel(1)!!)
                } else if(level >= 48) {
                    start.put(153, World.world.getSort(153)!!.getStatsByLevel(1)!!)
                } else if(level >= 54) {
                    start.put(149, World.world.getSort(149)!!.getStatsByLevel(1)!!)
                } else if(level >= 60) {
                    start.put(156, World.world.getSort(156)!!.getStatsByLevel(1)!!)
                } else if(level >= 70) {
                    start.put(157, World.world.getSort(157)!!.getStatsByLevel(1)!!)
                } else if(level >= 80) {
                    start.put(158, World.world.getSort(158)!!.getStatsByLevel(1)!!)
                } else if(level >= 90) {
                    start.put(160, World.world.getSort(160)!!.getStatsByLevel(1)!!)
                } else if(level >= 100) {
                    start.put(159, World.world.getSort(159)!!.getStatsByLevel(1)!!)
                } else if(level == 200) {
                    start.put(1908, World.world.getSort(1908)!!.getStatsByLevel(1)!!)
                }
            }
            CLASS_SADIDA -> {
                if(level > 0) {
                    start.put(193, World.world.getSort(193)!!.getStatsByLevel(1)!!)
                    start.put(183, World.world.getSort(183)!!.getStatsByLevel(1)!!)
                    start.put(200, World.world.getSort(200)!!.getStatsByLevel(1)!!)
                } else if(level >= 3) {
                    start.put(198, World.world.getSort(198)!!.getStatsByLevel(1)!!)
                } else if(level >= 6) {
                    start.put(195, World.world.getSort(195)!!.getStatsByLevel(1)!!)
                } else if(level >= 9) {
                    start.put(182, World.world.getSort(182)!!.getStatsByLevel(1)!!)
                } else if(level >= 13) {
                    start.put(192, World.world.getSort(192)!!.getStatsByLevel(1)!!)
                } else if(level >= 17) {
                    start.put(197, World.world.getSort(197)!!.getStatsByLevel(1)!!)
                } else if(level >= 21) {
                    start.put(189, World.world.getSort(189)!!.getStatsByLevel(1)!!)
                } else if(level >= 26) {
                    start.put(181, World.world.getSort(181)!!.getStatsByLevel(1)!!)
                } else if(level >= 31) {
                    start.put(199, World.world.getSort(199)!!.getStatsByLevel(1)!!)
                } else if(level >= 36) {
                    start.put(191, World.world.getSort(191)!!.getStatsByLevel(1)!!)
                } else if(level >= 42) {
                    start.put(186, World.world.getSort(186)!!.getStatsByLevel(1)!!)
                } else if(level >= 48) {
                    start.put(196, World.world.getSort(196)!!.getStatsByLevel(1)!!)
                } else if(level >= 54) {
                    start.put(190, World.world.getSort(190)!!.getStatsByLevel(1)!!)
                } else if(level >= 60) {
                    start.put(194, World.world.getSort(194)!!.getStatsByLevel(1)!!)
                } else if(level >= 70) {
                    start.put(185, World.world.getSort(185)!!.getStatsByLevel(1)!!)
                } else if(level >= 80) {
                    start.put(184, World.world.getSort(184)!!.getStatsByLevel(1)!!)
                } else if(level >= 90) {
                    start.put(188, World.world.getSort(188)!!.getStatsByLevel(1)!!)
                } else if(level >= 100) {
                    start.put(187, World.world.getSort(187)!!.getStatsByLevel(1)!!)
                } else if(level == 200) {
                    start.put(1910, World.world.getSort(1910)!!.getStatsByLevel(1)!!)
                }
            }
            CLASS_OSAMODAS -> {
                if(level > 0) {
                    start.put(23, World.world.getSort(23)!!.getStatsByLevel(1)!!)
                    start.put(34, World.world.getSort(34)!!.getStatsByLevel(1)!!)
                    start.put(21, World.world.getSort(21)!!.getStatsByLevel(1)!!)
                } else if(level >= 3) {
                    start.put(26, World.world.getSort(26)!!.getStatsByLevel(1)!!)
                } else if(level >= 6) {
                    start.put(22, World.world.getSort(22)!!.getStatsByLevel(1)!!)
                } else if(level >= 9) {
                    start.put(35, World.world.getSort(35)!!.getStatsByLevel(1)!!)
                } else if(level >= 13) {
                    start.put(28, World.world.getSort(28)!!.getStatsByLevel(1)!!)
                } else if(level >= 17) {
                    start.put(37, World.world.getSort(37)!!.getStatsByLevel(1)!!)
                } else if(level >= 21) {
                    start.put(30, World.world.getSort(30)!!.getStatsByLevel(1)!!)
                } else if(level >= 26) {
                    start.put(27, World.world.getSort(27)!!.getStatsByLevel(1)!!)
                } else if(level >= 31) {
                    start.put(24, World.world.getSort(24)!!.getStatsByLevel(1)!!)
                } else if(level >= 36) {
                    start.put(33, World.world.getSort(33)!!.getStatsByLevel(1)!!)
                } else if(level >= 42) {
                    start.put(25, World.world.getSort(25)!!.getStatsByLevel(1)!!)
                } else if(level >= 48) {
                    start.put(38, World.world.getSort(38)!!.getStatsByLevel(1)!!)
                } else if(level >= 54) {
                    start.put(36, World.world.getSort(36)!!.getStatsByLevel(1)!!)
                } else if(level >= 60) {
                    start.put(32, World.world.getSort(32)!!.getStatsByLevel(1)!!)
                } else if(level >= 70) {
                    start.put(29, World.world.getSort(29)!!.getStatsByLevel(1)!!)
                } else if(level >= 80) {
                    start.put(39, World.world.getSort(39)!!.getStatsByLevel(1)!!)
                } else if(level >= 90) {
                    start.put(40, World.world.getSort(40)!!.getStatsByLevel(1)!!)
                } else if(level >= 100) {
                    start.put(31, World.world.getSort(31)!!.getStatsByLevel(1)!!)
                } else if(level == 200) {
                    start.put(1902, World.world.getSort(1902)!!.getStatsByLevel(1)!!)
                }
            }
            CLASS_XELOR -> {
                if(level > 0) {
                    start.put(81, World.world.getSort(81)!!.getStatsByLevel(1)!!)
                    start.put(83, World.world.getSort(83)!!.getStatsByLevel(1)!!)
                    start.put(82, World.world.getSort(82)!!.getStatsByLevel(1)!!)
                } else if(level >= 3) {
                    start.put(84, World.world.getSort(84)!!.getStatsByLevel(1)!!)
                } else if(level >= 6) {
                    start.put(100, World.world.getSort(100)!!.getStatsByLevel(1)!!)
                } else if(level >= 9) {
                    start.put(92, World.world.getSort(92)!!.getStatsByLevel(1)!!)
                } else if(level >= 13) {
                    start.put(88, World.world.getSort(88)!!.getStatsByLevel(1)!!)
                } else if(level >= 17) {
                    start.put(93, World.world.getSort(93)!!.getStatsByLevel(1)!!)
                } else if(level >= 21) {
                    start.put(85, World.world.getSort(79)!!.getStatsByLevel(1)!!)
                } else if(level >= 26) {
                    start.put(96, World.world.getSort(96)!!.getStatsByLevel(1)!!)
                } else if(level >= 31) {
                    start.put(98, World.world.getSort(98)!!.getStatsByLevel(1)!!)
                } else if(level >= 36) {
                    start.put(86, World.world.getSort(86)!!.getStatsByLevel(1)!!)
                } else if(level >= 42) {
                    start.put(89, World.world.getSort(89)!!.getStatsByLevel(1)!!)
                } else if(level >= 48) {
                    start.put(90, World.world.getSort(90)!!.getStatsByLevel(1)!!)
                } else if(level >= 54) {
                    start.put(87, World.world.getSort(87)!!.getStatsByLevel(1)!!)
                } else if(level >= 60) {
                    start.put(94, World.world.getSort(94)!!.getStatsByLevel(1)!!)
                } else if(level >= 70) {
                    start.put(99, World.world.getSort(99)!!.getStatsByLevel(1)!!)
                } else if(level >= 80) {
                    start.put(95, World.world.getSort(95)!!.getStatsByLevel(1)!!)
                } else if(level >= 90) {
                    start.put(91, World.world.getSort(91)!!.getStatsByLevel(1)!!)
                } else if(level >= 100) {
                    start.put(97, World.world.getSort(97)!!.getStatsByLevel(1)!!)
                } else if(level == 200) {
                    start.put(1905, World.world.getSort(1905)!!.getStatsByLevel(1)!!)
                }
            }
            CLASS_PANDAWA -> {
                if(level > 0) {
                    start.put(686, World.world.getSort(686)!!.getStatsByLevel(1)!!)
                    start.put(692, World.world.getSort(692)!!.getStatsByLevel(1)!!)
                    start.put(687, World.world.getSort(687)!!.getStatsByLevel(1)!!)
                } else if(level >= 3) {
                    start.put(689, World.world.getSort(689)!!.getStatsByLevel(1)!!)
                } else if(level >= 6) {
                    start.put(690, World.world.getSort(690)!!.getStatsByLevel(1)!!)
                } else if(level >= 9) {
                    start.put(691, World.world.getSort(691)!!.getStatsByLevel(1)!!)
                } else if(level >= 13) {
                    start.put(688, World.world.getSort(688)!!.getStatsByLevel(1)!!)
                } else if(level >= 17) {
                    start.put(693, World.world.getSort(693)!!.getStatsByLevel(1)!!)
                } else if(level >= 21) {
                    start.put(694, World.world.getSort(694)!!.getStatsByLevel(1)!!)
                } else if(level >= 26) {
                    start.put(695, World.world.getSort(695)!!.getStatsByLevel(1)!!)
                } else if(level >= 31) {
                    start.put(696, World.world.getSort(696)!!.getStatsByLevel(1)!!)
                } else if(level >= 36) {
                    start.put(697, World.world.getSort(697)!!.getStatsByLevel(1)!!)
                } else if(level >= 42) {
                    start.put(698, World.world.getSort(698)!!.getStatsByLevel(1)!!)
                } else if(level >= 48) {
                    start.put(699, World.world.getSort(699)!!.getStatsByLevel(1)!!)
                } else if(level >= 54) {
                    start.put(700, World.world.getSort(700)!!.getStatsByLevel(1)!!)
                } else if(level >= 60) {
                    start.put(701, World.world.getSort(701)!!.getStatsByLevel(1)!!)
                } else if(level >= 70) {
                    start.put(702, World.world.getSort(702)!!.getStatsByLevel(1)!!)
                } else if(level >= 80) {
                    start.put(703, World.world.getSort(703)!!.getStatsByLevel(1)!!)
                } else if(level >= 90) {
                    start.put(704, World.world.getSort(704)!!.getStatsByLevel(1)!!)
                } else if(level >= 100) {
                    start.put(705, World.world.getSort(705)!!.getStatsByLevel(1)!!)
                } else if(level == 200) {
                    start.put(1912, World.world.getSort(1912)!!.getStatsByLevel(1)!!)
                }
            }
            CLASS_ENUTROF -> {
                if(level > 0) {
                    start.put(51, World.world.getSort(51)!!.getStatsByLevel(1)!!)
                    start.put(41, World.world.getSort(41)!!.getStatsByLevel(1)!!)
                    start.put(43, World.world.getSort(43)!!.getStatsByLevel(1)!!)
                } else if(level >= 3) {
                    start.put(49, World.world.getSort(49)!!.getStatsByLevel(1)!!)
                } else if(level >= 6) {
                    start.put(42, World.world.getSort(42)!!.getStatsByLevel(1)!!)
                } else if(level >= 9) {
                    start.put(47, World.world.getSort(47)!!.getStatsByLevel(1)!!)
                } else if(level >= 13) {
                    start.put(48, World.world.getSort(48)!!.getStatsByLevel(1)!!)
                } else if(level >= 17) {
                    start.put(45, World.world.getSort(45)!!.getStatsByLevel(1)!!)
                } else if(level >= 21) {
                    start.put(53, World.world.getSort(53)!!.getStatsByLevel(1)!!)
                } else if(level >= 26) {
                    start.put(46, World.world.getSort(46)!!.getStatsByLevel(1)!!)
                } else if(level >= 31) {
                    start.put(52, World.world.getSort(52)!!.getStatsByLevel(1)!!)
                } else if(level >= 36) {
                    start.put(44, World.world.getSort(44)!!.getStatsByLevel(1)!!)
                } else if(level >= 42) {
                    start.put(50, World.world.getSort(50)!!.getStatsByLevel(1)!!)
                } else if(level >= 48) {
                    start.put(54, World.world.getSort(54)!!.getStatsByLevel(1)!!)
                } else if(level >= 54) {
                    start.put(55, World.world.getSort(55)!!.getStatsByLevel(1)!!)
                } else if(level >= 60) {
                    start.put(56, World.world.getSort(56)!!.getStatsByLevel(1)!!)
                } else if(level >= 70) {
                    start.put(58, World.world.getSort(58)!!.getStatsByLevel(1)!!)
                } else if(level >= 80) {
                    start.put(59, World.world.getSort(59)!!.getStatsByLevel(1)!!)
                } else if(level >= 90) {
                    start.put(57, World.world.getSort(57)!!.getStatsByLevel(1)!!)
                } else if(level >= 100) {
                    start.put(60, World.world.getSort(60)!!.getStatsByLevel(1)!!)
                } else if(level == 200) {
                    start.put(1903, World.world.getSort(1903)!!.getStatsByLevel(1)!!)
                }
            }
            CLASS_SACRIEUR -> {
                if(level > 0) {
                    start.put(431, World.world.getSort(431)!!.getStatsByLevel(1)!!)
                    start.put(432, World.world.getSort(432)!!.getStatsByLevel(1)!!)
                    start.put(434, World.world.getSort(434)!!.getStatsByLevel(1)!!)
                } else if(level >= 3) {
                    start.put(444, World.world.getSort(444)!!.getStatsByLevel(1)!!)
                } else if(level >= 6) {
                    start.put(449, World.world.getSort(449)!!.getStatsByLevel(1)!!)
                } else if(level >= 9) {
                    start.put(436, World.world.getSort(436)!!.getStatsByLevel(1)!!)
                } else if(level >= 13) {
                    start.put(437, World.world.getSort(437)!!.getStatsByLevel(1)!!)
                } else if(level >= 17) {
                    start.put(439, World.world.getSort(439)!!.getStatsByLevel(1)!!)
                } else if(level >= 21) {
                    start.put(433, World.world.getSort(433)!!.getStatsByLevel(1)!!)
                } else if(level >= 26) {
                    start.put(443, World.world.getSort(443)!!.getStatsByLevel(1)!!)
                } else if(level >= 31) {
                    start.put(440, World.world.getSort(440)!!.getStatsByLevel(1)!!)
                } else if(level >= 36) {
                    start.put(442, World.world.getSort(442)!!.getStatsByLevel(1)!!)
                } else if(level >= 42) {
                    start.put(441, World.world.getSort(441)!!.getStatsByLevel(1)!!)
                } else if(level >= 48) {
                    start.put(445, World.world.getSort(445)!!.getStatsByLevel(1)!!)
                } else if(level >= 54) {
                    start.put(438, World.world.getSort(438)!!.getStatsByLevel(1)!!)
                } else if(level >= 60) {
                    start.put(446, World.world.getSort(446)!!.getStatsByLevel(1)!!)
                } else if(level >= 70) {
                    start.put(447, World.world.getSort(447)!!.getStatsByLevel(1)!!)
                } else if(level >= 80) {
                    start.put(448, World.world.getSort(448)!!.getStatsByLevel(1)!!)
                } else if(level >= 90) {
                    start.put(435, World.world.getSort(435)!!.getStatsByLevel(1)!!)
                } else if(level >= 100) {
                    start.put(450, World.world.getSort(450)!!.getStatsByLevel(1)!!)
                } else if(level == 200) {
                    start.put(1911, World.world.getSort(1911)!!.getStatsByLevel(1)!!)
                }
            }
        }
        return start
    }

    @JvmStatic
    fun getReqPtsToBoostStatsByClassold(classID: Int, statID: Int, `val`: Int): Int {
        when (statID) {
            11 -> {
                return 1
            }
            12 -> {
                return 3
            }
            10 -> {
                when (classID) {
                    CLASS_SACRIEUR -> {
                        return 3
                    }
                    CLASS_FECA -> {
                        if (`val` < 50)
                            return 2
                        if (`val` < 150)
                            return 3
                        if (`val` < 250)
                            return 4
                        return 5
                    }
                    CLASS_XELOR -> {
                        if (`val` < 50)
                            return 2
                        if (`val` < 150)
                            return 3
                        if (`val` < 250)
                            return 4
                        return 5
                    }
                    CLASS_SRAM -> {
                        if (`val` < 100)
                            return 1
                        if (`val` < 200)
                            return 2
                        if (`val` < 300)
                            return 3
                        if (`val` < 400)
                            return 4
                        return 5
                    }
                    CLASS_OSAMODAS -> {
                        if (`val` < 50)
                            return 2
                        if (`val` < 150)
                            return 3
                        if (`val` < 250)
                            return 4
                        return 5
                    }
                    CLASS_ENIRIPSA -> {
                        if (`val` < 50)
                            return 2
                        if (`val` < 150)
                            return 3
                        if (`val` < 250)
                            return 4
                        return 5
                    }
                    CLASS_PANDAWA -> {
                        if (`val` < 50)
                            return 1
                        if (`val` < 200)
                            return 2
                        return 3
                    }
                    CLASS_SADIDA -> {
                        if (`val` < 50)
                            return 1
                        if (`val` < 250)
                            return 2
                        if (`val` < 300)
                            return 3
                        if (`val` < 400)
                            return 4
                        return 5
                    }
                    CLASS_CRA -> {
                        if (`val` < 50)
                            return 1
                        if (`val` < 150)
                            return 2
                        if (`val` < 250)
                            return 3
                        if (`val` < 350)
                            return 4
                        return 5
                    }
                    CLASS_ENUTROF -> {
                        if (`val` < 50)
                            return 1
                        if (`val` < 150)
                            return 2
                        if (`val` < 250)
                            return 3
                        if (`val` < 350)
                            return 4
                        return 5
                    }
                    CLASS_ECAFLIP -> {
                        if (`val` < 100)
                            return 1
                        if (`val` < 200)
                            return 2
                        if (`val` < 300)
                            return 3
                        if (`val` < 400)
                            return 4
                        return 5
                    }
                    CLASS_IOP -> {
                        if (`val` < 100)
                            return 1
                        if (`val` < 200)
                            return 2
                        if (`val` < 300)
                            return 3
                        if (`val` < 400)
                            return 4
                        return 5
                    }
                }
            }
            13 -> {
                when (classID) {
                    CLASS_FECA -> {
                        if (`val` < 20)
                            return 1
                        if (`val` < 40)
                            return 2
                        if (`val` < 60)
                            return 3
                        if (`val` < 80)
                            return 4
                        return 5
                    }
                    CLASS_XELOR -> {
                        if (`val` < 20)
                            return 1
                        if (`val` < 40)
                            return 2
                        if (`val` < 60)
                            return 3
                        if (`val` < 80)
                            return 4
                        return 5
                    }
                    CLASS_SACRIEUR -> {
                        return 3
                    }
                    CLASS_SRAM -> {
                        if (`val` < 20)
                            return 1
                        if (`val` < 40)
                            return 2
                        if (`val` < 60)
                            return 3
                        if (`val` < 80)
                            return 4
                        return 5
                    }
                    CLASS_SADIDA -> {
                        if (`val` < 100)
                            return 1
                        if (`val` < 200)
                            return 2
                        if (`val` < 300)
                            return 3
                        if (`val` < 400)
                            return 4
                        return 5
                    }
                    CLASS_PANDAWA -> {
                        if (`val` < 50)
                            return 1
                        if (`val` < 200)
                            return 2
                        return 3
                    }
                    CLASS_IOP -> {
                        if (`val` < 20)
                            return 1
                        if (`val` < 40)
                            return 2
                        if (`val` < 60)
                            return 3
                        if (`val` < 80)
                            return 4
                        return 5
                    }
                    CLASS_ENUTROF -> {
                        if (`val` < 100)
                            return 1
                        if (`val` < 150)
                            return 2
                        if (`val` < 230)
                            return 3
                        if (`val` < 330)
                            return 4
                        return 5
                    }
                    CLASS_OSAMODAS -> {
                        if (`val` < 100)
                            return 1
                        if (`val` < 200)
                            return 2
                        if (`val` < 300)
                            return 3
                        if (`val` < 400)
                            return 4
                        return 5
                    }
                    CLASS_ECAFLIP -> {
                        if (`val` < 20)
                            return 1
                        if (`val` < 40)
                            return 2
                        if (`val` < 60)
                            return 3
                        if (`val` < 80)
                            return 4
                        return 5
                    }
                    CLASS_ENIRIPSA -> {
                        if (`val` < 20)
                            return 1
                        if (`val` < 40)
                            return 2
                        if (`val` < 60)
                            return 3
                        if (`val` < 80)
                            return 4
                        return 5
                    }
                    CLASS_CRA -> {
                        if (`val` < 20)
                            return 1
                        if (`val` < 40)
                            return 2
                        if (`val` < 60)
                            return 3
                        if (`val` < 80)
                            return 4
                        return 5
                    }
                }
            }
            14 -> {
                when (classID) {
                    CLASS_FECA -> {
                        if (`val` < 20)
                            return 1
                        if (`val` < 40)
                            return 2
                        if (`val` < 60)
                            return 3
                        if (`val` < 80)
                            return 4
                        return 5
                    }
                    CLASS_XELOR -> {
                        if (`val` < 20)
                            return 1
                        if (`val` < 40)
                            return 2
                        if (`val` < 60)
                            return 3
                        if (`val` < 80)
                            return 4
                        return 5
                    }
                    CLASS_SACRIEUR -> {
                        return 3
                    }
                    CLASS_SRAM -> {
                        if (`val` < 100)
                            return 1
                        if (`val` < 200)
                            return 2
                        if (`val` < 300)
                            return 3
                        if (`val` < 400)
                            return 4
                        return 5
                    }
                    CLASS_SADIDA -> {
                        if (`val` < 20)
                            return 1
                        if (`val` < 40)
                            return 2
                        if (`val` < 60)
                            return 3
                        if (`val` < 80)
                            return 4
                        return 5
                    }
                    CLASS_PANDAWA -> {
                        if (`val` < 50)
                            return 1
                        if (`val` < 200)
                            return 2
                        return 3
                    }
                    CLASS_ENIRIPSA -> {
                        if (`val` < 20)
                            return 1
                        if (`val` < 40)
                            return 2
                        if (`val` < 60)
                            return 3
                        if (`val` < 80)
                            return 4
                        return 5
                    }
                    CLASS_IOP -> {
                        if (`val` < 20)
                            return 1
                        if (`val` < 40)
                            return 2
                        if (`val` < 60)
                            return 3
                        if (`val` < 80)
                            return 4
                        return 5
                    }
                    CLASS_ENUTROF -> {
                        if (`val` < 20)
                            return 1
                        if (`val` < 40)
                            return 2
                        if (`val` < 60)
                            return 3
                        if (`val` < 80)
                            return 4
                        return 5
                    }
                    CLASS_ECAFLIP -> {
                        if (`val` < 50)
                            return 1
                        if (`val` < 100)
                            return 2
                        if (`val` < 150)
                            return 3
                        if (`val` < 200)
                            return 4
                        return 5
                    }
                    CLASS_CRA -> {
                        if (`val` < 50)
                            return 1
                        if (`val` < 100)
                            return 2
                        if (`val` < 150)
                            return 3
                        if (`val` < 200)
                            return 4
                        return 5
                    }
                    CLASS_OSAMODAS -> {
                        if (`val` < 20)
                            return 1
                        if (`val` < 40)
                            return 2
                        if (`val` < 60)
                            return 3
                        if (`val` < 80)
                            return 4
                        return 5
                    }
                }
            }
            15 -> {
                when (classID) {
                    CLASS_XELOR -> {
                        if (`val` < 100)
                            return 1
                        if (`val` < 200)
                            return 2
                        if (`val` < 300)
                            return 3
                        if (`val` < 400)
                            return 4
                        return 5
                    }
                    CLASS_FECA -> {
                        if (`val` < 100)
                            return 1
                        if (`val` < 200)
                            return 2
                        if (`val` < 300)
                            return 3
                        if (`val` < 400)
                            return 4
                        return 5
                    }
                    CLASS_SACRIEUR -> {
                        return 3
                    }
                    CLASS_SRAM -> {
                        if (`val` < 50)
                            return 2
                        if (`val` < 150)
                            return 3
                        if (`val` < 250)
                            return 4
                        return 5
                    }
                    CLASS_SADIDA -> {
                        if (`val` < 100)
                            return 1
                        if (`val` < 200)
                            return 2
                        if (`val` < 300)
                            return 3
                        if (`val` < 400)
                            return 4
                        return 5
                    }
                    CLASS_ENUTROF -> {
                        if (`val` < 20)
                            return 1
                        if (`val` < 60)
                            return 2
                        if (`val` < 100)
                            return 3
                        if (`val` < 140)
                            return 4
                        return 5
                    }
                    CLASS_PANDAWA -> {
                        if (`val` < 50)
                            return 1
                        if (`val` < 200)
                            return 2
                        return 3
                    }
                    CLASS_IOP -> {
                        if (`val` < 20)
                            return 1
                        if (`val` < 40)
                            return 2
                        if (`val` < 60)
                            return 3
                        if (`val` < 80)
                            return 4
                        return 5
                    }
                    CLASS_ENIRIPSA -> {
                        if (`val` < 100)
                            return 1
                        if (`val` < 200)
                            return 2
                        if (`val` < 300)
                            return 3
                        if (`val` < 400)
                            return 4
                        return 5
                    }
                    CLASS_CRA -> {
                        if (`val` < 50)
                            return 1
                        if (`val` < 150)
                            return 2
                        if (`val` < 250)
                            return 3
                        if (`val` < 350)
                            return 4
                        return 5
                    }
                    CLASS_OSAMODAS -> {
                        if (`val` < 100)
                            return 1
                        if (`val` < 200)
                            return 2
                        if (`val` < 300)
                            return 3
                        if (`val` < 400)
                            return 4
                        return 5
                    }
                    CLASS_ECAFLIP -> {
                        if (`val` < 20)
                            return 1
                        if (`val` < 40)
                            return 2
                        if (`val` < 60)
                            return 3
                        if (`val` < 80)
                            return 4
                        return 5
                    }
                }
            }
        }
        return 5
    }

    @JvmStatic
    fun getReqPtsToBoostStatsByClass(classID: Int, statID: Int, `val`: Int): Int {
        when ((statID).toInt()) {
            11 -> {
                return 1
            }
            12 -> {
                return 1
            }
            10 -> {
                return 1
            }
            13 -> {
                return 1
            }
            14 -> {
                return 1
            }
            15 -> {
                return 1
            }
        }
        return 5
    }

    @JvmStatic
    fun getTipoGrupoMob(id: Int): Monster.TipoGrupo {
        when ((id).toInt()) {
            -1 -> return Monster.TipoGrupo.FIJO
            0 -> return Monster.TipoGrupo.NORMAL
            1 -> return Monster.TipoGrupo.SOLO_UNA_PELEA
            2 -> return Monster.TipoGrupo.HASTA_QUE_MUERA
        }
        return Monster.TipoGrupo.FIJO
    }

    @JvmStatic
    fun onLevelUpSpells(perso: Player, lvl: Int) {
        onLevelUpSpells(perso, lvl, perso.getClasse(), true)
    }

    @JvmStatic
    fun onLevelUpSpells(perso: Player, lvl: Int, classId: Int, save: Boolean) {
        if (ModernSpellRegistry.hasSpellSet(classId)) {
            ModernSpellRegistry.onLevelUp(perso, lvl, classId, save)
            return
        }

        when (classId) {
            CLASS_FECA -> {
                if (lvl == 3)
                    perso.learnSpell(4, 1, save, false, false) //Devuelve de hechizo
                if (lvl == 6)
                    perso.learnSpell(2, 1, save, false, false) //Aveuglement
                if (lvl == 9)
                    perso.learnSpell(1, 1, save, false, false) //Armadura Incandescente
                if (lvl == 13)
                    perso.learnSpell(9, 1, save, false, false) //Ataque nuageuse
                if (lvl == 17)
                    perso.learnSpell(18, 1, save, false, false) //Armadura Aqueuse
                if (lvl == 21)
                    perso.learnSpell(20, 1, save, false, false) //Inmunidad
                if (lvl == 26)
                    perso.learnSpell(14, 1, save, false, false) //Armadura Venteuse
                if (lvl == 31)
                    perso.learnSpell(19, 1, save, false, false) //Bulle
                if (lvl == 36)
                    perso.learnSpell(5, 1, save, false, false) //Tréve
                if (lvl == 42)
                    perso.learnSpell(16, 1, save, false, false) //Science del béton
                if (lvl == 48)
                    perso.learnSpell(8, 1, save, false, false) // falseur del béton
                if (lvl == 54)
                    perso.learnSpell(12, 1, save, false, false) //glifo de Aveuglement
                if (lvl == 60)
                    perso.learnSpell(11, 1, save, false, false) //Téléportation
                if (lvl == 70)
                    perso.learnSpell(10, 1, save, false, false) //Glifo Enflammé
                if (lvl == 80)
                    perso.learnSpell(7, 1, save, false, false) //Escudo Féca
                if (lvl == 90)
                    perso.learnSpell(15, 1, save, false, false) //Glifo de Immobilisation
                if (lvl == 100)
                    perso.learnSpell(13, 1, save, false, false) //Glifo de Silence
                if (lvl == 200)
                    perso.learnSpell(1901, 1, save, false, false) //Invocación de Dopeul Féca

            }
            CLASS_OSAMODAS -> {
                if (lvl == 3)
                    perso.learnSpell(26, 1, save, false, false) //Bendición Animale
                if (lvl == 6)
                    perso.learnSpell(22, 1, save, false, false) //Déplacement Félin
                if (lvl == 9)
                    perso.learnSpell(35, 1, save, false, false) //Invocación de Bouftou
                if (lvl == 13)
                    perso.learnSpell(28, 1, save, false, false) //Sapo
                if (lvl == 17)
                    perso.learnSpell(37, 1, save, false, false) //Invocación de Prespic
                if (lvl == 21)
                    perso.learnSpell(30, 1, save, false, false) //Fouet
                if (lvl == 26)
                    perso.learnSpell(27, 1, save, false, false) //Piqére Motivante
                if (lvl == 31)
                    perso.learnSpell(24, 1, save, false, false) //Cuervo
                if (lvl == 36)
                    perso.learnSpell(33, 1, save, false, false) //Garra Cinglante
                if (lvl == 42)
                    perso.learnSpell(25, 1, save, false, false) //Curación Animal
                if (lvl == 48)
                    perso.learnSpell(38, 1, save, false, false) //Invocación de Jabalí
                if (lvl == 54)
                    perso.learnSpell(36, 1, save, false, false) //Frappe del Craqueleur
                if (lvl == 60)
                    perso.learnSpell(32, 1, save, false, false) //Resistencia Naturelle
                if (lvl == 70)
                    perso.learnSpell(29, 1, save, false, false) //Crocs del Mulou
                if (lvl == 80)
                    perso.learnSpell(39, 1, save, false, false) //Invocación de Bwork Mago
                if (lvl == 90)
                    perso.learnSpell(40, 1, save, false, false) //Invocación de Craqueleur
                if (lvl == 100)
                    perso.learnSpell(31, 1, save, false, false) //Invocación de Dragonnet Rojo
                if (lvl == 200)
                    perso.learnSpell(1902, 1, save, false, false) //Invocación de Dopeul Osamodas

            }
            CLASS_ENUTROF -> {
                if (lvl == 3)
                    perso.learnSpell(49, 1, save, false, false) //Pala Fantomatique
                if (lvl == 6)
                    perso.learnSpell(42, 1, save, false, false) //Suerte
                if (lvl == 9)
                    perso.learnSpell(47, 1, save, false, false) //Boéte de Pandore
                if (lvl == 13)
                    perso.learnSpell(48, 1, save, false, false) //Remblai
                if (lvl == 17)
                    perso.learnSpell(45, 1, save, false, false) //Clave Réductrice
                if (lvl == 21)
                    perso.learnSpell(53, 1, save, false, false) //Fuerza de el Age
                if (lvl == 26)
                    perso.learnSpell(46, 1, save, false, false) //Désinvocation
                if (lvl == 31)
                    perso.learnSpell(52, 1, save, false, false) //Cupidité
                if (lvl == 36)
                    perso.learnSpell(44, 1, save, false, false) //Roulage de Pala
                if (lvl == 42)
                    perso.learnSpell(50, 1, save, false, false) //Maladresse
                if (lvl == 48)
                    perso.learnSpell(54, 1, save, false, false) //Maladresse de Masa
                if (lvl == 54)
                    perso.learnSpell(55, 1, save, false, false) //Accélération
                if (lvl == 60)
                    perso.learnSpell(56, 1, save, false, false) //Pala del Juicio
                if (lvl == 70)
                    perso.learnSpell(58, 1, save, false, false) //Pala Massacrante
                if (lvl == 80)
                    perso.learnSpell(59, 1, save, false, false) //Corruption
                if (lvl == 90)
                    perso.learnSpell(57, 1, save, false, false) //Pala Animée
                if (lvl == 100)
                    perso.learnSpell(60, 1, save, false, false) //Cofre Animé
                if (lvl == 200)
                    perso.learnSpell(1903, 1, save, false, false) //Invocación de Dopeul Enutrof

            }
            CLASS_SRAM -> {
                if (lvl == 3)
                    perso.learnSpell(66, 1, save, false, false) //Veneno insidieux
                if (lvl == 6)
                    perso.learnSpell(68, 1, save, false, false) //Fourvoiement
                if (lvl == 9)
                    perso.learnSpell(63, 1, save, false, false) //Coup Sournois
                if (lvl == 13)
                    perso.learnSpell(74, 1, save, false, false) //Doble
                if (lvl == 17)
                    perso.learnSpell(64, 1, save, false, false) //Marcaje
                if (lvl == 21)
                    perso.learnSpell(79, 1, save, false, false) //Piége de Masa
                if (lvl == 26)
                    perso.learnSpell(78, 1, save, false, false) //Invisibilité de otros
                if (lvl == 31)
                    perso.learnSpell(71, 1, save, false, false) //Piége Envenenado
                if (lvl == 36)
                    perso.learnSpell(62, 1, save, false, false) //Concentration de Chakra
                if (lvl == 42)
                    perso.learnSpell(69, 1, save, false, false) //Piége de Immobilisation
                if (lvl == 48)
                    perso.learnSpell(77, 1, save, false, false) //Piége de Silence
                if (lvl == 54)
                    perso.learnSpell(73, 1, save, false, false) //Piége répulsif
                if (lvl == 60)
                    perso.learnSpell(67, 1, save, false, false) //Miedo
                if (lvl == 70)
                    perso.learnSpell(70, 1, save, false, false) //Estafa
                if (lvl == 80)
                    perso.learnSpell(75, 1, save, false, false) //Pulsion de Chakra
                if (lvl == 90)
                    perso.learnSpell(76, 1, save, false, false) //Ataque Mortal
                if (lvl == 100)
                    perso.learnSpell(80, 1, save, false, false) //Piége Mortal
                if (lvl == 200)
                    perso.learnSpell(1904, 1, save, false, false) //Invocación de Dopeul Sram

            }
            CLASS_XELOR -> {
                if (lvl == 3)
                    perso.learnSpell(84, 1, save, false, false) //Gelure
                if (lvl == 6)
                    perso.learnSpell(100, 1, save, false, false) //Sablier de Xélor
                if (lvl == 9)
                    perso.learnSpell(92, 1, save, false, false) //Radio Oscuro
                if (lvl == 13)
                    perso.learnSpell(88, 1, save, false, false) //Téléportation
                if (lvl == 17)
                    perso.learnSpell(93, 1, save, false, false) //Flétrissement
                if (lvl == 21)
                    perso.learnSpell(85, 1, save, false, false) //Flou
                if (lvl == 26)
                    perso.learnSpell(96, 1, save, false, false) //Poussiére Temporelle
                if (lvl == 31)
                    perso.learnSpell(98, 1, save, false, false) //Vuelo del Tiempo
                if (lvl == 36)
                    perso.learnSpell(86, 1, save, false, false) //Aiguille Chercheuse
                if (lvl == 42)
                    perso.learnSpell(89, 1, save, false, false) //Dévouement
                if (lvl == 48)
                    perso.learnSpell(90, 1, save, false, false) //Huida
                if (lvl == 54)
                    perso.learnSpell(87, 1, save, false, false) //Démotivation
                if (lvl == 60)
                    perso.learnSpell(94, 1, save, false, false) //Protección Aveuglante
                if (lvl == 70)
                    perso.learnSpell(99, 1, save, false, false) //Momification
                if (lvl == 80)
                    perso.learnSpell(95, 1, save, false, false) //Horloge
                if (lvl == 90)
                    perso.learnSpell(91, 1, save, false, false) //Frappe de Xélor
                if (lvl == 100)
                    perso.learnSpell(97, 1, save, false, false) //Cadran de Xélor
                if (lvl == 200)
                    perso.learnSpell(1905, 1, save, false, false) //Invocación de Dopeul Xélor

            }
            CLASS_ECAFLIP -> {
                if (lvl == 3)
                    perso.learnSpell(109, 1, save, false, false) //Bluff
                if (lvl == 6)
                    perso.learnSpell(113, 1, save, false, false) //Perception
                if (lvl == 9)
                    perso.learnSpell(111, 1, save, false, false) //Contrecoup
                if (lvl == 13)
                    perso.learnSpell(104, 1, save, false, false) //Tréfle
                if (lvl == 17)
                    perso.learnSpell(119, 1, save, false, false) //Todo o nada
                if (lvl == 21)
                    perso.learnSpell(101, 1, save, false, false) //Roulette
                if (lvl == 26)
                    perso.learnSpell(107, 1, save, false, false) //Topkaj
                if (lvl == 31)
                    perso.learnSpell(116, 1, save, false, false) //Lengua Répeuse
                if (lvl == 36)
                    perso.learnSpell(106, 1, save, false, false) //Roue de la Fortuna
                if (lvl == 42)
                    perso.learnSpell(117, 1, save, false, false) //Garra Invocatrice
                if (lvl == 48)
                    perso.learnSpell(108, 1, save, false, false) //Espíritu Félin
                if (lvl == 54)
                    perso.learnSpell(115, 1, save, false, false) //Odorat
                if (lvl == 60)
                    perso.learnSpell(118, 1, save, false, false) //Réflexes
                if (lvl == 70)
                    perso.learnSpell(110, 1, save, false, false) //Garra Joueuse
                if (lvl == 80)
                    perso.learnSpell(112, 1, save, false, false) //Garra de Ceangal
                if (lvl == 90)
                    perso.learnSpell(114, 1, save, false, false) //Rekop
                if (lvl == 100)
                    perso.learnSpell(120, 1, save, false, false) //Destino de Ecaflip
                if (lvl == 200)
                    perso.learnSpell(1906, 1, save, false, false) //Invocación de Dopeul Ecaflip

            }
            CLASS_ENIRIPSA -> {
                if (lvl == 3)
                    perso.learnSpell(124, 1, save, false, false) //Palabra Soignant
                if (lvl == 6)
                    perso.learnSpell(122, 1, save, false, false) //Palabra Blessant
                if (lvl == 9)
                    perso.learnSpell(126, 1, save, false, false) //Palabra Stimulant
                if (lvl == 13)
                    perso.learnSpell(127, 1, save, false, false) //Palabra de Prévention
                if (lvl == 17)
                    perso.learnSpell(123, 1, save, false, false) //Palabra Drainant
                if (lvl == 21)
                    perso.learnSpell(130, 1, save, false, false) //Palabra Revitalisant
                if (lvl == 26)
                    perso.learnSpell(131, 1, save, false, false) //Palabra de Regeneración
                if (lvl == 31)
                    perso.learnSpell(132, 1, save, false, false) //Palabra de Epine
                if (lvl == 36)
                    perso.learnSpell(133, 1, save, false, false) //Palabra de Jouvence
                if (lvl == 42)
                    perso.learnSpell(134, 1, save, false, false) //Palabra Vampirique
                if (lvl == 48)
                    perso.learnSpell(135, 1, save, false, false) //Palabra de Sacrificio
                if (lvl == 54)
                    perso.learnSpell(129, 1, save, false, false) //Palabra de Amitié
                if (lvl == 60)
                    perso.learnSpell(136, 1, save, false, false) //Palabra de Immobilisation
                if (lvl == 70)
                    perso.learnSpell(137, 1, save, false, false) //Palabra de Envol
                if (lvl == 80)
                    perso.learnSpell(138, 1, save, false, false) //Palabra de Silence
                if (lvl == 90)
                    perso.learnSpell(139, 1, save, false, false) //Palabra de Altruismo
                if (lvl == 100)
                    perso.learnSpell(140, 1, save, false, false) //Palabra de Reconstitution
                if (lvl == 200)
                    perso.learnSpell(1907, 1, save, false, false) //Invocación de Dopeul Eniripsa

            }
            CLASS_IOP -> {
                if (lvl == 3)
                    perso.learnSpell(144, 1, save, false, false) //Compulsion
                if (lvl == 6)
                    perso.learnSpell(145, 1, save, false, false) //Epée Divine
                if (lvl == 9)
                    perso.learnSpell(146, 1, save, false, false) //Epée del Destino
                if (lvl == 13)
                    perso.learnSpell(147, 1, save, false, false) //Guide de Bravoure
                if (lvl == 17)
                    perso.learnSpell(148, 1, save, false, false) //Amplification
                if (lvl == 21)
                    perso.learnSpell(154, 1, save, false, false) //Epée Destructrice
                if (lvl == 26)
                    perso.learnSpell(150, 1, save, false, false) //Cortar
                if (lvl == 31)
                    perso.learnSpell(151, 1, save, false, false) //Aliento
                if (lvl == 36)
                    perso.learnSpell(155, 1, save, false, false) //Vitalidad
                if (lvl == 42)
                    perso.learnSpell(152, 1, save, false, false) //Epée del Juicio
                if (lvl == 48)
                    perso.learnSpell(153, 1, save, false, false) //Potencia
                if (lvl == 54)
                    perso.learnSpell(149, 1, save, false, false) //Mutilation
                if (lvl == 60)
                    perso.learnSpell(156, 1, save, false, false) //Tempéte de Potencia
                if (lvl == 70)
                    perso.learnSpell(157, 1, save, false, false) //Epée Céleste
                if (lvl == 80)
                    perso.learnSpell(158, 1, save, false, false) //Concentration
                if (lvl == 90)
                    perso.learnSpell(160, 1, save, false, false) //Epée de Iop
                if (lvl == 100)
                    perso.learnSpell(159, 1, save, false, false) //Colére de Iop
                if (lvl == 200)
                    perso.learnSpell(1908, 1, save, false, false) //Invocación de Dopeul Iop

            }
            CLASS_CRA -> {
                if (lvl == 3)
                    perso.learnSpell(163, 1, save, false, false) //Fléche Glaseada
                if (lvl == 6)
                    perso.learnSpell(165, 1, save, false, false) //Fléche enflammée
                if (lvl == 9)
                    perso.learnSpell(172, 1, save, false, false) //Tir Eloigné
                if (lvl == 13)
                    perso.learnSpell(167, 1, save, false, false) //Fléche de Expiation
                if (lvl == 17)
                    perso.learnSpell(168, 1, save, false, false) //Oeil de Topo
                if (lvl == 21)
                    perso.learnSpell(162, 1, save, false, false) //Tir Critique
                if (lvl == 26)
                    perso.learnSpell(170, 1, save, false, false) //Fléche de Immobilisation
                if (lvl == 31)
                    perso.learnSpell(171, 1, save, false, false) //Fléche Punitive
                if (lvl == 36)
                    perso.learnSpell(166, 1, save, false, false) //Tir Potente
                if (lvl == 42)
                    perso.learnSpell(173, 1, save, false, false) //Fléche Harcelante
                if (lvl == 48)
                    perso.learnSpell(174, 1, save, false, false) //Fléche Cinglante
                if (lvl == 54)
                    perso.learnSpell(176, 1, save, false, false) //Fléche Persécutrice
                if (lvl == 60)
                    perso.learnSpell(175, 1, save, false, false) //Fléche Destructrice
                if (lvl == 70)
                    perso.learnSpell(178, 1, save, false, false) //Fléche Absorbante
                if (lvl == 80)
                    perso.learnSpell(177, 1, save, false, false) //Fléche Ralentissante
                if (lvl == 90)
                    perso.learnSpell(179, 1, save, false, false) //Fléche Explosive
                if (lvl == 100)
                    perso.learnSpell(180, 1, save, false, false) //Maétrise de el Arco
                if (lvl == 200)
                    perso.learnSpell(1909, 1, save, false, false) //Invocación de Dopeul Cra

            }
            CLASS_SADIDA -> {
                if (lvl == 3)
                    perso.learnSpell(198, 1, save, false, false) //Sacrificio Poupesque
                if (lvl == 6)
                    perso.learnSpell(195, 1, save, false, false) //Lágrima
                if (lvl == 9)
                    perso.learnSpell(182, 1, save, false, false) //Invocación de la Folle
                if (lvl == 13)
                    perso.learnSpell(192, 1, save, false, false) //Ronce Apaisante
                if (lvl == 17)
                    perso.learnSpell(197, 1, save, false, false) //Potencia Sylvestre
                if (lvl == 21)
                    perso.learnSpell(189, 1, save, false, false) //Invocación de la Sacrifiée
                if (lvl == 26)
                    perso.learnSpell(181, 1, save, false, false) //Tremblement
                if (lvl == 31)
                    perso.learnSpell(199, 1, save, false, false) //Connaissance de Poupées
                if (lvl == 36)
                    perso.learnSpell(191, 1, save, false, false) //Ronce Múltiples
                if (lvl == 42)
                    perso.learnSpell(186, 1, save, false, false) //Árbol
                if (lvl == 48)
                    perso.learnSpell(196, 1, save, false, false) //Viento Envenenado
                if (lvl == 54)
                    perso.learnSpell(190, 1, save, false, false) //Invocación de la Gonflable
                if (lvl == 60)
                    perso.learnSpell(194, 1, save, false, false) //Ronces Agresivas
                if (lvl == 70)
                    perso.learnSpell(185, 1, save, false, false) //Hierba Folle
                if (lvl == 80)
                    perso.learnSpell(184, 1, save, false, false) //Fuego de Brousse
                if (lvl == 90)
                    perso.learnSpell(188, 1, save, false, false) //Ronce Insolente
                if (lvl == 100)
                    perso.learnSpell(187, 1, save, false, false) //Invocación de la Surpuissante
                if (lvl == 200)
                    perso.learnSpell(1910, 1, save, false, false) //Invocación de Dopeul Sadida

            }
            CLASS_SACRIEUR -> {
                if (lvl == 3)
                    perso.learnSpell(444, 1, save, false, false) //Dérobade
                if (lvl == 6)
                    perso.learnSpell(449, 1, save, false, false) //Desvío
                if (lvl == 9)
                    perso.learnSpell(436, 1, save, false, false) //Assaut
                if (lvl == 13)
                    perso.learnSpell(437, 1, save, false, false) //Chétiment Agile
                if (lvl == 17)
                    perso.learnSpell(439, 1, save, false, false) //Dissolution
                if (lvl == 21)
                    perso.learnSpell(433, 1, save, false, false) //Chétiment Osé
                if (lvl == 26)
                    perso.learnSpell(443, 1, save, false, false) //Chétiment Spirituel
                if (lvl == 31)
                    perso.learnSpell(440, 1, save, false, false) //Sacrificio
                if (lvl == 36)
                    perso.learnSpell(442, 1, save, false, false) //Absorption
                if (lvl == 42)
                    perso.learnSpell(441, 1, save, false, false) //Chétiment Vilatesque
                if (lvl == 48)
                    perso.learnSpell(445, 1, save, false, false) //Coopération
                if (lvl == 54)
                    perso.learnSpell(438, 1, save, false, false) //Transposition
                if (lvl == 60)
                    perso.learnSpell(446, 1, save, false, false) //Castigo
                if (lvl == 70)
                    perso.learnSpell(447, 1, save, false, false) //Furie
                if (lvl == 80)
                    perso.learnSpell(448, 1, save, false, false) //Epée Volante
                if (lvl == 90)
                    perso.learnSpell(435, 1, save, false, false) //Tansfert de Vida
                if (lvl == 100)
                    perso.learnSpell(450, 1, save, false, false) //Folie Sanguinaire
                if (lvl == 200)
                    perso.learnSpell(1911, 1, save, false, false) //Invocación de Dopeul Sacrieur

            }
            CLASS_PANDAWA -> {
                if (lvl == 3)
                    perso.learnSpell(689, 1, save, false, false) //Epouvante
                if (lvl == 6)
                    perso.learnSpell(690, 1, save, false, false) //Aliento Alcoolisé
                if (lvl == 9)
                    perso.learnSpell(691, 1, save, false, false) //Vulnerabilidad Aqueuse
                if (lvl == 13)
                    perso.learnSpell(688, 1, save, false, false) //Vulnerabilidad Incandescente
                if (lvl == 17)
                    perso.learnSpell(693, 1, save, false, false) //Karcham
                if (lvl == 21)
                    perso.learnSpell(694, 1, save, false, false) //Vulnerabilidad Venteuse
                if (lvl == 26)
                    perso.learnSpell(695, 1, save, false, false) //Estabilización
                if (lvl == 31)
                    perso.learnSpell(696, 1, save, false, false) //Chamrak
                if (lvl == 36)
                    perso.learnSpell(697, 1, save, false, false) //Vulnerabilidad Terrestre
                if (lvl == 42)
                    perso.learnSpell(698, 1, save, false, false) //Souillure
                if (lvl == 48)
                    perso.learnSpell(699, 1, save, false, false) //Leche de Bambou
                if (lvl == 54)
                    perso.learnSpell(700, 1, save, false, false) //Vague é Lame
                if (lvl == 60)
                    perso.learnSpell(701, 1, save, false, false) //Colére de Zatoéshwan
                if (lvl == 70)
                    perso.learnSpell(702, 1, save, false, false) //Flasque Explosive
                if (lvl == 80)
                    perso.learnSpell(703, 1, save, false, false) //Pandatak
                if (lvl == 90)
                    perso.learnSpell(704, 1, save, false, false) //Pandanlku
                if (lvl == 100)
                    perso.learnSpell(705, 1, save, false, false) //Enlace Spiritueux
                if (lvl == 200)
                    perso.learnSpell(1912, 1, save, false, false) //Invocación de Dopeul Pandawa
            }
        }
    }

    @JvmStatic
    fun getMountStats(color: Int, lvl: Int): Stats {
        val stats: Stats = Stats()
        when ((color).toInt()) {
            //Amande sauvage
            1 -> {
            }
            //Ebene
            3 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl / 2)
                stats.addOneStat(EffectConstant.STATS_ADD_AGIL, ((lvl / 1.25).toInt())) //100/1.25 = 80
            }
            //Rousse |
            10 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl) //100/1 = 100
            }
            //Amande
            20 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_INIT, lvl * 10) // 100*10 = 1000
            }
            //Dorada
            18 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl / 2)
                stats.addOneStat(EffectConstant.STATS_ADD_SAGE, ((lvl / 2.50).toInt())) // 100/2.50 = 40
            }
            //Rousse-Amande
            38 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_INIT, lvl * 5) // 100*5 = 500
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_CREATURE, lvl / 50) // 100/50 = 2
            }
            //Rousse-Dorada
            46 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_SAGE, lvl / 4) //100/4 = 25
            }
            //Amande-Dorada
            33 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_INIT, lvl * 5)
                stats.addOneStat(EffectConstant.STATS_ADD_SAGE, lvl / 4)
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl / 2)
                stats.addOneStat(EffectConstant.STATS_CREATURE, lvl / 100) // 100/100 = 1
            }
            //Indigo |
            17 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_CHAN, ((lvl / 1.25).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl / 2)
            }
            //Rousse-Indigo
            62 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, ((lvl * 1.50).toInt())) // 100*1.50 = 150
                stats.addOneStat(EffectConstant.STATS_ADD_CHAN, ((lvl / 1.65).toInt()))
            }
            //Rousse-Ebéne
            12 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, ((lvl * 1.50).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_AGIL, ((lvl / 1.65).toInt()))
            }
            //Amande-Indigo
            36 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_INIT, lvl * 5)
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl / 2)
                stats.addOneStat(EffectConstant.STATS_ADD_CHAN, ((lvl / 1.65).toInt()))
                stats.addOneStat(EffectConstant.STATS_CREATURE, lvl / 100)
            }
            //Púrpura | Stade 4
            19 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_FORC, ((lvl / 1.25).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl / 2)
            }
            //Orchidée
            22 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_INTE, ((lvl / 1.25).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl / 2)
            }
            //Dorada-Orchidée |
            48 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, (lvl))
                stats.addOneStat(EffectConstant.STATS_ADD_SAGE, lvl / 4)
                stats.addOneStat(EffectConstant.STATS_ADD_INTE, ((lvl / 1.65).toInt()))
            }
            //Indigo-Púrpura
            65 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, (lvl))
                stats.addOneStat(EffectConstant.STATS_ADD_CHAN, lvl / 2)
                stats.addOneStat(EffectConstant.STATS_ADD_FORC, lvl / 2)
            }
            //Marfil-Orchidée
            67 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, (lvl))
                stats.addOneStat(EffectConstant.STATS_ADD_PERDOM, lvl / 2)
                stats.addOneStat(EffectConstant.STATS_ADD_INTE, lvl / 2)
            }
            //Ebéne-Púrpura
            54 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, (lvl))
                stats.addOneStat(EffectConstant.STATS_ADD_FORC, lvl / 2)
                stats.addOneStat(EffectConstant.STATS_ADD_AGIL, lvl / 2)
            }
            //Ebéne-Orchidée
            53 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, (lvl))
                stats.addOneStat(EffectConstant.STATS_ADD_AGIL, lvl / 2)
                stats.addOneStat(EffectConstant.STATS_ADD_INTE, lvl / 2)
            }
            //Púrpura-Orchidée
            76 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, (lvl))
                stats.addOneStat(EffectConstant.STATS_ADD_INTE, lvl / 2)
                stats.addOneStat(EffectConstant.STATS_ADD_FORC, lvl / 2)
            }
            //casilla 37: Amande - Marfil | Nami-arranque
            37 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, Math.round((lvl * 40/100).toDouble()).toInt())
                stats.addOneStat(EffectConstant.STATS_ADD_PERDOM, Math.round((lvl * 40/100).toDouble()).toInt())
                stats.addOneStat(EffectConstant.STATS_ADD_INIT, ((lvl *5).toInt()))
                stats.addOneStat(EffectConstant.STATS_CREATURE, lvl / 100)
            }
            //Amande-Ebene
            34 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_INIT, lvl * 5)
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl / 2)
                stats.addOneStat(EffectConstant.STATS_ADD_AGIL, ((lvl / 1.65).toInt()))
                stats.addOneStat(EffectConstant.STATS_CREATURE, lvl / 100)
            }
            // Amande-Rousse
            44 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_SAGE, lvl / 4)
                stats.addOneStat(EffectConstant.STATS_ADD_CHAN, ((lvl / 1.65).toInt()))
            }
            // Dorada-Ebéne
            42 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_SAGE, lvl / 4)
                stats.addOneStat(EffectConstant.STATS_ADD_AGIL, ((lvl / 1.65).toInt()))
            }
            // Indigo-Ebéne
            51 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_CHAN, lvl / 2)
                stats.addOneStat(EffectConstant.STATS_ADD_AGIL, lvl / 2)
            }
            // Rousse-Púrpura
            71 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, ((lvl * 1.5).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_FORC, ((lvl / 1.65).toInt()))
            }
            // Rousse-Orchidée
            70 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, ((lvl * 1.5).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_INTE, ((lvl / 1.65).toInt()))
            }
            // Amande-Púrpura
            41 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_INIT, lvl * 5)
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl / 2)
                stats.addOneStat(EffectConstant.STATS_ADD_FORC, ((lvl / 1.65).toInt()))
                stats.addOneStat(EffectConstant.STATS_CREATURE, lvl / 100)
            }
            // Amande-Orchidée
            40 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_INIT, lvl * 5)
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl / 2)
                stats.addOneStat(EffectConstant.STATS_ADD_INTE, ((lvl / 1.65).toInt()))
                stats.addOneStat(EffectConstant.STATS_CREATURE, lvl / 100)
            }
            // Dorada-Púrpura
            49 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_SAGE, lvl / 4)
                stats.addOneStat(EffectConstant.STATS_ADD_FORC, ((lvl / 1.65).toInt()))
            }
            // Marfil
            16 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl / 2)
                stats.addOneStat(EffectConstant.STATS_ADD_PERDOM, lvl / 2)
            }
            // Turquoise
            15 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl / 2)
                stats.addOneStat(EffectConstant.STATS_ADD_PROS, ((lvl / 1.25).toInt()))
            }
            //Rousse-Marfil
            11 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl * 2) // 100*2 = 200
                stats.addOneStat(EffectConstant.STATS_ADD_PERDOM, ((lvl / 2.5).toInt())) // = 40
            }
            //Rousse-Turquoise
            69 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl * 2)
                stats.addOneStat(EffectConstant.STATS_ADD_PROS, ((lvl / 2.50).toInt()))
            }
            //Amande-Turquoise
            39 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_INIT, lvl * 5)
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl / 2)
                stats.addOneStat(EffectConstant.STATS_ADD_PROS, ((lvl / 2.50).toInt()))
                stats.addOneStat(EffectConstant.STATS_CREATURE, lvl / 100)
            }
            //Dorada-Marfil
            45 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_PERDOM, ((lvl / 2.5).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_SAGE, lvl / 4)
            }
            //Dorada-Turquoise
            47 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_PROS, ((lvl / 2.50).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_SAGE, lvl / 4)
            }
            //Indigo-Marfil
            61 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_CHAN, ((lvl / 2.50).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_PERDOM, ((lvl / 2.5).toInt()))
            }
            //Indigo-Turquoise
            63 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_CHAN, ((lvl / 1.65).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_PROS, ((lvl / 2.5).toInt()))
            }
            //Ebéne-Marfil
            9 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_AGIL, ((lvl / 2.50).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_PERDOM, ((lvl / 2.5).toInt()))
            }
            //Ebéne-Turquoise
            52 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_AGIL, ((lvl / 1.65).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_PROS, ((lvl / 2.50).toInt()))
            }
            //Púrpura-Marfil
            68 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_FORC, ((lvl / 1.65).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_PERDOM, ((lvl / 2.5).toInt()))
            }
            //Púrpura-Turquoise
            73 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_FORC, ((lvl / 1.65).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_PROS, ((lvl / 2.50).toInt()))
            }
            //Orchidée-Turquoise
            72 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_INTE, ((lvl / 1.65).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_PROS, ((lvl / 2.5).toInt()))
            }
            //Marfil-Turquoise
            66 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_PERDOM, ((lvl / 2.5).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_PROS, ((lvl / 2.50).toInt()))
            }
            // Emeraude
            21 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl * 2)
                stats.addOneStat(EffectConstant.STATS_ADD_PM, lvl / 100)
            }
            // Prune
            23 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl * 2) // 100*2 = 200
                stats.addOneStat(EffectConstant.STATS_ADD_PO, lvl / 50)
            }
            //Emeraude-Rousse
            57 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl * 3) // 100*3 = 300
                stats.addOneStat(EffectConstant.STATS_ADD_PM, lvl / 100)
            }
            //Rousse-Prune
            84 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl * 3)
                stats.addOneStat(EffectConstant.STATS_ADD_PO, lvl / 100)
            }
            //Amande-Emeraude
            35 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_PM, lvl / 100)
                stats.addOneStat(EffectConstant.STATS_CREATURE, lvl / 100)
                stats.addOneStat(EffectConstant.STATS_ADD_INIT, lvl * 5)
            }
            //Amande-Prune
            77 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl * 2)
                stats.addOneStat(EffectConstant.STATS_ADD_INIT, lvl * 5)
                stats.addOneStat(EffectConstant.STATS_ADD_PO, lvl / 100)
                stats.addOneStat(EffectConstant.STATS_CREATURE, lvl / 100)
            }
            //Dorada-Emeraude
            43 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_SAGE, lvl / 4)
                stats.addOneStat(EffectConstant.STATS_ADD_PM, lvl / 100)
            }
            //Dorada-Prune
            78 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl * 2)
                stats.addOneStat(EffectConstant.STATS_ADD_SAGE, lvl / 4)
                stats.addOneStat(EffectConstant.STATS_ADD_PO, lvl / 100)
            }
            //Indigo-Emeraude
            55 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_CHAN, ((lvl / 3.33).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_PM, lvl / 100)
            }
            //Indigo-Prune
            82 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl * 2)
                stats.addOneStat(EffectConstant.STATS_ADD_CHAN, ((lvl / 1.65).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_PO, lvl / 100)
            }
            //Ebéne-Emeraude
            50 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_AGIL, ((lvl / 3.33).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_PM, lvl / 100)
            }
            //Ebéne-Prune
            79 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl * 2)
                stats.addOneStat(EffectConstant.STATS_ADD_AGIL, ((lvl / 1.65).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_PO, lvl / 100)
            }
            //Púrpura-Emeraude
            60 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_FORC, ((lvl / 3.33).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_PM, lvl / 100)
            }
            //Púrpura-Prune
            87 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl * 2)
                stats.addOneStat(EffectConstant.STATS_ADD_FORC, ((lvl / 1.65).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_PO, lvl / 100)
            }
            //Orchidée-Emeraude
            59 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_INTE, ((lvl / 3.33).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_PM, lvl / 100)
            }
            //Orchidée-Prune
            86 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl * 2)
                stats.addOneStat(EffectConstant.STATS_ADD_INTE, ((lvl / 1.65).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_PO, lvl / 100)
            }
            //Marfil-Emeraude
            56 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_PERDOM, ((lvl / 3.33).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_PM, lvl / 100)
            }
            //Marfil-Prune
            83 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl * 2)
                stats.addOneStat(EffectConstant.STATS_ADD_PERDOM, ((lvl / 1.65).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_PO, lvl / 100)
            }
            //Turquoise-Emeraude
            58 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl)
                stats.addOneStat(EffectConstant.STATS_ADD_PROS, ((lvl / 3.33).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_PM, lvl / 100)
            }
            //Turquoise-Prune
            85 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl * 2)
                stats.addOneStat(EffectConstant.STATS_ADD_PROS, ((lvl / 1.65).toInt()))
                stats.addOneStat(EffectConstant.STATS_ADD_PO, lvl / 100)
            }
            //Emeraude-Prune
            80 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_VITA, lvl * 2)
                stats.addOneStat(EffectConstant.STATS_ADD_PM, lvl / 100)
                stats.addOneStat(EffectConstant.STATS_ADD_PO, lvl / 100)
            }
            //Armadura
            88, 75 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_PERDOM, lvl / 2)
                stats.addOneStat(EffectConstant.STATS_ADD_RP_AIR, lvl / 20)
                stats.addOneStat(EffectConstant.STATS_ADD_RP_EAU, lvl / 20)
                stats.addOneStat(EffectConstant.STATS_ADD_RP_TER, lvl / 20)
                stats.addOneStat(EffectConstant.STATS_ADD_RP_FEU, lvl / 20)
                stats.addOneStat(EffectConstant.STATS_ADD_RP_NEU, lvl / 20)
            }
            //Tabi
            90 -> {
                stats.addOneStat(EffectConstant.STATS_ADD_PERDOM, lvl / 2)
                stats.addOneStat(EffectConstant.STATS_ADD_PA, lvl / 100)
            }
            //Karnage
            91 -> {
                feature.gladiatrool.GladiaKarnage.stats(stats, lvl)
            }
            // Bouftea Maur : 5 % por élément al nivel 100, catálogo 612.
            92 -> {
                for (effect in intArrayOf(EffectConstant.STATS_ADD_RP_AIR,EffectConstant.STATS_ADD_RP_EAU,EffectConstant.STATS_ADD_RP_TER,EffectConstant.STATS_ADD_RP_FEU,EffectConstant.STATS_ADD_RP_NEU))stats.addOneStat(effect,Math.max(0,Math.min(100,lvl))/20)
            }
        }
        return stats
    }

    @JvmStatic
    fun getParchoTemplateByMountColor(color: Int): ObjectTemplate? {
        when ((color).toInt()) {
            //Ammande sauvage
            2 -> {
                return World.world.getObjTemplate(7807)
            }
            //Ebene | Página 1
            3 -> {
                return World.world.getObjTemplate(7808)
            }
            //Rousse sauvage
            4 -> {
                return World.world.getObjTemplate(7809)
            }
            //Ebene-marfil
            9 -> {
                return World.world.getObjTemplate(7810)
            }
            //Rousse
            10 -> {
                return World.world.getObjTemplate(7811)
            }
            //Marfil-Rousse
            11 -> {
                return World.world.getObjTemplate(7812)
            }
            //Ebene-rousse
            12 -> {
                return World.world.getObjTemplate(7813)
            }
            //Turquoise
            15 -> {
                return World.world.getObjTemplate(7814)
            }
            //Marfil
            16 -> {
                return World.world.getObjTemplate(7815)
            }
            //Indigo
            17 -> {
                return World.world.getObjTemplate(7816)
            }
            //Dorada
            18 -> {
                return World.world.getObjTemplate(7817)
            }
            //Púrpura
            19 -> {
                return World.world.getObjTemplate(7818)
            }
            //Amande
            20 -> {
                return World.world.getObjTemplate(7819)
            }
            //Emeraude
            21 -> {
                return World.world.getObjTemplate(7820)
            }
            //Orchidée
            22 -> {
                return World.world.getObjTemplate(7821)
            }
            //Prune
            23 -> {
                return World.world.getObjTemplate(7822)
            }
            //Amande-Dorada
            33 -> {
                return World.world.getObjTemplate(7823)
            }
            //Amande-Ebene
            34 -> {
                return World.world.getObjTemplate(7824)
            }
            //Amande-Emeraude
            35 -> {
                return World.world.getObjTemplate(7825)
            }
            //Amande-Indigo
            36 -> {
                return World.world.getObjTemplate(7826)
            }
            //Amande-Marfil
            37 -> {
                return World.world.getObjTemplate(7827)
            }
            //Amande-Rousse
            38 -> {
                return World.world.getObjTemplate(7828)
            }
            //Amande-Turquoise
            39 -> {
                return World.world.getObjTemplate(7829)
            }
            //Amande-Orchidée
            40 -> {
                return World.world.getObjTemplate(7830)
            }
            //Amande-Púrpura
            41 -> {
                return World.world.getObjTemplate(7831)
            }
            //Dorada-Ebéne
            42 -> {
                return World.world.getObjTemplate(7832)
            }
            //Dorada-Emeraude
            43 -> {
                return World.world.getObjTemplate(7833)
            }
            //Dorada-Indigo
            44 -> {
                return World.world.getObjTemplate(7834)
            }
            //Dorada-Marfil
            45 -> {
                return World.world.getObjTemplate(7835)
            }
            //Dorada-Rousse | Página 2
            46 -> {
                return World.world.getObjTemplate(7836)
            }
            //Dorada-Turquoise
            47 -> {
                return World.world.getObjTemplate(7837)
            }
            //Dorada-Orchidée
            48 -> {
                return World.world.getObjTemplate(7838)
            }
            //Dorada-Púrpura
            49 -> {
                return World.world.getObjTemplate(7839)
            }
            //Ebéne-Emeraude
            50 -> {
                return World.world.getObjTemplate(7840)
            }
            //Ebéne-Indigo
            51 -> {
                return World.world.getObjTemplate(7841)
            }
            //Ebéne-Turquoise
            52 -> {
                return World.world.getObjTemplate(7842)
            }
            //Ebéne-Orchidée
            53 -> {
                return World.world.getObjTemplate(7843)
            }
            //Ebéne-Púrpura
            54 -> {
                return World.world.getObjTemplate(7844)
            }
            //Emeraude-Indigo
            55 -> {
                return World.world.getObjTemplate(7845)
            }
            //Emeraude-Marfil
            56 -> {
                return World.world.getObjTemplate(7846)
            }
            //Emeraude-Rousse
            57 -> {
                return World.world.getObjTemplate(7847)
            }
            //Emeraude-Turquoise
            58 -> {
                return World.world.getObjTemplate(7848)
            }
            //Emeraude-Orchidée
            59 -> {
                return World.world.getObjTemplate(7849)
            }
            //Emeraude-Púrpura
            60 -> {
                return World.world.getObjTemplate(7850)
            }
            //Indigo-Marfil
            61 -> {
                return World.world.getObjTemplate(7851)
            }
            //Indigo-Rousse
            62 -> {
                return World.world.getObjTemplate(7852)
            }
            //Indigo-Turquoise
            63 -> {
                return World.world.getObjTemplate(7853)
            }
            //Indigo-Orchidée
            64 -> {
                return World.world.getObjTemplate(7854)
            }
            //Indigo-Púrpura
            65 -> {
                return World.world.getObjTemplate(7855)
            }
            //Marfil-Turquoise
            66 -> {
                return World.world.getObjTemplate(7856)
            }
            //Marfil-Ochidée
            67 -> {
                return World.world.getObjTemplate(7857)
            }
            //Marfil-Púrpura
            68 -> {
                return World.world.getObjTemplate(7858)
            }
            //Turquoise-Rousse
            69 -> {
                return World.world.getObjTemplate(7859)
            }
            //Ochidée-Rousse
            70 -> {
                return World.world.getObjTemplate(7860)
            }
            //Púrpura-Rousse
            71 -> {
                return World.world.getObjTemplate(7861)
            }
            //Turquoise-Orchidée
            72 -> {
                return World.world.getObjTemplate(7862)
            }
            //Turquoise-Púrpura
            73 -> {
                return World.world.getObjTemplate(7863)
            }
            //Dorada sauvage
            74 -> {
                return World.world.getObjTemplate(7864)
            }
            //Esqueleto
            75 -> {
                return World.world.getObjTemplate(7865)
            }
            //Orchidée-Púrpura
            76 -> {
                return World.world.getObjTemplate(7866)
            }
            //Prune-Amande
            77 -> {
                return World.world.getObjTemplate(7867)
            }
            //Prune-Dorada
            78 -> {
                return World.world.getObjTemplate(7868)
            }
            //Prune-Ebéne
            79 -> {
                return World.world.getObjTemplate(7869)
            }
            //Prune-Emeraude
            80 -> {
                return World.world.getObjTemplate(7870)
            }
            //Prune y Indigo
            82 -> {
                return World.world.getObjTemplate(7871)
            }
            //Prune-Marfil
            83 -> {
                return World.world.getObjTemplate(7872)
            }
            //Prune-Rousse
            84 -> {
                return World.world.getObjTemplate(7873)
            }
            //Prune-Turquoise
            85 -> {
                return World.world.getObjTemplate(7874)
            }
            //Prune-Orchidée
            86 -> {
                return World.world.getObjTemplate(7875)
            }
            //Prune-Púrpura
            87 -> {
                return World.world.getObjTemplate(7876)
            }
            //Armadura
            88 -> {
                return World.world.getObjTemplate(9582)
            }
            //Tabi
            90 -> {
                return World.world.getObjTemplate(12780)
            }
            //Karnage
            91 -> {
                return World.world.getObjTemplate(12827)
            }
            92 -> {
                return World.world.getObjTemplate(30403)
            }
        }
        return null
    }

    @JvmStatic
    fun getMountColorByParchoTemplate(tID: Int): Int {
        for (a in 1 until 100)
            if (getParchoTemplateByMountColor(a) != null)
                if (getParchoTemplateByMountColor(a)?.getId() == tID)
                    return a
        return -1
    }

    @JvmStatic
    fun isValidPlaceForItem(template: ObjectTemplate, place: Int): Boolean {
        if (template.getType() == ITEM_TYPE_POISSON && place == ITEM_POS_DRAGODINDE)
            return true
        when (template.getType()) {
            ITEM_TYPE_AMULETTE -> {
                if (place == ITEM_POS_AMULETTE)
                    return true
            }
            ITEM_TYPE_OBJET_VIVANT -> {
                if ((template.getId() == 9233) && (place == 7))
                    return true
                if ((template.getId() == 9234) && (place == 6))
                    return true
                if ((template.getId() == 9255) && (place == 0))
                    return true
                if ((template.getId() == 9256)
                        && ((place == 2) || (place == 4)))
                    return true
            }
            ITEM_TYPE_ARME_MAGIQUE -> {
                if (place == 1) // CaC
                    return true
            }
            ITEM_TYPE_ARC, ITEM_TYPE_BAGUETTE, ITEM_TYPE_BATON, ITEM_TYPE_DAGUES, ITEM_TYPE_EPEE, ITEM_TYPE_MARTEAU, ITEM_TYPE_PELLE, ITEM_TYPE_HACHE, ITEM_TYPE_OUTIL, ITEM_TYPE_PIOCHE, ITEM_TYPE_FAUX, ITEM_TYPE_FILET_CAPTURE -> {
                if (place == ITEM_POS_ARME)
                    return true
            }
            // Upstream 1.8.102 (Constant.java:3212): la piedra de alma vacía solo va en su casilla.
            ITEM_TYPE_PIERRE_AME -> return place == ITEM_POS_PIERRE_AME
            ITEM_TYPE_ANNEAU -> {
                if (place == ITEM_POS_ANNEAU1 || place == ITEM_POS_ANNEAU2)
                    return true
            }
            ITEM_TYPE_CEINTURE -> {
                if (place == ITEM_POS_CEINTURE)
                    return true
            }
            ITEM_TYPE_BOTTES -> {
                if (place == ITEM_POS_BOTTES)
                    return true
            }
            ITEM_TYPE_COIFFE -> {
                if (place == ITEM_POS_COIFFE)
                    return true
            }
            ITEM_TYPE_CAPE, ITEM_TYPE_SAC_DOS -> {
                if (place == ITEM_POS_CAPE)
                    return true
            }
            ITEM_TYPE_FAMILIER -> {
                if (place == ITEM_POS_FAMILIER)
                    return true
            }
            ITEM_TYPE_DOFUS -> {
                if (place == ITEM_POS_DOFUS1 || place == ITEM_POS_DOFUS2
                        || place == ITEM_POS_DOFUS3 || place == ITEM_POS_DOFUS4
                        || place == ITEM_POS_DOFUS5 || place == ITEM_POS_DOFUS6)
                    return true
            }
            ITEM_TYPE_BOUCLIER -> {
                if (place == ITEM_POS_BOUCLIER)
                    return true
            }
            //Barra de objetos : normalmente el cliente bloquea los objetos prohibidos
            ITEM_TYPE_POTION, ITEM_TYPE_PARCHO_EXP, ITEM_TYPE_BOOST_FOOD, ITEM_TYPE_PAIN, ITEM_TYPE_BIERE, ITEM_TYPE_POISSON, ITEM_TYPE_BONBON, ITEM_TYPE_COMESTI_POISSON, ITEM_TYPE_VIANDE, ITEM_TYPE_VIANDE_CONSERVEE, ITEM_TYPE_VIANDE_COMESTIBLE, ITEM_TYPE_TEINTURE, ITEM_TYPE_MAITRISE, ITEM_TYPE_BOISSON, ITEM_TYPE_PIERRE_AME_PLEINE, ITEM_TYPE_PIERRE_AME_PLEINE_BOSS, ITEM_TYPE_PIERRE_AME_PLEINE_ARCHI, ITEM_TYPE_PARCHO_RECHERCHE, ITEM_TYPE_CADEAUX, ITEM_TYPE_OBJET_ELEVAGE, ITEM_TYPE_OBJET_UTILISABLE, ITEM_TYPE_PRISME, ITEM_TYPE_FEE_ARTIFICE, ITEM_TYPE_DONS, ITEM_TYPE_PIERRE_MAGIQUE -> {
                if (place >= 35 && place <= 48)
                    return true
            }
        }
        return false
    }

    /*
     * public static boolean feedMount(int type) { for (Integer feed :
	 * Main.itemFeedMount) { if (type == feed) return true; } return false; }
	 */
    @JvmStatic
    fun tpCim(idArea: Int, perso: Player) {
        when ((idArea).toInt()) {
            45 -> {
                perso.teleport(10342.toShort(), 222)
            }
            0, 5, 29, 39, 40, 43, 44 -> {
                perso.teleport(1174.toShort(), 279)
            }
            // En el Java estos casos no tienen cuerpo y caen en el 42 (`kernel/Constant.java:3310-3321`);
            // la conversión los dejó vacíos y el fantasma no iba al cementerio en esas zonas.
            3, 4, 6, 18, 25, 27, 41, 42 -> {
                perso.teleport(8534.toShort(), 196)
            }
            2 -> {
                perso.teleport(420.toShort(), 408)
            }
            1 -> {
                perso.teleport(844.toShort(), 370)
            }
            7 -> {
                perso.teleport(4285.toShort(), 572)
            }
            8, 14, 15, 16, 32 -> {
                perso.teleport(4748.toShort(), 133)
            }
            11, 12, 13, 33 -> {
                perso.teleport(5719.toShort(), 196)
            }
            19, 22, 23 -> {
                perso.teleport(7910.toShort(), 381)
            }
            20, 21, 24 -> {
                perso.teleport(8054.toShort(), 115)
            }
            28, 34, 35, 36 -> {
                perso.teleport(9231.toShort(), 257)
            }
            30 -> {
                perso.teleport(9539.toShort(), 128)
            }
            31 -> {
                if (perso.isGhost())
                    perso.teleport(9558.toShort(), 268)
                else
                    perso.teleport(9558.toShort(), 224)
            }
            37 -> {
                perso.teleport(7796.toShort(), 433)
            }
            46 -> {
                perso.teleport(10422.toShort(), 327)
            }
            47 -> {
                perso.teleport(10590.toShort(), 302)
            }
            26 -> {
                // Constant.java:3385: el case 26 no tiene break y cae en default; se
                // reproducen los dos teleport y el personaje acaba en 8534/196.
                perso.teleport(9398.toShort(), 268)
                perso.teleport(8534.toShort(), 196)
            }
            else -> {
                perso.teleport(8534.toShort(), 196)
            }
        }
    }

    @JvmStatic
    fun isTaverne(map: GameMap): Boolean {
        when ((map.getId()).toInt()) {
            7573, 7572, 7574, 465, 463, 6064, 461, 462, 5867, 6197, 6021, 6044, 8196, 6055, 8195, 1905, 1907, 6049 -> {
                return true
            }
        }
        return false
    }

    @JvmStatic
    fun getLevelForChevalier(target: Player): Int {
        val lvl = target.getLevel()
        if (lvl <= 50)
            return 50
        if ((lvl <= 80) && (lvl > 50))
            return 80
        if ((lvl <= 110) && (lvl > 80))
            return 110
        if ((lvl <= 140) && (lvl > 110))
            return 140
        if ((lvl <= 170) && (lvl > 140))
            return 170
        if ((lvl <= 500) && (lvl > 170))
            return 200
        return 200
    }

    @JvmStatic
    fun getStatsOfCandy(id: Int, turn: Int): String {
        var a = World.world.getObjTemplate(id)!!.getStrTemplate()
        a += ",32b#64#0#" + Integer.toHexString(turn) + "#0d0+1;"
        return a
    }

    @JvmStatic
    fun getStatsOfMascotte(): String {
        var a = Integer.toHexString(148) + "#0#0#0#0d0+1,"
        a += "32b#64#0#" + Integer.toHexString(1) + "#0d0+1;"
        return a
    }

    @JvmStatic
    fun getStringColorDragodinde(color: Int): String {
        when ((color).toInt()) {
            1 -> {
                return "16772045,-1,16772045"
            }
            3 -> {
                return "1245184,393216,1245184"
            }
            6 -> {
                return "16747520,-1,16747520"
            }
            9 -> {
                return "1182992,16777200,16777200"
            }
            10 -> {
                return "16747520,-1,16747520"
            }
            11 -> {
                return "16747520,16777200,16777200"
            }
            12 -> {
                return "16747520,1703936,1774084"
            }
            15 -> {
                return "4251856,-1,4251856"
            }
            16 -> {
                return "16777200,16777200,16777200"
            }
            17 -> {
                return "4915330,-1,4915330"
            }
            18 -> {
                return "16766720,16766720,16766720"
            }
            19 -> {
                return "14423100,-1,14423100"
            }
            20 -> {
                return "16772045,-1,16772045"
            }
            21 -> {
                return "3329330,-1,3329330"
            }
            22 -> {
                return "15859954,16777200,15859954"
            }
            23 -> {
                return "14524637,-1,14524637"
            }
            33 -> {
                return "16772045,16766720,16766720"
            }
            34 -> {
                return "16772045,1245184,1245184"
            }
            35 -> {
                return "16772045,3329330,3329330"
            }
            36 -> {
                return "16772045,4915330,4915330"
            }
            37 -> {
                return "16772045,16777200,16777200"
            }
            38 -> {
                return "16772045,16747520,16747520"
            }
            39 -> {
                return "16772045,4251856,4251856"
            }
            40 -> {
                return "16772045,15859954,15859954"
            }
            41 -> {
                return "16772045,14423100,14423100"
            }
            42 -> {
                return "1245184,16766720,16766720"
            }
            43 -> {
                return "16766720,3329330,3329330"
            }
            44 -> {
                return "16766720,4915330,4915330"
            }
            45 -> {
                return "16766720,16777200,16777200"
            }
            46 -> {
                return "16766720,16747520,16747520"
            }
            47 -> {
                return "16766720,4251856,4251856"
            }
            48 -> {
                return "16766720,15859954,15859954"
            }
            49 -> {
                return "16766720,14423100,14423100"
            }
            50 -> {
                return "1245184,3329330,3329330"
            }
            51 -> {
                return "4915330,4915330,1245184"
            }
            52 -> {
                return "1245184,4251856,4251856"
            }
            53 -> {
                return "15859954,0,0"
            }
            54 -> {
                return "14423100,14423100,1245184"
            }
            55 -> {
                return "3329330,4915330,4915330"
            }
            56 -> {
                return "3329330,16777200,16777200"
            }
            57 -> {
                return "3329330,16747520,16747520"
            }
            58 -> {
                return "3329330,4251856,4251856"
            }
            59 -> {
                return "3329330,15859954,15859954"
            }
            60 -> {
                return "3329330,14423100,14423100"
            }
            61 -> {
                return "4915330,16777200,16777200"
            }
            62 -> {
                return "4915330,16747520,16747520"
            }
            63 -> {
                return "4915330,4251856,4251856"
            }
            64 -> {
                return "4915330,15859954,15859954"
            }
            65 -> {
                return "14423100,4915330,4915330"
            }
            66 -> {
                return "16777200,4251856,4251856"
            }
            67 -> {
                return "16777200,16731355,16711910"
            }
            68 -> {
                return "14423100,16777200,16777200"
            }
            69 -> {
                return "4251856,16747520,16747520"
            }
            70 -> {
                return "14315734,16747520,16747520"
            }
            71 -> {
                return "14423100,16747520,16747520"
            }
            72 -> {
                return "15859954,4251856,4251856"
            }
            73 -> {
                return "14423100,4251856,4251856"
            }
            74 -> {
                return "16766720,16766720,16766720"
            }
            76 -> {
                return "14315734,14423100,14423100"
            }
            77 -> {
                return "14524637,16772045,16772045"
            }
            78 -> {
                return "14524637,16766720,16766720"
            }
            79 -> {
                return "14524637,1245184,1245184"
            }
            80 -> {
                return "14524637,3329330,3329330"
            }
            82 -> {
                return "14524637,4915330,4915330"
            }
            83 -> {
                return "14524637,16777200,16777200"
            }
            84 -> {
                return "14524637,16747520,16747520"
            }
            85 -> {
                return "14524637,4251856,4251856"
            }
            86 -> {
                return "14524637,15859954,15859954"
            }
            87 -> {
                return "14524637,14423100,14423100"
            }
            else -> {
                return "-1,-1,-1"
            }
        }
    }

    @JvmStatic
    fun getGeneration(color: Int): Int {
        when ((color).toInt()) {
            10, 18, 20 -> {
                return 1
            }
            33, 38, 46 -> {
                return 2
            }
            3, 17 -> {
                return 3
            }
            62, 12, 36, 34, 44, 42, 51 -> {
                return 4
            }
            19, 22 -> {
                return 5
            }
            71, 70, 41, 40, 49, 48, 65, 64, 54, 53, 76 -> {
                return 6
            }
            15, 16 -> {
                return 7
            }
            11, 69, 37, 39, 45, 47, 61, 63, 9, 52, 68, 73, 67, 72, 66 -> {
                return 8
            }
            21, 23 -> {
                return 9
            }
            57, 35, 43, 50, 55, 56, 58, 59, 60, 77, 78, 79, 80, 82, 83, 84, 85, 86 -> {
                return 10
            }
            else -> {
                return 1
            }
        }
    }

    @JvmStatic
    fun colorToEtable(player: Player, mother: Mount, father: Mount): Int {
        var color1: Int = 0
        var color2: Int = 0
        var A = 0
        var B = 0
        var C = 0

        val splitM = mother.getAncestors().javaSplit(",")
        val splitF = father.getAncestors().javaSplit(",")
        var random: RandomStats<Int> = RandomStats<Int>()
        var i = 0
        for (str in splitM) {
            i++
            if(str.equals("?")) continue
            var pct = 1
            when ((i).toInt()) {
                1, 2 -> pct = 25
                3, 4, 5, 6 -> pct = 10
            }

            random.add(pct, Integer.parseInt(str))
        }

        random.add(if (random.size() == 0) 100 else 33, mother.getColor())
        color1 = random.get()
        random = RandomStats<Int>()
        i = 0
        for (str in splitF) {
            i++
            if(str.equals("?")) continue
            var pct = 1
            when ((i).toInt()) {
                1, 2 -> pct = 25
                3, 4, 5, 6 -> pct = 10
            }

            random.add(pct, Integer.parseInt(str))
        }

        random.add(if (random.size() == 0) 100 else 33, father.getColor())
        color2 = random.get()
        if(color1 == 75)
            color1 = 10
        if(color2 == 75)
            color2 = 10
        if (color1 > color2) {
            A = color2 // menos
            B = color1 // superior
        } else if (color1 <= color2) {
            A = color1 // menos
            B = color2 // superior
        }
        if (A == 10 && B == 18)
            C = 46 // Rousse y Dorada
        else if (A == 10 && B == 20)
            C = 38 // Rousse y Amande
        else if (A == 18 && B == 20)
            C = 33 // Amande y Dorada
        else if (A == 33 && B == 38)
            C = 17 // Indigo
        else if (A == 33 && B == 46)
            C = 3 // Ebène
        else if (A == 10 && B == 17)
            C = 62 // Rousse e Indigo
        else if (A == 10 && B == 3)
            C = 12 // Ebène y Rousse
        else if (A == 17 && B == 20)
            C = 36 // Amande - Indigo
        else if (A == 3 && B == 20)
            C = 34 // Amande - Ebène
        else if (A == 17 && B == 18)
            C = 44 // Dorada - Indigo
        else if (A == 3 && B == 18)
            C = 42 // Dorada - Ebène
        else if (A == 3 && B == 17)
            C = 51 // Ebène - Indigo
        else if (A == 38 && B == 51)
            C = 19 // Purpre
        else if (A == 46 && B == 51)
            C = 22 // Orchidée
        else if (A == 10 && B == 19)
            C = 71 // Purpre - Rousse
        else if (A == 10 && B == 22)
            C = 70 // Orchidée - Rousse
        else if (A == 19 && B == 20)
            C = 41 // Amande - Purpre
        else if (A == 20 && B == 22)
            C = 40 // Amande - Orchidée
        else if (A == 18 && B == 19)
            C = 49 // Dorada - Purpre
        else if (A == 18 && B == 22)
            C = 48 // Dorada - Orchidée
        else if (A == 17 && B == 19)
            C = 65 // Indigo - Purpre
        else if (A == 17 && B == 22)
            C = 64 // Indigo - Orchidée
        else if (A == 3 && B == 19)
            C = 54 // Ebène - Purpre
        else if (A == 3 && B == 22)
            C = 53 // Ebène - Orchidée
        else if (A == 19 && B == 22)
            C = 76 // Orchidée - Purpre
        else if (A == 53 && B == 76)
            C = 15 // Turquoise
        else if (A == 65 && B == 76)
            C = 16 // Marfil
        else if (A == 10 && B == 16)
            C = 11 // Marfil - Rousse
        else if (A == 10 && B == 15)
            C = 69 // Turquoise - Rousse
        else if (A == 16 && B == 20)
            C = 37 // Amande - Marfil
        else if (A == 15 && B == 20)
            C = 39 // Amande - Turquoise
        else if (A == 16 && B == 18)
            C = 45 // Dorada - Marfil
        else if (A == 15 && B == 18)
            C = 47 // Dorada - Turquoise
        else if (A == 16 && B == 17)
            C = 61 // Indigo - Marfil
        else if (A == 15 && B == 17)
            C = 63 // Indigo - Turquoise
        else if (A == 3 && B == 16)
            C = 9 // Ebène - Marfil
        else if (A == 3 && B == 15)
            C = 52 // Ebène - Turquoise
        else if (A == 16 && B == 19)
            C = 68 // Marfil - Purpre
        else if (A == 15 && B == 19)
            C = 73 // Turquoise - Purpre
        else if (A == 16 && B == 22)
            C = 67 // Marfil - Orchidée
        else if (A == 15 && B == 22)
            C = 72 // Orchidée - Turquoise
        else if (A == 15 && B == 16)
            C = 66 // Marfil - Turquoise
        else if (A == 66 && B == 68)
            C = 21 // Emeraude
        else if (A == 66 && B == 72)
            C = 23 // Prune
        else if (A == 10 && B == 21)
            C = 57 // Emeraude - Rousse
        else if (A == 20 && B == 21)
            C = 35 // Amande - Emeraude
        else if (A == 18 && B == 21)
            C = 43 // Dorada - Emeraude
        else if (A == 3 && B == 21)
            C = 50 // Ebène - Emeraude
        else if (A == 17 && B == 21)
            C = 55 // Emeraude - Indigo
        else if (A == 16 && B == 21)
            C = 56 // Emeraude - Marfil
        else if (A == 15 && B == 21)
            C = 58 // Emeraude - Turquoise
        else if (A == 21 && B == 22)
            C = 59 // Emeraude - Orchidée
        else if (A == 19 && B == 21)
            C = 60 // Emeraude - Purpre
        else if (A == 20 && B == 23)
            C = 77 // Prune - Amande
        else if (A == 18 && B == 23)
            C = 78 // Prune - Dorada
        else if (A == 3 && B == 23)
            C = 79 // Prune - Ebène
        else if (A == 21 && B == 23)
            C = 80 // Prune - Emeraude
        else if (A == 17 && B == 23)
            C = 82 // Prune - Indigo
        else if (A == 16 && B == 23)
            C = 83 // Prune - Marfil
        else if (A == 10 && B == 23)
            C = 84 // Prune - Rousse
        else if (A == 15 && B == 23)
            C = 85 // Prune - Turquoise
        else if (A == 22 && B == 23)
            C = 86 // Prune - Orchidée
        else if (A == 19 && B == 23)
            C = 87 // Prune - Purpre
        else if (A == B)
            A = B
            C = A
        if(C == 0) {

            random = RandomStats<Int>()
            i = 0
            for (str in splitF) {
                i++
                if(str.equals("?")) continue
                var pct = 1
                when ((i).toInt()) {
                    1, 2 -> pct = 25
                    3, 4, 5, 6 -> pct = 10
                }

                random.add(pct, Integer.parseInt(str))
            }
            i = 0
            for (str in splitM) {
                i++
                if(str.equals("?")) continue
                var pct = 1
                when ((i).toInt()) {
                    1, 2 -> pct = 25
                    3, 4, 5, 6 -> pct = 10
                }

                random.add(pct, Integer.parseInt(str))
            }
            C = random.get()
            //player.sendMessage("Por favor avisa al staff de que C = 0, A = " + A + ", et B = " + B + ". Valeur finale : " + C + ". Mensaje evidentemente serio.")
            return C
        }
        random = RandomStats<Int>()
        random.add(33, A)
        random.add(33, B)
        random.add(33, C)
        return random.get()
    }

    @JvmStatic
    fun getParchoByIdPets(id: Int): Int {
        when ((id).toInt()) {
            10802 -> {
                return 10806
            }
            10107 -> {
                return 10135
            }
            10106 -> {
                return 10134
            }
            9795 -> {
                return 9810
            }
            9624 -> {
                return 9685
            }
            9623 -> {
                return 9684
            }
            9620 -> {
                return 9683
            }
            9619 -> {
                return 9682
            }
            9617 -> {
                return 9675
            }
            9594 -> {
                return 9598
            }
            8693 -> {
                return 8707
            }
            8677 -> {
                return 8684
            }
            8561 -> {
                return 8564
            }
            8211 -> {
                return 8544
            }
            8155 -> {
                return 8179
            }
            8154 -> {
                return 8178
            }
            8153 -> {
                return 8175
            }
            8151 -> {
                return 8176
            }
            8000 -> {
                return 8180
            }
            7911 -> {
                return 8526
            }
            7892 -> {
                return 7896
            }
            7891 -> {
                return 7895
            }
            7714 -> {
                return 8708
            }
            7713 -> {
                return 9681
            }
            7712 -> {
                return 9680
            }
            7711 -> {
                return 9679
            }
            7710 -> {
                return 9678
            }
            7709 -> {
                return 9677
            }
            7708 -> {
                return 9676
            }
            7707 -> {
                return 9674
            }
            7706 -> {
                return 8685
            }
            7705 -> {
                return 8889
            }
            7704 -> {
                return 8888
            }
            7703 -> {
                return 8421
            }
            7524 -> {
                return 8887
            }
            7522 -> {
                return 7535
            }
            7520 -> {
                return 7533
            }
            7519 -> {
                return 7534
            }
            7518 -> {
                return 7532
            }
            7415 -> {
                return 7419
            }
            7414 -> {
                return 7418
            }
            6978 -> {
                return 7417
            }
            6716 -> {
                return 7420
            }
            2077 -> {
                return 2098
            }
            2076 -> {
                return 2101
            }
            2075 -> {
                return 2100
            }
            2074 -> {
                return 2099
            }
            1748 -> {
                return 2102
            }
            1728 -> {
                return 1735
            }
        }
        return -1
    }

    @JvmStatic
    fun getPetsByIdParcho(id: Int): Int {
        when ((id).toInt()) {
            10806 -> {
                return 10802
            }
            10135 -> {
                return 10107
            }
            10134 -> {
                return 10106
            }
            9810 -> {
                return 9795
            }
            9685 -> {
                return 9624
            }
            9684 -> {
                return 9623
            }
            9683 -> {
                return 9620
            }
            9682 -> {
                return 9619
            }
            9675 -> {
                return 9617
            }
            9598 -> {
                return 9594
            }
            8707 -> {
                return 8693
            }
            8684 -> {
                return 8677
            }
            8564 -> {
                return 8561
            }
            8544 -> {
                return 8211
            }
            8179 -> {
                return 8155
            }
            8178 -> {
                return 8154
            }
            8175 -> {
                return 8153
            }
            8176 -> {
                return 8151
            }
            8180 -> {
                return 8000
            }
            8526 -> {
                return 7911
            }
            7896 -> {
                return 7892
            }
            7895 -> {
                return 7891
            }
            8708 -> {
                return 7714
            }
            9681 -> {
                return 7713
            }
            9680 -> {
                return 7712
            }
            9679 -> {
                return 7711
            }
            9678 -> {
                return 7710
            }
            9677 -> {
                return 7709
            }
            9676 -> {
                return 7708
            }
            9674 -> {
                return 7707
            }
            8685 -> {
                return 7706
            }
            8889 -> {
                return 7705
            }
            8888 -> {
                return 7704
            }
            8421 -> {
                return 7703
            }
            8887 -> {
                return 7524
            }
            7535 -> {
                return 7522
            }
            7533 -> {
                return 7520
            }
            7534 -> {
                return 7519
            }
            7532 -> {
                return 7518
            }
            7419 -> {
                return 7415
            }
            7418 -> {
                return 7414
            }
            7417 -> {
                return 6978
            }
            7420 -> {
                return 6716
            }
            2098 -> {
                return 2077
            }
            2101 -> {
                return 2076
            }
            2100 -> {
                return 2075
            }
            2099 -> {
                return 2074
            }
            2102 -> {
                return 1748
            }
            1735 -> {
                return 1728
            }
        }
        return -1
    }

    @JvmStatic
    fun getDoplonDopeul(IDmob: Int): Int {
        when ((IDmob).toInt()) {
            168 -> {
                return 10302
            }
            165 -> {
                return 10303
            }
            166 -> {
                return 10304
            }
            162 -> {
                return 10305
            }
            160 -> {
                return 10306
            }
            167 -> {
                return 10307
            }
            161 -> {
                return 10308
            }
            2691 -> {
                return 10309
            }
            455 -> {
                return 10310
            }
            169 -> {
                return 10311
            }
            163 -> {
                return 10312
            }
            164 -> {
                return 10313
            }
        }
        return -1
    }

    @JvmStatic
    fun getIDdoplonByMapID(IDmap: Int): Int {
        when ((IDmap).toInt()) {
            6926 -> {
                return 10312
            }
            1470 -> {
                return 10305
            }
            1461 -> {
                return 10303
            }
            6949 -> {
                return 10310
            }
            1556 -> {
                return 10302
            }
            1549 -> {
                return 10307
            }
            1469 -> {
                return 10313
            }
            487 -> {
                return 10304
            }
            490 -> {
                return 10308
            }
            177 -> {
                return 10306
            }
            1466 -> {
                return 10311
            }
            8207 -> {
                return 10309
            }
        }
        return -1
    }

    @JvmStatic
    fun getArmeSoin(idArme: Int): Int {
        when ((idArme).toInt()) {
            7172 -> {
                return 100
            }
            7156 -> {
                return 80
            }
            1355 -> {
                return 42
            }
            7182 -> {
                return 100
            }
            7040 -> {
                return 10
            }
            6539 -> {
                return 80
            }
            6519 -> {
                return 23
            }
            8118 -> {
                return 30
            }
            else -> {
                return -1
            }
        }
    }

    @JvmStatic
    fun getSectionByDopeuls(id: Int): Int {
        when ((id).toInt()) {
            160 -> {
                return 1
            }
            161 -> {
                return 2
            }
            162 -> {
                return 3
            }
            163 -> {
                return 4
            }
            164 -> {
                return 5
            }
            165 -> {
                return 6
            }
            166 -> {
                return 7
            }
            167 -> {
                return 8
            }
            168 -> {
                return 9
            }
            169 -> {
                return 10
            }
            455 -> {
                return 11
            }
            2691 -> {
                return 12
            }
        }
        return -1
    }

    @JvmStatic
    fun getCertificatByDopeuls(id: Int): Int {
        when ((id).toInt()) {
            160 -> {
                return 10293
            }
            161 -> {
                return 10295
            }
            162 -> {
                return 10292
            }
            163 -> {
                return 10299
            }
            164 -> {
                return 10300
            }
            165 -> {
                return 10290
            }
            166 -> {
                return 10291
            }
            167 -> {
                return 10294
            }
            168 -> {
                return 10289
            }
            169 -> {
                return 10298
            }
            455 -> {
                return 10297
            }
            2691 -> {
                return 10296
            }
        }
        return -1
    }

    @JvmStatic
    fun isCertificatDopeuls(id: Int): Boolean {
        when ((id).toInt()) {
            10293, 10295, 10292, 10299, 10300, 10290, 10291, 10294, 10289, 10298, 10297, 10296 -> {
                return true
            }
        }
        return false
    }

    @JvmStatic
    fun getItemIdByMascotteId(id: Int): Int {
        val follower =feature.frigost.quests.QuestFollowerTemplates.gfx(id);if(follower>0)return follower
        when ((id).toInt()) {
            10118 -> {
                return 1498 //Croc blanco
            }
            10078 -> {
                return 70 //Eni Hoube
            }
            10077 -> {
                return -1 //Terra Cogita
            }
            10009 -> {
                return 90 //Xephirés
            }
            9993 -> {
                return 71 //Sabine
            }
            9096 -> {
                return 30 //Tacticien
            }
            9061 -> {
                return 40 //Exoram
            }
            8563 -> {
                return 1076 //Titi gobelait
            }
            7425 -> {
                return 1588 //Pequeña Larve Dorada
            }
            7354 -> {
                return 1264 //Zatoéshwan
            }
            7353 -> {
                return 1076 //Marzwell El Trasgo
            }
            7352 -> {
                return 1153 //Musha el Oni
            }
            7351 -> {
                return 1248 //Rok Gnorok
            }
            7350 -> {
                return 1228 //Aermyne Braco Scalptaras
            }
            7062 -> {
                return 9001 //Poochan
            }
            6876 -> {
                return 1245 //Ogivol Scarlarcin
            }
            6875 -> {
                return 1249 //Fouduglen
            }
            6874 -> {
                return 70 //Brumen Tinctorias
            }
            6873 -> {
                return 1243 //Qil Bil
            }
            6872 -> {
                return 50 //Nervoes Brakdoun
            }
            6871 -> {
                return 1247 //Frakacia Leukocytine
            }
            6870 -> {
                return 1246 //Padgref Demoél
            }
            6869 -> {
                return 9043 //Pleur Nycheuz
            }
            6832 -> {
                return -1 //Livreur de Biére
            }
            6768 -> {
                return 9001 //Soki
            }
            2272 -> {
                return 1577 //Larve Dorada
            }
            2169 -> {
                return 1205 //Raaga
            }
            2152 -> {
                return 1001 //Colonel Lyeno
            }
            2134 -> {
                return 1205 //Trof Hapyus
            }
            2132 -> {
                return 9004 //Houé Dapyus
            }
            2130 -> {
                return 1001 //Colonel Lyeno
            }
            2082 -> {
                return 1208 //Jabato
            }
        }
        return -1
    }

    @JvmStatic
    fun isIncarnationWeapon(id: Int): Boolean {
        when ((id).toInt()) {
            9544, 9545, 9546, 9547, 9548, 10133, 10127, 10126, 10125 -> {
                return true
            }
        }
        return false
    }

    @JvmStatic
    fun isTourmenteurWeapon(id: Int): Boolean {
        when ((id).toInt()) {
            9544, 9545, 9546, 9547, 9548 -> {
                return true
            }
        }
        return false
    }

    @JvmStatic
    fun isBanditsWeapon(id: Int): Boolean {
        when ((id).toInt()) {
            10133, 10127, 10126, 10125 -> {
                return true
            }
        }
        return false
    }

    @JvmStatic
    fun getSpecialSpellByClasse(classe: Int): Int {
        when (classe) {
            Constant.CLASS_FECA -> {
                return 422
            }
            Constant.CLASS_OSAMODAS -> {
                return 420
            }
            Constant.CLASS_ENUTROF -> {
                return 425
            }
            Constant.CLASS_SRAM -> {
                return 416
            }
            Constant.CLASS_XELOR -> {
                return 424
            }
            Constant.CLASS_ECAFLIP -> {
                return 412
            }
            Constant.CLASS_ENIRIPSA -> {
                return 427
            }
            Constant.CLASS_IOP -> {
                return 410
            }
            Constant.CLASS_CRA -> {
                return 418
            }
            Constant.CLASS_SADIDA -> {
                return 426
            }
            Constant.CLASS_SACRIEUR -> {
                return 421
            }
            Constant.CLASS_PANDAWA -> {
                return 423
            }
        }
        return 0
    }

    @JvmStatic
    fun isFlacGelee(id: Int): Boolean {
        when ((id).toInt()) {
            2430, 2431, 2432, 2433 -> {
                return true
            }
        }
        return false
    }

    @JvmStatic
    fun isDoplon(id: Int): Boolean {
        when ((id).toInt()) {
            10302, 10303, 10304, 10305, 10306, 10307, 10308, 10309, 10310, 10311, 10312, 10313 -> {
                return true
            }
        }
        return false
    }

    @JvmStatic
    fun isInMorphDonjon(id: Int): Boolean {
        when ((id).toInt()) {
            8716, 8718, 8719, 9121, 9122, 9123, 8979, 8980, 8981, 8982, 8983, 8984, 9716 -> {
                return true
            }
        }
        return false
    }

    @JvmStatic
    fun getOppositeStats(statsId: Int): IntArray? {
        if (statsId == 217)
            return intArrayOf(210, 211, 213, 214)
        else if (statsId == 216)
            return intArrayOf(210, 212, 213, 214)
        else if (statsId == 218)
            return intArrayOf(210, 211, 212, 214)
        else if (statsId == 219)
            return intArrayOf(210, 211, 212, 214)
        else if (statsId == 215)
            return intArrayOf(211, 212, 213, 214)
        return null
    }

    @JvmStatic
    fun getNearestCellIdUnused(player: Player): Int {
        val map = player.getCurMap()
        val width = map.getW().toInt()
        val cell = player.getCurCell()!!.getId()
        val cells = intArrayOf(cell - width, cell - width + 1, cell + width - 1, cell + width)
        var cellPosition = -1
        for (available in cells) {
            val c = map.getCase(available)
            if (c != null && c.getDroppedItem(false) == null && c.getPlayers().isEmpty() && c.isWalkable(false) && c.getObject() == null) {
                return available
            }
        }
        return -1
    }

    @JvmStatic
    fun getTrapsAnimation(spell: Int): Short {
        when ((spell).toInt()) {
            73 -> {
                return (409).toShort()
            }
            79 -> {
                return (410).toShort()
            }
            77 -> {
                return (411).toShort()
            }
            else -> {
                return (407).toShort()
            }
        }
    }

    @JvmStatic
    fun MimibioteItem(type: Int): Boolean {
        var ok = false
        when (type){
            ITEM_TYPE_CAPE, ITEM_TYPE_COIFFE, ITEM_TYPE_BOUCLIER, ITEM_TYPE_FAMILIER -> {
                ok = true
            }
        }
        return ok
    }

    @JvmStatic
    fun getParcheminMetierID(): ArrayList<Int> {
        val gemmespi: ArrayList<Int> = ArrayList()
        gemmespi.add(695)
        for (i in 713..717) {
                gemmespi.add(i)
        }
        gemmespi.add(878)
        gemmespi.add(879)
        for (i in 10382..10407) {
            gemmespi.add(i)
        }
        return gemmespi
    }

    @JvmStatic
    fun getGemmesSpritiuelsID(): ArrayList<Int> {
        val gemmespi: ArrayList<Int> = ArrayList()
        for (i in 10227..10270) {
            if (i != 10232 && i != 10243) {
                gemmespi.add(i)
            }
        }

        gemmespi.add(10278)
        gemmespi.add(10606)
        gemmespi.add(11567)
        gemmespi.add(11568)
        return gemmespi
    }

    @JvmStatic
    fun getRandomGemmesSpritiuels(): Int {
        val rand: Random = Random()
        val randomIndex = rand.nextInt(ISSPIRITGEM.size)
        val randomNum = ISSPIRITGEM.get(randomIndex)
        return randomNum
    }

    @JvmStatic
    fun isInGladiatorDonjon(id: Int): Boolean {
        when ((id).toInt()) {
            15000, 15008, 15016, 15024, 15032, 15040, 15048, 15056, 15064, 15072 -> {
                return true
            }
        }
        return false
    }

    @JvmStatic
    fun getToniques3byclasse(classeid: Int): ArrayList<Int> {
        val tonique3: ArrayList<Int> = ArrayList()
        val j = 16007+(classeid*20)
        for (i in j..(j+19)) {
            tonique3.add(i)
        }

        return tonique3
       /* when (classeid){
            Constant.CLASS_FECA -> {
                for (i in 16027..16046){
                    tonique3.add(i)
                }
            }
            Constant.CLASS_OSAMODAS -> {
                for (i in 16047..16046){
                    tonique3.add(i)
                }
                tonique3 = intArrayOf(16047,16048,16049,16050,16051,16052,16053,16054,16055,16056,16057,16058,16059,16060,16061,16062,16063,16064,16065,16066)
            }
            Constant.CLASS_ENUTROF -> {
                tonique3 = intArrayOf(16067,16068,16069,16070,16071,16072,16073,16074,16075,16076,16077,16078,16079,16080,16081,16082,16083,16084,16085,16086)
            }
            Constant.CLASS_SRAM -> {
                tonique3 = intArrayOf(16087,16088,16089,16090,16091,16092,16093,16094,16095,16096,16097,16098,16099,16100,16101,16102,16103,16104,16105,16106)
            }
            Constant.CLASS_XELOR -> {
                tonique3 = intArrayOf(16107,16108,16109,16110,16111,16112,16113,16114,16115,16116,16117,16118,16119,16120,16121,16122,16123,16124,16125,16126)
            }
            Constant.CLASS_ECAFLIP -> {
                tonique3 = intArrayOf(16127,16128,16129,16130,16131,16132,16133,16134,16135,16136,16137,16138,16139,16140,16141,16142,16143,16144,16145,16146)
            }
            Constant.CLASS_ENIRIPSA -> {
                tonique3 = intArrayOf(16147,16148,16149,16150,16151,16152,16153,16154,16155,16156,16157,16158,16159,16160,16161,16162,16163,16164,16165,16166)
            }
            Constant.CLASS_IOP -> {
                tonique3 = intArrayOf(16167,16168,16169,16170,16171,16172,16173,16174,16175,16176,16177,16178,16179,16180,16181,16182,16183,16184,16185,16186)
            }
            Constant.CLASS_CRA -> {
                tonique3 = intArrayOf(16187,16188,16189,16190,16191,16192,16193,16194,16195,16196,16197,16198,16199,16200,16201,16202,16203,16204,16205,16206)
            }
            Constant.CLASS_SADIDA -> {
                tonique3 = intArrayOf(16207,16208,16209,16210,16211,16212,16213,16214,16215,16216,16217,16218,16219,16220,16221,16222,16223,16224,16225,16226)
            }
            Constant.CLASS_SACRIEUR -> {
                tonique3 = intArrayOf(16227,16228,16229,16230,16231,16232,16233,16234,16235,16236,16237,16238,16239,16240,16241,16242,16243,16244,16245,16246)
            }
            Constant.CLASS_PANDAWA -> {
                tonique3 = intArrayOf(16247,16248,16249,16250,16251,16252,16253,16254,16255,16256,16257,16258,16259,16260,16261,16262,16263,16264,16265,16266)
            }
        }


        return tonique3;*/
    }

    @JvmStatic
    fun getStatStringbyPalier(palier: Int): String {
        when ((palier).toInt()) {
            6 -> {
                return "844#0###0d0+0,6f#1#0#0#0d0+1,7d#fa###0d0+250,7c#32###0d0+50,76#32###0d0+50,7e#32###0d0+50,7b#32###0d0+50,77#32###0d0+50,70#3###0d0+3,8a#1e###0d0+30,b2#5###0d0+5,73#3###0d0+3,d2#1###0d0+1,d5#1###0d0+1,d3#1###0d0+1,d4#1###0d0+1,d6#1###0d0+1"
            }
            8 -> {
                return "844#0###0d0+0,6f#1#0#0#0d0+1,80#1#0#0#0d0+1,7d#fa###0d0+250,7c#32###0d0+50,76#32###0d0+50,7e#32###0d0+50,7b#32###0d0+50,77#32###0d0+50,70#3###0d0+3,8a#1e###0d0+30,b2#5###0d0+5,73#3###0d0+3,d2#1###0d0+1,d5#1###0d0+1,d3#1###0d0+1,d4#1###0d0+1,d6#1###0d0+1"
            }
            10 -> {
                return "844#0###0d0+0,7d8#64#0#0#0d0+100,6f#1#0#0#0d0+1,80#1#0#0#0d0+1,7d#fa###0d0+250,7c#32###0d0+50,76#32###0d0+50,7e#32###0d0+50,7b#32###0d0+50,77#32###0d0+50,70#3###0d0+3,8a#1e###0d0+30,b2#5###0d0+5,73#3###0d0+3,d2#1###0d0+1,d5#1###0d0+1,d3#1###0d0+1,d4#1###0d0+1,d6#1###0d0+1"
            }
            else -> {
                return "844#0###0d0+0,7d#fa###0d0+250,7c#32###0d0+50,76#32###0d0+50,7e#32###0d0+50,7b#32###0d0+50,77#32###0d0+50,70#3###0d0+3,8a#1e###0d0+30,b2#5###0d0+5,73#3###0d0+3,d2#1###0d0+1,d5#1###0d0+1,d3#1###0d0+1,d4#1###0d0+1,d6#1###0d0+1"
            }
        }
    }

    @JvmStatic
    fun getClasseByMorphWeapon(MorphWeapon: Int): Int {
        val Classe = MorphWeapon-12781
        return Classe
    }

    @JvmStatic
    fun getPalierByNewMap(Mapid: Int): Int {
        when ((Mapid).toInt()) {
            12277, 15000 -> {
                return 1
            }
            15008 -> {
                return 2
            }
            15016 -> {
                return 3
            }
            15024 -> {
                return 4
            }
            15032 -> {
                return 5
            }
            15040 -> {
                return 6
            }
            15048 -> {
                return 7
            }
            15056 -> {
                return 8
            }
            15064 -> {
                return 9
            }
            15072 -> {
                return 10
            }
        }
        return 0
    }

    @JvmStatic
    fun isGladiatroolWeapon(id: Int): Boolean {
        if(id >= 12782 && id <= 12793)
            return true
        return false
    }

    @JvmStatic
    fun isToniquePos(pos: Int): Boolean {
        when (pos){
            ITEM_POS_TONIQUE_EQUILIBRAGE, ITEM_POS_TONIQUE1, ITEM_POS_TONIQUE2, ITEM_POS_TONIQUE3, ITEM_POS_TONIQUE4, ITEM_POS_TONIQUE5, ITEM_POS_TONIQUE6, ITEM_POS_TONIQUE7, ITEM_POS_TONIQUE8, ITEM_POS_TONIQUE9 -> {
            return true
            }
        }
      return false
    }

    @JvmStatic
    fun isGladiatroolMorph(id: Int): Boolean {
        if(id >= 101 && id <= 112)
            return true
        return false
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

