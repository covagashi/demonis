package org.starloco.locos.login.packet

import org.starloco.locos.kernel.Config
import org.starloco.locos.kernel.LoginMetrics
import org.starloco.locos.kernel.Main
import org.starloco.locos.login.LoginClient
import org.starloco.locos.login.security.LoginThrottle
import org.starloco.locos.tool.packetfilter.ProxyProtocolFilter

object AccountName {

    @JvmStatic
    fun verify(client: LoginClient, name: String) {
        // Sprint 43 (T8b): una IP bloqueada ni consulta la base; adivinar cuentas cuenta como fallo.
        val ip = ProxyProtocolFilter.remoteIp(client.ioSession)
        if (LoginThrottle.instance.isBlocked(null, ip)) {
            LoginMetrics.login("throttled", null)
            client.send("AlEf")
            client.kick()
            return
        }
        try {
            client.account = Main.database.accountData!!.load(name.lowercase())
            client.account!!.client = client
        } catch (e: Exception) {
            LoginThrottle.instance.recordFailure(null, ip)
            LoginMetrics.login("unknownAccount", null)
            client.send("AlEf")
            client.kick()
            return
        }

        if (client.account == null) {
            LoginThrottle.instance.recordFailure(null, ip)
            LoginMetrics.login("unknownAccount", null)
            client.send("AlEf")
            client.kick()
            return
        }


        if (Config.loginServer!!.clients.containsKey(name)) // Si es ya en conexión, se el expulsa : no bueno, hay que verificar el mdp antes
            Config.loginServer!!.clients[name]!!.kick()
        Config.loginServer!!.clients[name] = client
        client.status = LoginClient.Status.WAIT_PASSWORD
    }
}
