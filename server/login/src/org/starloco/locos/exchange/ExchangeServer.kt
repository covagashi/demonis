package org.starloco.locos.exchange

import org.starloco.locos.kernel.Config
import org.starloco.locos.kernel.Console
import org.apache.mina.core.session.IoSession
import org.apache.mina.transport.socket.SocketAcceptor
import org.apache.mina.transport.socket.nio.NioSocketAcceptor

import java.io.IOException
import java.net.InetSocketAddress
import java.util.HashMap
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("org.starloco.locos.exchange.ExchangeServer")

class ExchangeServer {

    private val acceptor: SocketAcceptor = NioSocketAcceptor()

    init {
        this.acceptor.isReuseAddress = true
        this.acceptor.handler = ExchangeHandler()
    }

    fun start() {
        if (this.acceptor.isActive)
            return

        try {
            this.acceptor.bind(InetSocketAddress(Config.exchangeIp, Config.exchangePort))
        } catch (e: IOException) {
            Console.instance!!.write(e.toString())
            Console.instance!!.write("Fail to bind acceptor : $e")
        } finally {
            Console.instance!!.write(
                " > Servidor de exchange iniciado en el puerto "
                        + Config.exchangePort
            )
        }
    }

    fun stop() {
        if (!this.acceptor.isActive)
            return

        this.acceptor.unbind()
        this.acceptor.managedSessions.values.stream().filter { session -> session.isConnected || !session.isClosing }
            .forEach { session -> session.close(true) }
        this.acceptor.dispose()

        Console.instance!!.write("Servidor de exchange detenido")
    }

    fun getClients(): MutableMap<Long, ExchangeClient> {
        val clients: MutableMap<Long, ExchangeClient> = HashMap()
        try {
            for ((id, session) in this.acceptor.managedSessions.entries) {
                if (session == null)
                    continue
                if (session.getAttribute("client") is ExchangeClient) {
                    val client = session.getAttribute("client") as ExchangeClient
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
}
