package job.maging

import game.world.World

import java.util.ArrayList

class Rune(var id: Int, var weight: Float, var bonus: Byte) {

    private var characteristic: Int = 0
    private var characteristicString: String? = null

    init {
        this.setCharacteristic()
        this.setCharacteristicString()
        runes.add(this)
    }

    private fun setCharacteristic() {
        this.characteristic = Integer.parseInt(
            java.util.regex.Pattern.compile("#").split(World.world.getObjTemplate(this.id)!!.strTemplate)[0], 16)
    }

    private fun setCharacteristicString() {
        this.characteristicString = java.util.regex.Pattern.compile("#").split(World.world.getObjTemplate(this.id)!!.strTemplate)[0]
    }

    fun getCharacteristicString(): String? {
        return characteristicString
    }

    fun getCharacteristic(): Int {
        return characteristic
    }

    fun getChance(): ByteArray {
        return if (this.weight <= 1) byteArrayOf(66, 34, 0) else byteArrayOf(43, 50, 7)
    }

    companion object {
        @JvmField
        val runes: MutableList<Rune> = ArrayList()

        @JvmStatic
        fun getRuneById(id: Int): Rune? {
            for (rune in runes)
                if (rune.id == id)
                    return rune
            return null
        }

        @JvmStatic
        fun getRuneByCharacteristic(stat: Short): Rune? {
            for (rune in runes)
                if (rune.characteristic == stat.toInt())
                    return rune
            return null
        }

        @JvmStatic
        fun getRuneByCharacteristicAndByWeight(stat: Short): Rune? {
            var valid: Rune? = null
            var weight = 999f
            for (rune in runes) {
                if (rune.characteristic == stat.toInt() && weight > rune.weight) {
                    weight = rune.weight
                    valid = rune
                }
            }
            return valid
        }
    }
}
