package util

import common.Formulas

import java.util.ArrayList

class RandomStats<Stats> {

    private val randoms: ArrayList<Stats> = ArrayList()

    fun add(pct: Int, `object`: Stats) {
        for (i in 0 until pct)
            this.randoms.add(`object`)
    }

    fun size(): Int {
        return randoms.size
    }

    fun get(): Stats {
        return this.randoms[Formulas.random.nextInt(this.randoms.size)]
    }
}
