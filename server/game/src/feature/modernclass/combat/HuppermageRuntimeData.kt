/*
Versión: 1.0.121-r144
Author: Demonis contributor
Script/File: HuppermageRuntimeData.java
Descripción: Expose la vista inmutable de 22 hechizos Huppermage y de sus 61 rangos Portal certifiés.
Ejecutar como: Servidor Game Demonis / self-tests r144
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import java.util.Collections
import java.util.LinkedHashMap

object HuppermageRuntimeData {
    const val CLASS_ID = 25
    const val EXPECTED_SPELLS = 22
    const val EXPECTED_GRADES = 61
    const val SOURCE_VERSION = "portal-r133-dofusdb-3.3.4.7-beta-r144"

    private val SPELLS = LinkedHashMap<Int, SpellData>()

    init {
                add(25015, 13678, "Éther", 1);
                add(25025, 13682, "Onde Sismique", 2);
                add(25019, 13680, "Lance-flamme", 3);
                add(25035, 13695, "Stalagmite", 4);
                add(25033, 13684, "Runification", 5);
                add(25013, 13674, "Drain Élémentaire", 6);
                add(25023, 13683, "Météore", 7);
                add(25018, 13716, "Lame Astrale", 8);
                add(25010, 13710, "Cycle Élémentaire", 9);
                add(25020, 13714, "Lance Solaire", 10);
                add(25012, 13713, "Déluge", 11);
                add(25042, 13722, "Traversée", 12);
                add(25007, 13667, "Contribution", 13);
                add(25041, 13697, "Trait Ardent", 14);
                add(25017, 13696, "Glacier", 15);
                add(25031, 13721, "Rafale", 16);
                add(25026, 13720, "Orage", 17);
                add(25003, 13668, "Bouclier Élémentaire", 18);
                add(25028, 13679, "Polarité", 19);
                add(25038, 13715, "Surcharge Runique", 20);
                add(25030, 13727, "Propagation", 21);
                add(25037, 13726, "Supernova", 22);
        validate()
    }

    private fun add(alias: Int, sourceSpellId: Int, name: String, position: Int) {
        SPELLS[alias] = SpellData(alias, sourceSpellId, name, position)
    }

    private fun validate() {
        if (SPELLS.size != EXPECTED_SPELLS) throw IllegalStateException("Catálogo Huppermage inválido.")
        var grades = 0
        for (spell in SPELLS.values) {
            var local = 0
            for (grade in 1..3) {
                val rank = PortalRuntimeData.rank(spell.alias, grade) ?: continue
                if (rank.classId != CLASS_ID || spell.name != rank.spellName) {
                    throw IllegalStateException("Rang Huppermage incohérent : " + spell.alias + "/" + grade + ".")
                }
                local++
                grades++
            }
            val expected = if (spell.position <= 17) 3 else 2
            if (local != expected) throw IllegalStateException("Número de rangos Huppermage inválido : " + spell.alias + ".")
        }
        if (grades != EXPECTED_GRADES) throw IllegalStateException("Catálogo Huppermage inválido : " + grades + " rangs.")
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
