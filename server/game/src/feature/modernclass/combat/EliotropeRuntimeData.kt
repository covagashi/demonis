/*
Versión: 1.0.121-r141
Author: Demonis contributor
Script/File: EliotropeRuntimeData.java
Descripción: Expose la vista inmutable de 22 hechizos Eliotrope y de sus 61 rangos importés desde la DB physique Demonis.
Ejecutar como: Servidor Game Demonis / self-tests r141
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import java.util.Collections
import java.util.LinkedHashMap

object EliotropeRuntimeData {
    const val CLASS_ID = 24
    const val EXPECTED_SPELLS = 22
    const val EXPECTED_GRADES = 61
    const val SOURCE_VERSION = "demonis-db-r140-eliotrope-r141"

    private val SPELLS = LinkedHashMap<Int, SpellData>()

    init {
                add(24002, 14602, "Affront", 1);
                add(24004, 14603, "Audace", 2);
                add(24011, 14582, "Commotion", 3);
                add(24033, 14584, "Rayon de Wakfu", 4);
                add(24031, 14577, "Portail", 5);
                add(24024, 14615, "Neutral", 6);
                add(24029, 14581, "Persiflage", 7);
                add(24009, 14574, "Cicatrisation", 8);
                add(24028, 14585, "Outrage", 9);
                add(24025, 14592, "Odyssée", 10);
                add(24021, 14637, "Insolence", 11);
                add(24006, 14605, "Cabale", 12);
                add(24005, 14583, "Brimade", 13);
                add(24038, 14638, "Sillage", 14);
                add(24041, 14594, "Thérapie", 15);
                add(24014, 14610, "Distribution", 16);
                add(24001, 14575, "Affliction", 17);
                add(24042, 14613, "Transcendance", 18);
                add(24032, 14614, "Raillerie", 19);
                add(24035, 14580, "Résonance", 20);
                add(24019, 14589, "Extinction", 21);
                add(24015, 14587, "Entraide", 22);
        validate()
    }

    private fun add(alias: Int, sourceSpellId: Int, name: String, position: Int) {
        SPELLS[alias] = SpellData(alias, sourceSpellId, name, position)
    }

    private fun validate() {
        if (SPELLS.size != EXPECTED_SPELLS) {
            throw IllegalStateException("Catálogo Eliotrope inválido : " + SPELLS.size + " hechizos.")
        }
        var grades = 0
        for (spell in SPELLS.values) {
            var local = 0
            for (grade in 1..3) {
                val rank = PortalRuntimeData.rank(spell.alias, grade) ?: continue
                if (rank.classId != CLASS_ID || spell.name != rank.spellName) {
                    throw IllegalStateException("Rang DB Eliotrope incohérent : " + spell.alias + "/" + grade + ".")
                }
                local++
                grades++
            }
            val expected = if (spell.position <= 17) 3 else 2
            if (local != expected) {
                throw IllegalStateException("Número de rangos Eliotrope inválido : " + spell.alias + "=" + local + ".")
            }
        }
        if (grades != EXPECTED_GRADES) {
            throw IllegalStateException("Catálogo Eliotrope inválido : " + grades + " rangs.")
        }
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
        for (alias in SPELLS.keys) {
            for (grade in 1..3) if (rank(alias, grade) != null) count++
        }
        return count
    }

    class SpellData internal constructor(@JvmField val alias: Int, @JvmField val sourceSpellId: Int,
                                        @JvmField val name: String, @JvmField val position: Int)
}
