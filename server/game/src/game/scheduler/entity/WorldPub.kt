package game.scheduler.entity;

import common.Formulas;
import common.SocketManager;
import game.scheduler.Updatable;

import java.util.ArrayList;

class WorldPub(wait: Int) : Updatable(wait) {

    override fun update() {
        if (this.verify()) {
            if (pubs.isNotEmpty()) {
                val pub = pubs[Formulas.getRandomValue(0, pubs.size - 1)]
                SocketManager.GAME_SEND_MESSAGE_TO_ALL("(Mensaje automático) : $pub", "046380")
            }
            //TimerWaiter.purge();
        }

    }

    override fun get(): Any? {
        return null
    }

    companion object {
        @JvmField
        val pubs: ArrayList<String> = ArrayList()

        @JvmField
        val updatable: Updatable = WorldPub(1200000)
    }
}
