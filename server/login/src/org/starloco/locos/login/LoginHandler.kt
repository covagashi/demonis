package org.starloco.locos.login

import org.starloco.locos.kernel.Config
import org.starloco.locos.kernel.Console
import org.starloco.locos.tool.packetfilter.PacketFilter
import org.starloco.locos.tool.packetfilter.ProxyProtocolFilter
import org.apache.mina.core.service.IoHandler
import org.apache.mina.core.session.IdleStatus
import org.apache.mina.core.session.IoSession

import org.slf4j.LoggerFactory
import java.util.Random

private val log = LoggerFactory.getLogger("org.starloco.locos.login.LoginHandler")

class LoginHandler : IoHandler {

    override fun exceptionCaught(arg0: IoSession, arg1: Throwable) {
        Console.instance!!.write("session " + arg0.id + " exception : " + arg1.message)
        // Hasta S04 solo quedaba el mensaje; un fallo del parser no dejaba traza.
        if (arg1 !is java.io.IOException) log.error("session " + arg0.id + ": excepción", arg1)
    }

    override fun messageReceived(arg0: IoSession, arg1: Any) {
        if (arg0.getAttribute("client") is LoginClient) {
            val client = arg0.getAttribute("client") as LoginClient
            // Sprint 41 (T1): sesión y cuenta en cada línea de log de este paquete.
            org.slf4j.MDC.put("session", arg0.id.toString())
            client.account?.let { org.slf4j.MDC.put("account", it.name) }
            try {
                for (data in (arg1 as String).split("\n").dropLastWhile { it.isEmpty() }) {
                    // La contraseña cifrada no se escribe ni en DEBUG.
                    val shown = if (client.status == LoginClient.Status.WAIT_PASSWORD) "(contraseña)" else data
                    Console.instance!!.trace("session " + arg0.id + " : recv < " + shown)
                    client.parser(data)
                }
            } finally {
                org.slf4j.MDC.clear()
            }
        }
    }

    override fun messageSent(arg0: IoSession, arg1: Any) {
        Console.instance!!.trace("session " + arg0.id + " : sent > " + arg1.toString())
    }

    override fun sessionClosed(arg0: IoSession) {
        Console.instance!!.trace("session " + arg0.id + " closed")

        if (arg0.getAttribute("client") is LoginClient) {
            val client = arg0.getAttribute("client") as LoginClient
            client.account?.setState(0)
        }
    }

    override fun sessionCreated(arg0: IoSession) {
        if (!filter.authorizes(ProxyProtocolFilter.remoteIp(arg0)))
            arg0.close(true)
        else {
            Console.instance!!.trace("session " + arg0.id + " created")
            arg0.setAttribute("client", LoginClient(arg0, genKey()))
        }
    }

    override fun sessionIdle(arg0: IoSession, arg1: IdleStatus) {
        Console.instance!!.write("session " + arg0.id + " idle")
    }

    override fun inputClosed(session: IoSession) {
        session.closeNow()
    }

    override fun sessionOpened(arg0: IoSession) {
        Console.instance!!.trace("session " + arg0.id + " oppened")
    }

    fun genKey(): String {
        val alphabet = "abcdefghijklmnopqrstuvwxyz"
        val hashKey = StringBuilder()
        val rand = Random()

        for (i in 0 until 32)
            hashKey.append(alphabet[rand.nextInt(alphabet.length)])
        return hashKey.toString()
    }

    companion object {
        private val filter = PacketFilter().activeSafeMode()

        @JvmStatic
        @Synchronized
        fun sendToAll(packet: String) {
            val login = Config.loginServer ?: return

            for (client in login.getClients().values) {
                if (client == null) continue
                val ioSession = client.ioSession
                if (ioSession != null && (ioSession.isConnected || !ioSession.isClosing))
                    client.send(packet)
            }
        }
    }
}
