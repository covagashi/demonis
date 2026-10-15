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

    /**
     * Expulsa al cliente. Java: `LoginClient.java:51-55`, `close(true)` con MINA 2.0.7.
     * Con MINA 2.2.8 `close(true)` descarta las escrituras pendientes y el `AlEf` enviado
     * justo antes no llegaba nunca (S02 T4): `closeOnFlush()` lo entrega y luego cierra.
     * El Java hacía NPE aquí con la cuenta sin cargar (`WAIT_ACCOUNT`) y la sesión no se
     * cerraba; ahora se cierra igual.
     */
    fun kick() {
        val name = this.account?.name
        if (name != null && Config.loginServer!!.clients.containsKey(name))
            Config.loginServer!!.clients.remove(name)
        this.ioSession.closeOnFlush()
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
