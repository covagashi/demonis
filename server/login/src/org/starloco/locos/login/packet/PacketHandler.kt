package org.starloco.locos.login.packet

import org.starloco.locos.kernel.Console
import org.starloco.locos.kernel.Main
import org.starloco.locos.login.LoginClient
import org.starloco.locos.`object`.Account

object PacketHandler {

    private const val POLICY = ("<?xml version=\"1.0\" encoding=\"UTF-8\"?>" +
            "<cross-domain-policy>" +
            "<site-control permitted-cross-domain-policies=\"all\"/>" +
            "<allow-access-from domain=\"*\" to-ports=\"*\" secure=\"false\"/>" +
            "<allow-http-request-headers-from domain=\"*\" headers=\"*\" secure=\"false\"/>" +
            "</cross-domain-policy>")

    @JvmStatic
    fun parser(client: LoginClient, packet: String) {
        // Tras un kick() la sesión se cierra al vaciar la cola, pero lo que ya venía en el
        // mismo lote (el bot y el cliente mandan la contraseña y `Af` seguidos) se seguía
        // procesando en WAIT_PASSWORD con un segundo `AlEf` + kick. Sin equivalente en el
        // Java (`PacketHandler.java:17`): allí close(true) cortaba antes.
        if (client.ioSession.isClosing) return
        var packet = packet
        if (packet.equals("<policy-file-request/>", ignoreCase = true)) {
            client.send(POLICY)
            client.ioSession.closeOnFlush()
            return
        }

        // Personaje switch ticket flow (1.43.7) : el cliente envía "#S\n<ticket>"
        // después de la versión para volver directement en selección de personaje.
        // Se el detecta antes del estado-machine estándar.
        if ("#S" == packet) {
            client.status = LoginClient.Status.WAIT_SWITCH_TICKET
            return
        }
        if (client.status == LoginClient.Status.WAIT_SWITCH_TICKET) {
            handleSwitchTicket(client, packet)
            return
        }

        when (client.status) {
            LoginClient.Status.WAIT_VERSION -> { // ok
                Console.instance!!.trace("[" + client.ioSession.id + "] Checking for version '" + packet + "'.")

                if (packet.contains("|")) {
                    val test = packet.split('|')
                    packet = test[0]
                }

                Version.verify(client, packet)
                client.clientVersion = packet
            }

            LoginClient.Status.WAIT_ACCOUNT -> { // a modificar
                if (packet.length < 3) {
                    Console.instance!!.write("[" + client.ioSession.id + "] Sending of packet '" + packet + "' para verificar la cuenta. El cliente va a ser expulsado.")
                    org.starloco.locos.kernel.LoginMetrics.login("invalidPacket", null)
                    client.send("AlEf")
                    client.kick()
                    return
                }

                if (!isValidInput(packet)) {
                    Console.instance!!.write("[" + client.ioSession.id + "] Sending of packet '" + packet + "' para verificar la cuenta. El cliente va a ser expulsado.")
                    org.starloco.locos.kernel.LoginMetrics.login("invalidPacket", null)
                    client.send("AlEf")
                    client.kick()
                    return // Rejette el entrada si ella es inválido
                }

                Console.instance!!.trace("[" + client.ioSession.id + "] Verification of account '" + packet + "'.")
                AccountName.verify(client, packet)
            }

            LoginClient.Status.WAIT_PASSWORD -> { // ok
                if (packet.length < 3) {
                    Console.instance!!.write("[" + client.ioSession.id + "] Sending of packet '" + packet + "' para verificar la contraseña. El cliente va a ser expulsado.")
                    org.starloco.locos.kernel.LoginMetrics.login("invalidPacket", null)
                    client.send("AlEf")
                    client.kick()
                    return
                }

                Console.instance!!.trace("[" + client.ioSession.id + "] Verification of password.")
                Password.verify(client, packet)
            }

            LoginClient.Status.WAIT_NICKNAME -> { // ok
                Console.instance!!.write("[" + client.ioSession.id + "] Verification of nickname '" + packet + "'.")
                ChooseNickName.verify(client, packet)
            }

            LoginClient.Status.SERVER -> when (packet.substring(0, 2)) {
                "AF" -> FriendServerList.get(client, packet.substring(2))

                "Af" -> AccountQueue.verify(client) // ok

                "AX" -> ServerSelected.get(client, packet.substring(2))

                "Ax" -> ServerList.get(client)

                "BA" -> client.send(packet.substring(2))
                // Modif
                "Ap" -> {
                }

                "Ai" -> {
                }

                else -> client.kick()
            }

            else -> {
            }
        }
    }

    @JvmStatic
    fun isValidInput(input: String?): Boolean {
        // Por ejemplo, se no autoriza que los letras, cifras y algunos caracteres especiales
        return input != null && input.matches("[a-zA-Z0-9_@.-]+".toRegex())
    }

    /**
     * Válido un ticket de switch (depositado por el game vía Exchange "WS")
     * y envía el cliente directement en SERVER estado para que él accede a la selección
     * de personaje sin repasser por login/contraseña.
     */
    private fun handleSwitchTicket(client: LoginClient, ticket: String) {
        val accountId = LoginClient.SWITCH_TICKETS.remove(ticket)
        if (accountId == null) {
            Console.instance!!.write("[" + client.ioSession.id + "] Invalid switch ticket. Falling back to normal auth.")
            client.send("AlEf")
            client.kick()
            return
        }
        val account: Account? = Main.database.accountData!!.load(accountId)
        if (account == null) {
            Console.instance!!.write("[" + client.ioSession.id + "] Switch ticket valid but account " + accountId + " missing.")
            client.send("AlEf")
            client.kick()
            return
        }
        client.account = account
        account.client = client
        client.status = LoginClient.Status.SERVER
        Console.instance!!.write("[" + client.ioSession.id + "] Switch ticket accepted for " + account.name + ".")
        // Le client envoie "Af" juste après (getQueuePosition), AccountQueue.verify enverra
        // Ad/Ac/AH/AlK/AQ y la selección de personaje se abrirá.
    }
}
