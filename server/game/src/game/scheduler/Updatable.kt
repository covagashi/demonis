package game.scheduler;

/**
 * Creado por Locos el 23/06/2015.
 */
abstract class Updatable(private val wait: Int) : IUpdatable {

    @JvmField
    protected var lastTime: Long = System.currentTimeMillis()

    protected fun verify(): Boolean {
        if (System.currentTimeMillis() - this.lastTime > this.wait) {
            this.lastTime = System.currentTimeMillis()
            return true
        }
        return false
    }

    abstract fun update()
}
