package game;

import kernel.Logging;
import kernel.Main;
import org.apache.mina.core.service.IoHandler;
import org.apache.mina.core.session.IdleStatus;
import org.apache.mina.core.session.IoSession;
import game.filter.PacketFilter;
import game.world.World;
import kernel.Config;
import org.apache.mina.filter.FilterEvent;
import org.slf4j.LoggerFactory
import org.slf4j.MDC

private val log = LoggerFactory.getLogger("game.GameHandler")

class GameHandler : IoHandler {

    @Throws(Exception::class)
    override fun sessionCreated(arg0: IoSession) {
        if (!filter.authorizes(game.filter.ProxyProtocolFilter.remoteIp(arg0))) {
            arg0.closeNow()
        } else {
            World.world.logger.debug("Session " + arg0.id + " created")
            arg0.setAttribute("client", GameClient(arg0))
            Main.refreshTitle()
        }
    }

    @Throws(Exception::class)
    override fun messageReceived(arg0: IoSession, arg1: Any) {
        val client = arg0.getAttribute("client") as GameClient
        // Sprint 41 (T1): sesión, cuenta y personaje en cada línea de log de este paquete.
        MDC.put("session", arg0.id.toString())
        client.account?.let { MDC.put("account", it.name) }
        client.player?.let { MDC.put("player", it.getName()) }
        GameMetrics.packetsReceived.inc()
        try {
            receive(arg0, client, arg1)
        } finally {
            MDC.clear()
        }
    }

    private fun receive(arg0: IoSession, client: GameClient, arg1: Any) {
        var packet: String? = arg1 as String?

        if (packet.equals("<policy-file-request/>", ignoreCase = true)) {
            arg0.write(GameClient.POLICY_FILE)
            arg0.closeOnFlush()
            return
        }

        var is143Packet = false
        if (packet!!.contains("ù")) {
            val parts = packet.javaSplit("ù")
            if (parts.size >= 3) {
                packet = parts[2]
                is143Packet = true
            }
        }

        if (!is143Packet && Config.INSTANCE.ENCRYPT_PACKET && !packet.startsWith("AT") && !packet.startsWith("Ak") && !packet.startsWith("CNXN") && !packet.startsWith("Wp")) {
            try {
                packet = World.world.getCryptManager().decryptMessage(packet, client.getPreparedKeys())
            } catch (e: Exception) {
                log.error("Error en messageReceived", e)
                World.world.logger.error("packet $arg1 error to decrypt")
                if (Logging.USE_LOG)
                    Logging.getInstance().write("Error", "packet error to decrypt -" + arg1 + " - " + e.message + " - " + (if (client.getSession() == null) "No session" else client.getSession().getId()) + " - " + (if (client.getPlayer() == null) "" else client.getPlayer().getName()))
            }
            if (packet != null) packet = packet.replace("\n", "")
            else packet = arg1 as String?
        }

        val s = packet!!.javaSplit("\n")

        for (str in s) {
            try {
                client.parsePacket(str)
            } catch (e: Exception) {
                // Un paquete malformado o un bug de manejador no debe cerrar la sesión.
                GameMetrics.packetErrors.inc()
                World.world.logger.error(
                    "Packet parse error on session " + arg0.id +
                        " (" + (if (client.getPlayer() == null) "?" else client.getPlayer().getName()) +
                        "): " + str, e)
            }
            if (Logging.USE_LOG)
                World.world.logger.trace((if (client.getPlayer() == null) "" else client.getPlayer().getName()) + " <-- " + str)
        }
    }

    override fun sessionClosed(arg0: IoSession) {
        this.kick(arg0)
        World.world.logger.debug("Session " + arg0.id + " closed")
    }

    override fun exceptionCaught(arg0: IoSession, arg1: Throwable) {
        // Un cliente que corta la conexión no es un error del servidor: sin traza.
        if (arg1 is java.io.IOException) log.warn("Session {}: {}", arg0.id, arg1.toString())
        else log.error("Session " + arg0.id + ": excepción de red", arg1)
        this.kick(arg0)
    }

    override fun messageSent(arg0: IoSession, arg1: Any) {
        val client = arg0.getAttribute("client") as GameClient?
        if (client != null) {
            if (Logging.USE_LOG) {
                var packet = arg1 as String?
                if (Config.INSTANCE.ENCRYPT_PACKET && !packet!!.startsWith("AT") && !packet.startsWith("HG"))
                    packet = World.world.getCryptManager().decryptMessage(packet, client.getPreparedKeys()).replace("\n", "")
                if (packet!!.startsWith("am") || packet.startsWith("GDM") || packet.startsWith("ASK") || packet.startsWith("AB")) {
                    //if(packet.length() > 16) {
                    //World.world.logger.trace((client.getPlayer() == null ? "" : client.getPlayer().getName()) + " --> " + packet.substring(0, 15) + "...");
                    //}
                    //else{
                    World.world.logger.trace((if (client.getPlayer() == null) "" else client.getPlayer().getName()) + " --> " + packet)
                    // }
                } else {
                    World.world.logger.trace((if (client.getPlayer() == null) "" else client.getPlayer().getName()) + " --> " + packet)
                }

            }
        }
    }

    @Throws(Exception::class)
    override fun inputClosed(ioSession: IoSession) {
        this.kick(ioSession)
        World.world.logger.debug("Input " + ioSession.id + " closed")
    }

    @Throws(Exception::class)
    override fun event(ioSession: IoSession, filterEvent: FilterEvent) {

    }

    override fun sessionIdle(arg0: IoSession, arg1: IdleStatus) {
        World.world.logger.info("Session " + arg0.id + " idle")
        /*GameClient client = (GameClient) arg0.getAttribute("client");
        if(client == null)
            return;
        if(client.getPlayer() == null)
            return;
        if (client.getPlayer().getFight() == null && client.getAccount().getCurrentPlayer() != null) {
            client.ping++;
            client.send("rping");
            if(client.ping == 3)
                client.kick();
        }*/
    }

    override fun sessionOpened(arg0: IoSession) {
        World.world.logger.debug("Session " + arg0.id + " opened")
    }

    private fun kick(arg0: IoSession) {
        val client = arg0.getAttribute("client") as GameClient?
        if (client != null) {
            //client.disconnect();
            client.kick()
            arg0.setAttribute("client", null)
            arg0.closeNow()
        }

    }

    companion object {
        private val filter = PacketFilter().activeSafeMode()
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

