package org.starloco.locos.login

import org.starloco.locos.kernel.Config
import org.starloco.locos.kernel.Console
import org.apache.mina.core.session.IoSession
import org.starloco.locos.tool.packetfilter.ProxyProtocolFilter
import org.apache.mina.filter.codec.ProtocolCodecFilter
import org.apache.mina.filter.codec.textline.LineDelimiter
import org.apache.mina.filter.codec.textline.TextLineCodecFactory
import org.apache.mina.transport.socket.nio.NioSocketAcceptor

import java.io.IOException
import java.net.InetSocketAddress
import java.nio.charset.Charset
import java.util.HashMap
import java.util.TreeMap
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("org.starloco.locos.login.LoginServer")

class LoginServer {

    @JvmField
    val clients: MutableMap<String, LoginClient> = TreeMap()
    private val acceptor: NioSocketAcceptor = NioSocketAcceptor()

    init {
        // La cabecera PROXY de la pasarela WebSocket se lee antes del codec (sprint 35).
        acceptor.filterChain.addLast("proxy", ProxyProtocolFilter())
        acceptor.filterChain.addLast(
            "codec",
            ProtocolCodecFilter(TextLineCodecFactory(Charset.forName("UTF8"), LineDelimiter.NUL, LineDelimiter("\n\u0000")))
        )
        acceptor.handler = LoginHandler()
        acceptor.setCloseOnDeactivation(true)
    }

    fun start() {
        if (acceptor.isActive)
            return

        try {
            val bindAddress: InetSocketAddress
            if (Config.loginIp != null && Config.loginIp!!.isNotEmpty() && Config.loginIp != "0.0.0.0") {
                bindAddress = InetSocketAddress(Config.loginIp, Config.loginPort)
            } else {
                bindAddress = InetSocketAddress(Config.loginPort)
            }
            acceptor.bind(bindAddress)
            Console.instance!!.write(" > Login server bound on $bindAddress")
        } catch (e: IOException) {
            Console.instance!!.write(e.toString())
            Console.instance!!.write(" > Fail to bind acceptor : $e")
        } finally {
            Console.instance!!.write(
                " > Servidor de login iniciado en el puerto "
                        + Config.loginPort
            )
        }
    }

    fun stop() {
        if (!acceptor.isActive)
            return

        acceptor.unbind()
        acceptor.managedSessions.values.stream().filter { session -> session.isConnected || !session.isClosing }
            .forEach { session -> session.close(true) }
        acceptor.dispose()

        Console.instance!!.write(" > Servidor de login detenido.")
    }

    fun getClients(): MutableMap<Long, LoginClient> {
        val clients: MutableMap<Long, LoginClient> = HashMap()
        try {
            for ((id, session) in acceptor.managedSessions.entries) {
                if (session == null)
                    continue
                if (session.getAttribute("client") is LoginClient) {
                    val client = session.getAttribute("client") as LoginClient
                    if (client == null)
                        continue
                    clients[id] = client
                }
            }
        } catch (e: Exception) {
            log.error("Error en getClients", e)
        }
        return clients
    }

    fun getClient(id: Long): LoginClient? {
        val session = acceptor.managedSessions[id]
        if (session!!.getAttribute("client") is LoginClient)
            return session.getAttribute("client") as LoginClient
        return null
    }
}
