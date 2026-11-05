/*
Versión: 1.0.67
Author: Demonis contributor
Script/File: DiscordBot.kt
Descripción: Produce las informaciones Discord en leyendo los puntos tienda desde el abstracción de cuenta activa.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package other

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.LoggerContext
import common.SocketManager
import database.Database
import game.GameServer
import game.scheduler.entity.WorldSave
import game.world.World
import kernel.Config
import kernel.Main
import net.dv8tion.jda.api.JDA
import net.dv8tion.jda.api.JDABuilder
import net.dv8tion.jda.api.entities.Activity
import net.dv8tion.jda.api.entities.channel.concrete.TextChannel
import net.dv8tion.jda.api.entities.channel.middleman.MessageChannel
import net.dv8tion.jda.api.events.message.MessageReceivedEvent
import net.dv8tion.jda.api.hooks.ListenerAdapter
import net.dv8tion.jda.api.requests.GatewayIntent
import org.slf4j.LoggerFactory
import util.lang.Lang
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import javax.security.auth.login.LoginException
import fight.cast
import fight.endFight

private val log = LoggerFactory.getLogger("other.DiscordBot")

class DiscordBot : ListenerAdapter() {
    private val token = Config.INSTANCE.DISCORD_KEY
    private var jda: JDA? = null
    private val targetChannelId = Config.INSTANCE.DISCORD_CHANNEL_COMMAND


    @Throws(LoginException::class)
    fun start() {
        jda = JDABuilder.createDefault(token)
                .enableIntents(GatewayIntent.GUILD_MESSAGES, GatewayIntent.MESSAGE_CONTENT) // Enable MESSAGE_CONTENT intent
                .addEventListeners(this)
                .build()

        refreshActivity()
        setLogLevel(Level.ERROR)
    }

    fun refreshActivity() {
        val nbOfPlayer = World.world.getOnlinePlayers().stream().count()
        this.jda!!.presence.activity = Activity.of(Activity.ActivityType.PLAYING,
                "Demonis [Retro] - $nbOfPlayer")
    }

    private fun analyseCommand(command: String, event: MessageReceivedEvent) {
        var canGo = false
        var mess = ""
        val commandParts = command.javaSplit(Regex("\\s+")).toTypedArray()
        val mainCommand = if (commandParts.size > 1) commandParts[0] else command
        when (mainCommand.uppercase()) {
            "HELP" -> {
                canGo = true
                mess = "__Commandes disponibles :__\n"
                mess += "1. Dar regalos a todo el mundo : **ALLGIFTS [templateid] [quantity] [jp=1 ou 0]**.\n"
                mess += "2. Dar regalos a un personaje específico : **GIFT [nombre] [templateid] [cantidad] [jp=1 o 0]**.\n"
                mess += "3. Información general sobre el servidor : **INFOS**.\n"
                mess += "4. Obtener información sobre un jugador : **PLAYER [Nombre]**.\n"
                mess += "5. Lanzar un guardado del juego : **SAVE**.\n"
                mess += "6. Reiniciar el servidor : **EXIT**.\n"
                mess += "7. Enviar un mensaje de anuncio al servidor : **A [Message]**.\n"
                mess += "8. Enviar un mensaje con tu pseudo al servidor : **ANAME [Message]**.\n"
                mess += "9. Activar/Desactivar los combates en juego : **BLOCKFIGHT [1/0]**.\n"
                mess += "10. Dar puntos de tienda a un personaje : **POINTS [puntos] [nombre]**.\n"
                mess += "11. Banear la IP de un personaje : **BANIP [IP/NOMBRE JUGADOR]**.\n"
                mess += "12. Banear un jugador durante x días : **BANTIME [NOMBRE JUGADOR]**.\n"
                mess += "13. Banear un jugador permanentemente : **BAN [NOMBRE JUGADOR]**.\n"
                mess += "14. Desbanear un jugador : **UNBAN [NOMBRE JUGADOR]**.\n"
                mess += "15. Terminar todos los combates : **ENDFIGHTALL**"
            }
            "ENDFIGHTALL" -> {
                canGo = true
                try {
                    for (client in GameServer.getClients()) {
                        val player = client.player ?: continue
                        val f = player.fight ?: continue
                        try {
                            if (f.getLaunchTime() > 1)
                                continue
                            f.endFight(true)
                            mess += "El combate de **" + player.name + "** ha terminado.\n"
                        } catch (e: Exception) {
                            // ok
                            mess += "El combate de " + player.name + " ya ha terminado.\n"
                        }
                    }
                } catch (e: Exception) {
                    log.error("Error en analyseCommand", e)
                    mess += "Error en el comando **endfightall** : " + e.message + "."
                } finally {
                    mess += "Todos los combates han terminado."
                }
            }
            "BANIP" -> {
                canGo = true
            }
            "UNBAN" -> {
                canGo = true
                if (commandParts.size >= 2) {
                    val look: client.Player? = World.world.getPlayerByName(commandParts[1])
                    if (look != null) {
                        look.account!!.banned = false
                        Database.getStatics().banIpData.delete(look.account!!.currentIp)
                        mess = "El jugador **" + look.name + "** ha sido desbaneado con éxito."
                    } else {
                        mess = "¡No se ha encontrado ningún personaje con ese nombre!"
                    }
                } else {
                    mess = "Error de sintaxis : **UNBAN NOM**."
                }
            }
            "BAN" -> {
                canGo = true
                var days: Short = 0

                try {
                    days = commandParts[2].toShort()
                } catch (ignored: Exception) {
                }

                if (commandParts.size >= 2) {
                    val look: client.Player? = World.world.getPlayerByName(commandParts[1])
                    if (look != null) {
                        look.account!!.banned = true
                        Database.getStatics().accountData.updateBannedTime(look.account!!, System.currentTimeMillis() + 86400000 * days)

                        mess = "El jugador **" + look.name + "** ha sido baneado permanentemente y desconectado del juego si estaba conectado !"
                        if (look.fight == null) {
                            if (look.gameClient != null)
                                look.gameClient.kick()
                        } else {
                            SocketManager.send(look, "Im1201;" + "Arwase")
                        }

                    } else {
                        mess = "¡No se ha encontrado ningún personaje con ese nombre!"
                    }
                } else {
                    mess = "Error de sintaxis : **BAN NOM**."
                }
            }
            "GIFT" -> {
                canGo = true
                var name = ""
                var template = -1
                var quantity = 0
                var jp = 0
                var allParam = true
                try {
                    name = commandParts[1]
                    template = Integer.parseInt(commandParts[2])
                    quantity = Integer.parseInt(commandParts[3])
                    jp = Integer.parseInt(commandParts[4])
                } catch (e: Exception) {
                    mess = "Parámetros incorrectos : GIFT [nombre] [templateid] [cantidad] [jp=1 o 0]"
                    allParam = false
                }
                if (allParam) {
                    val gift = "$template,$quantity,$jp"

                    val receiver: client.Player? = World.world.getPlayerByName(name)

                    if (receiver == null) {
                        mess = "¡No se ha encontrado ningún personaje con el nombre **$name** !"
                    } else {
                        val gifts = Database.getDynamics().giftData.getByAccount(receiver.account!!.id)
                        if (gifts.isNullOrEmpty()) {
                            Database.getDynamics().giftData.update(receiver.account!!.id, gift)
                        } else {
                            Database.getDynamics().giftData.update(receiver.account!!.id, "$gifts;$gift")
                        }
                        mess = "El jugador **$name (" + receiver.account!!.pseudo + ")** ha recibido el regalo **$template** x **$quantity**."
                    }
                }
            }
            "ALLGIFTS" -> {
                canGo = true
                var template = -1
                var quantity = 0
                var jp = 0
                var allParam2 = true
                try {
                    template = Integer.parseInt(commandParts[1])
                    quantity = Integer.parseInt(commandParts[2])
                    jp = Integer.parseInt(commandParts[3])
                } catch (e: Exception) {
                    mess = "Parámetros incorrectos : ALLGIFTS [templateid] [cantidad] [jp=1 o 0]"
                    allParam2 = false
                }
                if (allParam2) {
                    val gift = "$template,$quantity,$jp"

                    for (account in World.world.getAccounts()) {
                        val gifts = Database.getDynamics().giftData.getByAccount(account.id)
                        if (gifts.isNullOrEmpty()) {
                            Database.getDynamics().giftData.update(account.id, gift)
                        } else {
                            Database.getDynamics().giftData.update(account.id, "$gifts;$gift")
                        }
                    }
                    mess = World.world.getAccounts().size.toString() + " cuentas han recibido el regalo : **" + template + "** x **" + quantity + "**."
                }
            }
            "INFOS" -> {
                canGo = true
                var uptime = System.currentTimeMillis() - Config.INSTANCE.startTime
                val day = (uptime / (1000 * 3600 * 24)).toInt()
                uptime %= (1000 * 3600 * 24).toLong()
                val hour = (uptime / (1000 * 3600)).toInt()
                uptime %= (1000 * 3600).toLong()
                val min = (uptime / (1000 * 60)).toInt()
                uptime %= (1000 * 60).toLong()
                val sec = (uptime / 1000).toInt()

                var message = "\n<u><b>Global informations system of the Demonis emulator :</b></u>\n\n<u>Uptime :</u> " + day + "j " + hour + "h " + min + "m " + sec + "s.\n"
                message += "Online players         : " + GameServer.getClients().size + "\n"
                message += "Unique online players  : " + GameServer.getPlayersNumberByIp() + "\n"
                message += "Online clients         : " + GameServer.getClients().size + "\n"


                val mb = 1024 * 1024
                val instance = Runtime.getRuntime()

                message += "\n<u>Heap utilization statistics :</u>"
                message += "\nTotal Memory : " + instance.totalMemory() / mb + " Mo."
                message += "\nFree Memory  : " + instance.freeMemory() / mb + " Mo."
                message += "\nUsed Memory  : " + (instance.totalMemory() - instance.freeMemory()) / mb + " Mo."
                message += "\nMax Memory   : " + instance.maxMemory() / mb + " Mo."
                message += "\n\n<u>Available processor :</u> " + instance.availableProcessors()
                val list = Thread.getAllStackTraces().keys

                var news = 0
                var running = 0
                var blocked = 0
                var waiting = 0
                var sleeping = 0
                val terminated = 0
                for (thread in list) {
                    when (thread.state) {
                        Thread.State.NEW -> news++
                        Thread.State.RUNNABLE -> running++
                        Thread.State.BLOCKED -> blocked++
                        Thread.State.WAITING -> waiting++
                        Thread.State.TIMED_WAITING -> sleeping++
                        Thread.State.TERMINATED -> news++
                        else -> {}
                    }
                }

                message += "\n\n<u>Informations of " + list.size + " threads :</u> "
                message += "\nNEW           : " + news
                message += "\nRUNNABLE      : " + running
                message += "\nBLOCKED       : " + blocked
                message += "\nWAITING       : " + waiting
                message += "\nTIMED_WAITING : " + sleeping
                message += "\nTERMINATED    : " + terminated

                if (commandParts.size > 1) {
                    message += "List of all threads :\n"
                    for (thread in list)
                        message += "- " + thread.id + " -> " + thread.name + " -> " + thread.state.name.uppercase() + "" + (if (thread.isDaemon) " (Daemon)" else "") + ".\n"
                }
                mess += message
            }
            "PLAYER" -> {
                canGo = true
                if (commandParts.size >= 2) {
                    val look: client.Player? = World.world.getPlayerByName(commandParts[1])
                    if (look != null) {
                        mess = "__Información sobre el jugador **" + look.name + "**__\n"
                        mess += "**Nombre de cuenta y Pseudo** : " + look.account!!.name + "(" + look.account!!.pseudo + ")\n"
                        mess += "**Adresse IP**  : " + look.account!!.currentIp + "\n"
                        mess += "**Última conexión** : " + look.account!!.lastConnectionDate + "\n"
                        mess += "**Nivel**  : " + look.level + "\n"
                        mess += "**Position Actuelle**  : " + look.curMap + "\n"
                        mess += "**Kamas en Inventario**  : " + look.kamas + "\n"
                        mess += "**Kamas en Banco**  : " + look.bankKamas + "\n"
                        mess += "**Puntos de tienda**  : " + look.account!!.getBoutiquePoints() + "\n"
                        mess += "**Gremio**  : " + look.guild!!.name + "\n"
                        mess += "**Capital & Puntos de hechizos**  : " + look.get_capital() + " - " + look.get_spellPts() + "\n"
                    } else {
                        mess = "¡No se ha encontrado ningún personaje con ese nombre!"
                    }
                } else {
                    mess = "Error de sintaxis : **NOMBRE JUGADOR**."
                }
            }
            "SAVE" -> {
                canGo = true
                WorldSave.cast(1)
                mess = "¡Guardado lanzado!"
            }
            "BLOCKFIGHT" -> {
                canGo = true
                if (commandParts.size >= 2) {
                    try {
                        val i = Integer.parseInt(commandParts[1])
                        if (i == 0) {
                            Main.INSTANCE.fightAsBlocked = false
                            for (player in World.world.getOnlinePlayers())
                                player.sendServerMessage(Lang.get(player, 15))
                            mess = "Los combates han sido desbloqueados."
                        } else if (i == 1) {
                            for (player in World.world.getOnlinePlayers())
                                player.sendServerMessage(Lang.get(player, 14))
                            mess = "Los combates han sido bloqueados."
                        } else {
                            mess = "Los combates han sido bloqueados."
                        }
                    } catch (e: NumberFormatException) {
                        mess = "Error de sintaxis : **BLOCKFIGHT 1 ou BLOCKFIGHT 0**."
                    }
                } else {
                    mess = "Error de sintaxis : **BLOCKFIGHT 1 ou BLOCKFIGHT 0**."
                }
            }
            "REBOOT", "EXIT" -> {
                canGo = true
                var time = 10
                var lanch = 1
                if (commandParts.size > 2) {
                    lanch = Integer.parseInt(commandParts[1])
                    try {
                        time = Integer.parseInt(commandParts[2])
                    } catch (ignore: Exception) {
                        mess = "Sin tiempo indicado 10 por defecto :"
                        time = 10
                    }
                }

                if (lanch == 1) {
                    mess = "Lanzamiento del reinicio en " + time + " minutes"
                    World.world.reboot(lanch, time)
                } else {
                    mess = "Cancelación del reinicio"
                    World.world.reboot(0, time)
                }
            }
            "A" -> {
                canGo = true
                if (commandParts.size >= 2) {
                    val infos = command.split(" ".toRegex(), 2).toTypedArray()
                    val prefix = "<b>Annonce</b>"
                    SocketManager.GAME_SEND_Im_PACKET_TO_ALL("116;" + prefix + "~" + infos[1])
                    mess = "Has enviado un mensaje a todo el servidor."
                } else {
                    mess = "Error de sintaxis : **A message**"
                }
            }
            "ANAME" -> {
                canGo = true
                if (commandParts.size >= 2) {
                    val infos = command.split(" ".toRegex(), 2).toTypedArray()
                    val prefix = "<b>" + event.author.name + "</b>"
                    SocketManager.GAME_SEND_Im_PACKET_TO_ALL("116;" + prefix + "~" + infos[1])
                    mess = "Has enviado un mensaje a todo el servidor con tu nombre."
                } else {
                    mess = "Error de sintaxis : **ANAME message**"
                }
            }
        }

        val channel: MessageChannel = event.channel
        if (!canGo) {
            channel.sendMessage("Comando desconocido o inexistente: **$command**!").queue()
        } else {
            channel.sendMessage(mess).queue()
        }
    }

    override fun onMessageReceived(event: MessageReceivedEvent) {
        // Se ignora los mensajes de Bots
        if (event.author.isBot) {
            return
        }

        // Se recupera el mensaje y el ID del channel o él a sido posté
        val command = event.message.contentRaw
        val channelId = event.channel.id

        // Se verifica que el mensaje es enviar sobria el bueno channel
        if (channelId == targetChannelId) {
            analyseCommand(command, event)
        }

    }


    fun notifyPrivateDiscord(message: String) {
        if (jda != null) {
            val channel: TextChannel? = jda!!.getTextChannelById("1136688256323428542")
            channel?.sendMessage(message)?.queue()
        }
    }

    fun notifyInformationDiscord(message: String) {
        if (jda != null) {
            val channel: TextChannel? = jda!!.getTextChannelById("825153415423197185")
            channel?.sendMessage(message)?.queue()
        }
    }

    companion object {
        private fun setLogLevel(level: Level) {
            val loggerContext = LoggerFactory.getILoggerFactory() as LoggerContext
            val rootLogger: Logger = loggerContext.getLogger("net.dv8tion.jda")
            rootLogger.level = level
        }

        private fun getFormattedTime(): String {
            val uptime = System.currentTimeMillis() - Config.INSTANCE.startTime

            // Convert milliseconds to Instant
            val instant = Instant.ofEpochMilli(uptime)

            // Convert Instant to LocalDateTime in a specific time zona
            val zoneId = ZoneId.systemDefault()
            val dateTime = instant.atZone(zoneId).toLocalDateTime()

            val formatter = DateTimeFormatter.ofPattern("HH:mm:ss")
            val formattedDateTime = dateTime.format(formatter)

            return "En línea desde: $formattedDateTime"
        }

        @JvmStatic
        fun isNumber(str: String): Boolean {
            try {
                Integer.parseInt(str)
                return true
            } catch (e: NumberFormatException) {
                return false
            }
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

private fun String.javaSplit(regex: Regex): kotlin.collections.List<String> =
    split(regex).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

