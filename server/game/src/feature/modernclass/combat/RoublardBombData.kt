package feature.modernclass.combat

/** Fuente-defined monstruo stats and explosión/wall ranks, no arbitrary daño fallback. */
object RoublardBombData {
    @JvmStatic
    fun comboPercent(combo: Int): Int = intArrayOf(0, 0, 20, 40, 60, 80, 100, 120, 140, 160, 190, 220, 250, 280, 320, 360)[Math.max(1, Math.min(15, combo))]

    @JvmStatic
    fun rank(source: Int, rank: Int): IntArray = when ("$source:$rank") {
        "13444:1" -> intArrayOf(10, 90, 10, 10, 30, 10, 10, 9, 10, 11, 12, 21, 24, 11, 12, 21, 24)
        "13444:2" -> intArrayOf(10, 90, 10, 10, 30, 10, 10, 13, 14, 12, 14, 24, 27, 12, 14, 24, 27)
        "13444:3" -> intArrayOf(10, 90, 10, 10, 30, 10, 10, 17, 19, 15, 17, 30, 33, 14, 14, 30, 33)
        "13435:1" -> intArrayOf(10, 90, 10, 10, 10, 10, 30, 9, 10, 8, 9, 15, 18, 8, 9, 15, 18)
        "13435:2" -> intArrayOf(10, 90, 10, 10, 10, 10, 30, 13, 14, 9, 10, 18, 21, 9, 10, 18, 21)
        "13435:3" -> intArrayOf(10, 90, 10, 10, 10, 10, 30, 17, 19, 12, 14, 24, 27, 12, 14, 24, 27)
        "13436:1" -> intArrayOf(10, 90, 10, 10, 10, 30, 10, 9, 10, 8, 9, 15, 18, 8, 9, 15, 18)
        "13436:2" -> intArrayOf(10, 90, 10, 10, 10, 30, 10, 13, 14, 9, 10, 18, 21, 9, 10, 18, 21)
        "13436:3" -> intArrayOf(10, 90, 10, 10, 10, 30, 10, 17, 19, 12, 14, 24, 27, 12, 14, 24, 27)
        "13491:1" -> intArrayOf(10, 90, 10, 30, 10, 10, 10, 12, 13, 8, 9, 15, 18, 8, 9, 15, 18)
        "13491:2" -> intArrayOf(10, 90, 10, 30, 10, 10, 10, 16, 17, 9, 10, 18, 21, 9, 10, 18, 21)
        "13491:3" -> intArrayOf(10, 90, 10, 30, 10, 10, 10, 20, 22, 12, 14, 24, 27, 12, 14, 24, 27)
        else -> throw IllegalArgumentException("Missing bomb rank " + source + ":" + rank)
    }
}
