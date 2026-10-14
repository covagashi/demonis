package feature.frigost

import fight.Fighter
import fight.spells.SpellGrade
import java.util.Arrays
import java.util.Collections
import java.util.HashMap

object FrigostSpellConditionRegistry {

    private val REQUIRED_STATES: Map<Int, Map<Int, List<Int>>> = buildRequiredStates()

    @JvmStatic
    fun hasRequiredStates(caster: Fighter?, spell: SpellGrade?): Boolean {
        if (caster == null || spell == null) {
            return false
        }

        val grades = REQUIRED_STATES.get(spell.spellID) ?: return true

        val states = grades.get(spell.level)
        if (states == null || states.isEmpty()) {
            return true
        }

        for (stateId in states) {
            if (stateId == null || stateId < 0) {
                continue
            }
            if (!caster.haveState(stateId)) {
                return false
            }
        }
        return true
    }

    @JvmStatic
    fun getRequiredStates(spellId: Int, gradeId: Int): List<Int> {
        val grades = REQUIRED_STATES.get(spellId) ?: return Collections.emptyList()
        val states = grades.get(gradeId)
        return states ?: Collections.emptyList()
    }

    private fun buildRequiredStates(): Map<Int, Map<Int, List<Int>>> {
        val spells = HashMap<Int, Map<Int, List<Int>>>()

        // El hechizo 4145 exige simultanément los estados 77 y 76 sobria sus cinco grados fuente.
        val spell4145 = HashMap<Int, List<Int>>()
        for (grade in 1..5) {
            spell4145.put(grade, Collections.unmodifiableList(Arrays.asList(77, 76)))
        }
        spells.put(4145, Collections.unmodifiableMap(spell4145))

        return Collections.unmodifiableMap(spells)
    }
}
