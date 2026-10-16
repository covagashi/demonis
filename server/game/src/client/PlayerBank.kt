package client

import `object`.GameObject
import common.SocketManager
import database.Database
import game.action.ExchangeAction
import game.world.World
import java.util.*
import kernel.Config
import kernel.Constant

// Trasladado de `Player` en el sprint S05b: extensiones con el cuerpo original (ver `tools/audit/s05b`).

fun Player.getBankCost(): Int {
    val account = this.account!!
    if(account.vip == 0) {
        return account.bank.size
    }
    else{
        return 0
    }
}

fun Player.openBank() {
    return synchronized(this) {
        synchronized(getAccount()) {
        if(this.getExchangeAction() != null)
            return
        if (this.getDeshonor() >= 1) {
            SocketManager.GAME_SEND_Im_PACKET(this, "183")
            return
        }

        val cost = this.getBankCost()
        Database.getStatics().playerData.update(this)
        if (cost > 0) {
            val kamas = this.getKamas()
            val remaining = kamas - cost
            val bank = this.getAccount().bankKamas
            val total = bank + kamas
            if (remaining < 0) {
                if (bank >= cost) {
                    this.setBankKamas(bank - cost)
                } else if (total >= cost) {
                    this.setKamas(0)
                    this.setBankKamas(total - cost)
                    SocketManager.GAME_SEND_STATS_PACKET(this)
                    SocketManager.GAME_SEND_Im_PACKET(this, "020;" + kamas)
                } else {
                    SocketManager.GAME_SEND_MESSAGE_SERVER(this, "10|" + cost)
                    return
                }
            } else {
                this.setKamas(remaining)
                SocketManager.GAME_SEND_STATS_PACKET(this)
                SocketManager.GAME_SEND_Im_PACKET(this, "020;" + cost)
            }
        }
        SocketManager.GAME_SEND_ECK_PACKET(this.getGameClient(), 5, "")
        SocketManager.GAME_SEND_EL_BANK_PACKET(this)
        this.setAway(true)
        this.setExchangeAction(ExchangeAction(ExchangeAction.IN_BANK, 0))
        }

    }
}

fun Player.setBankKamas(i: Long) {
    if(i < 0) {
        val stackTrace = Thread.currentThread().getStackTrace()
        var str = ""
        var j = 0
        for (caller in stackTrace) {
            j++
            str += "["+ j +"] :" + "De " + caller.getMethodName() + "/" + caller.getClassName() + " && "
            if(j > 4)
                break
        }
        World.sendWebhookMessage(Config.INSTANCE.DISCORD_CHANNEL_FAILLE!!,"BAN : Intento de retirada de "+i+" kamas cuando solo tenía "+this.getKamas() +" : Trace" + str, this)
        this.banAccount()
    }
    else{
        val account = this.account!!
        account.bankKamas = i
        Database.getDynamics().bankData.update(account)
    }
}

fun Player.parseBankPacket(): String {
    val packet = StringBuilder()
    for (entry in account!!.bank)
        packet.append("O").append(entry.parseItem()).append(";")
    if (getBankKamas() != 0.toLong())
        packet.append("G").append(getBankKamas())
    return packet.toString()
}

fun Player.addInBank(guid: Long, qua: Int) {
    return synchronized(this) {
        synchronized(getAccount()) {
        feature.hdv.HdvSaleRuntime.requireBankAvailable(getAccount())
        if(feature.frigost.quests.QuestPersonalItems.personal(this.getItems().get(guid)))return
        if (qua <= 0)
            return
        val PersoObj = World.world.getGameObject(guid)
        if (this.objects == null) return
        if (objects.get(guid) == null) // Si el jugador no ha el objeto en su mochila ...
            return

        if (PersoObj!!.getPosition() != Constant.ITEM_POS_NO_EQUIPED) // Si es un objeto equipado ...
            return

        var BankObj = getSimilarBankItem(PersoObj)
        val newQua = PersoObj.getQuantity() - qua
        if (BankObj == null) // Añadido de un nouvel objeto en la banco
        {
            if (newQua <= 0) // Añadido de toda la cantidad disponible
            {
                removeItem(PersoObj.getGuid()) // Se quita el objeto de la mochila del jugador
                account!!.bank.add(PersoObj) // Se pone el objeto de la mochila en la banco, con la mismo cantidad
                val str = "O+" + PersoObj.getGuid() + "|" + PersoObj.getQuantity() + "|" + PersoObj.getTemplate().getId() + "|" + PersoObj.parseStatsString()
                SocketManager.GAME_SEND_EsK_PACKET(this, str)
                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, guid)
            } else
            //Se queda de objetos al jugador
            {
                PersoObj.setQuantity(newQua) //se modifica la cantidad de objetos de la mochila
                BankObj = GameObject.getCloneObjet(PersoObj, qua) //Se añade el objeto a la banco y al mundo
                World.world.addGameObject(BankObj, true)
                account!!.bank.add(BankObj)
                val str = "O+" + BankObj.getGuid() + "|" + BankObj.getQuantity() + "|" + BankObj.getTemplate().getId() + "|" + BankObj.parseStatsString()
                SocketManager.GAME_SEND_EsK_PACKET(this, str) //Envía de paquetes
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, PersoObj)
            }
        } else
        // Se había un objeto del mismo template
        {
            if (newQua <= 0) //Se no queda objeto en la mochila
            {
                removeItem(PersoObj.getGuid()) //Se quita el objeto de la mochila del jugador
                World.world.removeGameObject(PersoObj.getGuid()) //Se quita el objeto del mundo
                BankObj.setQuantity(BankObj.getQuantity() + PersoObj.getQuantity()) //Se añade la cantidad a el objeto en banco
                val str = "O+" + BankObj.getGuid() + "|" + BankObj.getQuantity() + "|" + BankObj.getTemplate().getId() + "|" + BankObj.parseStatsString() //se envía el añadido a la banco de el objeto
                SocketManager.GAME_SEND_EsK_PACKET(this, str)
                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, guid) //se envía la eliminación de el objeto de la mochila al jugador
            } else
            //Si quedaba de objetos
            {
                PersoObj.setQuantity(newQua) //se modifica la cantidad de objetos de la mochila
                BankObj.setQuantity(BankObj.getQuantity() + qua)
                val str = "O+" + BankObj.getGuid() + "|" + BankObj.getQuantity() + "|" + BankObj.getTemplate().getId() + "|" + BankObj.parseStatsString()
                SocketManager.GAME_SEND_EsK_PACKET(this, str)
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, PersoObj)
            }
        }
        SocketManager.GAME_SEND_Ow_PACKET(this)
        Database.getStatics().playerData.update(this)
        Database.getDynamics().bankData.update(account!!)
        }

    }
}

