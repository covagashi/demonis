package feature.modernclass.combat
import area.map.GameCase
import entity.monster.Monster
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import fight.spells.Spell
import fight.spells.SpellGrade
import game.world.World
import java.util.ArrayList

/** Explicit combate-only mapping of monster3120's four skills. Ids verificado unused
 * in both live spell tables; these are never character progression spells. */
class RoublabotSpellGrade private constructor(id: Int, rank: Int) :
        SpellGrade(id, rank, 2, if (id == 13451) 2 else 1, if (id == 30938) 1 else 7, 0, 0, id != 13453, id != 13451,
                false, false, 2, 0, 0, 1, false, ArrayList<Int>(), -1) {

    fun canTarget(f: Fight?, bot: Fighter?, cell: GameCase?): Boolean {
        if (f == null || bot == null || cell == null || ModernInvocationControl.ROUBLABOT != bot.getDemonisBusinessType() || !ModernInvocationControl.isMandatory(bot)) return false
        if (spellID == 13453) return RoublardBombManager.INSTANCE.isOwnedBombAt(bot, cell)
        if (spellID != 30938) return cell.isWalkable(true)
        if (bot.getIsHolding() != null) return cell.getFighters().isEmpty() && cell.isWalkable(true)
        val b = cell.getFirstFighter()
        return b != null && RoublardBombManager.INSTANCE.isOwnedBomb(bot, b) && !ModernMovementPolicy.immovable(b) && !b.haveState(8) && !b.haveState(6)
    }

    override fun applySpellEffectToFight(f: Fight, bot: Fighter?, cell: GameCase, crit: Boolean, trap: Boolean) {
        if (!canTarget(f, bot, cell)) return
        val id = spellID
        if (id == 13453) {
            RoublardBombManager.INSTANCE.detonate(f, bot!!, cell)
            return
        }
        if (id == 30938) {
            var b: Fighter? = bot!!.getIsHolding()
            val throwing = b != null
            if (!throwing) b = cell.getFirstFighter()
            val before = b!!.getCell()
            Effect.applyDemonisDirectEffect(f, bot, b, cell, id, level, if (throwing) 51 else 50, 0, 0, -1, 0, false)
            if (!throwing && bot.getIsHolding() === b) RoublardBombManager.INSTANCE.addComboToBombOncePerTurn(f, bot, b, 1, "pincettes")
            if (b.getCell() !== before) RoublardBombManager.INSTANCE.onFighterMoved(f, b)
            return
        }
        val dx = Integer.signum(cell.getModernCoordX() - bot!!.getCell()!!.getModernCoordX())
        val dy = Integer.signum(cell.getModernCoordY() - bot.getCell()!!.getModernCoordY())
        var target: Fighter? = null
        for (n in 1..(if (id == 13451) 1 else 7)) {
            val step = ModernZones.at(f, bot.getCell()!!.getModernCoordX() + dx * n, bot.getCell()!!.getModernCoordY() + dy * n)
            if (step == null || !step.isWalkable(true)) break
            if (step.getFirstFighter() != null) {
                target = step.getFirstFighter()
                break
            }
        }
        if (target == null || target === bot || target.getCell() === cell || ModernMovementPolicy.immovable(target) || target.haveState(6)) return
        val before = target.getCell()
        val amount = ModernZones.distance(before!!, cell)
        if (id == 13451) Effect.applyDemonisNoDamagePush(f, bot, target, bot.getCell(), 21015, level, amount)
        else Effect.applyDemonisDirectEffect(f, bot, target, cell, 21021, level, 6, amount, amount, -1, 0, false)
        if (target.getCell() !== before) {
            RoublardBombManager.INSTANCE.addComboAtOncePerTurn(f, bot, target.getCell()!!, 1, "robot:" + id)
            RoublardBombManager.INSTANCE.onFighterMoved(f, target)
        }
    }

    companion object {
        @JvmStatic
        fun isTechnicalId(id: Int): Boolean {
            return id == 13451 || id == 13452 || id == 13453 || id == 30938
        }

        @JvmStatic
        @Synchronized
        fun prepare(shell: Monster.MobGrade, rank: Int) {
            for (id in intArrayOf(13451, 13452, 13453, 30938)) {
                var s = World.world.getSort(id)
                if (s != null && s.getStatsByLevel(1) !is RoublabotSpellGrade) throw IllegalStateException("Roublabot spell collision " + id)
                if (s == null) {
                    s = Spell(id, if (id == 13451) "Poussette" else if (id == 13452) "Aspirateur" else if (id == 13453) "Détonation" else "Pincettes", 0, "0,0,0", -1, 0)
                    for (n in 1..3) s.addSortStats(n, RoublabotSpellGrade(id, n))
                    World.world.addSort(s)
                }
                @Suppress("UNCHECKED_CAST")
                (shell.getSpells() as MutableMap<Int, SpellGrade?>)[id] = s.getStatsByLevel(rank)
            }
        }
    }
}
