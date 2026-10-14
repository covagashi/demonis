package feature.frigost

import fight.Fight
import fight.Fighter
import java.util.HashMap
import java.util.HashSet

class FrigostFightContext(private val fight: Fight, private val boss: Fighter?, private val mechanic: FrigostBossMechanic) {

    private var bossInvulnerable = false
    private var relockOnTurnStartFighterId: Int? = null
    private var relockAtRound = -1
    private val counters = HashMap<String, Int>()
    private val flags = HashSet<String>()
    private val cellSets = HashMap<String, MutableSet<Int>>()

    fun getFight(): Fight = fight

    fun getBoss(): Fighter? = boss

    fun getMechanic(): FrigostBossMechanic = mechanic

    fun isBoss(fighter: Fighter?): Boolean = fighter != null && boss != null && fighter.getId() == boss.getId()

    fun isBossInvulnerable(): Boolean = bossInvulnerable

    fun setBossInvulnerable(bossInvulnerable: Boolean) {
        this.bossInvulnerable = bossInvulnerable
        if (bossInvulnerable) {
            clearRelockPolicy()
        }
    }

    fun openUntilTurnStart(fighter: Fighter?) {
        bossInvulnerable = false
        relockOnTurnStartFighterId = fighter?.getId()
        relockAtRound = -1
    }

    fun openForRounds(rounds: Int) {
        bossInvulnerable = false
        relockOnTurnStartFighterId = null
        relockAtRound = fight.getTurnTotal() + Math.max(1, rounds)
    }

    fun evaluateRelock(current: Fighter?) {
        if (bossInvulnerable) {
            return
        }
        if (relockOnTurnStartFighterId != null && current != null
            && current.getId() == relockOnTurnStartFighterId) {
            setBossInvulnerable(true)
            return
        }
        if (relockAtRound >= 0 && fight.getTurnTotal() >= relockAtRound) {
            setBossInvulnerable(true)
        }
    }


    fun incrementCounter(key: String?): Int {
        if (key == null || key.isEmpty()) {
            return 0
        }
        val value = counters.getOrDefault(key, 0) + 1
        counters.put(key, value)
        return value
    }

    fun getCounter(key: String?): Int = if (key == null) 0 else counters.getOrDefault(key, 0)

    fun setCounter(key: String?, value: Int) {
        if (key != null && !key.isEmpty()) {
            counters.put(key, value)
        }
    }

    fun setFlag(key: String?) {
        if (key != null && !key.isEmpty()) {
            flags.add(key)
        }
    }

    fun hasFlag(key: String?): Boolean = key != null && flags.contains(key)

    fun clearFlag(key: String?) {
        if (key != null) {
            flags.remove(key)
        }
    }


    fun addCell(key: String?, cellId: Int) {
        if (key == null || key.isEmpty() || cellId < 0) {
            return
        }
        cellSets.getOrPut(key) { HashSet() }.add(cellId)
    }

    fun removeCell(key: String?, cellId: Int) {
        if (key == null) {
            return
        }
        val cells = cellSets.get(key) ?: return
        cells.remove(cellId)
        if (cells.isEmpty()) {
            cellSets.remove(key)
        }
    }

    fun containsCell(key: String?, cellId: Int): Boolean {
        val cells = if (key == null) null else cellSets.get(key)
        return cells != null && cells.contains(cellId)
    }

    fun getCellsSnapshot(key: String?): Set<Int> {
        val cells = if (key == null) null else cellSets.get(key)
        if (cells == null || cells.isEmpty()) {
            return java.util.Collections.emptySet()
        }
        return HashSet(cells)
    }

    fun clearCells(key: String?) {
        if (key != null) {
            cellSets.remove(key)
        }
    }

    private fun clearRelockPolicy() {
        relockOnTurnStartFighterId = null
        relockAtRound = -1
    }
}
