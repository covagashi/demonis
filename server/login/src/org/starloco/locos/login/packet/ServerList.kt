package org.starloco.locos.login.packet

import org.starloco.locos.kernel.Console
import org.starloco.locos.login.LoginClient
import org.starloco.locos.`object`.Account
import org.starloco.locos.`object`.Server

object ServerList {

    @JvmStatic
    fun get(client: LoginClient) {
        client.send("AxK" + serverList(client.account!!))
    }

    private fun serverList(account: Account): String {
        val sb = StringBuilder(account.getSubscribeRemaining().toString() + "")

        for (server in Server.servers.values) {
            val i = characterNumber(account, server.id)
            if (i == 0)
                continue

            sb.append("|").append(server.id).append(",").append(i)
        }

        Console.instance!!.write("[" + account.client!!.ioSession.id + "] Enviando lista de servidores de la cuenta " + account.name + ". List : '" + sb.toString() + "'")
        return sb.toString()
    }

    private fun characterNumber(account: Account, server: Int): Int {
        var i = 0

        for (character in account.players.values)
            if (character != null)
                if (character.server == server)
                    i++

        return i
    }
}
