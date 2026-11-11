package org.starloco.locos.exchange.packet

import org.starloco.locos.exchange.ExchangeClient
import org.starloco.locos.kernel.Main
import org.starloco.locos.login.LoginClient
import org.starloco.locos.`object`.Server
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("org.starloco.locos.exchange.packet.PacketHandler")

object PacketHandler {

    @JvmStatic
    fun parser(client: ExchangeClient, packet: String) {
        try {
            // Upstream 1.14.8 (PacketHandler.java:16): una conexión desplazada no habla por el servidor.
            val current = client.server
            if (current != null && current.client !== client) {
                client.kick()
                return
            }
            when (packet[0]) {
                'F' -> { // Libre posiciones
                    val freePlaces = Integer.parseInt(packet.substring(1))
                    client.server!!.freePlaces = freePlaces
                }

                'S' -> { // Server
                    when (packet[1]) {
                        'H' -> { // Host
                            val server = client.server!!
                            val s = packet.substring(2).split(";")
                            server.ip = s[0]
                            server.port = Integer.parseInt(s[1])
                            client.send("SHK#")
                        }

                        'K' -> { // Clave
                            val s = packet.substring(2).split(";")
                            val id = Integer.parseInt(s[0])
                            val key = s[1]
                            val freePlaces = Integer.parseInt(s[2])

                            val server = Server.get(id)

                            if (server != null) {
                                if (server.key != key) {
                                    client.send("SKR#")
                                    client.kick()
                                    return
                                }

                                // Upstream 1.14.8 (PacketHandler.java:51).
                                if (client.server != null && client.server !== server) {
                                    client.kick()
                                    return
                                }
                                if (!server.attachClient(client)) {
                                    client.send("SKR#")
                                    client.kick()
                                    return
                                }
                                client.server = server
                                server.freePlaces = freePlaces
                                client.send("SKK#")
                            }
                        }

                        'S' -> { // Statut
                            if (client.server != null)
                                client.server!!.state = Integer.parseInt(packet.substring(2))
                        }
                    }
                }

                'W' -> { // Worker / game-side notificación
                    if (packet.length > 1 && packet[1] == 'S') {
                        // "WS<accountId>;<ticket>#" : le game enregistre un switch ticket
                        // para permitir al cliente de volver directement en selección de personaje.
                        var body = packet.substring(2)
                        val sharp = body.indexOf('#')
                        if (sharp >= 0) body = body.substring(0, sharp)
                        val parts = body.split(";", limit = 2)
                        if (parts.size == 2) {
                            try {
                                val accId = Integer.parseInt(parts[0])
                                LoginClient.SWITCH_TICKETS[parts[1]] = accId
                            } catch (ignored: NumberFormatException) {
                            }
                        }
                    }
                }

                'D' -> { // Data
                    when (packet[1]) {
                        'I' -> { // Id
                            when (packet[2].toString().toByte()) {
                                1.toByte() -> { // Mount
                                    val id = Main.database.worldEntityData!!.getNextMountId()
                                    client.send("DI1" + packet.substring(3) + ";" + id + "#")
                                }
                                2.toByte() -> { // Objeto
                                    val id2: Long
                                    id2 = Main.database.worldEntityData!!.getNextObjectId()
                                    client.send("DI2" + packet.substring(3) + ";" + id2 + "#")
                                }
                                3.toByte() -> { // QuestPlayer
                                    val id = Main.database.worldEntityData!!.getNextQuestPlayerId()
                                    client.send("DI3" + packet.substring(3) + ";" + id + "#")
                                }
                                4.toByte() -> { // Gremio
                                    val id = Main.database.worldEntityData!!.getNextGuildId()
                                    client.send("DI4" + packet.substring(3) + ";" + id + "#")
                                }
                                5.toByte() -> { // Mascota
                                    val id = Main.database.worldEntityData!!.getNextPetId()
                                    client.send("DI5" + packet.substring(3) + ";" + id + "#")
                                }
                            }
                        }

                        'M' -> Server.servers.values.stream()
                            .filter { server -> server != null && server.client != null && server.id != client.server!!.id }
                            .forEach { server -> server.send(packet + "#") }
                    }
                }

                else -> client.send("Packet undefined\"$packet\"#")
            }
        } catch (e: Exception) {
            log.error("Error en parser", e)
            client.kick()
        }
    }
}
