package org.starloco.locos.login.packet

import org.starloco.locos.kernel.LoginMetrics
import org.starloco.locos.kernel.Main
import org.starloco.locos.login.LoginClient
import org.starloco.locos.login.LoginClient.Status
import org.starloco.locos.login.security.LoginThrottle
import org.starloco.locos.login.security.PasswordHasher
import org.starloco.locos.tool.packetfilter.ProxyProtocolFilter

object Password {

    @JvmStatic
    fun verify(client: LoginClient, pass: String) {
        val account = client.account!!
        val ip = ProxyProtocolFilter.remoteIp(client.ioSession)
        val throttle = LoginThrottle.instance

        // Freno a la fuerza bruta (sprint 43, T8b): bloqueada la cuenta o la IP, ni se mira la
        // contraseña. Mismo paquete que una contraseña mala (`AlEf`, Password.java:13 del Java
        // original): el Java no tiene un código de «demasiados intentos» (AccountQueue.java:14-18
        // lista AlEa a AlEf y ninguno lo es), y así no se le dice al atacante que está bloqueado.
        if (throttle.isBlocked(account.name, ip)) {
            LoginMetrics.login("throttled", account.name)
            client.send("AlEf")
            client.kick()
            return
        }

        // Paquete mal formado (longitud impar o más largo que la clave): cuenta como contraseña mala.
        val password = runCatching { decryptPassword(pass, client.key) }.getOrDefault("")

        // Hash bcrypt, o fila en claro de una cuenta antigua que se reescribe como hash (T8a).
        val ok = PasswordHasher.check(password, account.pass) { hash ->
            account.pass = hash
            Main.database.accountData!!.updatePass(account.UUID, hash)
        }
        if (!ok) {
            throttle.recordFailure(account.name, ip)
            LoginMetrics.login("badPassword", account.name)
            client.send("AlEf")
            client.kick()
            return
        }

        throttle.recordSuccess(account.name)
        LoginMetrics.login("ok", account.name)
        client.status = Status.SERVER
    }

    /**
     * Déchiffre el palabra de pasada enviado por el cliente Dofus (algo cliente retro,
     * independiente del hash DB). El resultado es el palabra de pasada en claro tapé por
     * el usuario, que luego se compara con la columna `pass` de la DB (hash bcrypt o claro).
     */
    @JvmStatic
    fun decryptPassword(pass: String, key: String): String {
        var pass = pass
        if (pass.startsWith("#1"))
            pass = pass.substring(2)
        val chain = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_"

        var PKey: Char
        var APass: Int
        var AKey: Int
        var ANB: Int
        var ANB2: Int
        var somme1: Int
        var somme2: Int

        val decrypted = StringBuilder()

        for (i in pass.indices step 2) {
            PKey = key[i / 2]
            ANB = chain.indexOf(pass[i])
            ANB2 = chain.indexOf(pass[i + 1])

            somme1 = ANB + chain.length
            somme2 = ANB2 + chain.length

            APass = somme1 - PKey.code
            if (APass < 0)
                APass += 64
            APass *= 16

            AKey = somme2 - PKey.code
            if (AKey < 0)
                AKey += 64

            val PPass = (APass + AKey).toChar()

            decrypted.append(PPass)
        }

        return decrypted.toString()
    }
}
