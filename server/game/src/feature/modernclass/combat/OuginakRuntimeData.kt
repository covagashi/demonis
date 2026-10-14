/*
Versión: 1.0.121-r147
Author: Demonis contributor
Script/File: OuginakRuntimeData.java
Descripción: Expose los 22 hechizos Ouginak, sus 61 rangos Portal y sus fuentes physiques DofusDB 3.3.4.7-beta.
Ejecutar como: Servidor Game Demonis / self-tests r147
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import java.util.Collections
import java.util.LinkedHashMap

object OuginakRuntimeData {
    const val CLASS_ID = 26
    const val EXPECTED_SPELLS = 22
    const val EXPECTED_GRADES = 61
    const val SOURCE_VERSION = "dofusdb-3.3.4.7-beta-portal-r133-r147"

    private val SPELLS = LinkedHashMap<Int, SpellData>()

    init {
                add(26029, 13756, "Molosse", 1);
                add(26032, 13762, "Os à Moelle", 2);
                add(26014, 13766, "Charogne", 3);
                add(26043, 13755, "Traque", 4);
                add(26037, 13748, "Proie", 5);
                add(26016, 13770, "Convergence", 6);
                add(26026, 13774, "Lance-roquet", 7);
                add(26005, 13802, "Amarok", 8);
                add(26017, 13760, "Cubitus", 9);
                add(26008, 13771, "Arcanin", 10);
                add(26038, 13754, "Rabattage", 11);
                add(26012, 13768, "Carcasse", 12);
                add(26034, 13772, "Pelage Protecteur", 13);
                add(26015, 13795, "Chasse", 14);
                add(26042, 13763, "Tibia", 15);
                add(26006, 13769, "Apaisement", 16);
                add(26020, 13757, "Dogue", 17);
                add(26033, 13781, "Panique", 18);
                add(26002, 13773, "Aboiement", 19);
                add(26027, 13765, "Limier", 20);
                add(26022, 13749, "Flair", 21);
                add(26007, 14357, "Appel de la Meute", 22);
        validate()
    }

    private fun add(alias: Int, sourceSpellId: Int, name: String, position: Int) {
        SPELLS[alias] = SpellData(alias, sourceSpellId, name, position)
    }

    private fun validate() {
        if (SPELLS.size != EXPECTED_SPELLS) throw IllegalStateException("Catálogo Ouginak inválido.")
        var grades = 0
        for (spell in SPELLS.values) {
            var local = 0
            for (grade in 1..3) {
                val rank = PortalRuntimeData.rank(spell.alias, grade) ?: continue
                if (rank.classId != CLASS_ID || spell.name != rank.spellName) {
                    throw IllegalStateException("Rang Ouginak incohérent : " + spell.alias + "/" + grade + ".")
                }
                local++
                grades++
            }
            val expected = if (spell.position <= 17) 3 else 2
            if (local != expected) throw IllegalStateException("Número de rangos Ouginak inválido : " + spell.alias + ".")
        }
        if (grades != EXPECTED_GRADES) throw IllegalStateException("Catálogo Ouginak inválido : " + grades + " rangs.")
    }

    @JvmStatic
    fun isAlias(alias: Int): Boolean {
        return SPELLS.containsKey(alias)
    }

    @JvmStatic
    fun spell(alias: Int): SpellData? {
        return SPELLS[alias]
    }

    @JvmStatic
    fun rank(alias: Int, grade: Int): PortalRuntimeData.RankData? {
        return if (isAlias(alias)) PortalRuntimeData.rank(alias, grade) else null
    }

    @JvmStatic
    fun aliases(): Set<Int> {
        return Collections.unmodifiableSet(SPELLS.keys)
    }

    @JvmStatic
    fun spellCount(): Int {
        return SPELLS.size
    }

    @JvmStatic
    fun gradeCount(): Int {
        var count = 0
        for (alias in SPELLS.keys) for (grade in 1..3) if (rank(alias, grade) != null) count++
        return count
    }

    class SpellData internal constructor(@JvmField val alias: Int, @JvmField val sourceSpellId: Int,
                                        @JvmField val name: String, @JvmField val position: Int)
}
