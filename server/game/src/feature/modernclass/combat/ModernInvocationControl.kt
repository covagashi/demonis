package feature.modernclass.combat

import client.Player
import entity.monster.Monster
import fight.Fight
import fight.Fighter
import client.setControlledInvocationAppearance

/** Construcción only: mandatory modern turns reuse the native control pipeline. */
object ModernInvocationControl {
    const val ROUBLABOT = "ROUBLARD_ROUBLABOT_CONTROL"

    @JvmStatic
    fun create(fight: Fight?, owner: Fighter?, grade: Monster.MobGrade?,
               name: String, gfxId: Int, businessType: String?): Fighter {
        return create(fight, owner, grade, name, gfxId, businessType, false)
    }

    @JvmStatic
    fun createSourceDefined(fight: Fight?, owner: Fighter?, grade: Monster.MobGrade?,
                            name: String, gfxId: Int, businessType: String?): Fighter {
        return create(fight, owner, grade, name, gfxId, businessType, true)
    }

    private fun create(fight: Fight?, owner: Fighter?, grade: Monster.MobGrade?,
                       name: String, gfxId: Int, businessType: String?, sourceDefined: Boolean): Fighter {
        if (fight == null || owner == null || owner.getPlayer() == null
                || owner.getFight() !== fight || grade == null
                || businessType == null || businessType.isEmpty()) {
            throw IllegalArgumentException("Invocación moderna controlada incompleta")
        }
        val proxy = if (sourceDefined) Player.createSourceDefinedInvocation(fight.getSigIDFighter(), grade, owner)
                else Player.createInvoControlable(fight.getSigIDFighter(), grade, owner)
        proxy.setControlledInvocationAppearance(name, gfxId)
        proxy.setFight(fight)
        val summon = Fighter(fight, proxy)
        summon.setControllable(true)
        summon.setInvocator(owner)
        summon.setTeam(owner.getTeam())
        summon.setDemonisBusinessType(businessType)
        owner.getPlayer()!!.addCompagnon(proxy)
        // Never lee or cambio the dueño's optional Retro controleinvo preference.
        return summon
    }

    @JvmStatic
    fun isMandatory(fighter: Fighter?): Boolean {
        return fighter != null && fighter.isInvocation() && fighter.isControllable()
                && fighter.getPlayer() != null && fighter.getPlayer()!!.isInvocControlable
                && fighter.getDemonisBusinessType() != null
    }

    @JvmStatic
    fun controllerFor(fight: Fight, invocation: Fighter): Player? {
        if (invocation.getFight() !== fight
                || invocation.getInvocator() == null) return null
        val owner = invocation.getInvocator()!!.getPlayer()
        if (owner == null || owner.getFight() !== fight || fight.getFighterByPerso(owner) == null) return null
        val leader = owner.getSlaveLeader()
        return if (leader != null && leader.getFight() === fight && fight.getFighterByPerso(leader) != null)
                leader else owner
    }
}
