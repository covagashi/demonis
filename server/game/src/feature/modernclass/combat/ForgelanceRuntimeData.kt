/*
Versión: 1.0.121-r148
Author: Demonis contributor
Script/File: ForgelanceRuntimeData.java
Descripción: Expose los 22 hechizos Forgelance, sus 61 rangos Portal y sus fuentes physiques DofusDB 3.3.4.7-beta.
Ejecutar como: Servidor Game Demonis / self-tests r148
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import java.util.Collections
import java.util.LinkedHashMap

object ForgelanceRuntimeData {
    const val CLASS_ID = 27
    const val EXPECTED_SPELLS = 22
    const val EXPECTED_GRADES = 61
    const val SOURCE_VERSION = "dofusdb-3.3.4.7-beta-portal-r133-r148"

    private val SPELLS = LinkedHashMap<Int, SpellData>()

    init {
        add(27041, 23393, "Trident de la Mer", 1)
        add(27007, 23736, "Effondrement", 2)
        add(27011, 23754, "Estoc Brûlant", 3)
        add(27043, 23741, "Volée d'Airain", 4)
        add(27010, 23801, "Épilogue", 5)
        add(27002, 23824, "Charge Héroïque", 6)
        add(27023, 23432, "Lance du Lac", 7)
        add(27024, 23719, "Lance-pierre", 8)
        add(27033, 23330, "Phalange", 9)
        add(27021, 23263, "Lance à Incendie", 10)
        add(27017, 23734, "Javeline de Myr", 11)
        add(27001, 23434, "Balestra", 12)
        add(27039, 23726, "Talon d'Argile", 13)
        add(27020, 23823, "Kyrja", 14)
        add(27028, 23750, "Muspel", 15)
        add(27036, 23841, "Prélude au Fer", 16)
        add(27040, 23738, "Terre du Milieu", 17)
        add(27003, 23826, "Chevalerie", 18)
        add(27019, 23268, "Jormun", 19)
        add(27035, 23401, "Poinçon", 20)
        add(27029, 23735, "Noa", 21)
        add(27006, 23834, "Éclipse", 22)
        validate()
    }

    private fun add(alias: Int, sourceSpellId: Int, name: String, position: Int) {
        SPELLS[alias] = SpellData(alias, sourceSpellId, name, position)
    }

    private fun validate() {
        if (SPELLS.size != EXPECTED_SPELLS) throw IllegalStateException("Catálogo Forgelance inválido.")
        var grades = 0
        for (spell in SPELLS.values) {
            var local = 0
            for (grade in 1..3) {
                val rank = PortalRuntimeData.rank(spell.alias, grade) ?: continue
                if (rank.classId != CLASS_ID || spell.name != rank.spellName) {
                    throw IllegalStateException("Rang Forgelance incohérent : " + spell.alias + "/" + grade + ".")
                }
                local++
                grades++
            }
            val expected = if (spell.position <= 17) 3 else 2
            if (local != expected) throw IllegalStateException("Número de rangos Forgelance inválido : " + spell.alias + ".")
        }
        if (grades != EXPECTED_GRADES) throw IllegalStateException("Catálogo Forgelance inválido : " + grades + " rangs.")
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
