/* Versión 1.8.54 / Author Demonis contributor.
File GladiaRaval.java. Nécromancie privée, sans altération des PV/statistiques persistés.
Contexto: Arena exclusivement. Relèvement acotado a un por Chafer y por turno global,
PV divisés por dos (suelo 1), Insoignable tanto que un Raval es vivant.
El techo de relèvement y el exclusion de Raval de PV réduits su explícitamente locaux. */
package feature.gladiatrool

import fight.*
import area.map.GameCase
import common.SocketManager
import kernel.Constant
import java.util.*
import fight.getGTL

object GladiaRaval {
    const val RAVAL = 52938
    private val CHAFERS = setOf(51209, 51210, 51217, 1209, 1210, 1217)
    private val CONTEXTS = Collections.synchronizedMap(WeakHashMap<Fight, Context>())
    private val CLOSED = Collections.synchronizedSet(Collections.newSetFromMap(WeakHashMap<Fight, Boolean>()))

    private class Context {
        val raised = HashMap<Int, Int>()
        val deaths = HashSet<Int>()
        var raising = false
    }

    private fun template(f: Fighter?): Int = if (f == null || f.getMob() == null) 0 else f.getMob()!!.template.getId()

    @JvmStatic
    fun anchor(fight: Fight?): Fighter? {
        if (fight == null || fight.getType() != Constant.FIGHT_TYPE_GLADIATROOL || fight.getState() != Constant.FIGHT_STATE_ACTIVE || CLOSED.contains(fight)) return null
        for (team in listOf(fight.getTeam0(), fight.getTeam1())) if (team != null) for (f in ArrayList(team.values))
            if (template(f) == RAVAL && !f.isDead && !f.hasLeft() && f.getCell() != null) return f
        return null
    }

    @JvmStatic
    fun unhealable(f: Fighter?): Boolean = f != null && anchor(f.getFight()) != null

    @JvmStatic
    fun reduced(f: Fighter?): Boolean = f != null && template(f) != RAVAL && anchor(f.getFight()) != null

    @JvmStatic
    fun life(f: Fighter?, nativeValue: Int): Int = if (reduced(f)) Math.max(if (nativeValue > 0) 1 else 0, nativeValue / 2) else nativeValue

    @JvmStatic
    fun consume(f: Fighter?, damage: Int): Int = if (reduced(f) && damage > 0) Math.min(Int.MAX_VALUE.toLong(), 2L * damage).toInt() else damage

    private fun context(f: Fight): Context {
        synchronized(CONTEXTS) { return CONTEXTS.computeIfAbsent(f) { Context() } }
    }

    @JvmStatic
    fun beginDeath(fight: Fight?, f: Fighter?) {
        if (fight != null && fight.getType() == Constant.FIGHT_TYPE_GLADIATROOL && f != null) {
            val c = context(fight)
            synchronized(c) { c.deaths.add(f.getId()) }
        }
    }

    @JvmStatic
    fun finishedDeath(fight: Fight?, f: Fighter?) {
        if (fight == null || fight.getType() != Constant.FIGHT_TYPE_GLADIATROOL || f == null) return
        val c = context(fight)
        synchronized(c) { c.deaths.remove(f.getId()) }
        revive(fight)
    }

    @JvmStatic
    fun releaseDeath(fight: Fight?, f: Fighter?) {
        if (fight == null || f == null) return
        val c = CONTEXTS[fight]
        if (c != null) synchronized(c) { c.deaths.remove(f.getId()) }
    }

    @JvmStatic
    fun revive(fight: Fight) {
        val owner = anchor(fight) ?: return
        val c = context(fight)
        synchronized(c) {
            if (c.raising) return
            c.raising = true
            try {
                for (target in ArrayList(fight.getDeadList().values)) {
                    if (target == null || !target.isDead || target.hasLeft() || target.getTeam() !== owner.getTeam() || !CHAFERS.contains(template(target)) || c.deaths.contains(target.getId()) || c.raised[target.getId()] == fight.getTurnTotal()) continue
                    if (target.getInvocator() != null && (target.getInvocator()!!.isDead || target.getInvocator()!!.hasLeft())) continue
                    var cell: GameCase? = target.getCell()
                    if (cell == null || !cell.isWalkable(true) || !cell.getFighters().isEmpty()) {
                        cell = null
                        // Parcours fini, stable ; jamais de tirage jusqu'à trouver une case.
                        for (candidate in fight.getMap().getCases()) if (candidate.isWalkable(true) && candidate.getFighters().isEmpty()) {
                            cell = candidate
                            break
                        }
                    }
                    if (cell == null) continue
                    c.raised[target.getId()] = fight.getTurnTotal()
                    target.setIsDead(false)
                    target.setCanPlay(false)
                    target.fullPdv()
                    target.setCell(cell)
                    cell.addFighter(target)
                    fight.addFighterInTeam(target, target.getTeam())
                    if (!fight.getOrderPlaying().contains(target)) {
                        val position = fight.getOrderPlaying().indexOf(owner)
                        fight.getOrderPlaying().add(Math.max(0, position + 1), target)
                        if (target.isInvocation) target.getInvocator()!!.nbrInvoc++
                    }
                    fight.removeDead(target)
                    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 181, Integer.toString(owner.getId()), target.getGmPacket('+', true).substring(3), 780)
                    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 999, Integer.toString(owner.getId()), fight.getGTL(), 780)
                }
            } finally {
                c.raising = false
            }
        }
    }

    @JvmStatic
    fun clear(fight: Fight?) {
        if (fight != null) {
            CLOSED.add(fight)
            CONTEXTS.remove(fight)
        }
    }
}
