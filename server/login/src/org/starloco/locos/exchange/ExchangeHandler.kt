package org.starloco.locos.exchange

import org.starloco.locos.kernel.Console
import org.starloco.locos.kernel.Logging
import org.apache.mina.core.buffer.IoBuffer
import org.apache.mina.core.service.IoHandler
import org.apache.mina.core.session.IdleStatus
import org.apache.mina.core.session.IoSession

import java.net.InetSocketAddress
import java.nio.charset.CharacterCodingException
import java.nio.charset.Charset
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("org.starloco.locos.exchange.ExchangeHandler")

class ExchangeHandler : IoHandler {

    override fun exceptionCaught(arg0: IoSession, arg1: Throwable) {
        this.setLogged(arg0, "exceptionCaught : " + arg1.message)
        Console.instance!!.write("eSession " + arg0.id + " exception : " + arg1.cause + " : " + arg1.message)
        if (arg1 !is java.io.IOException) log.error("eSession " + arg0.id + ": excepción", arg1)
    }

    override fun messageReceived(arg0: IoSession, arg1: Any) {
        val string = String((arg1 as IoBuffer).array())
        Console.instance!!.trace("eSession " + arg0.id + " < " + string)

        val client = arg0.attachment as ExchangeClient
        val message = bufferToString(arg1)

        if (client.server != null)
            Logging.getInstance().write("Game", "mensaje recibido de " + client.server!!.id + " : " + message)
        else {
            val socketAddress = arg0.remoteAddress as InetSocketAddress
            val inetAddress = socketAddress.address
            val IP = inetAddress.hostAddress
            Logging.getInstance().write("Game", "mensaje recibido de $IP : $message")
        }
        client.parser(message)
    }

    override fun messageSent(arg0: IoSession, arg1: Any) {
        val message = bufferToString(arg1)
        val client = arg0.attachment as ExchangeClient
        this.setLogged(arg0, "messageSent : $message")
        Console.instance!!.trace("eSession " + arg0.id + " > " + message)
    }

    override fun sessionClosed(arg0: IoSession) {
        Console.instance!!.trace("eSession " + arg0.id + " closed")
        // Upstream 1.14.8 (ExchangeHandler.java:58): el cliente va en el attachment, no en un
        // atributo, así que antes nunca entraba aquí.
        val client = arg0.attachment as? ExchangeClient
        client?.server?.detachClient(client)
        this.setLogged(arg0, "sessionClosed")
    }

    override fun sessionCreated(arg0: IoSession) {
        Console.instance!!.trace("eSession " + arg0.id + " created")
        arg0.attachment = ExchangeClient(arg0)

        val ioBuffer = IoBuffer.allocate(2048)
        ioBuffer.put("SK?".toByteArray())
        ioBuffer.flip()
        arg0.write(ioBuffer)

        this.setLogged(arg0, "sessionCreated")
    }

    override fun sessionIdle(arg0: IoSession, arg1: IdleStatus) {
        this.setLogged(arg0, "sessionIdle")
        Console.instance!!.trace("eSession " + arg0.id + " idle")
    }

    override fun inputClosed(session: IoSession) {
        session.closeNow()
    }

    override fun sessionOpened(arg0: IoSession) {
        this.setLogged(arg0, "sessionOpened")
    }

    fun bufferToString(o: Any): String {
        val actualBuffer = o as IoBuffer
        val buffer = IoBuffer.allocate(actualBuffer.capacity())
        buffer.put(o)
        buffer.flip()

        val cd = Charset.forName("UTF-8").newDecoder()

        try {
            return buffer.getString(cd)
        } catch (e: CharacterCodingException) {
            log.error("Error en bufferToString", e)
        }
        return "undefined"
    }

    private fun setLogged(arg0: IoSession, msg: String) {
        val client = arg0.attachment as ExchangeClient
        // S04: una conexión que se corta antes de identificarse (healthcheck) no tiene servidor.
        // Sprint 41: esas no se auditan (una cada 5 s llenaba el fichero).
        val server = client.server ?: return
        Logging.getInstance().write("Game", msg + " -> " + server.id)
    }
}
