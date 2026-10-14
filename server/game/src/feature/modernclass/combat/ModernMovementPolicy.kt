package feature.modernclass.combat

import fight.Fighter
import feature.modernclass.ModernSpellRegistry

/** Modern indéplaçable prevents forced moves, not voluntary walking. No native estado reinterpretation. */
object ModernMovementPolicy {
    @JvmStatic
    fun immovable(target: Fighter?): Boolean {
        if (target == null || !target.haveState(97)) return false
        for (b in target.getFightBuff())
            if (b.effectID == 950 && b.fixvalue == 97 && b.duration != 0 && ModernSpellRegistry.isModernSpell(b.getSpell())) return true
        return false
    }
}
