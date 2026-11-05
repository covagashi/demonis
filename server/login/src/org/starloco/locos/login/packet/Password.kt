package org.starloco.locos.login.packet

import org.starloco.locos.kernel.LoginMetrics
import org.starloco.locos.login.LoginClient
import org.starloco.locos.login.LoginClient.Status

object Password {

    @JvmStatic
    fun verify(client: LoginClient, pass: String) {
        val password = decryptPassword(pass, client.key)

        // Comparaison directe en claro (no de hash) — proyecto pédagogique.
        if (password != client.account!!.pass) {
            LoginMetrics.login("badPassword", client.account?.name)
            client.send("AlEf")
            client.kick()
            return
        }

        LoginMetrics.login("ok", client.account?.name)
        client.status = Status.SERVER
    }

    /**
     * Déchiffre el palabra de pasada enviado por el cliente Dofus (algo cliente retro,
     * independiente del hash DB). El resultado es el palabra de pasada en claro tapé por
     * el usuario, que es luego comparé directement a la columna `pass` de la DB.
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
