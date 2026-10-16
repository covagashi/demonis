/*
Versión: 1.7.0
Author: Demonis contributor
Script/File: ModernSpellRegistry.kt
Descripción: Centralise los 154 hechizos modernos, sus restricciones y su routage de ejecución audité en 1.7.0.
Ejecutar como: Servidor Game Demonis
Contexto: Kotlin / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass

import area.map.GameCase
import client.Player
import feature.modernclass.combat.RoublardBombManager
import feature.modernclass.combat.RoublardRuntimeCatalog
import feature.modernclass.combat.PortalModernRuntimeCatalog
import feature.modernclass.combat.ZobalMaskManager
import feature.modernclass.combat.ZobalRuntimeCatalog
import feature.dualclass.ClassOwnership
import feature.modernclass.combat.SteamerRuntimeCatalog
import feature.modernclass.combat.EliotropeRuntimeCatalog
import feature.modernclass.combat.HuppermageRuntimeCatalog
import feature.modernclass.combat.OuginakRuntimeCatalog
import feature.modernclass.combat.ForgelanceRuntimeCatalog
import fight.Fighter
import fight.spells.SpellGrade
import game.world.World
import java.util.Arrays
import java.util.Collections
import java.util.HashMap
import java.util.HashSet
import java.util.LinkedHashMap
import client.getSortStatBySortIfHas
import client.learnSpell

object ModernSpellRegistry {
    // Les alias Demonis restent stables ; les niveaux d'acquisition des six classes reconstruites suivent le premier grade physique Dofus Portal.

    const val ROUBLARD_EXPLOBOMBE = 21001
    const val ROUBLARD_DETONATEUR = 21009
    const val ROUBLARD_POUDRE = 21037
    const val ROUBLARD_ENTOURLOUPE = 21023
    const val ROUBLARD_PULSAR = 21011
    const val ZOBAL_MASQUE_INTREPIDE = 22009
    const val ZOBAL_MASQUE_PLEUTRE = 22015
    const val ZOBAL_MASQUE_PSYCHOPATHE = 22019
    const val ZOBAL_BRINCADEIRA = 22001
    const val ZOBAL_PLASTRON = 22011
    const val ZOBAL_FURIA = 22021

    private val SPELLS_BY_CLASS = HashMap<Int, LinkedHashMap<Int, SpellDefinition>>()
    private val SPELLS_BY_ID = HashMap<Int, SpellDefinition>()

    init {
        registerClass(ModernClassRegistry.ROUBLARD,
                SpellDefinition(21001, 13444, "Explobombe", 1),
                SpellDefinition(21003, 13435, "Tornabombe", 1),
                SpellDefinition(21005, 13436, "Bombe à Eau", 1),
                SpellDefinition(21007, 13491, "Sismobombe", 1),
                SpellDefinition(21009, 13432, "Détonateur", 5),
                SpellDefinition(21011, 13442, "Pulsar", 10),
                SpellDefinition(21013, 13440, "Espingole", 15),
                SpellDefinition(21015, 13434, "Botte", 20),
                SpellDefinition(21017, 13477, "Recel", 25),
                SpellDefinition(21019, 14415, "Bombarde", 30),
                SpellDefinition(21021, 13437, "Aimantation", 35),
                SpellDefinition(21023, 13439, "Entourloupe", 40),
                SpellDefinition(21025, 13429, "Roublabot", 45),
                SpellDefinition(21027, 13438, "Dagues Boomerang", 50),
                SpellDefinition(21029, 13431, "Roublardise", 55),
                SpellDefinition(21031, 13433, "Extraction", 60),
                SpellDefinition(21033, 13445, "Rémission", 65),
                SpellDefinition(21035, 13473, "Mousquet", 70),
                SpellDefinition(21037, 13441, "Poudre", 75),
                SpellDefinition(21039, 13443, "Resquille", 80),
                SpellDefinition(21041, 13446, "Dernier Souffle", 85),
                SpellDefinition(21043, 13450, "Kaboom", 90))
        registerClass(ModernClassRegistry.ZOBAL,
                SpellDefinition(22001, 13425, "Brincadeira", 1),
                SpellDefinition(22003, 13420, "Catalepsie", 1),
                SpellDefinition(22005, 13391, "Parafuso", 1),
                SpellDefinition(22007, 13415, "Cavalcade", 1),
                SpellDefinition(22009, 13386, "Masque de l'Intrépide", 5),
                SpellDefinition(22011, 13397, "Plastron", 10),
                SpellDefinition(22013, 13403, "Appui", 15),
                SpellDefinition(22015, 13387, "Masque du Pleutre", 20),
                SpellDefinition(22017, 13422, "Ponteira", 25),
                SpellDefinition(22019, 13388, "Masque du Psychopathe", 30),
                SpellDefinition(22021, 13394, "Furia", 35),
                SpellDefinition(22023, 13398, "Tortoruga", 40),
                SpellDefinition(22025, 13395, "Cabriole", 45),
                SpellDefinition(22027, 13401, "Débandade", 50),
                SpellDefinition(22029, 13423, "Inferno", 55),
                SpellDefinition(22031, 13400, "Reuche", 60),
                SpellDefinition(22033, 13393, "Apathie", 65),
                SpellDefinition(22035, 13396, "Boliche", 70),
                SpellDefinition(22037, 13402, "Fougue", 75),
                SpellDefinition(22039, 13399, "Transe", 80),
                SpellDefinition(22041, 13424, "Grimace", 85),
                SpellDefinition(22043, 18651, "Carnavalo", 90))
        registerClass(ModernClassRegistry.STEAMER,
                SpellDefinition(23026, 13875, "Longue-vue", 1),
                SpellDefinition(23002, 13866, "Amarrage", 1),
                SpellDefinition(23042, 13834, "Torpille", 1),
                SpellDefinition(23033, 13836, "Sabotage", 1),
                SpellDefinition(23025, 13824, "Harponneuse", 5),
                SpellDefinition(23018, 13826, "Évolution", 10),
                SpellDefinition(23022, 13869, "Gardienne", 15),
                SpellDefinition(23004, 13867, "Aspiration", 20),
                SpellDefinition(23027, 13821, "Marée", 25),
                SpellDefinition(23043, 13849, "Turbine", 30),
                SpellDefinition(23041, 13862, "Tactirelle", 35),
                SpellDefinition(23035, 13827, "Scaphandre", 40),
                SpellDefinition(23020, 13823, "Foène", 45),
                SpellDefinition(23032, 13861, "Ressac", 50),
                SpellDefinition(23037, 13833, "Sonar", 55),
                SpellDefinition(23014, 13864, "Courant", 60),
                SpellDefinition(23036, 13872, "Secourisme", 65),
                SpellDefinition(23003, 13857, "Ancrage", 70),
                SpellDefinition(23030, 13835, "Plongée", 75),
                SpellDefinition(23012, 13868, "Compas", 80),
                SpellDefinition(23005, 13865, "Assistance", 85),
                SpellDefinition(23009, 13829, "Brise l'Âme", 90))
        registerClass(ModernClassRegistry.ELIOTROPE,
                SpellDefinition(24002, 14602, "Affront", 1),
                SpellDefinition(24004, 14603, "Audace", 1),
                SpellDefinition(24011, 14582, "Commotion", 1),
                SpellDefinition(24033, 14584, "Rayon de Wakfu", 1),
                SpellDefinition(24031, 14577, "Portail", 5),
                SpellDefinition(24024, 14615, "Neutral", 10),
                SpellDefinition(24029, 14581, "Persiflage", 15),
                SpellDefinition(24009, 14574, "Cicatrisation", 20),
                SpellDefinition(24028, 14585, "Outrage", 25),
                SpellDefinition(24025, 14592, "Odyssée", 30),
                SpellDefinition(24021, 14637, "Insolence", 35),
                SpellDefinition(24006, 14605, "Cabale", 40),
                SpellDefinition(24005, 14583, "Brimade", 45),
                SpellDefinition(24038, 14638, "Sillage", 50),
                SpellDefinition(24041, 14594, "Thérapie", 55),
                SpellDefinition(24014, 14610, "Distribution", 60),
                SpellDefinition(24001, 14575, "Affliction", 65),
                SpellDefinition(24042, 14613, "Transcendance", 70),
                SpellDefinition(24032, 14614, "Raillerie", 75),
                SpellDefinition(24035, 14580, "Résonance", 80),
                SpellDefinition(24019, 14589, "Extinction", 85),
                SpellDefinition(24015, 14587, "Entraide", 90))
        registerClass(ModernClassRegistry.HUPPERMAGE,
                SpellDefinition(25015, 13678, "Éther", 1),
                SpellDefinition(25025, 13682, "Onde Sismique", 1),
                SpellDefinition(25019, 13680, "Lance-flamme", 1),
                SpellDefinition(25035, 13695, "Stalagmite", 1),
                SpellDefinition(25033, 13684, "Runification", 5),
                SpellDefinition(25013, 13674, "Drain Élémentaire", 10),
                SpellDefinition(25023, 13683, "Météore", 15),
                SpellDefinition(25018, 13716, "Lame Astrale", 20),
                SpellDefinition(25010, 13710, "Cycle Élémentaire", 25),
                SpellDefinition(25020, 13714, "Lance Solaire", 30),
                SpellDefinition(25012, 13713, "Déluge", 35),
                SpellDefinition(25042, 13722, "Traversée", 40),
                SpellDefinition(25007, 13667, "Contribution", 45),
                SpellDefinition(25041, 13697, "Trait Ardent", 50),
                SpellDefinition(25017, 13696, "Glacier", 55),
                SpellDefinition(25031, 13721, "Rafale", 60),
                SpellDefinition(25026, 13720, "Orage", 65),
                SpellDefinition(25003, 13668, "Bouclier Élémentaire", 70),
                SpellDefinition(25028, 13679, "Polarité", 75),
                SpellDefinition(25038, 13715, "Surcharge Runique", 80),
                SpellDefinition(25030, 13727, "Propagation", 85),
                SpellDefinition(25037, 13726, "Supernova", 90))
        registerClass(ModernClassRegistry.OUGINAK,
                SpellDefinition(26029, 13763, "Molosse", 1),
                SpellDefinition(26032, 13791, "Os à Moelle", 1),
                SpellDefinition(26014, 13792, "Charogne", 1),
                SpellDefinition(26043, 14357, "Traque", 1),
                SpellDefinition(26037, 13773, "Proie", 5),
                SpellDefinition(26016, 13758, "Convergence", 10),
                SpellDefinition(26026, 13798, "Lance-roquet", 15),
                SpellDefinition(26005, 13766, "Amarok", 20),
                SpellDefinition(26017, 13760, "Cubitus", 25),
                SpellDefinition(26008, 13804, "Arcanin", 30),
                SpellDefinition(26038, 13803, "Rabattage", 35),
                SpellDefinition(26012, 13806, "Carcasse", 40),
                SpellDefinition(26034, 13789, "Pelage Protecteur", 45),
                SpellDefinition(26015, 13802, "Chasse", 50),
                SpellDefinition(26042, 13805, "Tibia", 55),
                SpellDefinition(26006, 13799, "Apaisement", 60),
                SpellDefinition(26020, 13797, "Dogue", 65),
                SpellDefinition(26033, 13757, "Panique", 70),
                SpellDefinition(26002, 13787, "Aboiement", 75),
                SpellDefinition(26027, 13795, "Limier", 80),
                SpellDefinition(26022, 13790, "Flair", 85),
                SpellDefinition(26007, 13755, "Appel de la Meute", 90))
        registerClass(ModernClassRegistry.FORGELANCE,
                SpellDefinition(27041, 23735, "Trident de la Mer", 1),
                SpellDefinition(27007, 23741, "Effondrement", 1),
                SpellDefinition(27011, 23824, "Estoc Brûlant", 1),
                SpellDefinition(27043, 23834, "Volée d'Airain", 1),
                SpellDefinition(27010, 23386, "Épilogue", 5),
                SpellDefinition(27002, 23747, "Charge Héroïque", 10),
                SpellDefinition(27023, 23434, "Lance du Lac", 15),
                SpellDefinition(27024, 23742, "Lance-pierre", 20),
                SpellDefinition(27033, 23738, "Phalange", 25),
                SpellDefinition(27021, 23734, "Lance à Incendie", 30),
                SpellDefinition(27017, 23330, "Javeline de Myr", 35),
                SpellDefinition(27001, 23393, "Balestra", 40),
                SpellDefinition(27039, 23401, "Talon d'Argile", 45),
                SpellDefinition(27020, 24219, "Kyrja", 50),
                SpellDefinition(27028, 23829, "Muspel", 55),
                SpellDefinition(27036, 23319, "Prélude au Fer", 60),
                SpellDefinition(27040, 23838, "Terre du Milieu", 65),
                SpellDefinition(27003, 23736, "Chevalerie", 70),
                SpellDefinition(27019, 23263, "Jormun", 75),
                SpellDefinition(27035, 23826, "Poinçon", 80),
                SpellDefinition(27029, 23750, "Noa", 85),
                SpellDefinition(27006, 23391, "Éclipse", 90))
    }

    private fun registerClass(classId: Int, vararg definitions: SpellDefinition) {
        val spells = LinkedHashMap<Int, SpellDefinition>()
        for (definition in definitions) {
            if (SPELLS_BY_ID.put(definition.demonisSpellId, definition) != null) {
                throw IllegalStateException("Identificador de hechizo Demonis duplicado : " + definition.demonisSpellId)
            }
            spells[definition.demonisSpellId] = definition
        }
        SPELLS_BY_CLASS[classId] = spells
    }

    @JvmStatic
    fun hasSpellSet(classId: Int): Boolean = SPELLS_BY_CLASS.containsKey(classId)

    @JvmStatic
    fun isModernSpell(spellId: Int): Boolean = SPELLS_BY_ID.containsKey(spellId)

    @JvmStatic
    fun getDefinition(spellId: Int): SpellDefinition? = SPELLS_BY_ID[spellId]

    @JvmStatic
    fun getClassSpellIds(classId: Int): Set<Int> {
        val spells = SPELLS_BY_CLASS[classId]
        return if (spells == null) Collections.emptySet() else HashSet(spells.keys)
    }

    @JvmStatic
    fun getStartSpells(classId: Int): HashMap<Int, SpellGrade> {
        val result = HashMap<Int, SpellGrade>()
        val spells = SPELLS_BY_CLASS[classId] ?: return result
        for (definition in spells.values) {
            if (definition.acquisitionLevel != 1) continue
            if (World.world.getSort(definition.demonisSpellId) != null
                    && World.world.getSort(definition.demonisSpellId)!!.getStatsByLevel(1) != null) {
                result[definition.demonisSpellId] = World.world.getSort(definition.demonisSpellId)!!.getStatsByLevel(1)!!
            }
        }
        return result
    }

    @JvmStatic
    fun getStartSpellPlaces(classId: Int): HashMap<Int, Char> {
        val result = HashMap<Int, Char>()
        val spells = SPELLS_BY_CLASS[classId] ?: return result
        val slots = charArrayOf('b', 'c', 'd')
        var index = 0
        for (definition in spells.values) {
            if (definition.acquisitionLevel != 1 || index >= slots.size) continue
            result[definition.demonisSpellId] = slots[index++]
        }
        return result
    }

    @JvmStatic
    fun onLevelUp(player: Player?, level: Int, classId: Int, save: Boolean) {
        val spells = SPELLS_BY_CLASS[classId]
        if (player == null || spells == null) return
        for (definition in spells.values) {
            if (definition.acquisitionLevel <= level) {
                val active = ModernSpellProgressionPolicy.getActiveRank(definition.demonisSpellId, level)
                val grade = if (active == null) 1 else active.rankIndex + 1
                val current = player.getSortStatBySortIfHas(definition.demonisSpellId)
                if (current == null || current.level != grade)
                    player.learnSpell(definition.demonisSpellId, grade, save, false, false)
            }
        }
    }

    @JvmStatic
    fun canCast(caster: Fighter?, spellId: Int, cell: GameCase?): Boolean {
        if (caster == null || caster.getFight() == null || cell == null) return false
        // DEMONIS_R71_ROUBLARD_SEMANTIC_RUNTIME
        if (RoublardRuntimeCatalog.isRoublardAlias(spellId)) {
            return RoublardRuntimeCatalog.canCast(caster, spellId, cell)
        }
        if (EliotropeRuntimeCatalog.isEliotropeAlias(spellId)) {
            return EliotropeRuntimeCatalog.canCast(caster, spellId, cell)
        }
        if (HuppermageRuntimeCatalog.isHuppermageAlias(spellId)) {
            return HuppermageRuntimeCatalog.canCast(caster, spellId, cell)
        }
        if (OuginakRuntimeCatalog.isOuginakAlias(spellId)) {
            return OuginakRuntimeCatalog.canCast(caster, spellId, cell)
        }
        if (ForgelanceRuntimeCatalog.isForgelanceAlias(spellId)) {
            return ForgelanceRuntimeCatalog.canCast(caster, spellId, cell)
        }
        if (PortalModernRuntimeCatalog.isPortalAlias(spellId)) {
            return PortalModernRuntimeCatalog.canCast(caster, spellId, cell)
        }
        return false
    }

    /** Ruta réellement activa, exposée para el audit exhaustif 1.7.0. */
    @JvmStatic
    fun runtimeRoute(spellId: Int): String {
        if (RoublardRuntimeCatalog.isRoublardAlias(spellId)) return "ROUBLARD_DEDICATED"
        if (EliotropeRuntimeCatalog.isEliotropeAlias(spellId)) return "ELIOTROPE_DEDICATED"
        if (HuppermageRuntimeCatalog.isHuppermageAlias(spellId)) return "HUPPERMAGE_DEDICATED"
        if (OuginakRuntimeCatalog.isOuginakAlias(spellId)) return "OUGINAK_DEDICATED"
        if (ForgelanceRuntimeCatalog.isForgelanceAlias(spellId)) return "FORGELANCE_DEDICATED"
        if (spellId == SteamerRuntimeCatalog.COMPAS) return "STEAMER_COMPAS_FALLBACK"
        if (PortalModernRuntimeCatalog.isPortalAlias(spellId)) return "PORTAL_MATRIX"
        return "NONE"
    }

    @JvmStatic
    fun hasRuntimeRoute(spellId: Int): Boolean {
        return "NONE" != runtimeRoute(spellId)
    }

    /**
     * Expose los modificadores de número de lancers sin introduire de rama de clase en Pelea.
     */
    @JvmStatic
    fun additionalCasts(caster: Fighter?, spellId: Int): Int {
        if (EliotropeRuntimeCatalog.isEliotropeAlias(spellId)) {
            return EliotropeRuntimeCatalog.additionalCasts(caster, spellId)
        }
        return 0
    }

    /**
     * Aplica los intervalles de relanza modernos sin altérer los hechizos Retro ni los otros clases.
     */
    @JvmStatic
    fun effectiveCooldown(caster: Fighter?, spellId: Int, legacyCooldown: Int): Int {
        if (ClassOwnership.matches(caster, ModernClassRegistry.FORGELANCE)
                && ForgelanceRuntimeCatalog.isForgelanceAlias(spellId)) {
            // SpellGrade now supplies confirmed semantic cooldowns. Omission
            // of a campo in Portal is not evidence of a zero interval.
            return ForgelanceRuntimeCatalog.effectiveCooldown(spellId, legacyCooldown)
        }
        if (!ClassOwnership.matches(caster, ModernClassRegistry.ELIOTROPE)) {
            return legacyCooldown
        }
        if (EliotropeRuntimeCatalog.isEliotropeAlias(spellId)) {
            return EliotropeRuntimeCatalog.effectiveCooldown(spellId, legacyCooldown)
        }
        return legacyCooldown
    }

    @JvmStatic
    fun getSupportedClassIds(): IntArray = ModernClassRegistry.getModernClassIds()

    @JvmStatic
    fun getAllModernSpellIds(): IntArray {
        val values = SPELLS_BY_ID.keys.stream().mapToInt { it }.toArray()
        Arrays.sort(values)
        return values
    }

    @JvmStatic
    fun getDefinitions(): Map<Int, SpellDefinition> = Collections.unmodifiableMap(SPELLS_BY_ID)

    class SpellDefinition(val demonisSpellId: Int, val sourceSpellId: Int, val name: String, val acquisitionLevel: Int)
}
