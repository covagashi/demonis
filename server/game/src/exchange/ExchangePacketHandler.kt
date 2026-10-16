package exchange

import command.CommandPlayer
import database.Database
import exchange.transfer.DataQueue
import game.GameServer
import game.world.World
import kernel.Config
import kernel.Main

import java.text.SimpleDateFormat
import java.util.Date
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("exchange.ExchangePacketHandler")

object ExchangePacketHandler {

    @JvmStatic
    fun parser(recv: String) {
        for (raw in recv.javaSplit("#")) {
            if (raw.isEmpty()) continue
            var packet = raw
            try {
                when (packet[0]) {
                    'F' -> when (packet[1]) {
                        '?' -> {
                            val i = GameServer.MAX_PLAYERS - World.world.getOnlinePlayers().size
                            ExchangeClient.INSTANCE!!.send("F$i")
                        }
                    }
                    'S' -> when (packet[1]) {
                        'H' -> when (packet[2]) {
                            'K' -> {
                                ExchangeClient.logger.info("El servidor de login ha validado la conexión.")
                                // Re-report the current estado so a login restart does not
                                // leave this server flagged no disponible (estado 0 -> AXEd).
                                ExchangeClient.INSTANCE!!.send("SS" + GameServer.INSTANCE.getState())
                            }
                        }
                        'K' -> when (packet[2]) {
                            '?' -> {
                                val i = 50000 - GameServer.getClients().size
                                ExchangeClient.INSTANCE!!.send("SK" + Config.INSTANCE.SERVER_ID + ";" + Config.INSTANCE.SERVER_KEY + ";" + i)
                            }
                            'K' -> {
                                ExchangeClient.logger.info("El servidor de login ha aceptado la conexión.")
                                ExchangeClient.INSTANCE!!.send("SH" + Config.INSTANCE.ip + ";" + Config.INSTANCE.gamePort)
                            }
                            'R' -> {
                                ExchangeClient.logger.info("El servidor de login ha rechazado la conexión.")
                                Main.INSTANCE.stop("Conexión rechazada por el login")
                            }
                        }
                    }
                    'W' -> when (packet[1]) {
                        'A' -> {
                            val packetSplit = packet.javaSplit(";")
                            val id = Integer.parseInt(packetSplit[0].substring(2))
                            var account = World.world.getAccount(id)

                            if (account == null) {
                                Database.getStatics().accountData.load(id)
                                account = World.world.getAccount(id)
                            }

                            if (account != null) {
                                if (account.currentPlayer != null)
                                    account.gameClient!!.kick()
                                account.setSubscribe()
                                GameServer.addWaitingAccount(account)
                            }
                        }
                        'K' -> {
                            val id = Integer.parseInt(packet.substring(2))
                            Database.getStatics().playerData.updateAllLogged(id, 0)
                            Database.getStatics().accountData.setLogged(id, 0)
                            val account = World.world.getAccount(id)

                            if (account != null)
                                if (account.gameClient != null)
                                    account.gameClient!!.kick()
                        }
                    }
                    'D' -> when (packet[1]) {
                        'I' -> {
                            packet = packet.substring(2)

                            for (data in packet.javaSplit("DI")) {
                                val split = data.javaSplit(";")
                                var count = 0L
                                if (data.contains("F")) {
                                    break
                                }
                                try {
                                    count = java.lang.Long.parseLong(split[0].substring(1))
                                } catch (ignored: Exception) {
                                    count = java.lang.Long.parseLong(split[0].substring(0, 1))
                                }
                                val queue = DataQueue.queues[count]

                                when (java.lang.Byte.parseByte(data[0].toString())) {
                                    1.toByte(), 2.toByte(), 3.toByte(), 4.toByte(), 5.toByte() -> {
                                        if (split.size > 1)
                                            if (queue != null) (queue as DataQueue.Queue<Int>).setValue(Integer.parseInt(split[1]))
                                    }
                                }
                            }
                        }
                        'M' -> {
                            val split = packet.substring(2).javaSplit("|")
                            if (split.size > 1) {
                                val prefix = "<font color='#C35617'>[" + SimpleDateFormat("HH:mm").format(Date(System.currentTimeMillis())) + "] (" + CommandPlayer.canal + ") (" + split[1] + ") <b>" + split[0] + "</b>"
                                val message = "Im116;" + prefix + "~" + split[2] + "</font>"

                                World.world.getOnlinePlayers().stream().filter { p -> p != null && !p.noall }.forEach { p -> p.send(message.replace("%20", " ")) }
                            }
                        }
                    }
                }
            } catch (e: Exception) {
                log.error("Error en parser", e)
            }
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

