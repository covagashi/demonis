package fight.traps

import area.map.GameCase
import common.PathFinding
import common.SocketManager
import fight.Fight
import fight.Fighter
import fight.spells.SpellGrade
import kernel.Constant

import java.util.ArrayList
import fight.verifIfTeamAllDead

class Trap(fight: Fight, caster: Fighter, cell: GameCase, size: Byte, trapSpell: SpellGrade, spell: Int, level: Byte, color: Int) {

    val caster: Fighter
    val cell: GameCase
    val size: Byte
    private val spell: Int
    private val trapSpell: SpellGrade
    private val fight: Fight
    val color: Int
    var isUnHide = false
        private set
    private var teamUnHide: Byte = -1
    var isPushing = false
        private set
    private val level: Byte
    private val animationSpell: Short

    init {
        this.fight = fight
        this.caster = caster
        this.cell = cell
        this.spell = spell
        this.size = size
        this.trapSpell = trapSpell
        this.color = color
        this.level = level
        this.animationSpell = Constant.getTrapsAnimation(spell)
        for (se in trapSpell.effects)
            if (se.effectID == 5) {
                this.isPushing = true
                break
            }
    }

    val spellID: Int
        get() = spell

    fun getTrapSpell(): SpellGrade {
        return trapSpell
    }

    fun setIsUnHide(f: Fighter) {
        this.isUnHide = true
        this.teamUnHide = f.team.toByte()
    }

    fun desappear() {
        this.desappear(this.caster.team + 1)
        if (!this.isUnHide) return
        this.desappear(this.teamUnHide + 1)
    }

    private fun desappear(team: Int) {
        val str = StringBuilder()
        val str2 = StringBuilder()
        str.append("GDZ-").append(this.cell.id).append(";").append(this.size.toInt()).append(";").append(this.color)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this.fight, team, 999, "" + this.caster.id + "", str.toString())
        str2.append("GDC").append(this.cell.id)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this.fight, team, 999, "" + this.caster.id + "", str2.toString())
    }

    fun appear(f: Fighter) {
        val str = StringBuilder()
        val str2 = StringBuilder()

        val team = f.team + 1
        str.append("GDZ+").append(this.cell.id).append(";").append(this.size.toInt()).append(";").append(this.color)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this.fight, team, 999, this.caster.id.toString() + "", str.toString(), 999)
        str2.append("GDC").append(this.cell.id).append(";Haaaaaaaaz3005;")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this.fight, team, 999, this.caster.id.toString() + "", str2.toString(), 999)
    }

    fun onTraped(target: Fighter) {
        this.fight.getAllTraps().remove(this)
        this.desappear()
        val str = "" + this.spell + "," + this.cell.id + "," + this.animationSpell + "," + this.level + ",1," + this.caster.id
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this.fight, 7, 306, "" + target.id + "", str)
        val fakeCaster = if (this.caster.player == null) Fighter(this.fight, this.caster.mob!!) else Fighter(this.fight, this.caster.player!!)
        fakeCaster.cell = this.cell
        val gc = if (this.size > 0) this.cell else target.cell
        this.trapSpell.applySpellEffectToFight(this.fight, fakeCaster, gc!!, false, true)

        this.fight.verifIfTeamAllDead()
    }

    companion object {
        @JvmStatic
        fun doTraps(fight: Fight, fighter: Fighter) {
            if (fighter.isDead) return
            val traps = ArrayList(fight.getAllTraps())
            val currentCell = fighter.cell!!.id.toShort()
            var idTrapPushing: Short = -1
            for (i in 0 until traps.size) {
                val trap = traps[i]
                if (trap.isPushing) {
                    // Se toma el primero trampa que empuja. Eso permite hacer de gran red
                    if (idTrapPushing.toInt() == -1 && PathFinding.getDistanceBetween(fight.getMap(), trap.cell.id, currentCell.toInt()) <= trap.size.toInt())
                        idTrapPushing = i.toShort()
                    continue
                }
                if (PathFinding.getDistanceBetween(fight.getMap(), trap.cell.id, currentCell.toInt()) <= trap.size.toInt())
                    trap.onTraped(fighter)
                if (fighter.isDead || fight.getState() == Constant.FIGHT_STATE_FINISHED)
                    return
            }
            if (idTrapPushing.toInt() != -1)
                traps[idTrapPushing.toInt()].onTraped(fighter)

        }

        @JvmStatic
        fun checkPushingTraps(fight: Fight, fighter: Fighter): Boolean {
            if (fighter.isDead) return false
            val traps = ArrayList(fight.getAllTraps())
            val currentCell = fighter.cell!!.id.toShort()
            for (i in 0 until traps.size) {
                val trap = traps[i]
                if (trap.isPushing && PathFinding.getDistanceBetween(fight.getMap(), trap.cell.id, currentCell.toInt()) <= trap.size.toInt())
                    return true
            }
            return false
        }
    }
}
