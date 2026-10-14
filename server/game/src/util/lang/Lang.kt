package util.lang

import client.Player
import util.lang.type.English
import util.lang.type.French
import util.lang.type.Spanish


/**
 * Creado por Locos el 06/12/2015.
 */
interface Lang {

    fun get(id: Int): String
    fun initialize()

    companion object {
        const val FRENCH: Byte = 1
        const val ENGLISH: Byte = 2
        const val SPANISH: Byte = 3

        @JvmStatic
        fun get(player: Player, index: Int): String {
            return get(player.gameClient.language, index)
        }

        @JvmStatic
        fun get(language: Byte, index: Int): String {
            return when (language.toInt()) {
                FRENCH.toInt() -> French.getInstance().get(index)
                ENGLISH.toInt() -> English.getInstance().get(index)
                SPANISH.toInt() -> Spanish.getInstance().get(index)
                else -> "Unknown lang data, please contact administrator."
            }
        }
    }
}
