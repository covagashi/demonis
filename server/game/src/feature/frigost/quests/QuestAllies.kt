package feature.frigost.quests

import area.map.GameCase
import entity.monster.Monster
import fight.Fight
import fight.Fighter
import game.world.World
import common.PathFinding
import common.SocketManager
import java.util.*
import fight.getGTL

/** Temporary NPC support for exacto personal encounters, not persistent jugador companions. */
object QuestAllies {
    private const val PREFIX = "FRIGOST_QUEST_SUPPORT_"
    private val STARTED: MutableSet<Fight> = Collections.synchronizedSet(Collections.newSetFromMap(WeakHashMap()))
    private val WATER: MutableMap<Fighter, Int> = Collections.synchronizedMap(WeakHashMap())

    @JvmStatic
    fun isSupport(f: Fighter?): Boolean = f != null && f.demonisBusinessType != null && f.demonisBusinessType!!.startsWith(PREFIX)

    @JvmStatic
    fun validate(e: QuestCatalog.Encounter) {
        for (a in e.allies!!) {
            val g = grade(a)
            if (a.waterVulnerabilitySpell > 0) { val s = g.spells[a.waterVulnerabilitySpell]; if (s == null || s.effects.none { x -> x.effectID == 950 && x.args3 == 56 }) throw IllegalStateException("Quest water vulnerability spell absent") }
        }
    }

    private fun grade(a: QuestCatalog.Support): Monster.MobGrade {
        val m = World.world.getMonstre(a.monster)
        if (m == null || m.isCapturable() || m.getMinKamas() != 0 || m.getMaxKamas() != 0) throw IllegalStateException("Quest support template unavailable or reward-bearing")
        val g = m.getGrades().values.firstOrNull { x -> x.level == a.level } ?: throw IllegalStateException("Quest support level absent")
        if (g.spells == null || g.spells.isEmpty()) throw IllegalStateException("Quest support spell kit absent")
        return g
    }

    @JvmStatic
    fun start(f: Fight?, e: QuestCatalog.Encounter?) {
        if (f == null || e == null || e.allies!!.isEmpty() || f.getFrigostEncounterId() != e.id) return
        synchronized(f) {
            if (STARTED.contains(f)) return
            val owner = f.getInit0()
            if (owner == null || owner.getPlayer() == null || owner.isInvocation() || owner.fight !== f || owner.cell == null || !f.getTeam0().containsValue(owner) || !f.getOrderPlaying().contains(owner)) throw IllegalStateException("Quest support owner unavailable")
            validate(e)
            val cells = ArrayList<GameCase>()
            for (cell in f.getMap().getCases()) if (cell.isWalkable(false, true, -1) && cell.getFighters().isEmpty()) cells.add(cell)
            cells.sortWith(compareBy<GameCase> { cell -> PathFinding.getDistanceBetweenTwoCase(f.getMap(), owner.cell, cell) }.thenBy { cell -> cell.id })
            if (cells.size < e.allies!!.size) throw IllegalStateException("No free cell for quest support")
            var insertion = f.getOrderPlaying().indexOf(owner) + 1
            for (i in e.allies!!.indices) {
                val g = grade(e.allies!![i]).getCopyWithIndependentSpells(); g.setInFightID(f.getNextLowerFighterGuid())
                val ally = Fighter(f, g); ally.setTeam(owner.getTeam()); ally.setInvocator(owner); ally.setDemonisBusinessType(PREFIX + e.id + "_" + i)
                ally.setCell(cells[i]); cells[i].addFighter(ally); f.addFighterInTeam(ally, owner.getTeam()); f.getOrderPlaying().add(insertion++, ally)
                // Fuente grado remains unscaled. NPC support consumes no jugador invocación slot.
                // Native invocación lifecycle excludes loot/capture and removes it with its dueño.
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(f, 7, 181, owner.getId().toString(), ally.getGmPacket('+', true).substring(3))
                val water = e.allies!![i].waterVulnerabilitySpell
                if (water > 0) {
                    WATER.put(ally, water); val spell = g.spells[water]!!
                    spell.applySpellEffectToFight(f, ally, ally.cell!!, false, false)
                    // Startup precedes the first turno's cooldown decrement. Count
                    // this passive activación so HE cannot immediately recast it.
                    ally.addLaunchedSort(ally, spell, ally)
                    fight.spells.LaunchedSpell.forceCooldown(ally, water, spell.coolDown + 1)
                }
            }
            STARTED.add(f)
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(f, 7, 999, owner.getId().toString(), f.getGTL())
        }
    }

    /** Dundivad source10425: water removes protección and applies1MP penalty. */
    @JvmStatic
    fun preventDamage(fight: Fight, caster: Fighter, target: Fighter, element: Int, roll: Int, heal: Boolean): Boolean {
        val spell = WATER[target]
        if (spell == null || target.fight !== fight || target.isDead || heal || roll <= 0 || !target.haveState(56)) return false
        if (element != kernel.Constant.ELEMENT_EAU) return true
        target.setState(56, 0)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 950, target.getId().toString(), target.getId().toString() + ",56,0", 56)
        target.addBuff(169, 1, 1, 0, 0, 0, true, spell, target, false)
        return false
    }
}
