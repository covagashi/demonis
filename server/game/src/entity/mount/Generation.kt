package entity.mount

object Generation {

    @JvmStatic
    fun getPods(generation: Int, level: Int): Int {
        return (100 + 50 * generation - 1) + (5 + 5 * (generation / 2)) * level * 15
    }

    @JvmStatic
    fun getEnergy(generation: Int): Int {
        return (1000 + 100 * generation - 1) + (10 + 5 * (generation / 2))
    }

    @JvmStatic
    fun getMaturity(generation: Int): Int {
        return generation * 1000
    }

    @JvmStatic
    fun getTimeGestation(generation: Int): Short {
        return (36 + 12 * generation).toShort()
    }

    @JvmStatic
    fun getLearningRate(generation: Int): Short {
        return when (generation) {
            2, 3, 4 -> 80.toShort()
            5, 6 -> 60.toShort()
            7, 8 -> 40.toShort()
            9, 10 -> 20.toShort()
            else -> 100.toShort()
        }
    }
}
