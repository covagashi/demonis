package entity.exchange
import client.Player
import common.SocketManager
import database.Database
import entity.npc.NpcTemplate
import entity.pet.PetEntry
import game.action.ExchangeAction
import game.world.World
import game.world.World.Couple
import kernel.Config
import kernel.Constant
import kernel.Logging
import `object`.GameObject
import `object`.ObjectTemplate
import org.apache.commons.lang3.ArrayUtils
import java.util.ArrayList

open class PlayerExchange(player1: Player, player2: Player) : Exchange(player1, player2) {

    private fun isPodsOK(i: Int): Boolean {
        if (this is CraftSecure)
            return true
        var newpods = 0
        var oldpods = 0
        if (i == 1) {
            var podsmax = this.player1.getMaxPod()
            var pods = this.player1.getPodUsed()
            for (couple in items2) {
                if (couple.second == 0)
                    continue
                var obj = World.world.getGameObject(couple.first!!)
                newpods += obj!!.getTemplate()!!.getPod() * couple.second!!
            }
            if (newpods == 0) {
                return true
            }
            for (couple in items1) {
                if (couple.second == 0)
                    continue
                var obj = World.world.getGameObject(couple.first!!)
                oldpods += obj!!.getTemplate()!!.getPod() * couple.second!!
            }
            if ((newpods + pods - oldpods) > podsmax) {
                // Error 70
                // 1 + 70 => 170
                SocketManager.GAME_SEND_Im_PACKET(this.player1, "170")
                return false
            }
        } else {
            var podsmax = this.player2.getMaxPod()
            var pods = this.player2.getPodUsed()
            for (couple in items1) {
                if (couple.second == 0)
                    continue
                var obj = World.world.getGameObject(couple.first!!)
                newpods += obj!!.getTemplate()!!.getPod() * couple.second!!
            }
            if (newpods == 0) {
                return true
            }
            for (couple in items2) {
                if (couple.second == 0)
                    continue
                var obj = World.world.getGameObject(couple.first!!)
                oldpods += obj!!.getTemplate()!!.getPod() * couple.second!!
            }
            if ((newpods + pods - oldpods) > podsmax) {
                SocketManager.GAME_SEND_Im_PACKET(this.player2, "170")
                return false
            }
        }
        return true
    }

    @Synchronized
        fun getKamas(guid: Int): Long {
        var i = 0
        if (this.player1.getId() == guid)
            i = 1
        else if (this.player2.getId() == guid)
            i = 2
        if (i == 1)
            return kamas1
        else if (i == 2)
            return kamas2
        return 0
    }

    @Synchronized
        override fun toogleOk(guid: Int): Boolean {
        var i = if (this.player1.getId() == guid) 1 else 2
        if (this.isPodsOK(i)) {
            if (i == 1) {
                ok1 = !ok1
                SocketManager.GAME_SEND_EXCHANGE_OK(this.player1.getGameClient(), ok1, guid)
                SocketManager.GAME_SEND_EXCHANGE_OK(this.player2.getGameClient(), ok1, guid)
            } else if (i == 2) {
                ok2 = !ok2
                SocketManager.GAME_SEND_EXCHANGE_OK(this.player1.getGameClient(), ok2, guid)
                SocketManager.GAME_SEND_EXCHANGE_OK(this.player2.getGameClient(), ok2, guid)
            }
            return (ok1 && ok2)
        }
        return false
    }

