package org.starloco.locos.login

import org.starloco.locos.kernel.Config
import org.starloco.locos.login.packet.PacketHandler
import org.starloco.locos.`object`.Account
import org.apache.mina.core.session.IoSession

import java.util.concurrent.ConcurrentHashMap

class LoginClient(val ioSession: IoSession, val key: String) {

    lateinit var status: Status
    var account: Account? = null
    var maitain: Byte = 0
        private set

    var clientVersion: String? = null // By Coding Mestre

    init {
        this.send(POLICY)
        this.send("HC" + this.key)
        this.status = Status.WAIT_VERSION
    }

    fun send(obj: Any) {
        this.ioSession.write(obj)
    }

    fun parser(packet: String) {
        PacketHandler.parser(this, packet)
    }

    fun kick() {
        if (Config.loginServer!!.clients.containsKey(this.account!!.name))
            Config.loginServer!!.clients.remove(this.account!!.name)
        this.ioSession.close(true)
    }

    fun setMaintain() {
        this.maitain = 1
    }

    enum class Status {
        WAIT_VERSION, WAIT_PASSWORD, WAIT_ACCOUNT, WAIT_NICKNAME, WAIT_SWITCH_TICKET, SERVER
    }

    companion object {
        /**
         * Switch tickets stockés par le game via Exchange "WS<accountId>;<ticket>#".
         * Mapping ticket → accountId. Validés (y quitados) cuando el cliente se reconecta
         * con "#S\n<ticket>" para pasar directement a la selección de personaje.
         */
        @JvmField
        val SWITCH_TICKETS: MutableMap<String, Int> = ConcurrentHashMap()

        private const val POLICY = ("<?xml version=\"1.0\" encoding=\"UTF-8\"?>" +
                "<cross-domain-policy>" +
                "<site-control permitted-cross-domain-policies=\"all\"/>\n" +
                "<allow-access-from domain=\"*\" to-ports=\"*\" secure=\"false\"/>\n" +
                "<allow-http-request-headers-from domain=\"*\" headers=\"*\" secure=\"false\"/>" +
                "</cross-domain-policy>")
    }
}
