package client.other;

import client.Player;

class Stalk(private var time: Long, private var tracked: Player?) {

    fun getTraque(): Player? {
        return this.tracked
    }

    fun setTraque(p: Player?) {
        this.tracked = p
    }

    fun getTime(): Long {
        return this.time
    }

    fun setTime(t: Long) {
        this.time = t
    }
}
