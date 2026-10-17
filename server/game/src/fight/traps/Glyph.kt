package fight.traps

import area.map.GameCase
import common.PathFinding
import common.SocketManager
import fight.Fight
import fight.Fighter
import fight.spells.Spell
import fight.spells.SpellGrade
import feature.frigost.FrigostRuntime
import game.world.World
import fight.verifIfTeamAllDead

class Glyph(private var fight: Fight, var caster: Fighter, var cell: GameCase, private var area: String,
            private var trapSpell: SpellGrade, private var duration: Byte, var spell: Int, var color: Int) {

    private var zonecells: List<GameCase>? = null
    var size: Byte = 0
        private set

    init {
        this.zonecells = PathFinding.getCellListFromAreaString(fight.getMap(), cell.id, caster.cell!!.id, this.area)
        this.size = World.world.getCryptManager().getIntByHashedValue(this.area[1]).toByte()
    }

    val cellsZone: List<GameCase>?
        get() = this.zonecells

    fun decrementDuration(): Int {
        //if(this.duration == -1) return -1;
        this.duration--
        return this.duration.toInt()
    }

    fun onTrapped(target: Fighter) {
        val spell = World.world.getSort(this.spell)
        val str = this.spell.toString() + "," + this.cell.id + ", 0, 1, 1," + this.caster.id
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this.fight, 7, 307, target.id.toString() + "", str)
        this.trapSpell.applySpellEffectToFight(this.fight, this.caster, target.cell!!, false, true)
        this.fight.verifIfTeamAllDead()
    }

    private fun desappear(team: Int) {
        val str = StringBuilder()
        val str2 = StringBuilder()
        str.append("GDZ-").append(this.cell.id).append(";").append(this.size.toInt()).append(";").append(this.color)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this.fight, team, 999, "" + this.caster.id + "", str.toString())
        str2.append("GDC").append(this.cell.id)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this.fight, team, 999, "" + this.caster.id + "", str2.toString())
    }

    fun appear() {
        val str = StringBuilder()
        val str2 = StringBuilder()
        str.append("GDZ")
        str2.append("GDC")
        if (this.area.substring(0, 1) != "C") {
            for (zonecell in zonecells!!) {
                if (zonecell.isWalkable(false)) {
                    str.append("+" + zonecell.id).append(";0;").append(this.color).append("|")
                    str2.append(zonecell.id).append(";Haaaaaaaaa3005;").append("|")
                }
            }
            str.deleteCharAt(str.length - 1)
            str2.deleteCharAt(str2.length - 1)
        } else {
            str.append("+" + this.cell.id + ";" + this.size + ";" + this.color)
            str2.append(this.cell.id).append(";Haaaaaaaaa3005;")
        }
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 999, caster.id.toString() + "", str.toString(), 999)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 999, caster.id.toString() + "", str2.toString(), 999)
        FrigostRuntime.INSTANCE.onGlyphCreated(fight, caster, cell.id, spell, size.toInt())
    }

    fun disappear() {
        val str = StringBuilder()
        val str2 = StringBuilder()
        str.append("GDZ")
        str2.append("GDC")

        if (this.area.substring(0, 1) != "C") {
            for (zonecell in zonecells!!) {
                str.append("-" + zonecell.id).append(";0;").append(this.color).append("|")
                str2.append(zonecell.id).append("|")
            }
            str.deleteCharAt(str.length - 1)
            str2.deleteCharAt(str2.length - 1)
        } else {
            str.append("-" + this.cell.id + ";" + this.size + ";" + this.color)
            str2.append(this.cell.id)
        }
        SocketManager.GAME_SEND_GDZ_PACKET_TO_FIGHT_DONE(this.fight, 7, str.toString())
        SocketManager.GAME_SEND_GDC_PACKET_TO_FIGHT_DONE(this.fight, 7, str2.toString())
        FrigostRuntime.INSTANCE.onGlyphRemoved(fight, caster, cell.id, spell, size.toInt())

    }
}
