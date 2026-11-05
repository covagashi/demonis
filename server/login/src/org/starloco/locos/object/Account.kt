package org.starloco.locos.`object`

import org.starloco.locos.kernel.Main
import org.starloco.locos.login.LoginClient

import java.util.HashMap

class Account(
    val UUID: Int,
    val name: String,
    /** Hash bcrypt, o contraseña en claro de una cuenta antigua hasta su primer login (sprint 43, T8a). */
    var pass: String,
    var pseudo: String,
    val question: String,
    state: Byte,
    private val subscribe: Long,
    banned: Byte,
    bannedTime: Long
) {
    var client: LoginClient? = null
    var bannedTime: Long = 0
    var isBanned: Boolean = false
    var isMj: Boolean = false
        private set
    val players: MutableMap<Int, Player> = HashMap()

    var state: Byte = state
        private set

    init {
        this.isBanned = (banned.toInt() != 0)
        if (this.isBanned) this.bannedTime = bannedTime
    }

    fun setState(state: Int) {
        this.state = state.toByte()
        Main.database.accountData!!.update(this)
    }

    fun getSubscribeRemaining(): Long {
        val remaining = (subscribe - System.currentTimeMillis())
        return if (remaining <= 0) 0 else remaining
    }

    fun getSubscribe(): Long {
        val remaining = (subscribe - System.currentTimeMillis())
        return if (remaining <= 0) 0 else subscribe
    }

    fun addPlayer(player: Player) {
        if (players.containsKey(player.id))
            return
        players[player.id] = player
        if (!isMj) {
            if (player.group > 0)
                this.isMj = true
        }
    }
}
