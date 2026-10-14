package util

/**
 * Creado por Locos el 20/09/2015.
 */
interface Points {

    fun load(user: String?): Int
    fun update(id: Int, points: Int)
}
