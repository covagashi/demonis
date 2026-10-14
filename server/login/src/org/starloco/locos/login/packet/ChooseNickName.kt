package org.starloco.locos.login.packet

import org.starloco.locos.kernel.Main
import org.starloco.locos.login.LoginClient
import org.starloco.locos.login.LoginClient.Status
import org.starloco.locos.`object`.Account

object ChooseNickName {

    @JvmStatic
    fun verify(client: LoginClient, nickname: String) {
        val account: Account = client.account!!

        if (account.pseudo.isNotEmpty()) {
            client.kick()
            return
        }

        if (nickname.lowercase() == account.name.lowercase()) {
            client.send("AlEr")
            return
        }

        val s = arrayOf(
            "admin", "modo", " ", "&", "é", "\"", "'",
            "(", "-", "è", "_", "ç", "à", ")", "=", "~", "#",
            "{", "[", "|", "`", "^", "@", "]", "}", "°", "+",
            "^", "$", "ù", "*", ",", ";", ":", "!", "<", ">",
            "¨", "£", "%", "µ", "?", ".", "/", "§", "\n", "`"
        )

        for (value in s) {
            if (nickname.contains(value)) {
                client.send("AlEs")
                break
            }
        }

        if (Main.database.accountData!!.exist(nickname) != null) {
            client.send("AlEs")
            return
        }

        client.account!!.pseudo = nickname
        client.status = Status.SERVER
        client.account!!.setState(0)
        AccountQueue.verify(client)
    }
}
