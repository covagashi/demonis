/* Versión 1.8.54 / Author Demonis contributor.
File GladiaRoyalmouth.java. Adaptation privée de RoyalmouthMechanic Demonis :
poussée sin collision hasta el próximo turno del pousseur, collision létale alignée.
 Reemplaza ningún boss Frigost ordinario. */
package feature.gladiatrool

import fight.*
import kernel.Constant
import common.*
import java.util.*
import fight.onFighterDie

object GladiaRoyalmouth {
    const val ROYAL = 52928
    private val OPEN = Collections.synchronizedMap(WeakHashMap<Fight, MutableMap<Int, Int>>())

    private fun boss(f: Fighter?): Boolean = f != null && !f.isDead && f.getMob() != null && f.getMob()!!.template.getId() == ROYAL

    @JvmStatic
    fun aligned(fight: Fight, boss: Fighter?): List<Fighter> {
        val targets = ArrayList<Fighter>()
        if (boss == null || boss.getCell() == null) return targets
        for (target in fight.getFighters(3)) if (target != null && !target.isDead && !target.hasLeft() && !target.isInvocation && target.getPlayer() != null && target.getCell() != null && target !== boss && PathFinding.casesAreInSameLine(fight.getMap(), boss.getCell()!!.getId(), target.getCell()!!.getId(), 'z', 64)) targets.add(target)
        return targets
    }

    @JvmStatic
    fun pushed(fight: Fight?, caster: Fighter?, target: Fighter, from: Int, to: Int, collision: Boolean) {
        if (fight == null || fight.getType() != Constant.FIGHT_TYPE_GLADIATROOL || fight.getState() != Constant.FIGHT_STATE_ACTIVE || caster == null || !boss(target)) return
        if (collision) {
            // Snapshot acotado, mismo regla que el Royalmouth natif Demonis.
            for (victim in aligned(fight, target)) {
                if (fight.getState() != Constant.FIGHT_STATE_ACTIVE) break
                victim.setPdv(0)
                fight.onFighterDie(victim, caster)
            }
            return
        }
        if (from == to) return
        synchronized(OPEN) { OPEN.computeIfAbsent(fight) { HashMap() }[target.getId()] = caster.getId() }
        target.setState(56, 0)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 950, "" + target.getId(), target.getId().toString() + ",56,0")
        GladiaFightRules.royalOpened(fight, target)
    }

    @JvmStatic
    fun turnStart(fight: Fight, current: Fighter?) {
        if (current == null) return
        synchronized(OPEN) {
            val entries = OPEN[fight] ?: return
            val it = entries.entries.iterator()
            while (it.hasNext()) {
                val entry = it.next()
                var royal = fight.getTeam0()[entry.key]
                if (royal == null) royal = fight.getTeam1()[entry.key]
                if (!boss(royal)) {
                    it.remove()
                    continue
                }
                var pusher = fight.getTeam0()[entry.value]
                if (pusher == null) pusher = fight.getTeam1()[entry.value]
                if (entry.value == current.getId() || pusher == null || pusher.isDead || pusher.hasLeft()) {
                    royal!!.setState(56, -1)
                    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 950, "" + royal.getId(), royal.getId().toString() + ",56,1")
                    it.remove()
                }
            }
            if (entries.isEmpty()) OPEN.remove(fight)
        }
    }

    @JvmStatic
    fun clear(fight: Fight) {
        OPEN.remove(fight)
    }
}
