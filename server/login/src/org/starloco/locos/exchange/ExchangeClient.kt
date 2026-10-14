package org.starloco.locos.exchange

import org.starloco.locos.exchange.packet.PacketHandler
import org.starloco.locos.`object`.Server
import org.apache.mina.core.buffer.IoBuffer
import org.apache.mina.core.session.IoSession

class ExchangeClient(val ioSession: IoSession) {

    var server: Server? = null

    fun send(s: String) {
        val ioBuffer = IoBuffer.allocate(20480)
        ioBuffer.put(s.toByteArray())

        this.ioSession.write(ioBuffer.flip())
    }

    fun parser(packet: String) {
        PacketHandler.parser(this, packet)
    }

    fun kick() {
        this.ioSession.close(true)
    }
}
