package event

/**
 * Creado por Locos el 02/10/2016.
 */
class EventReward(private val type: Byte, private val args: String) {

    companion object {
        @JvmStatic
        fun parse(rewards: String): Array<EventReward> {
            return arrayOf()
        }
    }
}
