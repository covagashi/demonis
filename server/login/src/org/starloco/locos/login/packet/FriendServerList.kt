package org.starloco.locos.login.packet

import org.starloco.locos.kernel.Main
import org.starloco.locos.login.LoginClient
import org.starloco.locos.`object`.Account
import org.starloco.locos.`object`.Server
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("org.starloco.locos.login.packet.FriendServerList")

object FriendServerList {

    @JvmStatic
    fun get(client: LoginClient, packet: String) {
        try {
            val name = Main.database.accountData!!.exist(packet)

            if (name == null) {
                client.send("AF")
                return
            }

            val account = Main.database.accountData!!.load(name)

            if (account == null) {
                client.send("AF")
                return
            }

            Main.database.playerData!!.load(account)
            client.send("AF" + getList(account))
        } catch (e: Exception) {
            log.error("Error en get", e)
        }
    }

    private fun getList(account: Account): String {
        val sb = StringBuilder()

        for (server in Server.servers.values) {
            val i = getNumber(account, server.id)
            if (i != 0)
                sb.append(server.id).append(",").append(i).append(";")
        }
        return sb.toString()
    }

    private fun getNumber(account: Account, id: Int): Int {
        var i = 0
        for (character in account.players.values)
            if (character.server == id)
                i++
        return i
    }
}