private fun Player.getSimilarBankItem(exGameObject: GameObject): GameObject? {
    for (gameObject in this.account!!.bank)
        if (World.world.getConditionManager().stackIfSimilar2(gameObject, exGameObject, true))
            return gameObject
    return null
}

fun Player.removeFromBank(guid: Long, qua: Int) {
    return synchronized(this) {
        synchronized(getAccount()) {
        feature.hdv.HdvSaleRuntime.requireBankAvailable(getAccount())
        if (qua <= 0)
            return
        val BankObj = World.world.getGameObject(guid)
        //Si el jugador no ha el objeto en su banco ...
        val index = account!!.bank.indexOf(BankObj)
        if (index == -1)
            return

        var PersoObj = getSimilarItem(BankObj!!)
        val newQua = BankObj.getQuantity() - qua
        if (PersoObj == null)//Si el jugador no tenía ningún objeto similar
        {
            //Se no queda nada en banco
            if (newQua <= 0) {
                //Se quita el objeto de la banco
                account!!.bank.removeAt(index)
                //Se añade al jugador

                objects.put(guid, BankObj)
                //Se envían los paquetes
                SocketManager.GAME_SEND_OAKO_PACKET(this, BankObj)
                val str = "O-" + guid
                SocketManager.GAME_SEND_EsK_PACKET(this, str)
            } else
            //Se queda de objetos en banco
            {
                //Se crea una copy de el objeto en banco
                PersoObj = GameObject.getCloneObjet(BankObj, qua)
                //Se el añade al mundo
                World.world.addGameObject(PersoObj, true)
                //Se quita X objeto de la banco
                BankObj.setQuantity(newQua)
                //Se añade al jugador

                objects.put(PersoObj.getGuid(), PersoObj)
                //Se envían los paquetes
                SocketManager.GAME_SEND_OAKO_PACKET(this, PersoObj)
                val str = "O+" + BankObj.getGuid() + "|" + BankObj.getQuantity() + "|" + BankObj.getTemplate().getId() + "|" + BankObj.parseStatsString()
                SocketManager.GAME_SEND_EsK_PACKET(this, str)
            }
        } else {
            //Se no queda nada en banco
            if (newQua <= 0) {
                //Se quita el objeto de la banco
                account!!.bank.removeAt(index)
                World.world.removeGameObject(BankObj.getGuid())
                //Se Modifica la cantidad de el objeto de la mochila del jugador
                PersoObj.setQuantity(PersoObj.getQuantity() + BankObj.getQuantity())
                //Se envían los paquetes
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, PersoObj)
                val str = "O-" + guid
                SocketManager.GAME_SEND_EsK_PACKET(this, str)
            } else
            //Se queda de objetos en banco
            {
                //Se quita X objeto de la banco
                BankObj.setQuantity(newQua)
                //Se añade X objetos al jugadores
                PersoObj.setQuantity(PersoObj.getQuantity() + qua)
                //Se envían los paquetes
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, PersoObj)
                val str = "O+" + BankObj.getGuid() + "|" + BankObj.getQuantity() + "|" + BankObj.getTemplate().getId() + "|" + BankObj.parseStatsString()
                SocketManager.GAME_SEND_EsK_PACKET(this, str)
            }
        }

        SocketManager.GAME_SEND_Ow_PACKET(this)
        Database.getStatics().playerData.update(this)
        Database.getDynamics().bankData.update(account!!)
        }

    }
}
