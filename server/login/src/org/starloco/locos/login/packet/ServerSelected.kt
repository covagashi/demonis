package org.starloco.locos.login.packet

import org.starloco.locos.database.data.PlayerData
import org.starloco.locos.kernel.Config
import org.starloco.locos.kernel.Console
import org.starloco.locos.kernel.Main
import org.starloco.locos.login.LoginClient
import org.starloco.locos.`object`.Server

object ServerSelected {

    /**
     * AXEr : Ustedes no sois autorizado a unirse el servidor. AXEd : El servidor
     * selectionné no es disponible. AXEf : Servidor : COMPLETO. AXEs :
     * Imposible de seleccionar este personaje porque él es vendeur sobria el servidor
     * undefined.
     */
    @JvmStatic
    fun get(client: LoginClient, packet: String) {
        var server: Server?
        val account = client.account!!

        try {
            val i = Integer.parseInt(packet)
            server = Server.get(i)
            Console.instance!!.write("[" + client.ioSession.id + "] Selection of server " + i + " para la cuenta " + account.name + ".")
        } catch (e: Exception) {
            Console.instance!!.write("[" + client.ioSession.id + "] La selección ha fallado para la cuenta " + account.name + ".")
            client.send("AXEr")
            client.kick()
            return
        }

        if (server == null) {
            Console.instance!!.write("[" + client.ioSession.id + "] El servidor seleccionado no existe para la cuenta " + account.name + ".")
            client.send("AXEr")
            return
        }

        if (server.state != 1) {
            Console.instance!!.write("[" + client.ioSession.id + "] El estado del servidor no está disponible para la cuenta " + account.name + ".")
            client.send("AXEd")
            return
        }

        if (!account.isMj) {
            if ((account.getSubscribeRemaining() == 0L && server.freePlaces <= 0) || (server.sub == 1 && account.getSubscribeRemaining() == 0L)) {
                Console.instance!!.write("[" + client.ioSession.id + "] El servidor seleccionado está lleno o la cuenta " + account.name + " needed to be subscribe.")
                client.send(getFreeServer())
                return
            }
        }

        val playerData: PlayerData = Main.database.playerData!!
        val logged = playerData.isLogged(account)
        val serverLogged = Server.get(logged)

        if (logged > 0 && serverLogged != null && serverLogged.client != null) {
            Console.instance!!.write("[" + client.ioSession.id + "] La cuenta " + account.name + " tiene algunos jugadores siempre conectados. El cliente va a ser expulsado.")
            account.setState(0)
            playerData.setState(account)
            client.send("AlEd")
            serverLogged.send("WK" + account.UUID + "#")
            client.kick()
            return
        }

        //server.send("WA" + account.getUUID() + "#"); // By Coding Mestre, évite "Error de protocolo"
        server.send("WA" + account.UUID + ";" + client.clientVersion + "#")

        val sb = StringBuilder()
        val ip = client.ioSession.localAddress.toString().replace("/", "").split(":")[0]

        sb.append("AYK").append((if (ip == "127.0.0.1") "127.0.0.1" else server.ip)).append(":").append(server.port)
            .append(";").append(account.UUID)

        client.send(sb.toString())

        client.account!!.setState(0)
        Console.instance!!.write("[" + client.ioSession.id + "] La cuenta " + account.name + " ha elegido el servidor correctamente.")
    }

    private fun getFreeServer(): String {
        val sb = StringBuilder("AXEf")
        for ((_, client) in Config.exchangeServer!!.getClients()) {
            if (client == null)
                continue
            val server = client.server ?: continue
            if (server.sub == 0 && server.freePlaces <= 0)
                sb.append(server.id).append("|")
        }

        return sb.toString()
    }
}
