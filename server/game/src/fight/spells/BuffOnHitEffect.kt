package fight.spells

import fight.Fight
import fight.Fighter

class BuffOnHitEffect(id: Int, duration: Int, args1: Int, args2: Int, args3: Int, chance: Int, caster: Fighter?, spellID: Int, buffToAddOnHit: Effect, private val onHitConditions: EffectTrigger?, impactedTarget: Int) : Effect(id, duration, args1, args2, args3, chance, caster, spellID) {

    var buffType: Int = 0
    private val onHitEffectBuff: Effect // Nouvel atributo

    init {
        this.buffType = TYPE_ON_HIT
        this.impactedTarget = impactedTarget

        // Eso es el hechizo de boost a déclancher si la condición es rellena
        this.onHitEffectBuff = buffToAddOnHit
    }


    fun getSpellEffectToApply(): Effect {
        return this.onHitEffectBuff
    }

    private fun <T> javaNull(value: T?): T = game.world.World.uncheckedCast(value)

    // Añadid de métodos específicos a los efectos de buff si es necesario
    fun getBuffOnHitConditions(): EffectTrigger {
        return javaNull(this.onHitConditions)
    }


    fun applyOnHitBuffsEffect(target: Fighter, caster: Fighter, fight: Fight, elementId: Int) {


    }

    companion object {
        const val TYPE_DIRECT = 0
        const val TYPE_ON_HIT = 1
    }
}
