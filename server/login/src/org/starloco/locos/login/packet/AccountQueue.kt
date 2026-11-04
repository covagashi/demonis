package org.starloco.locos.login.packet

import org.starloco.locos.kernel.Console
import org.starloco.locos.kernel.Main
import org.starloco.locos.login.LoginClient
import org.starloco.locos.login.LoginClient.Status
import org.starloco.locos.`object`.Account
import org.starloco.locos.`object`.Server
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("org.starloco.locos.login.packet.AccountQueue")

object AccountQueue {

    /**
     * AlEa - None : Ya en conexión. Veuillez reintentar AlEb : Conexión
     * rechazada. Tu cuenta a sido baneado. AlEc - None : Este cuenta es ya
     * conectado a un servidor de juego. Veuillez reintentar. AlEd : Tu vengo de
     * desconectar un personaje usando ya este cuenta. AlEe - None :
     * ATENCIÓN : Ustedes devez utilisez vuestros identificadores ANkama Games ! ... AlEf
     * : Conexión rechazada. Número de cuenta o palabra de pasada incorrecto.
     */

    @JvmStatic
    fun verify(client: LoginClient) {
        val account: Account = client.account!!
        val recentLoad = Main.database.accountData!!.load(account.name)
        var state = recentLoad!!.state

        if (Main.database.accountData!!.isBanned(
                org.starloco.locos.tool.packetfilter.ProxyProtocolFilter.remoteIp(client.ioSession)
            ) || account.isBanned
        )
            state = 3

        when (state.toInt()) {
            0 -> { //disconnected
                Console.instance!!.write("[" + client.ioSession.id + "] La cuenta " + account.name + " está listo para conectarse.")
                account.setState(1)
                sendInformation(client)
            }

            1 -> { //in login
                account.setState(0)
                try {
                    // Para cada personaje del cuenta
                    // Se verifica si ellos su logueado = 1
                    // Si es el caso, se vuelve el servidor.
                    val logged = Main.database.playerData!!.isLogged(account)
                    val server = Server.get(logged)
                    if (logged != 0 && server != null) {
                        Console.instance!!.write("[" + client.ioSession.id + "] La cuenta " + account.name + " tiene un jugador conectado, va a ser expulsado.")
                        client.send("AlEd")
                        Main.database.accountData!!.resetLogged(account.UUID, logged)
                        server.send("WK" + account.UUID + "#")
                        client.kick()
                        return
                    }

                    if (server != null) server.send("WK" + account.UUID + "#")
                    Console.instance!!.write("[" + client.ioSession.id + "] Enviando al servidor id " + logged + " para pedir la expulsión del jugador de la cuenta id " + account.UUID + ".")
                } catch (e: Exception) {
                    log.error("Error en verify", e)
                }
                account.setState(1)
                sendInformation(client)
                return
            }

            2 -> { //in game
                Console.instance!!.write("[" + client.ioSession.id + "] Estado a 2. ¡Error a reportar! Cuenta id " + account.UUID)
                account.setState(0)

                val logged = Main.database.playerData!!.isLogged(account)
                val server = Server.get(logged)

                if (server != null && logged != 0)
                    server.send("WK" + account.UUID + "#")

                client.send("AlEd")
                client.kick()
                return
            }

            3 -> { //banned
                if (recentLoad.bannedTime > 0) {
                    val time = recentLoad.bannedTime - System.currentTimeMillis()
                    log.info("{}", time)
                    if (time < 0) {
                        account.isBanned = false
                        account.bannedTime = 0
                        Main.database.accountData!!.update(account)
                        AccountQueue.verify(client)
                        Console.instance!!.write("[" + client.ioSession.id + "] La cuenta ha sido desbaneada.")
                        return
                    } else {
                        val minutes = (time / (60 * 1000) % 60) + 1
                        val hours = time / (60 * 60 * 1000) % 60
                        val days = time / (24 * 60 * 60 * 1000) % 24

                        Console.instance!!.write("[" + client.ioSession.id + "] La cuenta está baneada.")
                        client.send("AlEk$days|$hours|$minutes")
                    }
                } else {
                    Console.instance!!.write("[" + client.ioSession.id + "] La cuenta está baneada.")
                    client.send("AlEb")
                }
                client.kick()
                return
            }

            else -> { //unknown
                Console.instance!!.write("[" + client.ioSession.id + "] Unknown state $state")
                client.send("AlEf")
                client.kick()
            }
        }
    }

    private fun sendInformation(client: LoginClient) {
        val account = client.account

        if (account == null) {
            Console.instance!!.write("[" + client.ioSession.id + "] La cuenta no existe. El cliente va a ser expulsado.")
            client.send("AlEf")
            client.kick()
            return
        }

        if (account.pseudo.isEmpty()) {
            Console.instance!!.write("[" + client.ioSession.id + "] La cuenta " + account.name + " no tiene pseudónimo. Enviando información para fijarlo.")
            client.send("AlEr")
            client.status = Status.WAIT_NICKNAME
            return
        }

        Console.instance!!.write("[" + client.ioSession.id + "] Enviando información al servidor de juego para la cuenta " + account.name + ".")
        Main.database.playerData!!.load(account)

        client.send("Af0|0|0|1|-1")
        client.send("Ad" + account.pseudo)
        client.send("Ac0")
        client.send(Server.getHostList())
        client.send("AlK" + (if (account.isMj) 1 else 0)) // paquete mj o no ! :)
        if (account.isMj)
            Console.instance!!.write("[" + client.ioSession.id + "] La cuenta tiene un jugador GM.")
        client.send("AQ" + account.question)
    }
}
