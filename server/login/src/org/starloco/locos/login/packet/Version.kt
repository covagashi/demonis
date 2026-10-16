package org.starloco.locos.login.packet

import org.starloco.locos.kernel.Config
import org.starloco.locos.login.LoginClient
import org.starloco.locos.login.LoginClient.Status
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("org.starloco.locos.login.packet.Version")

object Version {

    @JvmStatic
    fun verify(client: LoginClient, version: String) {

        if (!version.equals(Config.version, ignoreCase = true)) // Client (32Bits) || Client (64Bits)
        {
            if (!version.equals(Config.version + "e", ignoreCase = true)) {
                log.info("[" + client.ioSession.id + "] La versión del cliente '" + version + "' no coincide con la del servidor '" + Config.version + "'. The client going to be kicked.")
                client.send("AlEv" + Config.version)
                client.kick()
                return
            }
        }

        client.status = Status.WAIT_ACCOUNT
    }
}