    @Synchronized
        fun setKamas(guid: Int, k: Long) {
        ok1 = false
        ok2 = false
        var i = 0
        if (this.player1.getId() == guid)
            i = 1
        else if (this.player2.getId() == guid)
            i = 2
        SocketManager.GAME_SEND_EXCHANGE_OK(this.player1.getGameClient(), ok1, this.player1.getId())
        SocketManager.GAME_SEND_EXCHANGE_OK(this.player2.getGameClient(), ok1, this.player1.getId())
        SocketManager.GAME_SEND_EXCHANGE_OK(this.player1.getGameClient(), ok2, this.player2.getId())
        SocketManager.GAME_SEND_EXCHANGE_OK(this.player2.getGameClient(), ok2, this.player2.getId())
        if (k < 0)
            return
        if (i == 1) {
            kamas1 = k
            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player1, 'G', "", k.toString())
            SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player2.getGameClient(), 'G', "", k.toString())
        } else if (i == 2) {
            kamas2 = k
            SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player1.getGameClient(), 'G', "", k.toString())
            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player2, 'G', "", k.toString())
        }



    }

    @Synchronized
        override fun cancel() {
        if (this.player1.getAccount() != null)
            if (this.player1.getGameClient() != null)
                SocketManager.GAME_SEND_EV_PACKET(this.player1.getGameClient())
        if (this.player2.getAccount() != null)
            if (this.player2.getGameClient() != null)
                SocketManager.GAME_SEND_EV_PACKET(this.player2.getGameClient())
        this.player1.setExchangeAction(null)
        this.player2.setExchangeAction(null)
    }

    @Synchronized
        override fun apply() {
        var str = ""
        try {
            str += this.player1.getName() + " : "
            for (couple1 in items1) {
                str += ", [" + World.world.getGameObject(couple1.first!!)!!.getTemplate().getId() + "@" + couple1.first + ";" + couple1.second + "]"
            }
            str += " con " + kamas1 + " K.\n"
        } catch (e: Exception) {
            e.printStackTrace()
        }
        try {
            str += "Con " + this.player2.getName()
            for (couple2 in items2) {
                str += ", [" + World.world.getGameObject(couple2.first!!)!!.getTemplate().getId() + "@" + couple2.first + ";" + couple2.second + "]"
            }
            str += " con " + kamas2 + " K."
            if (Logging.USE_LOG)
            Logging.getInstance().write("Object", "Exchange : " + str)
        } catch (e: Exception) {
            e.printStackTrace()
        }

        if( (this.player2.getKamas() + (-kamas2 + kamas1)) < 0){
            this.cancel()
            World.sendWebhookMessage(Config.INSTANCE.DISCORD_CHANNEL_FAILLE!!,"BAN : Intento de duplicación de Kamas hacia **" + this.player1.getName() + "**",this.player2 )
            World.sendWebhookMessage(Config.INSTANCE.DISCORD_CHANNEL_FAILLE!!,"BAN : Intento de duplicación de **" + (-kamas1 + kamas2) + " kamas** de **" + this.player2.getName() + "**",this.player1 )
            this.player2.banAccount()
            this.player1.banAccount()
            return
        }
        if( (this.player1.getKamas() + (-kamas1 + kamas2)) < 0 ){
            this.cancel()
            World.sendWebhookMessage(Config.INSTANCE.DISCORD_CHANNEL_FAILLE!!,"BAN : Intento de duplicación de Kamas hacia **" +  this.player2.getName()  + "**",this.player1)
            World.sendWebhookMessage(Config.INSTANCE.DISCORD_CHANNEL_FAILLE!!,"BAN : Intento de duplicación de **" + (-kamas1 + kamas2) + " kamas** de **" + this.player1.getName() + "**",this.player2 )
            this.player2.banAccount()
            this.player1.banAccount()
            return
        }

        // Se da
        this.player1.addKamas((-kamas1 + kamas2))
        this.player2.addKamas((-kamas2 + kamas1))
        for (couple in items1) // Los objetos del jugador hacia el player2
        {
            if (couple.second == 0)
                continue
            if (World.world.getGameObject(couple.first!!) == null)
                continue
            if (World.world.getGameObject(couple.first!!)!!.getPosition() != Constant.ITEM_POS_NO_EQUIPED)
                continue
            if (!this.player1.hasItemGuid(couple.first!!))//Si el jugador no ha el objeto (no debería llegar : wpepro)
            {
                couple.second = 0 //Se pone la cantidad a 0 para evitar los problemes
                continue
            }
            var obj = World.world.getGameObject(couple.first!!)
            if ((obj!!.getQuantity() - couple.second!!) < 1)//Se ya no queda objeto después el intercambia
            {
                this.player1.removeItem(couple.first!!)
                couple.second = obj!!.getQuantity()
                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player1, couple.first!!)
                if (!this.player2.addObjet(obj, true))//Si el jugador tenía un objeto similar
                    World.world.removeGameObject(couple.first!!) //Se elimina el objeto inútil
            } else {
                obj!!.setQuantity(obj!!.getQuantity() - couple.second!!)
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player1, obj)
                var newObj = GameObject.getCloneObjet(obj, couple.second!!)
                if (this.player2.addObjet(newObj, true))//Si el jugador no tenía de objeto similar
                    World.world.addGameObject(newObj, true) //Se añade el objeto al Mundo
            }
        }
        for (couple in items2) {
            if (couple.second == 0)
                continue
            if (World.world.getGameObject(couple.first!!) == null)
                continue
            if (World.world.getGameObject(couple.first!!)!!.getPosition() != Constant.ITEM_POS_NO_EQUIPED)
                continue
            if (!this.player2.hasItemGuid(couple.first!!))//Si el jugador no ha el objeto (no debería llegar)
            {
                couple.second = 0 //Se pone la cantidad a 0 para evitar los problemes
                continue
            }
            this.giveObject(couple, World.world.getGameObject(couple.first!!)!!)
        }
        //Fin
        this.player1.setExchangeAction(null)
        this.player2.setExchangeAction(null)
        SocketManager.GAME_SEND_Ow_PACKET(this.player1)
        SocketManager.GAME_SEND_Ow_PACKET(this.player2)
        SocketManager.GAME_SEND_STATS_PACKET(this.player1)
        SocketManager.GAME_SEND_STATS_PACKET(this.player2)
        SocketManager.GAME_SEND_EXCHANGE_VALID(this.player1.getGameClient(), 'a')
        SocketManager.GAME_SEND_EXCHANGE_VALID(this.player2.getGameClient(), 'a')
        Database.getStatics().playerData!!.update(this.player1)
        Database.getStatics().playerData!!.update(this.player2)
    }

    fun giveObject(couple: Couple<Long, Int>, `object`: GameObject) {
        if(`object` == null) return
        if ((`object`.getQuantity() - couple.second!!) < 1) {
            this.player2.removeItem(couple.first!!)
            couple.second = `object`.getQuantity()
            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player2, couple.first!!)
            if (!this.player1.addObjet(`object`, true)) World.world.removeGameObject(couple.first!!)
        } else {
            `object`.setQuantity(`object`.getQuantity() - couple.second!!)
            SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player2, `object`)
            var newObj = GameObject.getCloneObjet(`object`, couple.second!!)
            if (this.player1.addObjet(newObj, true)) World.world.addGameObject(newObj, true)
        }
    }

    @Synchronized
        fun addItem(guid: Long, qua1: Int, pguid: Int) {
        if(feature.frigost.quests.QuestPersonalItems.personal(World.world.getGameObject(guid)))return
        ok1 = false
        ok2 = false
        var obj = World.world.getGameObject(guid)
        var i = 0
        if (this.player1.getId() == pguid)
            i = 1
        if (this.player2.getId() == pguid)
            i = 2
        var qua = qua1
        if (qua == 1)
            qua = 1
        var str = guid.toString() + "|" + qua
        if (obj == null)
            return

        if (obj!!.getPosition() != Constant.ITEM_POS_NO_EQUIPED)
            return

        if (this is CraftSecure) {
            var tmp: ArrayList<ObjectTemplate> = ArrayList()
            for (couple in this.items1) {
                var _tmp = World.world.getGameObject(couple.first!!)
                if (_tmp == null)
                    continue
                if (!tmp.contains(_tmp.getTemplate()))
                    tmp.add(_tmp.getTemplate())
            }

            for (couple in this.items2) {
                var _tmp = World.world.getGameObject(couple.first!!)
                if (_tmp == null)
                    continue
                if (!tmp.contains(_tmp.getTemplate()))
                    tmp.add(_tmp.getTemplate())
            }

            if (!tmp.contains(obj!!.getTemplate())) {
                if (tmp.size + 1 > (this as CraftSecure).maxCase) {
                    SocketManager.GAME_SEND_MESSAGE((if (this.player1.getId() == pguid) this.player1 else this.player2), "Imposible añadir más ingredientes.", "B9121B")
                    return
                }
            }
        }

        var add = "|" + obj!!.getTemplate().getId() + "|" + obj!!.parseStatsString() + "|" + obj!!.getRarity()
        SocketManager.GAME_SEND_EXCHANGE_OK(this.player1.getGameClient(), ok1, this.player1.getId())
        SocketManager.GAME_SEND_EXCHANGE_OK(this.player2.getGameClient(), ok1, this.player1.getId())
        SocketManager.GAME_SEND_EXCHANGE_OK(this.player1.getGameClient(), ok2, this.player2.getId())
        SocketManager.GAME_SEND_EXCHANGE_OK(this.player2.getGameClient(), ok2, this.player2.getId())
        if (i == 1) {
            var couple = Exchange.getCoupleInList(items1, guid)
            if (couple != null) {
                couple.second = couple!!.second!! + qua
                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player1, 'O', "+", "" + guid + "|" + couple.second + "|" + obj!!.getRarity())
                SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player2.getGameClient(), 'O', "+", "" + guid + "|" + couple.second + add)
                return
            }
            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player1, 'O', "+", str + "|" + obj!!.getRarity())
            SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player2.getGameClient(), 'O', "+", str + add)
            items1.add(Couple<Long, Int>(guid, qua))
        } else if (i == 2) {
            var couple = Exchange.getCoupleInList(items2, guid)
            if (couple != null) {
                couple.second = couple!!.second!! + qua
                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player2, 'O', "+", "" + guid + "|" + couple.second + "|" + obj!!.getRarity())
                SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player1.getGameClient(), 'O', "+", "" + guid + "|" + couple.second + add)
                return
            }
            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player2, 'O', "+", str + "|" + obj!!.getRarity())
            SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player1.getGameClient(), 'O', "+", str + add)
            items2.add(Couple<Long, Int>(guid, qua))
        }
    
    }

    @Synchronized
        fun removeItem(guid: Long, qua: Int, pguid: Int) {
        var i = 0
        if (this.player1.getId() == pguid)
            i = 1
        else if (this.player2.getId() == pguid)
            i = 2
        ok1 = false
        ok2 = false
        SocketManager.GAME_SEND_EXCHANGE_OK(this.player1.getGameClient(), ok1, this.player1.getId())
        SocketManager.GAME_SEND_EXCHANGE_OK(this.player2.getGameClient(), ok1, this.player1.getId())
        SocketManager.GAME_SEND_EXCHANGE_OK(this.player1.getGameClient(), ok2, this.player2.getId())
        SocketManager.GAME_SEND_EXCHANGE_OK(this.player2.getGameClient(), ok2, this.player2.getId())
        var objct = World.world.getGameObject(guid)
        if (objct == null) return
        var add = "|" + objct!!.getTemplate().getId() + "|" + objct!!.parseStatsString()
        if (i == 1) {
            var couple = Exchange.getCoupleInList(items1, guid)
            if(couple == null) return
            var newQua = couple!!.second!! - qua
            if (newQua < 1) {
                items1.remove(couple!!)
                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player1, 'O', "-", "" + guid)
                SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player2.getGameClient(), 'O', "-", "" + guid)
            } else {
                couple.second = newQua
                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player1, 'O', "+", "" + guid + "|" + newQua)
                SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player2.getGameClient(), 'O', "+", "" + guid + "|" + newQua + add)
            }
        } else if (i == 2) {
            var couple = Exchange.getCoupleInList(items2, guid)
            if(couple == null) return
            var newQua = couple!!.second!! - qua
            if (newQua < 1) {
                items2.remove(couple!!)
                SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player1.getGameClient(), 'O', "-", "" + guid)
                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player2, 'O', "-", "" + guid)
            } else {
                couple.second = newQua
                SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player1.getGameClient(), 'O', "+", "" + guid + "|" + newQua + add)
                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player2, 'O', "+", "" + guid + "|" + newQua)
            }
        }
    }

    @Synchronized
        fun getQuaItem(itemID: Long, playerGuid: Int): Int {
        var items: ArrayList<Couple<Long, Int>>? = null
        if (this.player1.getId() == playerGuid)
            items = items1
        else
            items = items2
        for (curCoupl in items)
            if (curCoupl.first == itemID)
                return curCoupl.second!!
        return 0
    }

	class NpcExchange {
	    private lateinit var player: Player
	    private lateinit var npc: NpcTemplate
	    private var kamas1 = 0L
	    private var kamas2 = 0L
	    private var items1 = ArrayList<Couple<Long, Int>>()
	    private var items2 = ArrayList<Couple<Long, Int>>()
	    private var ok1 = false
	    private var ok2 = false

	    constructor(p: Player, n: NpcTemplate) {
	            this.player = p
	            this.setNpc(n)
	        }

	    @Synchronized
	        fun getKamas(b: Boolean): Long {
	            if(b)return this.kamas2
	            return this.kamas1
	        }

	    @Synchronized
	        fun toogleOK(paramBoolean: Boolean) {
	            if(paramBoolean) {
	                this.ok2 = (!this.ok2)
	                SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            } else {
	                this.ok1 = (!this.ok1)
	                SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok1, this.player.getId())
	            }
	            if((this.ok2) && (this.ok1))
	                apply()
	        }

	    @Synchronized
	        fun setKamas(ok: Boolean, kamas: Long) {
	            if(kamas < 0L)
	                return
	            this.ok1 = false
	                this.ok2 = false
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok1, this.player.getId())
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            if(ok) {
	                this.kamas2 = kamas
	                SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player.getGameClient(), 'G', "", kamas.toString())
	                putAllGiveItem()
	                return
	            }
	            if(kamas > this.player.getKamas())
	                return
	            this.kamas1 = kamas
	            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player, 'G', "", kamas.toString())
	            putAllGiveItem()
	        }

	    /* public synchronized void setNpcKamas( long k) {
	            ok1 = true;

	            if (k < 0)
	                return;
	            SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player.getGameClient(), 'G', "", String.valueOf(k));
	        }*/
	    @Synchronized
	        fun cancel() {
	            if((this.player.getAccount() != null) && (this.player.getGameClient() != null))
	                SocketManager.GAME_SEND_EV_PACKET(this.player.getGameClient())
	            this.player.setExchangeAction(null)
	        }

	    @Synchronized
	        fun apply() {
	            for (couple in items1) {
	                if(couple.second == 0)continue
	                if(World.world.getGameObject(couple.first!!)!!.getPosition() != Constant.ITEM_POS_NO_EQUIPED)continue
	                if(!this.player.hasItemGuid(couple.first!!)) {
	                    couple.second = 0 //Se pone la cantidad a 0 para evitar los problemes
	                    continue
	                }
	                var obj = World.world.getGameObject(couple.first!!)
	                if((obj!!.getQuantity() - couple.second!!) < 1) {
	                    this.player.removeItem(couple.first!!)
	                    World.world.removeGameObject(World.world.getGameObject(couple.first!!)!!.getGuid())
	                    couple.second = obj!!.getQuantity()
	                    SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player, couple.first!!)
	                } else {
	                    obj!!.setQuantity(obj!!.getQuantity()-couple.second!!)
	                    SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, obj)
	                }
	            }

	            for (couple1 in items2) {
	                if(couple1.second == 0)continue
	                if(World.world.getObjTemplate((couple1.first!!).toInt()) == null)continue
	                var obj1 = World.world.getObjTemplate((couple1.first!!).toInt())!!.createNewItem(couple1.second!!, false,0)
	                if(this.player.addObjet(obj1!!, true))
	                    World.world.addGameObject(obj1!!, true)
	                SocketManager.GAME_SEND_Im_PACKET(this.player, "021;" + couple1.second + "~" + couple1.first!!)
	            }

	                if(kamas2 > 0) {
	                    SocketManager.GAME_SEND_MESSAGE(this.player,"Has vendido por " + (-kamas1 + kamas2) + " kamas en objetos !")
	                    this.player.addKamas((-kamas1 + kamas2))
	                    SocketManager.GAME_SEND_Ow_PACKET(this.player)
	                    SocketManager.GAME_SEND_STATS_PACKET(this.player)
	                }

	            this.player.setExchangeAction(null)
	            SocketManager.GAME_SEND_EXCHANGE_VALID(this.player.getGameClient(), 'a')
	            Database.getStatics().playerData!!.update(this.player)
	        }

	    @Synchronized
	        fun addItem(obj: Long, qua: Int) {
	            if(qua <= 0)return
	            if(World.world.getGameObject(obj) == null)return
	            this.ok2 = false
	                this.ok1 = false
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok1, this.player.getId())
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            var str = obj.toString() + "|" + qua
	            var couple = getCoupleInList(items1, obj)
	            if(couple != null) {
	                couple.second = couple!!.second!! + qua
	                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player, 'O', "+", ""+obj+"|"+couple.second)
	                putAllGiveItem()
	                return
	            }
	            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player, 'O', "+", str)
	            items1.add(Couple<Long, Int>(obj, qua))
	            putAllGiveItem()
	        }

	    @Synchronized
	        fun removeItem(guid: Long, qua: Int) {
	            if(qua < 0)return
	            this.ok2 = false
	                this.ok1 = false
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok1, this.player.getId())
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            if(World.world.getGameObject(guid) == null)return
	            var couple = getCoupleInList(items1,guid)
	            var newQua = couple!!.second!! - qua
	            if(newQua <1) {
	                items1.remove(couple!!)
	                putAllGiveItem()
	                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player, 'O', "-", ""+guid)
	            } else {
	                couple.second = newQua
	                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player, 'O', "+", ""+guid+"|"+newQua)
	                putAllGiveItem()
	            }
	        }

	    @Synchronized
	        fun getQuaItem(obj: Long, b: Boolean): Int {
	            if(b){
	                var list: ArrayList<Couple<Long, Int>>? = null
	                list = this.items2
	                for (item in list)
	                    if(item.first == obj)
	                        return item.second!!
	                return 0
	            }
	            else{
	                var list: ArrayList<Couple<Long, Int>>? = null
	                list = this.items1
	                for (item in list)
	                    if(item.first == obj)
	                        return item.second!!
	                return 0
	            }
	        }

	    @Synchronized
	        fun clearItems() {
	            if(this.items2.isEmpty()) return
	            for (i in items2)
	                SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player.getGameClient(), 'O', "-", i.first.toString())
	            this.kamas2 = 0L
	            this.items2.clear()
	            if(this.ok2) {
	                this.ok2 = false
	                SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            }
	        }

	    @Synchronized
	        private fun getCoupleInList(items: ArrayList<Couple<Long, Int>>, guid: Long): Couple<Long, Int>? {
	            for (couple in items)
	                if(couple.first == guid)
	                    return couple
	            return null
	        }

	    @Synchronized
	        fun putAllGiveItem() {
	            var objects = this.npc.checkGetObjects(this.items1)
	            if(objects != null) {
	                this.clearItems()
	                for (objct in objects) {
	                    if(objct.second == -1) {
	                        var kamas = objct.first!!
	                        if(kamas == -1L) {
	                            for (pepite in this.items1)
	                                if(World.world.getGameObject(pepite.first!!)!!.getTemplate().getId() == 1)
	                                    this.kamas2 += Integer.parseInt(World.world.getGameObject(pepite.first!!)!!.getTxtStat().get(990)!!.substring(9, 13)) * pepite.second!!
	                            SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player.getGameClient(), 'G', "", this.kamas2.toString())
	                            continue
	                        }

	                        this.kamas2 += kamas
	                        SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player.getGameClient(), 'G', "", this.kamas2.toString())
	                        continue
	                    }
	                    var str = objct.first.toString() + "|" + objct.second + "|" + objct.first + "|" + World.world.getObjTemplate(objct.first!!.toInt())!!.getStrTemplate()
	                    this.items2.add(Couple<Long, Int>(objct.first!!, objct.second!!))
	                    SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player.getGameClient(), 'O', "+", str)
	                }
	                if(!this.ok2) {
	                    this.ok2 = true
	                    SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	                }
	            } else {
	                this.clearItems()
	            }
	        }

	    fun getNpc(): NpcTemplate {
	            return npc
	        }

	    fun setNpc(npc: NpcTemplate) {
	            this.npc = npc
	        }
	}

	class NpcExchangePets {
	    private lateinit var player: Player
	    private lateinit var npc: NpcTemplate
	    private var kamas1 = 0L
	    private var kamas2 = 0L
	    private var items1 = ArrayList<Couple<Long, Int>>()
	    private var items2 = ArrayList<Couple<Long, Int>>()
	    private var ok1 = false
	    private var ok2 = false

	    constructor(p: Player, n: NpcTemplate) {
	            this.player = p
	            this.npc = n
	        }

	    @Synchronized
	        fun toogleOK(paramBoolean: Boolean) {
	            if (paramBoolean) {
	                this.ok2 = (!this.ok2)
	                SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            } else {
	                this.ok1 = (!this.ok1)
	                SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok1, this.player.getId())
	            }
	            if ((this.ok2) && (this.ok1))
	                apply()
	        }

	    @Synchronized
	        fun setKamas(paramBoolean: Boolean, paramLong: Long) {
	            if (paramLong < 0L)
	                return
	            this.ok1 = false
	                this.ok2 = false
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok1, this.player.getId())
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            if (paramBoolean) {
	                this.kamas2 = paramLong
	                SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player.getGameClient(), 'G', "", paramLong.toString())
	                return
	            }
	            if (paramLong > this.player.getKamas())
	                return
	            this.kamas1 = paramLong
	            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player, 'G', "", paramLong.toString())
	        }

	    @Synchronized
	        fun cancel() {
	            if ((this.player.getAccount() != null) && (this.player.getGameClient() != null))
	                SocketManager.GAME_SEND_EV_PACKET(this.player.getGameClient())
	            this.player.setExchangeAction(null)
	        }

	    @Synchronized
	        fun apply() {
	            var objetToChange: GameObject? = null
	            for (couple in items1) {
	                if (couple.second == 0)
	                    continue
	                if (World.world.getGameObject(couple.first!!)!!.getPosition() != Constant.ITEM_POS_NO_EQUIPED)
	                    continue
	                if (!player.hasItemGuid(couple.first!!))//Si el jugador no ha el objeto (no debería llegar)
	                {
	                    couple.second = 0 //Se pone la cantidad a 0 para evitar los problemes
	                    continue
	                }
	                var obj = World.world.getGameObject(couple.first!!)
	                objetToChange = obj
	                if ((obj!!.getQuantity() - couple.second!!) < 1)//Se ya no queda objeto después el intercambia
	                {
	                    player.removeItem(couple.first!!)
	                    couple.second = obj!!.getQuantity()
	                    SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(player, couple.first!!)
	                } else {
	                    obj!!.setQuantity(obj!!.getQuantity() - couple.second!!)
	                    SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(player, obj)
	                }
	            }

	            for (couple1 in items2) {
	                if (couple1.second == 0)
	                    continue
	                if (World.world.getObjTemplate(couple1.first!!.toInt()) == null)
	                    continue
	                if (World.world.getGameObject(objetToChange!!.getGuid()) == null)
	                    continue
	                var obj1: GameObject? = null
	                if (World.world.getObjTemplate(couple1.first!!.toInt())!!.getType() == 18)
	                    obj1 = World.world.getObjTemplate(couple1.first!!.toInt())!!.createNewFamilier(objetToChange)
	                if (World.world.getObjTemplate(couple1.first!!.toInt())!!.getType() == 77)
	                    obj1 = World.world.getObjTemplate(couple1.first!!.toInt())!!.createNewCertificat(objetToChange)
	                if (obj1 == null)
	                    continue
	                if (this.player.addObjet(obj1!!, true))
	                    World.world.addGameObject(obj1!!, true)
	                SocketManager.GAME_SEND_Im_PACKET(this.player, "021;" + couple1.second + "~" + couple1.first!!)
	            }
	            World.world.removeGameObject(objetToChange!!.getGuid())
	            this.player.setExchangeAction(null)
	            SocketManager.GAME_SEND_EXCHANGE_VALID(this.player.getGameClient(), 'a')
	            SocketManager.GAME_SEND_Ow_PACKET(this.player)
	            Database.getStatics().playerData!!.update(this.player)
	        }

	    @Synchronized
	        fun addItem(obj: Long, qua: Int) {
	            if (qua <= 0)
	                return
	            if (World.world.getGameObject(obj) == null)
	                return
	            this.ok2 = false
	                this.ok1 = false
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok1, this.player.getId())
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            var str = obj.toString() + "|" + qua
	            var couple = getCoupleInList(items1, obj)
	            if (couple != null) {
	                couple.second = couple!!.second!! + qua
	                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(player, 'O', "+", "" + obj + "|" + couple.second)
	                return
	            }
	            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(player, 'O', "+", str)
	            items1.add(Couple<Long, Int>(obj, qua))
	            if (verifIfAlonePets() || verifIfAloneParcho()) {
	                if (items1.size == 1) {
	                    var id = -1
	                    var objet: GameObject? = null
	                    for (i in items1) {
	                        if (World.world.getGameObject(i.first!!) == null)
	                            continue
	                        objet = World.world.getGameObject(i.first!!)
	                        if (World.world.getGameObject(i.first!!)!!.getTemplate().getType() == 18) { //TODO cambio with ChenilCertificat
	                            id = Constant.getParchoByIdPets(World.world.getGameObject(i.first!!)!!.getTemplate().getId())
	                        } else if (World.world.getGameObject(i.first!!)!!.getTemplate().getType() == 77) {
	                            id = Constant.getPetsByIdParcho(World.world.getGameObject(i.first!!)!!.getTemplate().getId())
	                        }
	                    }
	                    if (id == -1)
	                        return
	                    var str1 = id.toString() + "|" + 1 + "|" + id + "|" + objet!!.parseStatsString()
	                    this.items2.add(Couple<Long, Int>(id.toLong(), 1))
	                    SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player.getGameClient(), 'O', "+", str1)
	                    this.ok2 = true
	                    SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	                } else {
	                    clearNpcItems()
	                    this.ok2 = false
	                    SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	                }
	            } else {
	                clearNpcItems()
	                this.ok2 = false
	                SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            }
	        }

	    @Synchronized
	        fun removeItem(guid: Long, qua: Int) {
	            if (qua < 0)
	                return
	            this.ok2 = false
	                this.ok1 = false
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok1, this.player.getId())
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            if (World.world.getGameObject(guid) == null)
	                return
	            var couple = getCoupleInList(items1, guid)
	            var newQua = couple!!.second!! - qua
	            if (newQua < 1)//Si él no y a podido de objeto
	            {
	                items1.remove(couple!!)
	                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player, 'O', "-", "" + guid)
	            } else {
	                couple.second = newQua
	                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player, 'O', "+", "" + guid + "|" + newQua)
	            }
	            if (verifIfAlonePets()) {
	                if (items1.size == 1) {
	                    var id = -1
	                    var objet: GameObject? = null
	                    for (i in items1) {
	                        if (World.world.getGameObject(i.first!!) == null)
	                            continue
	                        objet = World.world.getGameObject(i.first!!)
	                        if (World.world.getGameObject(i.first!!)!!.getTemplate().getType() == 18) {
	                            id = Constant.getParchoByIdPets(World.world.getGameObject(i.first!!)!!.getTemplate().getId())
	                        } else if (World.world.getGameObject(i.first!!)!!.getTemplate().getType() == 77) {
	                            id = Constant.getPetsByIdParcho(World.world.getGameObject(i.first!!)!!.getTemplate().getId())
	                        }
	                    }
	                    if (id == -1)
	                        return
	                    var str = id.toString() + "|" + 1 + "|" + id + "|" + objet!!.parseStatsString()
	                    this.items2.add(Couple<Long, Int>(id.toLong(), 1))
	                    SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player.getGameClient(), 'O', "+", str)
	                    this.ok2 = true
	                    SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	                } else {
	                    clearNpcItems()
	                    this.ok2 = false
	                    SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	                }
	            } else {
	                clearNpcItems()
	                this.ok2 = false
	                SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            }
	        }

	    fun verifIfAlonePets(): Boolean {
	            for (i in items1)
	                if (World.world.getGameObject(i.first!!)!!.getTemplate().getType() != 18)
	                    return false
	            return true
	        }

	    fun verifIfAloneParcho(): Boolean {
	            for (i in items1)
	                if (World.world.getGameObject(i.first!!)!!.getTemplate().getType() != 77)
	                    return false
	            return true
	        }

	    @Synchronized
	        fun clearNpcItems() {
	            for (i in items2)
	                SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player.getGameClient(), 'O', "-", i.first.toString())
	            this.items2.clear()
	        }

	    @Synchronized
	        private fun getCoupleInList(items: ArrayList<Couple<Long, Int>>, guid: Long): Couple<Long, Int>? {
	            for (couple in items)
	                if (couple.first == guid)
	                    return couple
	            return null
	        }

	    @Synchronized
	        fun getQuaItem(obj: Long, b: Boolean): Int {
	            var list: ArrayList<Couple<Long, Int>>? = null
	            if (b)
	                list = this.items2
	            else
	                list = this.items1
	            for (item in list)
	                if (item.first == obj)
	                    return item.second!!
	            return 0
	        }

	    fun getNpc(): NpcTemplate {
	            return npc
	        }

	    fun setNpc(npc: NpcTemplate) {
	            this.npc = npc
	        }
	}

	class NpcRessurectPets {
	    private lateinit var perso: Player
	    private lateinit var npc: NpcTemplate
	    private var kamas1 = 0L
	    private var kamas2 = 0L
    private var items1 = ArrayList<Couple<Long, Int>>()
    private var items2 = ArrayList<Couple<Long, Int>>()
    private var ok1 = false
	    private var ok2 = false

	    constructor(p: Player, n: NpcTemplate) {
	            this.perso = p
	            this.npc = n
	        }

	    @Synchronized
	        fun getKamas(b: Boolean): Long {
	            if (b)
	                return this.kamas2
	            return this.kamas1
	        }

	    @Synchronized
	        fun toogleOK(paramBoolean: Boolean) {
	            if (paramBoolean) {
	                this.ok2 = (!this.ok2)
	                SocketManager.GAME_SEND_EXCHANGE_OK(this.perso.getGameClient(), this.ok2)
	            } else {
	                this.ok1 = (!this.ok1)
	                SocketManager.GAME_SEND_EXCHANGE_OK(this.perso.getGameClient(), this.ok1, this.perso.getId())
	            }
	            if ((this.ok2) && (this.ok1))
	                apply()
	        }

	    @Synchronized
	        fun setKamas(paramBoolean: Boolean, paramLong: Long) {
	            if (paramLong < 0L)
	                return
	            this.ok1 = false
	                this.ok2 = false
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.perso.getGameClient(), this.ok1, this.perso.getId())
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.perso.getGameClient(), this.ok2)
	            if (paramBoolean) {
	                this.kamas2 = paramLong
	                SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.perso.getGameClient(), 'G', "", paramLong.toString())
	                return
	            }
	            if (paramLong > this.perso.getKamas())
	                return
	            this.kamas1 = paramLong
	            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.perso, 'G', "", paramLong.toString())
	        }

	    @Synchronized
	        fun cancel() {
	            if ((this.perso.getAccount() != null)
	                    && (this.perso.getGameClient() != null))
	                SocketManager.GAME_SEND_EV_PACKET(this.perso.getGameClient())
	            this.perso.setExchangeAction(null)
	        }

	    @Synchronized
	        fun apply() {
	            for (item in items1) {
	                var objct = World.world.getGameObject(item.first!!)!!
	                if (objct.getTemplate().getId() == 8012) {
	                    if ((objct.getQuantity() - item.second!!) < 1) {
	                        perso.removeItem(item.first!!)
	                        item.second = objct.getQuantity()
	                        SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(perso, item.first!!)
	                    } else {
	                        objct.setQuantity(objct.getQuantity() - item.second!!)
	                        SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(perso, objct)
	                    }
	                } else {
	                    var pet = World.world.getPetsEntry(item.first!!)
	                    if (pet != null) {
	                        pet.resurrection()
	                        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(this.perso, objct)
	                    }
	                }
	            }
	            this.perso.setExchangeAction(null)
	            SocketManager.GAME_SEND_EXCHANGE_VALID(this.perso.getGameClient(), 'a')
	            SocketManager.GAME_SEND_Ow_PACKET(this.perso)
	            Database.getStatics().playerData!!.update(this.perso)
	        }

	    @Synchronized
	        fun addItem(obj: Long, qua: Int) {
	            if (qua <= 0)
	                return
	            if (World.world.getGameObject(obj) == null)
	                return
	            this.ok2 = false
	                this.ok1 = false
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.perso.getGameClient(), this.ok1, this.perso.getId())
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.perso.getGameClient(), this.ok2)
	            var str = obj.toString() + "|" + qua
	            var couple = getCoupleInList(items1, obj)
	            if (couple != null) {
	                couple.second = couple!!.second!! + qua
	                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(perso, 'O', "+", "" + obj + "|" + couple.second)
	                return
	            }
	            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(perso, 'O', "+", str)
	            items1.add(Couple<Long, Int>(obj, qua))
	            if (verification()) {
	                if (items1.size == 2) {
	                    var id = -1
	                    var objet: GameObject? = null
	                    for (i in items1) {
	                        objet = World.world.getGameObject(i.first!!)
	                        if (objet == null)
	                            continue
	                        if (objet.getTemplate().getType() == 90) {
	                            id = World.world.getPetsEntry(i.first!!)!!.template
	                        }
	                    }

	                    if (id == -1 || objet == null)
	                        return
	                    var str1 = id.toString() + "|" + 1 + "|" + id + "|" + objet!!.parseStatsString()
	                    this.items2.add(Couple<Long, Int>(id.toLong(), 1))
	                    SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.perso.getGameClient(), 'O', "+", str1)
	                    this.ok2 = true
	                    SocketManager.GAME_SEND_EXCHANGE_OK(this.perso.getGameClient(), this.ok2)
	                } else {
	                    clearNpcItems()
	                    this.ok2 = false
	                    SocketManager.GAME_SEND_EXCHANGE_OK(this.perso.getGameClient(), this.ok2)
	                }
	            } else {
	                clearNpcItems()
	                this.ok2 = false
	                SocketManager.GAME_SEND_EXCHANGE_OK(this.perso.getGameClient(), this.ok2)
	            }
	        }

	    @Synchronized
	        fun removeItem(guid: Long, qua: Int) {
	            if (qua < 0)
	                return
	            this.ok2 = false
	                this.ok1 = false
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.perso.getGameClient(), this.ok1, this.perso.getId())
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.perso.getGameClient(), this.ok2)
	            if (World.world.getGameObject(guid) == null)
	                return
	            var couple = getCoupleInList(items1, guid)
	            var newQua = couple!!.second!! - qua
	            if (newQua < 1)//Si él no y a podido de objeto
	            {
	                items1.remove(couple!!)
	                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.perso, 'O', "-", "" + guid)
	            } else {
	                couple.second = newQua
	                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.perso, 'O', "+", "" + guid + "|" + newQua)
	            }
	            if (verification()) {
	                if (items1.size == 2) {
	                    var id = -1
	                    var objet: GameObject? = null
	                    for (i in items1) {
	                        objet = World.world.getGameObject(i.first!!)
	                        if (objet == null)
	                            continue
	                        if (objet.getTemplate().getType() == 90) {
	                            id = World.world.getPetsEntry(i.first!!)!!.template
	                        }
	                    }

	                    if (id == -1 || objet == null)
	                        return

	                    var str = id.toString() + "|" + 1 + "|" + id + "|" + objet!!.parseStatsString()
	                    this.items2.add(Couple<Long, Int>(id.toLong(), 1))
	                    SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.perso.getGameClient(), 'O', "+", str)
	                    this.ok2 = true
	                    SocketManager.GAME_SEND_EXCHANGE_OK(this.perso.getGameClient(), this.ok2)
	                } else {
	                    clearNpcItems()
	                    this.ok2 = false
	                    SocketManager.GAME_SEND_EXCHANGE_OK(this.perso.getGameClient(), this.ok2)
	                }
	            } else {
	                clearNpcItems()
	                this.ok2 = false
	                SocketManager.GAME_SEND_EXCHANGE_OK(this.perso.getGameClient(), this.ok2)
	            }
	        }

	    fun verification(): Boolean {
	            var verif = true
	            for (item in items1) {
	                var objct = World.world.getGameObject(item.first!!)
	                if ((objct!!.getTemplate().getId() != 8012 && objct.getTemplate().getType() != 90)
	                        || item.second!! > 1)
	                    verif = false
	            }
	            return verif
	        }

	    @Synchronized
	        fun clearNpcItems() {
	            for (i in items2)
	                SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.perso.getGameClient(), 'O', "-", i.first.toString())
	            this.items2.clear()
	        }

	    @Synchronized
	        private fun getCoupleInList(items: ArrayList<Couple<Long, Int>>, guid: Long): Couple<Long, Int>? {
	            for (couple in items)
	                if (couple.first == guid)
	                    return couple
	            return null
	        }

	    @Synchronized
	        fun getQuaItem(obj: Long, b: Boolean): Int {
	            var list: ArrayList<Couple<Long, Int>>? = null
	            if (b)
	                list = this.items2
	            else
	                list = this.items1
	            for (item in list)
	                if (item.first == obj)
	                    return item.second!!
	            return 0
	        }

	    fun getNpc(): NpcTemplate {
	            return npc
	        }

	    fun setNpc(npc: NpcTemplate) {
	            this.npc = npc
	        }
	}

	class NpcExchangeSellItem {
	    companion object {
	    /** 20% of the unit HDV average, rounded to the nearest kama (mínimo 1).
	         * Missing/invalid averages are no disponible, never a nivel-based fallback. */
	    @JvmStatic
	    fun quoteRachet1843(average: Long, quantity: Long): Long {
	            if (average <= 0 || average > Integer.MAX_VALUE || quantity <= 0) return 0
	            try {
	                return Math.multiplyExact(Math.max(1L,(average+2L)/5L),quantity)
	            } catch (overflow: ArithmeticException) { return 0; }
	        }
	    }

	    private lateinit var player: Player
	    private lateinit var npc: NpcTemplate
	    private var kamas1 = 0L
	    private var kamas2 = 0L
	    private var items1 = ArrayList<Couple<Long, Int>>()
	    private var items2 = ArrayList<Couple<Long, Int>>()
	    private var ok1 = false
	    private var ok2 = false

	    constructor(p: Player, n: NpcTemplate) {
	            this.player = p
	            this.setNpc(n)
	        }

	    @Synchronized
	        fun getKamas(b: Boolean): Long {
	            if(b)return this.kamas2
	            return this.kamas1
	        }

	    @Synchronized
	        fun toogleOK(paramBoolean: Boolean) {
	            if(paramBoolean) {
	                this.ok2 = (!this.ok2)
	                SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            } else {
	                this.ok1 = (!this.ok1)
	                SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok1, this.player.getId())
	            }
	            if((this.ok2) && (this.ok1))
	                apply()
	        }

	    @Synchronized
	        fun setKamas(ok: Boolean, kamas: Long) {
	            if(kamas < 0L)
	                return
	            this.ok1 = false
	                this.ok2 = false
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok1, this.player.getId())
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            if(ok) {
	                this.kamas2 = kamas
	                SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player.getGameClient(), 'G', "", kamas.toString())
	                putAllGiveItem()
	                return
	            }
	            if(kamas > this.player.getKamas())
	                return
	            this.kamas1 = kamas
	            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player, 'G', "", kamas.toString())
	            putAllGiveItem()
	        }

	    @Synchronized
	        fun cancel() {
	            if((this.player.getAccount() != null) && (this.player.getGameClient() != null))
	                SocketManager.GAME_SEND_EV_PACKET(this.player.getGameClient())
	            this.player.setExchangeAction(null)
	        }

	    @Synchronized
	        fun apply() {
	            if(this.player.getExchangeAction() != null
	                    && this.player.getExchangeAction().type == ExchangeAction.TRADING_WITH_NPC_SELL_STUFF) {
	                var validatedTotal = validateSaleAndGetTotal()
	                if(validatedTotal < 0 || validatedTotal != this.kamas2 || this.player.getKamas() > Long.MAX_VALUE - validatedTotal) {
	                    SocketManager.GAME_SEND_MESSAGE(this.player,"<b>[Rachet and B(l)ank]</b> Venta rechazada : objeto, cantidad o precio medio modificado. Vuelve a abrir el intercambio para obtener un nuevo presupuesto.")
	                    this.cancel()
	                    return
	                }
	                // El importe final es recalculé exclusivement a salir de el estado servidor al moment de la validación.
	                this.kamas1 = 0L
	                this.kamas2 = validatedTotal
	            }

	            for (couple in items1) {
	                if(couple.second == 0)continue
	                if(World.world.getGameObject(couple.first!!)!!.getPosition() != Constant.ITEM_POS_NO_EQUIPED)continue
	                if(!this.player.hasItemGuid(couple.first!!)) {
	                    couple.second = 0 //Se pone la cantidad a 0 para evitar los problemes
	                    continue
	                }

	                var obj = World.world.getGameObject(couple.first!!)
	                if(this.player.getExchangeAction().type == ExchangeAction.TRADING_WITH_NPC_SELL_STUFF){
	                    if (Logging.USE_LOG)
	                        Logging.getInstance().write("SellStuff", "el Jugador :" + this.player.getName() + " ("+this.player.getAccount()!!.name+") ha eliminado " + couple.second + " x "+ obj!!.getTemplate().getName() )
	                    if(couple.second!! >= 99999){
	                        if(obj!!.getTemplate().getType() != Constant.ITEM_TYPE_RUNE_FORGEMAGIE)
	                            World.sendWebhookMessage(Config.INSTANCE.DISCORD_CHANNEL_FAILLE!!,"SOSPECHA : Venta de '"+ couple.second+"' : '"+ obj!!.getTemplate().getName()+"'.",this.player )
	                    }
	                }

	                if((obj!!.getQuantity() - couple.second!!) < 1) {
	                    this.player.removeItem(couple.first!!)
	                    World.world.removeGameObject(World.world.getGameObject(couple.first!!)!!.getGuid())
	                    couple.second = obj!!.getQuantity()
	                    SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player, couple.first!!)
	                } else {
	                    obj!!.setQuantity(obj!!.getQuantity()-couple.second!!)
	                    SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, obj)
	                }
	            }

	            for (couple1 in items2) {
	                if(couple1.second == 0)continue
	                if(World.world.getObjTemplate(couple1.first!!.toInt()) == null)continue
	                var obj1 = World.world.getObjTemplate(couple1.first!!.toInt())!!.createNewItem(couple1.second!!, false,0)
	                if(this.player.addObjet(obj1!!, true))
	                    World.world.addGameObject(obj1!!, true)
	                SocketManager.GAME_SEND_Im_PACKET(this.player, "021;" + couple1.second + "~" + couple1.first!!)
	            }

	            if(kamas2 > 0) {
	                if(this.player.getExchangeAction().type == ExchangeAction.TRADING_WITH_NPC_SELL_STUFF){
	                    SocketManager.GAME_SEND_MESSAGE(this.player,"Has vendido por " + (-kamas1 + kamas2) + " kamas en objetos !")
	                    if (Logging.USE_LOG)
	                        Logging.getInstance().write("SellStuff", "el Jugador :" + this.player.getName() + " ("+this.player.getAccount()!!.name+") ha vendido por " + (-kamas1 + kamas2) + " ")
	                }

	                this.player.addKamas((-kamas1 + kamas2))
	                SocketManager.GAME_SEND_Ow_PACKET(this.player)
	                SocketManager.GAME_SEND_STATS_PACKET(this.player)
	            }

	            this.player.setExchangeAction(null)
	            SocketManager.GAME_SEND_EXCHANGE_VALID(this.player.getGameClient(), 'a')
	            Database.getStatics().playerData!!.update(this.player)
	        }

	    @Synchronized
	        fun addItem(obj: Long, qua1: Int) {
	            var qua = qua1
	            var objectToSell = World.world.getGameObject(obj)
	            if(this.player.getExchangeAction() != null
	                    && this.player.getExchangeAction().type == ExchangeAction.TRADING_WITH_NPC_SELL_STUFF
	                    && (!this.player.hasItemGuid(obj) || !isSellableObject(objectToSell)
	                    || objectToSell!!.getPosition() != Constant.ITEM_POS_NO_EQUIPED)) {
	                SocketManager.GAME_SEND_MESSAGE(this.player,"<b>[Rachet and B(l)ank]</b> Objeto no recomprable o precio medio de HDV no disponible.")
	                return
	            }
	            if(objectToSell != null && qua > objectToSell.getQuantity())
	                qua = objectToSell.getQuantity()
	            if(qua <= 0)return
	            if(World.world.getGameObject(obj) == null)return
	            this.ok2 = false
	                this.ok1 = false
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok1, this.player.getId())
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            var str = obj.toString() + "|" + qua
	            var couple = getCoupleInList(items1, obj)
	            if(couple != null) {
	                couple.second = couple!!.second!! + qua
	                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player, 'O', "+", ""+obj+"|"+couple.second)
	                putAllGiveItem()
	                return
	            }
	            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player, 'O', "+", str)
	            items1.add(Couple<Long, Int>(obj, qua))
	            putAllGiveItem()
	        }

	    @Synchronized
	        fun removeItem(guid: Long, qua: Int) {
	            if(qua < 0)return
	            this.ok2 = false
	                this.ok1 = false
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok1, this.player.getId())
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            if(World.world.getGameObject(guid) == null)return
	            var couple = getCoupleInList(items1,guid)
	            var newQua = couple!!.second!! - qua
	            if(newQua <1) {
	                items1.remove(couple!!)
	                putAllGiveItem()
	                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player, 'O', "-", ""+guid)
	            } else {
	                couple.second = newQua
	                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player, 'O', "+", ""+guid+"|"+newQua)
	                putAllGiveItem()
	            }
	        }

	    @Synchronized
	        fun getQuaItem(obj: Long, b: Boolean): Int {
	            var list: ArrayList<Couple<Long, Int>>? = null
	            if(b)
	                list = this.items2
	            else
	                list = this.items1
	            for (item in list)
	                if(item.first == obj)
	                    return item.second!!
	            return 0
	        }

	    @Synchronized
	        fun clearItems() {
	            if(this.items2.isEmpty()) return
	            for (i in items2)
	                SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player.getGameClient(), 'O', "-", i.first.toString())
	            this.kamas2 = 0L
	            this.items2.clear()
	            if(this.ok2) {
	                this.ok2 = false
	                SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            }
	        }

	    @Synchronized
	        private fun getCoupleInList(items: ArrayList<Couple<Long, Int>>, guid: Long): Couple<Long, Int>? {
	            for (couple in items)
	                if(couple.first == guid)
	                    return couple
	            return null
	        }

	    @Synchronized
	        fun putAllGiveItem() {
	            var objects = this.npc.checkGetObjects(this.items1)
	            if(objects != null) {
	                this.clearItems()
	                for (objct in objects) {
	                    if(objct.second == -1) {
	                        var kamas = objct.first!!
	                        if(kamas == -1L) {
	                            for (pepite in this.items1)
	                                if(World.world.getGameObject(pepite.first!!)!!.getTemplate().getId() == 1)
	                                    this.kamas2 += Integer.parseInt(World.world.getGameObject(pepite.first!!)!!.getTxtStat().get(990)!!.substring(9, 13)) * pepite.second!!
	                            SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player.getGameClient(), 'G', "", this.kamas2.toString())
	                            continue
	                        }

	                        this.kamas2 += kamas
	                        SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player.getGameClient(), 'G', "", this.kamas2.toString())
	                        continue
	                    }
	                    var str = objct.first.toString() + "|" + objct.second + "|" + objct.first + "|" + World.world.getObjTemplate(objct.first!!.toInt())!!.getStrTemplate()
	                    this.items2.add(Couple<Long, Int>(objct.first!!, objct.second!!))
	                    SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player.getGameClient(), 'O', "+", str)
	                }
	                if(!this.ok2) {
	                    this.ok2 = true
	                    SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	                }
	            } else {
	                this.clearItems()
	            }
	        }

	    fun getNpc(): NpcTemplate {
	            return npc
	        }

	    fun setNpc(npc: NpcTemplate) {
	            this.npc = npc
	        }

	    @Synchronized
	        fun isSellableObject(`object`: GameObject?): Boolean {
	            if(`object` == null || `object`.getTemplate() == null || `object`.isAttach())
	                return false
	            var template = `object`.getTemplate()
	            if(template.getBoutique() != 0 || template.getType() == Constant.ITEM_TYPE_CERTIF_MONTURE)
	                return false
	            var type = template.getType()
	            if(!ArrayUtils.contains(Constant.FILTER_EQUIPEMENT, type)
	                    && !ArrayUtils.contains(Constant.FILTER_NONEQUIPEMENT, type)
	                    && !ArrayUtils.contains(Constant.FILTER_RESSOURCES, type))
	                return false
	            return template.getAvgPrice() > 0
	        }

	    @Synchronized
	        fun getKamasSwitchItem(obj: Long, qua: Int): Long {
	            if(qua <= 0)
	                return 0
	            var objct = World.world.getGameObject(obj)
	            if(!isSellableObject(objct))
	                return 0
	            var added = objct!!.getTemplate()
	            return quoteRachet1843(added.getAvgPrice().toLong(), qua.toLong())
	        }

	    @Synchronized
	        private fun validateSaleAndGetTotal(): Long {
	            var total = 0L
	            for (couple in items1) {
	                var objct = World.world.getGameObject(couple.first!!)
	                if(objct == null || !this.player.hasItemGuid(couple.first!!)
	                        || objct.getPosition() != Constant.ITEM_POS_NO_EQUIPED
	                        || couple.second == null || couple.second!! < 1
	                        || objct.getQuantity() < couple.second!!
	                        || !isSellableObject(objct))
	                    return -1
	                var value = getKamasSwitchItem(couple.first!!, couple.second!!)
	                if(value <= 0 || Long.MAX_VALUE - total < value)
	                    return -1
	                total += value
	            }
	            return total
	        }
	}

	class NpcBreakItem {
	    private lateinit var player: Player
	    private lateinit var npc: NpcTemplate
	    private var kamas1 = 0L
	    private var kamas2 = 0L
	    private var items1 = ArrayList<Couple<Long, Int>>()
	    private var items2 = ArrayList<Couple<Long, Int>>()
	    private var ok1 = false
	    private var ok2 = false

	    constructor(p: Player, n: NpcTemplate) {
	            this.player = p
	            this.setNpc(n)
	        }

	    @Synchronized
	        fun getKamas(b: Boolean): Long {
	            if(b)return this.kamas2
	            return this.kamas1
	        }

	    @Synchronized
	        fun toogleOK(paramBoolean: Boolean) {
	            if(paramBoolean) {
	                this.ok2 = (!this.ok2)
	                SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            } else {
	                this.ok1 = (!this.ok1)
	                SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok1, this.player.getId())
	            }
	            if((this.ok2) && (this.ok1))
	                apply()
	        }

	    @Synchronized
	        fun setKamas(ok: Boolean, kamas: Long) {
	            if(kamas < 0L)
	                return
	            this.ok1 = false
	                this.ok2 = false
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok1, this.player.getId())
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            if(ok) {
	                this.kamas2 = kamas
	                SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player.getGameClient(), 'G', "", kamas.toString())
	                putAllGiveItem()
	                return
	            }
	            if(kamas > this.player.getKamas())
	                return
	            this.kamas1 = kamas
	            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player, 'G', "", kamas.toString())
	            putAllGiveItem()
	        }

	    @Synchronized
	        fun cancel() {
	            if((this.player.getAccount() != null) && (this.player.getGameClient() != null))
	                SocketManager.GAME_SEND_EV_PACKET(this.player.getGameClient())
	            this.player.setExchangeAction(null)
	        }

	    @Synchronized
	        fun apply() {

	            this.player.setExchangeAction(null)
	            SocketManager.GAME_SEND_EXCHANGE_VALID(this.player.getGameClient(), 'a')
	            Database.getStatics().playerData!!.update(this.player)
	        }

	    @Synchronized
	        fun addItem(obj: Long, qua: Int) {
	            if(qua <= 0)return
	            if(World.world.getGameObject(obj) == null)return
	            this.ok2 = false
	                this.ok1 = false
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok1, this.player.getId())
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            var str = obj.toString() + "|" + qua
	            var couple = getCoupleInList(items1, obj)
	            if(couple != null) {
	                couple.second = couple!!.second!! + qua
	                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player, 'O', "+", ""+obj+"|"+couple.second)
	                putAllGiveItem()
	                return
	            }
	            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player, 'O', "+", str)
	            items1.add(Couple<Long, Int>(obj, qua))
	            putAllGiveItem()
	        }

	    @Synchronized
	        fun removeItem(guid: Long, qua: Int) {
	            if(qua < 0)return
	            this.ok2 = false
	                this.ok1 = false
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok1, this.player.getId())
	            SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            if(World.world.getGameObject(guid) == null)return
	            var couple = getCoupleInList(items1,guid)
	            var newQua = couple!!.second!! - qua
	            if(newQua <1) {
	                items1.remove(couple!!)
	                putAllGiveItem()
	                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player, 'O', "-", ""+guid)
	            } else {
	                couple.second = newQua
	                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player, 'O', "+", ""+guid+"|"+newQua)
	                putAllGiveItem()
	            }
	        }

	    @Synchronized
	        fun getQuaItem(obj: Long, b: Boolean): Int {
	            var list: ArrayList<Couple<Long, Int>>? = null
	            if(b)
	                list = this.items2
	            else
	                list = this.items1
	            for (item in list)
	                if(item.first == obj)
	                    return item.second!!
	            return 0
	        }

	    @Synchronized
	        fun clearItems() {
	            if(this.items2.isEmpty()) return
	            for (i in items2)
	                SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player.getGameClient(), 'O', "-", i.first.toString())
	            this.kamas2 = 0L
	            this.items2.clear()
	            if(this.ok2) {
	                this.ok2 = false
	                SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	            }
	        }

	    @Synchronized
	        private fun getCoupleInList(items: ArrayList<Couple<Long, Int>>, guid: Long): Couple<Long, Int>? {
	            for (couple in items)
	                if(couple.first == guid)
	                    return couple
	            return null
	        }

	    @Synchronized
	        fun putAllGiveItem() {
	            var objct = this.npc.checkGetTypeObjects(this.items1)
	            if(objct != null) {
	                this.clearItems()
	                var str = objct.first.toString() + "|" + objct.second + "|" + objct.first + "|" + World.world.getObjTemplate(objct.first!!.toInt())!!.getStrTemplate()
	                this.items2.add(Couple<Long, Int>(objct.first!!, objct.second!!))
	                SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player.getGameClient(), 'O', "+", str)
	                if(!this.ok2) {
	                    this.ok2 = true
	                    SocketManager.GAME_SEND_EXCHANGE_OK(this.player.getGameClient(), this.ok2)
	                }
	            } else {
	                this.clearItems()
	            }
	        }

	    fun getNpc(): NpcTemplate {
	            return npc
	        }

	    fun setNpc(npc: NpcTemplate) {
	            this.npc = npc
	        }

	    fun getObjects(): ArrayList<Couple<Long, Int>> {
	            return items1
	        }
	}
}
