package feature.frigost.quests

import area.map.GameCase
import client.Player
import common.PathFinding
import common.SocketManager
import entity.monster.Monster
import fight.Fight
import fight.Fighter
import fight.spells.EffectConstant
import game.world.World
import java.util.*
import feature.frigost.quests.QuestCompanionProfile.Definition
import client.setControlledInvocationAppearance
import fight.resetRoublabotControl
import fight.getGTL

/** Controlled combate actors. Definitions must contain mapped, installed hechizos.
 * This adapter never grants a sign, edits un cuenta, or modifies a native monstruo.
 * A caller must resolve the selected sign from the dueño's confirmed inventario. */
object QuestCompanionCombat {
    private const val PREFIX = "FRIGOST_COMPANION_"

    @JvmStatic
    fun isCompanion(f: Fighter?): Boolean = f != null && f.demonisBusinessType != null && f.demonisBusinessType!!.startsWith(PREFIX)

    @JvmStatic
    fun validate(d: Definition?) {
        if (d == null || d.companion <= 0 || d.name == null || d.name!!.trim().isEmpty() || d.nativeAppearance != 891 || d.gfx != 1523 || d.spells.size != 6) throw IllegalArgumentException("Incomplete mapped companion")
        val art = World.world.getMonstre(d.nativeAppearance)
        if (art == null || art.getGfxId() != d.gfx) throw IllegalStateException("Native Mini Nuit art absent")
        val expected = HashSet(Arrays.asList(0, 1, 11, 16, 23, 25, 26, 27, 28, 33, 34, 35, 36, 37, 48, 78, 79, 82, 83, 84))
        if (d.characteristics.keys != expected) throw IllegalArgumentException("Unreviewed companion characteristics")
        for (level in intArrayOf(1, 30, 99, 100, 159, 160, 200)) {
            val stats = QuestCompanionProfile.stats(d.characteristics, level)
            // Retro uses one esquiva/removal statistic for each resource. These
            // companions have exactly equal fuente removal/esquiva progressions.
            if (stats[27] != stats[82] || stats[28] != stats[83]) throw IllegalArgumentException("Independent removal requires a new native adapter")
            for (spell in d.spells.entries) {
                val grade = QuestCompanionProfile.grade(spell.value, level)
                if (spell.key <= 0 || World.world.getSort(spell.key) == null || grade > 0 && World.world.getSort(spell.key)!!.getSpellGrade(grade) == null) throw IllegalStateException("Companion spell rank not installed")
                if (level >= 30 && grade == 0) throw IllegalArgumentException("Companion kit incomplete at unlock")
            }
        }
    }

    @JvmStatic
    fun grade(d: Definition, level: Int): Monster.MobGrade {
        validate(d); if (level < 30 || level > 200) throw IllegalArgumentException("Companion requires level30..200")
        val v = QuestCompanionProfile.stats(d.characteristics, level)
        val spells = StringJoiner(";")
        for (s in d.spells.entries) spells.add(s.key.toString() + "@" + QuestCompanionProfile.grade(s.value, level))
        val resistance = StringJoiner(";"); for (id in intArrayOf(37, 33, 34, 35, 36, 27, 28)) resistance.add(v[id].toString())
        val grade = Monster.MobGrade(World.world.getMonstre(d.nativeAppearance)!!, 1, level, v[1]!!, v[23]!!, resistance.toString(), "0,0,0,0,0", v[16].toString() + ";" + v[25] + ";0;" + v[26], spells.toString(), Math.addExact(v[0]!!, v[11]!!), 1, 0, 0)
        grade.changeStats(EffectConstant.STATS_ADD_PROS.toString() + ":" + v[48] + "," + EffectConstant.STATS_ADD_FLEE + ":" + v[78] + "," + EffectConstant.STATS_ADD_TACKLE + ":" + v[79] + "," + EffectConstant.STATS_ADD_PUSH_DAMAGE + ":" + v[84])
        if (grade.spells.size != 6) throw IllegalStateException("Native companion kit silently truncated")
        return grade
    }

    @JvmStatic
    fun eligible(fight: Fight?, owner: Fighter?): Boolean {
        return (fight != null && fight.getType() == 4 && fight.getFrigostEncounterId() == 0 && owner != null && owner.fight === fight && owner.getPlayer() != null
            && owner.getPlayer()!!.fight === fight && !owner.getPlayer()!!.isInvocControlable && !owner.isInvocation() && !owner.isDouble() && !owner.isDead()
            && owner.lvl >= 30 && owner.lvl <= 200 && owner.getTeam() == 0 && fight.getTeam0()[owner.getId()] === owner
            && owner.cell != null && fight.getOrderPlaying().contains(owner) && fight.getTeam0().size < 8
            && fight.getTeam0().values.none { f -> isCompanion(f) && f.invocator === owner })
    }

    /** Returns null for un no disponible slot. Validate/build before touching combate. */
    @JvmStatic
    fun spawn(fight: Fight?, owner: Fighter, d: Definition): Fighter? {
        if (fight == null) return null
        synchronized(fight) {
            if (!eligible(fight, owner)) return null
            val grade = grade(d, owner.lvl)
            val free = ArrayList<GameCase>()
            for (cell in fight.getMap().getCases()) if (cell.isWalkable(false, true, -1) && cell.getFighters().isEmpty()) free.add(cell)
            free.sortWith(compareBy<GameCase> { cell -> PathFinding.getDistanceBetweenTwoCase(fight.getMap(), owner.cell, cell) }.thenBy { cell -> cell.id })
            if (free.isEmpty()) return null
            var id = fight.getSigIDFighter()
            while (id >= 0 || fight.getTeam0().containsKey(id) || fight.getTeam1().containsKey(id)) id = fight.getSigIDFighter()
            val proxy = Player.createFrigostCompanion(id, grade, owner); proxy.setControlledInvocationAppearance(d.name!!, d.gfx); proxy.setFight(fight)
            val actor = Fighter(fight, proxy); actor.setControllable(true); actor.setInvocator(owner); actor.setTeam(0); actor.setDemonisBusinessType(PREFIX + d.companion)
            actor.setCell(free[0]); actor.cell!!.addFighter(actor); fight.addFighterInTeam(actor, 0); fight.getOrderPlaying().add(fight.getOrderPlaying().indexOf(owner) + 1, actor); owner.getPlayer()!!.addCompagnon(proxy)
            // No nbrInvoc increment: this is un eighth equipo slot, not a hechizo invocación.
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 181, owner.getId().toString(), actor.getGmPacket('+', true).substring(3))
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 999, owner.getId().toString(), fight.getGTL())
            return actor
        }
    }

    @JvmStatic
    fun release(owner: Player?) {
        if (owner == null) return
        owner.getAllCompagnons().removeIf { proxy ->
            val old = proxy.fight ?: return@removeIf false
            val f = old.getFighterByPerso(proxy)
            if (!isCompanion(f) || f!!.invocator == null || f.invocator!!.getPlayer() !== owner) return@removeIf false
            old.resetRoublabotControl(f) // Existing mandatory-invocación UI restoration.
            if (owner.getCurrentCompagnon() === f) owner.deleteCurrentCompagnon()
            proxy.fight = null; true
        }
    }
}
