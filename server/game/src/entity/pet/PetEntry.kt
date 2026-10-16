package entity.pet

import client.Player
import common.Formulas
import common.SocketManager
import database.Database
import game.world.World
import kernel.Constant
import `object`.GameObject

import java.text.DateFormat
import java.text.SimpleDateFormat
import org.slf4j.LoggerFactory
import client.addObjet
import client.removeItem

private val log = LoggerFactory.getLogger("entity.pet.PetEntry")

class PetEntry(var objectId: Long, val template: Int, var lastEatDate: Long, var quaEat: Int,
               var pdv: Int, var corpulence: Int, isEPO: Boolean) {

    @get:JvmName("getIsEupeoh")
    @set:JvmName("setIsEupeoh")
    var isEupeoh: Boolean = isEPO

    private var Poids: Int = 0

    init {
        getCurrentStatsPoids()
    }

    fun parseLastEatDate(): String {
        var hexDate = "#"
        val formatter: DateFormat = SimpleDateFormat("yyyy-MM-dd HH:mm:ss")
        try {
            val date = formatter.format(this.lastEatDate)
            val split = date.javaSplit(" ")
            val split0 = split[0].javaSplit("-")
            hexDate += Integer.toHexString(Integer.parseInt(split0[0])) + "#"
            val mois = Integer.parseInt(split0[1]) - 1
            val jour = Integer.parseInt(split0[2])
            hexDate += Integer.toHexString(Integer.parseInt((if (mois < 10) "0$mois" else "$mois")
                    + (if (jour < 10) "0$jour" else "$jour"))) + "#"

            val split1 = split[1].javaSplit(":")
            val heure = split1[0] + split1[1]
            hexDate += Integer.toHexString(Integer.parseInt(heure))
        } catch (e: Exception) {
            val date = formatter.format(System.currentTimeMillis())
            val split = date.javaSplit(" ")
            val split0 = split[0].javaSplit("-")
            hexDate += Integer.toHexString(Integer.parseInt(split0[0])) + "#"
            val mois = Integer.parseInt(split0[1]) - 1
            val jour = Integer.parseInt(split0[2])
            hexDate += Integer.toHexString(Integer.parseInt((if (mois < 10) "0$mois" else "$mois")
                    + (if (jour < 10) "0$jour" else "$jour"))) + "#"

            val split1 = split[1].javaSplit(":")
            val heure = split1[0] + split1[1]
            hexDate += Integer.toHexString(Integer.parseInt(heure))
        }
        return hexDate
    }

    fun parseCorpulence(): Int {
        if (corpulence > 0 || corpulence < 0)
            return 7
        return 0
    }

    fun getCurrentStatsPoids(): Int {
        /*
         * d6,d5,d4,d3,d2 = 4U de peso 8a = 2U de peso 7c = 2U de peso PARA
         * PEQUEÑO WABBIT = 3U de peso b2 = 8U de peso 70 = 8U de peso el queda
         * a 1U de peso
         */
        val obj = World.world.getGameObject(this.objectId) ?: return 0
        var cumul = 0
        for (entry in obj.stats.getEffects().entries) {
            cumul = (cumul + Math.round(Formulas.getWeightByStat(entry.key) * entry.value.toDouble())).toInt()
        }
        this.Poids = cumul
        return this.Poids
    }

    fun getMaxStat(): Int {
        return World.world.getPets(this.template)!!.max
    }

    fun looseFight(player: Player) {
        val obj = World.world.getGameObject(this.objectId) ?: return
        val pets = World.world.getPets(obj.template.id) ?: return

        this.pdv--
        obj.txtStat.remove(Constant.STATS_PETS_PDV)
        obj.txtStat[Constant.STATS_PETS_PDV] = Integer.toHexString(if (this.pdv > 0) this.pdv else 0)

        if (this.pdv <= 0) {
            this.pdv = 0
            obj.txtStat.remove(Constant.STATS_PETS_PDV)
            obj.txtStat[Constant.STATS_PETS_PDV] = Integer.toHexString(0)//Posta a 0 de pdv

            if (pets.deadTemplate == 0)// Si Mascotas DeadTemplate = 0 elimina de el objeto y mascota entrada
            {
                World.world.removeGameObject(obj.guid)
                player.removeItem(obj.guid)
                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(player, obj.guid)
                if (player.addObjet(obj, true))//Si el jugador no tenía de objeto similar
                    World.world.addGameObject(obj, true)
            } else {
                obj.setTemplate(pets.deadTemplate)
                if (obj.position == Constant.ITEM_POS_FAMILIER) {
                    obj.position = Constant.ITEM_POS_NO_EQUIPED
                    SocketManager.GAME_SEND_OBJET_MOVE_PACKET(player, obj)
                }
            }
            SocketManager.GAME_SEND_Im_PACKET(player, "154")
        }
        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, obj)
        Database.getStatics().petData.update(this)
    }

    fun eat(p: Player, min: Int, max: Int, statsID: Int, feed: GameObject) {
        val obj = World.world.getGameObject(this.objectId) ?: return
        val pets = World.world.getPets(obj.template.id) ?: return

        //Actualización del petsEntry
        this.lastEatDate = System.currentTimeMillis()
        this.corpulence = 0
        if (statsID != 0)
            this.quaEat++
        else
            return
        if (this.quaEat >= 1) {
            //Actualización de el objeto
            if ((if (this.isEupeoh) pets.max * 1.5 else pets.max.toDouble()) > this.getCurrentStatsPoids())//Si él es bajo el emprise de EPO se aumenta de +50% el tirada máximo
            {
                if (obj.stats.getEffects().containsKey(statsID)) {
                    var value = (obj.stats.getEffects()[statsID]!!
                            + World.world.getPets(World.world.getGameObject(this.objectId)!!.template.id)!!.gain)
                    if (value > this.getMaxStat())
                        value = this.getMaxStat()
                    obj.stats.getEffects().remove(statsID)
                    obj.stats.addOneStat(statsID, value)
                } else
                    obj.stats.addOneStat(statsID, pets.gain)
            }
            this.quaEat = 0
        }
        SocketManager.GAME_SEND_Im_PACKET(p, "032")

        if (this.pdv <= 0) {
            this.pdv = 0
            obj.txtStat.remove(Constant.STATS_PETS_PDV)
            obj.txtStat[Constant.STATS_PETS_PDV] = Integer.toHexString(if (this.pdv > 0) this.pdv else 0)//Posta a 0 de pdv
            if (pets.deadTemplate == 0)// Si Mascotas DeadTemplate = 0 elimina de el objeto y mascota entrada
            {
                World.world.removeGameObject(obj.guid)
                p.removeItem(obj.guid)
                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(p, obj.guid)
            } else {
                obj.setTemplate(pets.deadTemplate)

                if (obj.position == Constant.ITEM_POS_FAMILIER) {
                    obj.position = Constant.ITEM_POS_NO_EQUIPED
                    SocketManager.GAME_SEND_OBJET_MOVE_PACKET(p, obj)
                }
            }
            SocketManager.GAME_SEND_Im_PACKET(p, "154")
        }
        if (obj.txtStat.containsKey(Constant.STATS_PETS_REPAS)) {
            obj.txtStat.remove(Constant.STATS_PETS_REPAS)
            obj.txtStat[Constant.STATS_PETS_REPAS] = Integer.toHexString(feed.template.id)
        } else {
            obj.txtStat[Constant.STATS_PETS_REPAS] = Integer.toHexString(feed.template.id)
        }
        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(p, obj)
        Database.getStatics().objectData.update(obj)
        Database.getStatics().petData.update(this)
    }

    fun eatSouls(p: Player, souls: Map<Int, Int>) {
        val obj = World.world.getGameObject(this.objectId) ?: return
        val pet = World.world.getPets(obj.template.id) ?: return
        if (pet.type != 1)
            return

        //Añadido a el objeto los SoulStats matados
        try {
            for (entry in souls.entries) {
                val soul = entry.key
                val count = entry.value
                if (pet.canEat(-1, -1, soul)) {
                    val statsID = pet.statsIdByEat(-1, -1, soul)
                    if (statsID == 0)
                        return
                    val soulCount = if (obj.soulStat[soul] != null) obj.soulStat[soul]!! else 0
                    if (soulCount > 0) {
                        obj.soulStat.remove(soul)
                        obj.soulStat[soul] = count + soulCount
                    } else {
                        obj.soulStat[soul] = count
                    }
                }
            }
            //Re-Cálculo de puntos ganados
            for (ent in pet.getMonsters().entries) {
                for (entry in ent.value) {
                    for (monsterEntry in entry.entries) {
                        if (pet.getNumbMonster(ent.key, monsterEntry.key) != 0.0) {
                            var pts = 0

                            for (list in obj.soulStat.entries)
                                pts += Math.floor(list.value / pet.getNumbMonster(ent.key, list.key)).toInt() * (pet.gain * 3)

                            if (pts > 0) {
                                if (pts.toLong() > Math.round(this.getMaxStat() / Formulas.getWeightByStat(ent.key)))
                                    pts = Math.round(this.getMaxStat() / Formulas.getWeightByStat(ent.key)).toInt()

                                if (obj.stats.getEffects().containsKey(ent.key)) {
                                    val nbr = obj.stats.getEffects()[ent.key]!!
                                    if (nbr - pts > 0)
                                        pts += (nbr - pts)
                                    obj.stats.getEffects().remove(ent.key)
                                }
                                obj.stats.getEffects()[ent.key] = pts
                            }
                        }
                    }
                }
            }

        } catch (e: Exception) {
            log.error("Error en eatSouls", e)
            //System.out.println("Error : " + e.getMessage());
        }
        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(p, obj)
        Database.getStatics().objectData.update(obj)
        Database.getStatics().petData.update(this)
    }

    fun updatePets(p: Player, max: Int) {
        val obj = World.world.getGameObject(this.objectId)
        //System.out.println(this.objectId  + "desde el inicio " + obj.parseStatsString()  );
        if (obj == null)
            return
        val pets = World.world.getPets(obj.template.id) ?: return
        if (this.pdv <= 0
                && obj.template.id == pets.deadTemplate)
            return// El no pone a día si ya muerte

        if (this.lastEatDate + (max * 3600000) < System.currentTimeMillis())//Olvidar de el nourrir
        {
            SocketManager.GAME_SEND_Im_PACKET(p, "025")
            this.lastEatDate = System.currentTimeMillis()
        } else {
            if (this.pdv > 0)
                SocketManager.GAME_SEND_Im_PACKET(p, "025")
        }

        if (this.pdv <= 0) {
            this.pdv = 0
            obj.txtStat.remove(Constant.STATS_PETS_PDV)
            obj.txtStat[Constant.STATS_PETS_PDV] = Integer.toHexString(if (this.pdv > 0) this.pdv else 0)

            if (pets.deadTemplate == 0)//Si Mascotas DeadTemplate = 0 elimina de el objeto y mascota entrada
            {
                World.world.removeGameObject(obj.guid)
                p.removeItem(obj.guid)
                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(p, obj.guid)
            } else {
                obj.setTemplate(pets.deadTemplate)
                if (obj.position == Constant.ITEM_POS_FAMILIER) {
                    obj.position = Constant.ITEM_POS_NO_EQUIPED
                    SocketManager.GAME_SEND_OBJET_MOVE_PACKET(p, obj)
                }
            }
            SocketManager.GAME_SEND_Im_PACKET(p, "154")
        }


        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(p, obj)

        Database.getStatics().objectData.update(obj)
        Database.getStatics().petData.update(this)
    }

    fun resurrection() {
        val obj = World.world.getGameObject(this.objectId) ?: return

        obj.setTemplate(this.template)

        this.pdv = 1
        this.corpulence = 0
        this.quaEat = 0
        this.lastEatDate = System.currentTimeMillis()

        obj.txtStat.remove(Constant.STATS_PETS_PDV)
        obj.txtStat[Constant.STATS_PETS_PDV] = Integer.toHexString(this.pdv)
        Database.getStatics().objectData.update(obj)
        Database.getStatics().petData.update(this)
    }

    fun restoreLife(p: Player) {
        val obj = World.world.getGameObject(this.objectId) ?: return
        val pets = World.world.getPets(obj.template.id) ?: return

        if (this.pdv >= 10) {
            //Él la mange no de pdv además
            SocketManager.GAME_SEND_Im_PACKET(p, "032")
        } else if (this.pdv < 10 && this.pdv > 0) {
            this.pdv++

            obj.txtStat.remove(Constant.STATS_PETS_PDV)
            obj.txtStat[Constant.STATS_PETS_PDV] = Integer.toHexString(this.pdv)

            //this.lastEatDate = System.currentTimeMillis();
            SocketManager.GAME_SEND_Im_PACKET(p, "032")
        } else {
            return
        }
        Database.getStatics().objectData.update(obj)
        Database.getStatics().petData.update(this)
    }

    fun giveEpo(p: Player) {
        val obj = World.world.getGameObject(this.objectId) ?: return
        val pets = World.world.getPets(obj.template.id) ?: return
        if (this.isEupeoh)
            return

        this.isEupeoh = true
        obj.txtStat[Constant.STATS_PETS_EPO] = Integer.toHexString(1)
        SocketManager.GAME_SEND_Im_PACKET(p, "032")
        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(p, obj)
        Database.getStatics().petData.update(this)
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

