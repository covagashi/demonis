package client.other;

import java.util.HashMap;

class Restriction {

    //region
    @JvmField
    var aggros: MutableMap<String, Long> = HashMap()

    @JvmField
    var command: Boolean = true

    companion object {
        @JvmField
        var restrictions: MutableMap<Int, Restriction> = HashMap()

        @JvmStatic
        fun get(id: Int): Restriction {
            val restriction = restrictions[id]
            if (restriction != null)
                return restriction
            return Restriction()
        }
        //endregion
    }
}
