package org.starloco.locos.`object`

import org.starloco.locos.exchange.ExchangeClient
import org.starloco.locos.login.LoginHandler

import java.util.HashMap

class Server(val id: Int, val key: String, val sub: Int) {
    var port: Int = 0
    var state: Int = 0
        set(value) {
            field = value
            sendHostListToAll()
        }
    var freePlaces: Int = 0
    var ip: String? = null
    var client: ExchangeClient? = null

    init {
        servers[this.id] = this
    }

    fun setFreePlaces() {
        val client = this.client ?: return
        client.send("F?#")
    }

    fun send(arg0: Any) {
        val client = this.client ?: return
        if (this.client == null) return
        if (arg0 is String) {
            client.send(arg0)
        } else {
            client.ioSession.write(arg0)
        }
    }

    companion object {
        @JvmField
        val servers: MutableMap<Int, Server> = HashMap()

        @JvmStatic
        fun get(id: Int): Server? {
            return if (!servers.containsKey(id))
                null
            else
                servers[id]
        }

        private fun sendHostListToAll() {
            LoginHandler.sendToAll(getHostList())
        }

        @JvmStatic
        fun getHostList(): String {
            val sb = StringBuilder("AH")
            servers.values.stream().filter { server -> server != null }.forEach { server ->
                sb.append(if (sb.length > 2) "|" else "").append(server.id).append(";").append(server.state).append(";110;1")
            }
            return sb.toString()
        }
    }
}
