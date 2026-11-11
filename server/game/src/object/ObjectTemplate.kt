
package `object`

import client.Player
import client.other.Stats
import common.Formulas
import common.SocketManager
import database.Database
import entity.monster.Monster
import entity.pet.PetEntry
import fight.spells.Effect
import fight.spells.EffectConstant
import game.world.World
import kernel.Constant
import `object`.entity.SoulStone
import org.apache.commons.lang3.ArrayUtils
import org.apache.commons.lang3.StringUtils
import other.Dopeul
import org.slf4j.LoggerFactory
import client.getObjetByPos
import client.removeItem

private val log = LoggerFactory.getLogger("ObjectTemplate")





open class ObjectTemplate {

    @get:JvmName("getIdProp") @set:JvmName("setIdProp") var id: Int = 0
    @get:JvmName("getStrTemplateProp") @set:JvmName("setStrTemplateProp") var strTemplate: String = ""
    @get:JvmName("getNameProp") @set:JvmName("setNameProp") var name: String = ""
    @get:JvmName("getTypeProp") @set:JvmName("setTypeProp") var type: Int = 0
    @get:JvmName("getLevelProp") @set:JvmName("setLevelProp") var level: Int = 0
    @get:JvmName("getPodProp") @set:JvmName("setPodProp") var pod: Int = 0
    @get:JvmName("getPriceProp") @set:JvmName("setPriceProp") var price: Int = 0
    @get:JvmName("getPanoIdProp") @set:JvmName("setPanoIdProp") var panoId: Int = 0
    @get:JvmName("getConditionsProp") @set:JvmName("setConditionsProp") var conditions: String = ""
    @get:JvmName("getPACostProp") @set:JvmName("setPACostProp") var PACost: Int = 0
    @get:JvmName("getPOminProp") @set:JvmName("setPOminProp") var POmin: Int = 0
    @get:JvmName("getPOmaxProp") @set:JvmName("setPOmaxProp") var POmax: Int = 0
    @get:JvmName("getTauxCCProp") @set:JvmName("setTauxCCProp") var tauxCC: Int = 0
    @get:JvmName("getTauxECProp") @set:JvmName("setTauxECProp") var tauxEC: Int = 0
    @get:JvmName("getBonusCCProp") @set:JvmName("setBonusCCProp") var bonusCC: Int = 0
    @get:JvmName("isTwoHandedProp") @set:JvmName("setTwoHandedProp") var isTwoHanded: Boolean = false
    @get:JvmName("getSoldProp") @set:JvmName("setSoldProp") var sold: Long = 0
    @get:JvmName("getAvgPriceProp") @set:JvmName("setAvgPriceProp") var avgPrice: Int = 0
    @get:JvmName("getPointsProp") @set:JvmName("setPointsProp") var points: Int = 0
    @get:JvmName("getNewPriceProp") @set:JvmName("setNewPriceProp") var newPrice: Int = 0
    @get:JvmName("getOnUseActionsProp") @set:JvmName("setOnUseActionsProp") var onUseActions: ArrayList<ObjectAction>? = null
    @get:JvmName("getBoutiqueProp") @set:JvmName("setBoutiqueProp") var boutique: Int = 0
    @get:JvmName("getMoneyProp") @set:JvmName("setMoneyProp") var money: Int = 0

    override fun toString(): String {
        return id.toString()
    }

    constructor(id: Int, strTemplate: String, name: String, type: Int,
                level: Int, pod: Int, price: Int, panoId: Int, conditions: String,
                armesInfos: String, sold: Int, avgPrice: Int, points: Int, newPrice: Int, boutique: Int) {
        this.id = id
        //this.strTemplate = Formulas.sortStatsByOrder(strTemplate)
        this.strTemplate = strTemplate
        this.name = name
        this.type = type
        this.level = level
        this.pod = pod
        this.price = price
        this.panoId = panoId
        this.conditions = conditions
        this.PACost = -1
        this.POmin = 1
        this.POmax = 1
        this.tauxCC = 100
        this.tauxEC = 2
        this.bonusCC = 0
        this.sold = sold.toLong()
        this.avgPrice = avgPrice
        this.points = points
        this.newPrice = newPrice
        this.boutique = boutique
        this.money = -1
        if (armesInfos.isEmpty()) return
        try {
            val infos: Array<String> = armesInfos.javaSplit(";").toTypedArray()
            PACost = Integer.parseInt(infos[0])
            POmin = Integer.parseInt(infos[1])
            POmax = Integer.parseInt(infos[2])
            tauxCC = Integer.parseInt(infos[3])
            tauxEC = Integer.parseInt(infos[4])
            bonusCC = Integer.parseInt(infos[5])
            isTwoHanded = infos[6] == "1"
        } catch (e: Exception) {
            log.error("Error en toString", e)
        }
    }

    fun setInfos(strTemplate: String, name: String, type: Int, level: Int, pod: Int, price: Int, panoId: Int, conditions: String, armesInfos: String, sold: Int, avgPrice: Int, points: Int, newPrice: Int, boutique: Int) {
        this.strTemplate = Formulas.sortStatsByOrder(strTemplate)
        //this.strTemplate = strTemplate
        this.name = name
        this.type = type
        this.level = level
        this.pod = pod
        this.price = price
        this.panoId = panoId
        this.conditions = conditions
        this.PACost = -1
        this.POmin = 1
        this.POmax = 1
        this.tauxCC = 100
        this.tauxEC = 2
        this.bonusCC = 0
        this.sold = sold.toLong()
        this.avgPrice = avgPrice
        this.points = points
        this.newPrice = newPrice
        this.boutique = boutique
        try {
            val infos: Array<String> = armesInfos.javaSplit(";").toTypedArray()
            PACost = Integer.parseInt(infos[0])
            POmin = Integer.parseInt(infos[1])
            POmax = Integer.parseInt(infos[2])
            tauxCC = Integer.parseInt(infos[3])
            tauxEC = Integer.parseInt(infos[4])
            bonusCC = Integer.parseInt(infos[5])
            isTwoHanded = infos[6] == "1"
        } catch (e: Exception) {
            log.info("{}", name + " error")
            log.error("Error en setInfos", e)
        }
    }

    fun getId(): Int {
        return id
    }

    fun setId(id: Int) {
        this.id = id
    }

    fun getStrTemplate(): String {
        return strTemplate
    }

    fun getNewPrice(): Int {
        return newPrice
    }

    fun setNewPrice(id: Int) {
        this.newPrice = id
    }


    fun setStrTemplate(strTemplate: String) {
        this.strTemplate = strTemplate
    }

    fun getName(): String {
        return name
    }

    fun setName(name: String) {
        this.name = name
    }

    fun getType(): Int {
        return type
    }

    fun setType(type: Int) {
        this.type = type
    }

    fun getLevel(): Int {
        return level
    }

    fun setLevel(level: Int) {
        this.level = level
    }

    fun getPod(): Int {
        return pod
    }

    fun setPod(pod: Int) {
        this.pod = pod
    }

    fun getPrice(): Int {
        return price
    }

    fun setPrice(price: Int) {
        this.price = price
    }

    fun getPanoId(): Int {
        return panoId
    }

    fun setPanoId(panoId: Int) {
        this.panoId = panoId
    }

    fun getConditions(): String {
        return conditions
    }

    fun setConditions(conditions: String) {
        this.conditions = conditions
    }

    fun getPACost(): Int {
        return PACost
    }

    fun setPACost(pACost: Int) {
      this.PACost = pACost
    }

    fun getPOmin(): Int {
        return POmin
    }

    fun setPOmin(pOmin: Int) {
      this.POmin = pOmin
    }

    fun getPOmax(): Int {
        return POmax
    }

    fun setPOmax(pOmax: Int) {
      this.POmax = pOmax
    }

    fun getTauxCC(): Int {
        return tauxCC
    }

    fun setTauxCC(tauxCC: Int) {
        this.tauxCC = tauxCC
    }

    fun getTauxEC(): Int {
        return tauxEC
    }

    fun setTauxEC(tauxEC: Int) {
        this.tauxEC = tauxEC
    }

    fun getBonusCC(): Int {
        return bonusCC
    }

    fun setBonusCC(bonusCC: Int) {
        this.bonusCC = bonusCC
    }

    fun isTwoHanded(): Boolean {
        return isTwoHanded
    }

    fun setTwoHanded(isTwoHanded: Boolean) {
        this.isTwoHanded = isTwoHanded
    }

    fun getAvgPrice(): Int {
        return avgPrice
    }

    fun getSold(): Long {
        return this.sold
    }

    fun getPoints(): Int {
        return this.points
    }

    fun addAction(A: ObjectAction) {
        if(this.onUseActions == null)
            this.onUseActions = ArrayList<ObjectAction>()
        this.onUseActions!!.add(A)
    }

    fun getOnUseActions(): ArrayList<ObjectAction> {
        return onUseActions ?: ArrayList<ObjectAction>()
    }

    fun createNewCertificat(obj: GameObject): GameObject? {
        val id: Long = Database.getStatics().objectData.getNextId()
        var item: GameObject? = null
        if (getType() == Constant.ITEM_TYPE_CERTIFICAT_CHANIL) {
            val myPets: PetEntry = World.world.getPetsEntry(obj.getGuid())!!
            val txtStat: MutableMap<Int, String> = HashMap<Int, String>()
            val actualStat: MutableMap<Int, String> = obj.getTxtStat()
            if (actualStat.containsKey(Constant.STATS_PETS_PDV))
                txtStat.put(Constant.STATS_PETS_PDV, actualStat.get(Constant.STATS_PETS_PDV)!!)
            if (actualStat.containsKey(Constant.STATS_PETS_DATE))
                txtStat.put(Constant.STATS_PETS_DATE, myPets.lastEatDate.toString())
            if (actualStat.containsKey(Constant.STATS_PETS_POIDS))
                txtStat.put(Constant.STATS_PETS_POIDS, actualStat.get(Constant.STATS_PETS_POIDS)!!)
            if (actualStat.containsKey(Constant.STATS_PETS_EPO))
                txtStat.put(Constant.STATS_PETS_EPO, actualStat.get(Constant.STATS_PETS_EPO)!!)
            if (actualStat.containsKey(Constant.STATS_PETS_REPAS))
                txtStat.put(Constant.STATS_PETS_REPAS, actualStat.get(Constant.STATS_PETS_REPAS)!!)
          item = GameObject(id, getId(), 1, Constant.ITEM_POS_NO_EQUIPED, obj.getStats(), ArrayList<Effect>(), HashMap<Int, Int>(), txtStat, 0, 0, -1)
            World.world.removePetsEntry(obj.getGuid())
            Database.getStatics().petData.delete(obj.getGuid())
        }
        return item
    }

    fun createNewFamilier(obj: GameObject): GameObject? {
        val id: Long = Database.getStatics().objectData.getNextId()
        val stats: MutableMap<Int, String> = LinkedHashMap<Int, String>()
        stats.putAll(obj.getTxtStat())

        val `object`: GameObject = GameObject(id, getId(), 1, Constant.ITEM_POS_NO_EQUIPED, obj.getStats(), ArrayList<Effect>(), HashMap<Int, Int>(), stats, 0, 0, -1)

        val time: Long = System.currentTimeMillis()
        World.world.addPetsEntry(PetEntry(id, getId(), time, 0, Integer.parseInt(stats.get(Constant.STATS_PETS_PDV)!!, 16), Integer.parseInt(stats.get(Constant.STATS_PETS_POIDS)!!, 16), !stats.containsKey(Constant.STATS_PETS_EPO)))
        Database.getStatics().petData.add(id, time, getId())
        return `object`
    }

    fun createOldFamilier(obj: GameObject) {
        val id: Long = obj.getGuid()
        val stats: MutableMap<Int, String> = LinkedHashMap<Int, String>()
        stats.putAll(obj.getTxtStat())

        //GameObject object = GameObject(id, getId(), 1, Constant.ITEM_POS_NO_EQUIPED, obj.getStats(), ArrayList<Effect>(), HashMap<Int, Int>(), stats, 0, 0, -1)

        val time: Long = System.currentTimeMillis()
        try {
            World.world.addPetsEntry(PetEntry(id, getId(), time, 0, Integer.parseInt(stats.get(Constant.STATS_PETS_PDV)!!, 16), Integer.parseInt(stats.get(Constant.STATS_PETS_POIDS)!!, 16), !stats.containsKey(Constant.STATS_PETS_EPO)))
        }
        catch (e: Exception){
            World.world.addPetsEntry(PetEntry(id, getId(), time, 0, 10, 0, false))
        }
        Database.getStatics().petData.add(id, time, getId())
        //return `objeto`
    }

    fun createNewBenediction(turn: Int): GameObject? {
        val id: Long = Database.getStatics().objectData.getNextId()
        var item: GameObject? = null
        val stats: Stats = generateNewStatsFromTemplate(getStrTemplate(), true, 0)
        stats.addOneStat(Constant.STATS_TURN, turn)
      item = GameObject(id, getId(), 1, Constant.ITEM_POS_BENEDICTION, stats, ArrayList<Effect>(), HashMap<Int, Int>(), HashMap<Int, String>(), 0, 0, -1)
        return item
    }

    fun createNewMalediction(): GameObject? {
        val id: Long = Database.getStatics().objectData.getNextId()
        val stats: Stats = generateNewStatsFromTemplate(getStrTemplate(), true, 0)
        stats.addOneStat(Constant.STATS_TURN, 1)
        return GameObject(id, getId(), 1, Constant.ITEM_POS_MALEDICTION, stats, ArrayList<Effect>(), HashMap<Int, Int>(), HashMap<Int, String>(), 0, 0, -1)
    }

    fun createNewRoleplayBuff(): GameObject? {
        val id: Long = Database.getStatics().objectData.getNextId()
        val stats: Stats = generateNewStatsFromTemplate(getStrTemplate(), true, 0)
        stats.addOneStat(Constant.STATS_TURN, 1)
        return GameObject(id, getId(), 1, Constant.ITEM_POS_ROLEPLAY_BUFF, stats, ArrayList<Effect>(), HashMap<Int, Int>(), HashMap<Int, String>(), 0, 0, -1)
    }

    fun createNewCandy(turn: Int): GameObject? {
        val id: Long = Database.getStatics().objectData.getNextId()
        var item: GameObject? = null
        val stats: Stats = generateNewStatsFromTemplate(getStrTemplate(), true, 0)
        stats.addOneStat(Constant.STATS_TURN, turn)
      item = GameObject(id, getId(), 1, Constant.ITEM_POS_BONBON, stats, ArrayList<Effect>(), HashMap<Int, Int>(), HashMap<Int, String>(), 0, 0, -1)
        return item
    }

    fun createNewFollowPnj(turn: Int): GameObject? {
        val id: Long = Database.getStatics().objectData.getNextId()
        var item: GameObject? = null
        val stats: Stats = generateNewStatsFromTemplate(getStrTemplate(), true, 0)
        stats.addOneStat(Constant.STATS_TURN, turn)
        stats.addOneStat(148, 0)
      item = GameObject(id, getId(), 1, Constant.ITEM_POS_PNJ_SUIVEUR, stats, ArrayList<Effect>(), HashMap<Int, Int>(), HashMap<Int, String>(), 0, 0, -1)
        return item
    }
    private val ItemsRarityAllowed: Array<Int> = arrayOf(1,2,3,4,5,6,7,8,9,10,11,16,17,19,20,21,22,23,81,82)

    fun createNewItem(qua: Int, useMax: Boolean, rarity: Int): GameObject? {
        check(!feature.runeshield.RuneShieldSystem.isRuneShield(this)) { "Runic shield requires controlled issuance" } // Upstream 1.8.102 (ObjectTemplate.java:381).
        var rarity: Int = rarity
        val id: Long = Database.getStatics().objectData.getNextId()
        var item: GameObject? = null
        val verif: MutableList<Int> = ItemsRarityAllowed.toMutableList()
        if(!verif.contains(getType()))
        {
            rarity = 0
        }
        if (getType() == Constant.ITEM_TYPE_QUETES && (Constant.isCertificatDopeuls(getId()) || getId() == 6653)) {
            val txtStat: MutableMap<Int, String> = HashMap<Int, String>()
            txtStat.put(Constant.STATS_DATE, System.currentTimeMillis().toString())
          item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, Stats(false, null), ArrayList<Effect>(), HashMap<Int, Int>(), txtStat, 0,0, -1)
        } else if (this.getId() == 10207) {
          item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, Stats(false, null), ArrayList<Effect>(), HashMap<Int, Int>(), Dopeul.generateStatsTrousseau(), 0,0, -1)
        } else if (getType() == Constant.ITEM_TYPE_FAMILIER) {
          item = GameObject(id, getId(), 1, Constant.ITEM_POS_NO_EQUIPED, (if (useMax) generateNewStatsFromTemplate(World.world.getPets(this.getId())!!.getJet(), false, 0) else Stats(false, null)), ArrayList<Effect>(), HashMap<Int, Int>(), World.world.getPets(getId())!!.generateNewtxtStatsForPets(), 0,0, -1)
            if(item == null)
                return null
            //Añadir del Pets_data SQL y Mundo
            val time: Long = System.currentTimeMillis()
            World.world.addPetsEntry(PetEntry(id, getId(), time, 0, 10, 0, false))
            Database.getStatics().petData.add(id, time, getId())

        } else if(getType() == Constant.ITEM_TYPE_CERTIF_MONTURE) {
          item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, generateNewStatsFromTemplate(getStrTemplate(), useMax, 0), getEffectTemplate(getStrTemplate()), HashMap<Int, Int>(), HashMap<Int, String>(), 0,0,-1)
        } else if(getType() == Constant.ITEM_TYPE_PIERRE_AME_PLEINE || getType() == Constant.ITEM_TYPE_PIERRE_AME_PLEINE_BOSS || getType() == Constant.ITEM_TYPE_PIERRE_AME_PLEINE_ARCHI ) {
          item = SoulStone(id, qua, getId(), Constant.ITEM_POS_NO_EQUIPED, getStrTemplate())
        } else {
            if (getType() == Constant.ITEM_TYPE_OBJET_ELEVAGE) {
              item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, Stats(false, null), ArrayList<Effect>(), HashMap<Int, Int>(), getStringResistance(getStrTemplate()), 0,0,-1)
            } else if (Constant.isIncarnationWeapon(getId())) {
                val Stats: MutableMap<Int, Int> = HashMap<Int, Int>()
                Stats.put(Constant.ERR_STATS_XP, 0)
                Stats.put(Constant.STATS_NIVEAU, 1)
              item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, generateNewStatsFromTemplate(getStrTemplate(), useMax, 0), getEffectTemplate(getStrTemplate()), Stats, HashMap<Int, String>(), 0,0,-1)
            } else if(getType() == 113)
            {
              item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, getStrTemplate(), 0,0,-1)
            }
            else {
                val Stat: MutableMap<Int, String> = HashMap<Int, String>()
                when (getType()) {

                    1, 2, 3, 4, 5, 6, 7, 8 -> {
                        val splitted: List<String> = getStrTemplate().javaSplit(",")
                        for (s in splitted) {
                            val stats: List<String> = s.javaSplit("#")
                            var statID: Int = 0
                            try {
                              statID = Integer.parseInt(stats[0], 16)
                            }
                            catch (e: Exception){
                                continue
                            }
                            if (statID == Constant.STATS_RESIST) {
                                val ResistanceIni: String = stats[1]
                                Stat.put(statID, ResistanceIni)
                            }
                        }
                    }
                }
                // Generic creation is always Common; only ItemRarity.createPvm rolls.
                val rarete: Int = feature.rarity.ItemRarity.COMMON
              item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, generateNewStatsFromTemplate(getStrTemplate(), useMax, rarete), getEffectTemplate(getStrTemplate()), HashMap<Int, Int>(), Stat, 0,rarete, -1)
                item.getSpellStats().addAll(this.getSpellStatsTemplate())
            }
        }
        //Database.getStatics().petData!!.add(id, time, getId())
        return item
    }

    fun createNewItemWithoutDuplicationForJobs(objects: Collection<GameObject>, qua: Int, useMax: Boolean, chanceimpact: Int): GameObject? {
        check(!feature.runeshield.RuneShieldSystem.isRuneShield(this)) { "Runic shield cannot be crafted" } // Upstream 1.8.102 (ObjectTemplate.java:459).
        val id: Long = -1
        var item: GameObject? = null
        try{

            if (this.getType() == Constant.ITEM_TYPE_QUETES && (Constant.isCertificatDopeuls(this.getId()) || this.getId() == 6653)) {
                val txtStat: MutableMap<Int, String> = HashMap<Int, String>()
                txtStat.put(Constant.STATS_DATE, System.currentTimeMillis().toString())
              item = GameObject(id, this.getId(), qua, Constant.ITEM_POS_NO_EQUIPED, Stats(false, null), ArrayList<Effect>(), HashMap<Int, Int>(), txtStat, 0,0, -1)
            } else if (this.getId() == 10207) {
              item = GameObject(id, this.getId(), qua, Constant.ITEM_POS_NO_EQUIPED, Stats(false, null), ArrayList<Effect>(), HashMap<Int, Int>(), Dopeul.generateStatsTrousseau(), 0,0, -1)
            } else if (this.getType() == Constant.ITEM_TYPE_FAMILIER) {
              item = GameObject(id, this.getId(), 1, Constant.ITEM_POS_NO_EQUIPED, (if (useMax) generateNewStatsFromTemplate(World.world.getPets(this.getId())!!.getJet(), false,0) else Stats(false, null)), ArrayList<Effect>(), HashMap<Int, Int>(), World.world.getPets(this.getId())!!.generateNewtxtStatsForPets(), 0,0, -1)
                //Añadir del Pets_data SQL y Mundo
                val time: Long = System.currentTimeMillis()
                World.world.addPetsEntry(PetEntry(id, getId(), time, 0, 10, 0, false))
                Database.getStatics().petData.add(id, time, this.getId())
            } else if(this.getType() == Constant.ITEM_TYPE_CERTIF_MONTURE) {
              item = GameObject(id, this.getId(), qua, Constant.ITEM_POS_NO_EQUIPED, generateNewStatsFromTemplate(this.getStrTemplate(), useMax,0), getEffectTemplate(this.getStrTemplate()), HashMap<Int, Int>() , HashMap<Int, String>(), 0,0,-1)
            } else {
                if (this.getType() == Constant.ITEM_TYPE_OBJET_ELEVAGE) {
                  item = GameObject(id, this.getId(), qua, Constant.ITEM_POS_NO_EQUIPED, Stats(false, null), ArrayList<Effect>(), HashMap<Int, Int>(), getStringResistance(getStrTemplate()), 0,0,-1)
                } else if (Constant.isIncarnationWeapon(this.getId())) {
                    val Stats: MutableMap<Int, Int> = HashMap<Int, Int>()
                    Stats.put(Constant.ERR_STATS_XP, 0)
                    Stats.put(Constant.STATS_NIVEAU, 1)
                  item = GameObject(id, this.getId(), qua, Constant.ITEM_POS_NO_EQUIPED, generateNewStatsFromTemplate(this.getStrTemplate(), useMax,0), getEffectTemplate(this.getStrTemplate()), Stats, HashMap<Int, String>(), 0,0,-1)

                } else {
                    val Stat: MutableMap<Int, String> = HashMap<Int, String>()
                    when (this.getType()) {

                        1, 2, 3, 4, 5, 6, 7, 8 -> {  // ObjectTemplate.java:490-498: el case 8 comparte cuerpo
                            if( this.getStrTemplate() !="" || !StringUtils.isEmpty(this.getStrTemplate()) || !StringUtils.isBlank(this.getStrTemplate()) ){
                                val splitted: List<String> = getStrTemplate().javaSplit(",")
                                for (s in splitted) {
                                    val stats: List<String> = s.javaSplit("#")
                                    val statID: Int = Integer.parseInt(stats[0], 16)
                                    if (statID == Constant.STATS_RESIST) {
                                        val ResistanceIni: String = stats[1]
                                        Stat.put(statID, ResistanceIni)
                                    }
                                }
                            }
                        }
                    }
                    val rarete: Int = feature.rarity.ItemRarity.COMMON

                  item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, generateNewStatsFromTemplate(this.getStrTemplate(), useMax,rarete), getEffectTemplate(getStrTemplate()), HashMap<Int, Int>(), Stat, 0,rarete, -1)

                }

            }

            for (`object` in objects)
                if(World.world.getConditionManager().stackIfSimilar2(`object`, item, true))
                    return `object`

        }
        catch (e: Exception) {
            log.error("Error en createNewItemWithoutDuplicationForJobs", e)
        }

        return item

    }

    fun createNewItemWithoutDuplication(objects: Collection<GameObject>, qua: Int, useMax: Boolean): GameObject? {
        check(!feature.runeshield.RuneShieldSystem.isRuneShield(this)) { "Runic shield requires controlled issuance" } // Upstream 1.8.102 (ObjectTemplate.java:533).
        val id: Long = Database.getStatics().objectData.getNextId()
        var item: GameObject? = null
        try{

        val verif: MutableList<Int> = ItemsRarityAllowed.toMutableList()
        if (getType() == Constant.ITEM_TYPE_QUETES && (Constant.isCertificatDopeuls(getId()) || getId() == 6653)) {
            val txtStat: MutableMap<Int, String> = HashMap<Int, String>()
            txtStat.put(Constant.STATS_DATE, System.currentTimeMillis().toString())
          item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, Stats(false, null), ArrayList<Effect>(), HashMap<Int, Int>(), txtStat, 0,0,-1)
        } else if (this.getId() == 10207) {
          item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, Stats(false, null), ArrayList<Effect>(), HashMap<Int, Int>(), Dopeul.generateStatsTrousseau(), 0,0,-1)
        } else if (getType() == Constant.ITEM_TYPE_FAMILIER) {
          item = GameObject(id, getId(), 1, Constant.ITEM_POS_NO_EQUIPED, (if (useMax) generateNewStatsFromTemplate(World.world.getPets(this.getId())!!.getJet(), false, 0) else Stats(false, null)), ArrayList<Effect>(), HashMap<Int, Int>(), World.world.getPets(getId())!!.generateNewtxtStatsForPets(), 0,0,-1)
            //Añadir del Pets_data SQL y Mundo
            val time: Long = System.currentTimeMillis()
            World.world.addPetsEntry(PetEntry(id, getId(), time, 0, 10, 0, false))
            Database.getStatics().petData.add(id, time, getId())
        } else if(getType() == Constant.ITEM_TYPE_CERTIF_MONTURE) {
          item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, generateNewStatsFromTemplate(getStrTemplate(), useMax, 0), getEffectTemplate(getStrTemplate()), HashMap<Int, Int>(), HashMap<Int, String>(), 0,0,-1)

        } else {
            if (getType() == Constant.ITEM_TYPE_OBJET_ELEVAGE) {
              item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, Stats(false, null), ArrayList<Effect>(), HashMap<Int, Int>(), getStringResistance(getStrTemplate()), 0,0,-1)
            } else if (Constant.isIncarnationWeapon(getId())) {
                val Stats: MutableMap<Int, Int> = HashMap<Int, Int>()
                Stats.put(Constant.ERR_STATS_XP, 0)
                Stats.put(Constant.STATS_NIVEAU, 1)
              item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, generateNewStatsFromTemplate(getStrTemplate(), useMax, 0), getEffectTemplate(getStrTemplate()), Stats, HashMap<Int, String>(), 0,0,-1)
            } else {
                val Stat: MutableMap<Int, String> = HashMap<Int, String>()
                when (getType()) {

                    1, 2, 3, 4, 5, 6, 7, 8 -> {  // ObjectTemplate.java:565-573: el case 8 comparte cuerpo

                        if( this.getStrTemplate() !="" || !StringUtils.isEmpty(this.getStrTemplate()) || !StringUtils.isBlank(this.getStrTemplate()) ) {
                            val splitted: List<String> = getStrTemplate().javaSplit(",")
                            for (s in splitted) {
                                val stats: List<String> = s.javaSplit("#")
                                var statID: Int = 64
                                try {
                                   statID = Integer.parseInt(stats[0], 16)
                                }
                                catch (e: Exception) {
                                   statID = 64
                                    log.error("Error en createNewItemWithoutDuplication", e)
                                }
                                if (statID == Constant.STATS_RESIST) {
                                    val ResistanceIni: String = stats[1]
                                    Stat.put(statID, ResistanceIni)
                                }
                            }
                        }
                    }
                }

                val rarete: Int = feature.rarity.ItemRarity.COMMON

              item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, generateNewStatsFromTemplate(getStrTemplate(), useMax, rarete), getEffectTemplate(getStrTemplate()), HashMap<Int, Int>(), Stat, 0, rarete,-1)
                item.getSpellStats().addAll(this.getSpellStatsTemplate())
            }
        }

        /*for(GameObject object : objects) {
            if (World.world.getConditionManager().stackIfSimilar2(`object`, item!!, true)) {
                return `objeto`
            }
        }*/

        }
        catch (e: Exception) {
            log.error("Error en createNewItemWithoutDuplication", e)
        }
        return item
    }

    fun createNewItemWithoutDuplicationAndRarityBoost(objects: Collection<GameObject>, qua: Int, useMax: Boolean, difficulty: Int): GameObject? {
        check(!feature.runeshield.RuneShieldSystem.isRuneShield(this)) { "Runic shield cannot be crafted" } // Upstream 1.8.102 (ObjectTemplate.java:615).
        val id: Long = Database.getStatics().objectData.getNextId()
        var item: GameObject? = null
        try{

            val verif: MutableList<Int> = ItemsRarityAllowed.toMutableList()
            if (getType() == Constant.ITEM_TYPE_QUETES && (Constant.isCertificatDopeuls(getId()) || getId() == 6653)) {
                val txtStat: MutableMap<Int, String> = HashMap<Int, String>()
                txtStat.put(Constant.STATS_DATE, System.currentTimeMillis().toString())
              item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, Stats(false, null), ArrayList<Effect>(), HashMap<Int, Int>(), txtStat, 0,0,-1)
            } else if (this.getId() == 10207) {
              item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, Stats(false, null), ArrayList<Effect>(), HashMap<Int, Int>(), Dopeul.generateStatsTrousseau(), 0,0,-1)
            } else if (getType() == Constant.ITEM_TYPE_FAMILIER) {
              item = GameObject(id, getId(), 1, Constant.ITEM_POS_NO_EQUIPED, (if (useMax) generateNewStatsFromTemplate(World.world.getPets(this.getId())!!.getJet(), false, 0) else Stats(false, null)), ArrayList<Effect>(), HashMap<Int, Int>(), World.world.getPets(getId())!!.generateNewtxtStatsForPets(), 0,0,-1)
                //Añadir del Pets_data SQL y Mundo
                val time: Long = System.currentTimeMillis()
                World.world.addPetsEntry(PetEntry(id, getId(), time, 0, 10, 0, false))
                //System.out.println("id objeto creado + "+ id + " itemasset + " + getId() + "without rarity " )
                Database.getStatics().petData.add(id, time, getId())
            } else if(getType() == Constant.ITEM_TYPE_CERTIF_MONTURE) {
              item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, generateNewStatsFromTemplate(getStrTemplate(), useMax, 0), getEffectTemplate(getStrTemplate()), HashMap<Int, Int>(), HashMap<Int, String>(), 0,0,-1)
            } else {
                if (getType() == Constant.ITEM_TYPE_OBJET_ELEVAGE) {
                  item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, Stats(false, null), ArrayList<Effect>(), HashMap<Int, Int>(), getStringResistance(getStrTemplate()), 0,0,-1)
                } else if (Constant.isIncarnationWeapon(getId())) {
                    val Stats: MutableMap<Int, Int> = HashMap<Int, Int>()
                    Stats.put(Constant.ERR_STATS_XP, 0)
                    Stats.put(Constant.STATS_NIVEAU, 1)
                  item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, generateNewStatsFromTemplate(getStrTemplate(), useMax, 0), getEffectTemplate(getStrTemplate()), Stats, HashMap<Int, String>(), 0,0,-1)
                } else {
                    val Stat: MutableMap<Int, String> = HashMap<Int, String>()
                    when (getType()) {

                        1, 2, 3, 4, 5, 6, 7, 8 -> {  // ObjectTemplate.java:647-655: el case 8 comparte cuerpo
                            if( this.getStrTemplate() !="" || !StringUtils.isEmpty(this.getStrTemplate()) || !StringUtils.isBlank(this.getStrTemplate()) ) {
                                val splitted: List<String> = getStrTemplate().javaSplit(",")
                                for (s in splitted) {
                                    val stats: List<String> = s.javaSplit("#")
                                    var statID: Int = 64
                                    try {
                                      statID = Integer.parseInt(stats[0], 16)
                                    }
                                    catch (e: Exception) {
                                        //statID = 64
                                        log.error("Error en createNewItemWithoutDuplicationAndRarityBoost", e)
                                    }
                                    if (statID == Constant.STATS_RESIST) {
                                        val ResistanceIni: String = stats[1]
                                        Stat.put(statID, ResistanceIni)
                                    }
                                }
                            }
                        }
                    }

                    val rarete: Int = feature.rarity.ItemRarity.COMMON

                  item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, generateNewStatsFromTemplate(getStrTemplate(), useMax, rarete), getEffectTemplate(getStrTemplate()), HashMap<Int, Int>(), Stat, 0, rarete,-1)
                    item.getSpellStats().addAll(this.getSpellStatsTemplate())
                }
            }

            /*for(GameObject object : objects) {
                if (World.world.getConditionManager().stackIfSimilar2(`object`, item!!, true)) {
                    return `objeto`
                }
            }*/

        }
        catch (e: Exception) {
            log.error("Error en createNewItemWithoutDuplicationAndRarityBoost", e)
        }
        return item
    }

    private fun getStringResistance(statsTemplate: String): MutableMap<Int, String> {

        val Stat: MutableMap<Int, String> = HashMap<Int, String>()
        val splitted: List<String> = statsTemplate.javaSplit(",")

        for (s in splitted) {
            val stats: List<String> = s.javaSplit("#")
            val statID: Int = Integer.parseInt(stats[0], 16)
            val ResistanceIni: String = stats[1]
            Stat.put(statID, ResistanceIni)
        }
        return Stat
    }

    fun getSpellStatsTemplate(): ArrayList<String> {
        val spellStats: ArrayList<String> = ArrayList<String>()

        if(!this.getStrTemplate().isEmpty()) {
            for (stats in this.getStrTemplate().javaSplit(",")) {
                val split: List<String> = stats.javaSplit("#")
                val id: Int = Integer.parseInt(split[0], 16)

                if (EffectConstant.IS_SPELL_BOOST_EFFECT(id)) {
                    spellStats.add(stats)
                }
            }
        }
        return spellStats
    }


    fun generateNewStatsFromTemplate(statsTemplate: String?, useMax: Boolean, rarete: Int): Stats {
        // The rolled base tirada is estándar. V1 scaling is a separate whitelisted paso.
        var rarete = rarete
        rarete = 0

        val itemStats: Stats = Stats(false, null)
        //Si stats Vides
        if (statsTemplate == null || statsTemplate == "")
            return itemStats

        val splitted: List<String> = statsTemplate.javaSplit(",")
        for (s in splitted) {
            val stats: List<String> = s.javaSplit("#")
            var statID: Int = 64
            try {
                statID = Integer.parseInt(stats[0], 16)
            }
            catch (e: Exception){
                log.error("Error en generateNewStatsFromTemplate", e)
            }
            var PositiveStat: Boolean = true
            if(ArrayUtils.contains(EffectConstant.STATS_NEGATIVE,statID)){
                PositiveStat = false
            }

            var follow: Boolean = true

            for (a in Constant.ARMES_EFFECT_IDS)
                //Si es un Efecto Actif
                if (a == statID)
                    follow = false

            if (!follow)//Si era un efecto Actif de arma
                continue
            if (statID == Constant.STATS_RESIST)
                continue
            var isStatsInvalid: Boolean = false
            when (statID) {
                110, 139, 605, 614 ->
                    isStatsInvalid = true
                615 ->
                    itemStats.addOneStat(statID, Formulas.stringToInt(stats[3], true))
            }
            if (isStatsInvalid)
                continue
            var jet: String = ""
            var value: Int = 1
            try {
                when (rarete) {
                    0, 1 -> {
                        // Rareté 0/1 normal
                        if(stats.size > 4) {
                            jet = stats[4]
                            val min: Int = Integer.parseInt(stats[1], 16)
                            var max: Int = 0
                            if(!stats[2].isEmpty())
                                max = Integer.parseInt(stats[2], 16)

                            value = Formulas.getRandomJet(jet)
                            if (useMax) {
                                if(PositiveStat) {
                                    try {
                                        //se toma el tirada máx
                                        value = min
                                        if (max != 0)
                                            value = max
                                    } catch (e: Exception) {
                                        log.error("Error en generateNewStatsFromTemplate", e)
                                        value = Formulas.getRandomJet(jet)
                                    }
                                }
                                else{
                                    // Stat négative así que el mínimo
                                    try {
                                        //se toma el tirada máx
                                        value = min
                                    } catch (e: Exception) {
                                        log.error("Error en generateNewStatsFromTemplate", e)
                                        value = Formulas.getRandomJet(jet)
                                    }
                                }
                            }
                        }
                    }
                    2 -> {
                        // Rareté 3 Raro
                        if(stats.size > 4) {
                            jet = stats[4]
                            val min: Int = Integer.parseInt(stats[1], 16)
                            var max: Int = 0
                            if(!stats[2].isEmpty())
                                max = Integer.parseInt(stats[2], 16)

                            value = Formulas.getRandomJetWithRarity(min, max, rarete,PositiveStat)
                            if (useMax) {
                                if(PositiveStat) {
                                    try {
                                        //se toma el tirada máx
                                        value = min
                                        if (max != 0)
                                            value = max
                                    } catch (e: Exception) {
                                        log.error("Error en generateNewStatsFromTemplate", e)
                                        value = Formulas.getRandomJet(jet)
                                    }
                                }
                                else{
                                    try {
                                        //se toma el tirada máx
                                        value = min
                                        if (min != 0)
                                            value = min
                                    } catch (e: Exception) {
                                        log.error("Error en generateNewStatsFromTemplate", e)
                                        value = Formulas.getRandomJet(jet)
                                    }
                                }
                            }
                        }
                    }
                    3 -> {
                        // Rareté 3 JP
                        if(PositiveStat) {
                            try {
                                //se toma el tirada máx
                                val min: Int = Integer.parseInt(stats[1], 16)
                                var max: Int = 0
                                if(!stats[2].isEmpty())
                                    max = Integer.parseInt(stats[2], 16)
                                value = min
                                if (max != 0)
                                    value = max
                            } catch (e: Exception) {
                                log.error("Error en generateNewStatsFromTemplate", e)
                                value = Formulas.getRandomJet(jet)
                            }
                        }
                        else{
                            try {
                                //se toma el tirada mín negatif
                                val min: Int = Integer.parseInt(stats[1], 16)
                                value = min
                                if (min != 0)
                                    value = min
                            } catch (e: Exception) {
                                log.error("Error en generateNewStatsFromTemplate", e)
                                value = Formulas.getRandomJet(jet)
                            }
                        }
                    }
                    4, 5 -> {
                        // Rareté 4 Legendaire / Rareté 5 Primal
                        if(stats.size > 4) {
                            val min: Int = Integer.parseInt(stats[1], 16)
                            var max: Int = 0
                            if(!stats[2].isEmpty())
                                max = Integer.parseInt(stats[2], 16)
                            value = Formulas.getRandomJetWithRarity(min, max, rarete,PositiveStat)
                            if (useMax) {
                                try {
                                    value = Formulas.getRandomJetWithRarity(min, max, 5,PositiveStat)
                                } catch (e: Exception) {
                                    log.error("Error en generateNewStatsFromTemplate", e)
                                    value = Formulas.getRandomJetWithRarity(min, max, rarete,PositiveStat)
                                }
                            }
                        }
                    }

                }
                if(value > 0) {
                    itemStats.addOneStat(statID, value)
                }

            } catch (e: Exception) {
                log.error("Error en generateNewStatsFromTemplate", e)
            }
        }
        return itemStats
    }

    private fun getEffectTemplate(statsTemplate: String): ArrayList<Effect> {
        val Effets: ArrayList<Effect> = ArrayList<Effect>()
        if (statsTemplate == "")
            return Effets

        val splitted: List<String> = statsTemplate.javaSplit(",")
        for (s in splitted) {
            val stats: List<String> = s.javaSplit("#")
            val statID: Int = Integer.parseInt(stats[0], 16)

            if(ArrayUtils.contains(Constant.ARMES_EFFECT_IDS,statID)){
                val min: Int = Integer.parseInt(stats[1],16)
                val max: Int = Integer.parseInt(stats[2],16)
                val jet: String = stats[4]
                val weaponType: Int = this.getType()
                val weaponId: Int = this.getId()
                Effets.add(Effect(statID,weaponId,weaponType,jet,min,max))
                continue
            }

            // Pero es de la mierda eso ! eso sirve a qué Si es todos la mismo chose ?
            when (statID) {

                110, 139, 605, 614 -> {
                    val min: String = stats[1]
                    val max: String = stats[2]
                    val args3: String = stats[3]
                    var jet: String = ""
                    if(stats.size >= 5)
                      jet = stats[4]

                    val args: String = min + ";" + max + ";"+args3+";" + jet
                    Effets.add(Effect(statID, args, 0, -1,true))
                }
            }
        }
        return Effets
    }

    fun parseItemTemplateStats(): String {
        if(this.money == -1) {
            return getId().toString() + ";" + getStrTemplate() + (if (this.newPrice > 0) ";" + this.newPrice else "")
        }
        else{
            //return getId() + ";" + getStrTemplate() + ";" + this.money + ";" + (this.newPrice > 0 ? ";" + this.newPrice : "") +";;"; //TODO pas géré en 1.34.0 met permet l'achat au PNJ avec autre chose que des kamas
            return getId().toString() + ";" + getStrTemplate() + (if (this.newPrice > 0) ";" + this.newPrice else "")
        }
    }

    fun applyAction(player: Player, target: Player?, objectId: Long, cellId: Short) {
        if (World.world.getGameObject(objectId) == null) return
        if (World.world.getGameObject(objectId)!!.getTemplate().getType() == 85) {

            if (!SoulStone.isInArenaMap(player.getCurMap().getId().toInt())){
                player.sendMessage("Este mapa no es una arena")
                return
            }

            val soulStone: SoulStone = World.world.getGameObject(objectId) as SoulStone
            try {
                player.getCurMap().spawnNewGroup(true, player.getCurCell()!!.getId().toInt(), soulStone.parseGroupData(), "MiS=" + player.getId())
                SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + World.world.getGameObject(objectId)!!.getTemplate().getId())
                player.removeItem(objectId, 1, true, true)
            }
            catch (e: Exception){
                log.error("Error en applyAction", e)
            }
        }
        else if (World.world.getGameObject(objectId)!!.getTemplate().getType() == Constant.ITEM_TYPE_POTION_FAMILIER){
            val conditions: String = World.world.getGameObject(objectId)!!.getTemplate().getConditions()
            val pPlayer: Player = if (target != null) target else player
            if( conditions.indexOf( (pPlayer.getObjetByPos(Constant.ITEM_POS_FAMILIER)!!.getTemplate().getId().toString() )) == -1){
                pPlayer.sendMessage("No tienes tu mascota equipada")
                return
            }
            if (pPlayer.getFight() != null) return
            val obj: GameObject? = World.world.getGameObject(objectId)

            if (obj == null)
                return
            val pets = pPlayer.getObjetByPos(Constant.ITEM_POS_FAMILIER)
            if (pets == null)
                return
            val MyPets = World.world.getPetsEntry(pets.getGuid())
            if (MyPets == null)
                return
            try {
                pPlayer.removeItem(objectId, 1, true, true)
                MyPets.giveEpo(pPlayer)
            }
            catch (e: Exception){
                log.error("Error en applyAction", e)
            }
        }
        else {
            for (action in this.getOnUseActions()) {
                //action.apply(player, target, objectId, cellId)
            }

        }
    }

    fun applyAction(player: Player, target: Player?, objectId: Long, cellId: Short, quantity: Int) {
        if (World.world.getGameObject(objectId) == null) return
        if (World.world.getGameObject(objectId)!!.getQuantity() < quantity)
            return
        if (World.world.getGameObject(objectId)!!.getTemplate().getType() == Constant.ITEM_TYPE_PIERRE_AME_PLEINE) {

            if (!SoulStone.isInArenaMap(player.getCurMap().getId().toInt())){
                player.sendMessage("Este mapa no es una arena")
                return
            }

            val soulStone: SoulStone = World.world.getGameObject(objectId) as SoulStone
            try {
                var i: Int = 0
                for (test in player.getCurMap().getMobGroups().values ) {
                    if (test.getCondition().equals("MiS=" + player.getId()))
                        i++
                }

                if(i >= Constant.MAX_SPAWN_IN_ARENA){
                    player.sendMessage("No puedes spawnear más de 3 grupos")
                    return
                }

                player.getCurMap().spawnNewGroup(true, player.getCurCell()!!.getId().toInt(), soulStone.parseGroupData(), "MiS=" + player.getId())
                SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + World.world.getGameObject(objectId)!!.getTemplate().getId())
                player.removeItem(objectId, 1, true, true)
            }
            catch (e: Exception){
                log.error("Error en applyAction", e)
            }
        }
        else if (World.world.getGameObject(objectId)!!.getTemplate().getType() == Constant.ITEM_TYPE_POTION_FAMILIER){
            val conditions: String = World.world.getGameObject(objectId)!!.getTemplate().getConditions()
            val pPlayer: Player = if (target != null) target else player
            if( conditions.indexOf( (pPlayer.getObjetByPos(Constant.ITEM_POS_FAMILIER)!!.getTemplate().getId().toString() )) == -1){
                pPlayer.sendMessage("No tienes tu mascota equipada")
                return
            }
            if (pPlayer.getFight() != null) return
            val obj: GameObject? = World.world.getGameObject(objectId)

            if (obj == null)
                return
            val pets = pPlayer.getObjetByPos(Constant.ITEM_POS_FAMILIER)
            if (pets == null)
                return
            val MyPets = World.world.getPetsEntry(pets.getGuid())
            if (MyPets == null)
                return
            try {
                pPlayer.removeItem(objectId, 1, true, true)
                MyPets.giveEpo(pPlayer)
            }
            catch (e: Exception){
                log.error("Error en applyAction", e)
            }
        }
        else {
            for (action in this.getOnUseActions())
                action.apply(player, target, objectId, cellId.toInt(), quantity)
        }
    }


    @Synchronized fun newSold(amount: Int, price: Int) {
        val oldSold: Long = getSold()
        sold += amount.toLong()
        this.avgPrice = ((getAvgPrice().toLong() * oldSold + price) / getSold()).toInt()
    }

    fun createNewItemWithoutDuplicationWithrarity(objects: Collection<GameObject>, qua: Int, useMax: Boolean, rarity: Int): GameObject? {
        check(!feature.runeshield.RuneShieldSystem.isRuneShield(this)) { "Runic shield has independent rarity" } // Upstream 1.8.102 (ObjectTemplate.java:1087).

        val id: Long = -1
        var item: GameObject? = null
        try{

            if (this.getType() == Constant.ITEM_TYPE_QUETES && (Constant.isCertificatDopeuls(this.getId()) || this.getId() == 6653)) {
                val txtStat: MutableMap<Int, String> = HashMap<Int, String>()
                txtStat.put(Constant.STATS_DATE, System.currentTimeMillis().toString())
              item = GameObject(id, this.getId(), qua, Constant.ITEM_POS_NO_EQUIPED, Stats(false, null), ArrayList<Effect>(), HashMap<Int, Int>(), txtStat, 0,0,-1)
            } else if (this.getId() == 10207) {
              item = GameObject(id, this.getId(), qua, Constant.ITEM_POS_NO_EQUIPED, Stats(false, null), ArrayList<Effect>(), HashMap<Int, Int>(), Dopeul.generateStatsTrousseau(), 0,0,-1)
            } else if (this.getType() == Constant.ITEM_TYPE_FAMILIER) {
              item = GameObject(id, this.getId(), 1, Constant.ITEM_POS_NO_EQUIPED, (if (useMax) generateNewStatsFromTemplate(World.world.getPets(this.getId())!!.getJet(), false,0) else Stats(false, null)), ArrayList<Effect>(), HashMap<Int, Int>(), World.world.getPets(this.getId())!!.generateNewtxtStatsForPets(), 0,0,-1)
                //Añadir del Pets_data SQL y Mundo
                val time: Long = System.currentTimeMillis()
                World.world.addPetsEntry(PetEntry(id, getId(), time, 0, 10, 0, false))
                //System.out.println("id objeto creado + "+ id + " itemasset + " + getId() + "with rarity " )
                Database.getStatics().petData.add(id, time, this.getId())
            } else if(this.getType() == Constant.ITEM_TYPE_CERTIF_MONTURE) {
              item = GameObject(id, this.getId(), qua, Constant.ITEM_POS_NO_EQUIPED, generateNewStatsFromTemplate(this.getStrTemplate(), useMax,0), getEffectTemplate(this.getStrTemplate()), HashMap<Int, Int>(), HashMap<Int, String>(), 0,0,-1)
            } else {
                if (this.getType() == Constant.ITEM_TYPE_OBJET_ELEVAGE) {
                  item = GameObject(id, this.getId(), qua, Constant.ITEM_POS_NO_EQUIPED, Stats(false, null), ArrayList<Effect>(), HashMap<Int, Int>(), getStringResistance(getStrTemplate()), 0,0,-1)
                } else if (Constant.isIncarnationWeapon(this.getId())) {
                    val Stats: MutableMap<Int, Int> = HashMap<Int, Int>()
                    Stats.put(Constant.ERR_STATS_XP, 0)
                    Stats.put(Constant.STATS_NIVEAU, 1)
                  item = GameObject(id, this.getId(), qua, Constant.ITEM_POS_NO_EQUIPED, generateNewStatsFromTemplate(this.getStrTemplate(), useMax,0), getEffectTemplate(this.getStrTemplate()), Stats, HashMap<Int, String>(), 0,0,-1)

                } else {
                    val Stat: MutableMap<Int, String> = HashMap<Int, String>()
                    when (this.getType()) {

                        1, 2, 3, 4, 5, 6, 7, 8 -> {  // ObjectTemplate.java:1120-1128: el case 8 comparte cuerpo
                            if( this.getStrTemplate() !="" || !StringUtils.isEmpty(this.getStrTemplate()) || !StringUtils.isBlank(this.getStrTemplate()) ){
                                val splitted: List<String> = getStrTemplate().javaSplit(",")
                                for (s in splitted) {
                                    val stats: List<String> = s.javaSplit("#")
                                    val statID: Int = Integer.parseInt(stats[0], 16)
                                    if (statID == Constant.STATS_RESIST) {
                                        val ResistanceIni: String = stats[1]
                                        Stat.put(statID, ResistanceIni)
                                    }
                                }
                            }
                        }
                    }
                    val rarete: Int = feature.rarity.ItemRarity.COMMON

                  item = GameObject(id, getId(), qua, Constant.ITEM_POS_NO_EQUIPED, generateNewStatsFromTemplate(this.getStrTemplate(), useMax,rarete), getEffectTemplate(getStrTemplate()), HashMap<Int, Int>(), Stat, 0,rarete,-1)
                    item.getSpellStats().addAll(this.getSpellStatsTemplate())
                }

            }

            for (`object` in objects)
                if(World.world.getConditionManager().stackIfSimilar2(`object`, item, true))
                    return `object`

        }
        catch (e: Exception) {
            log.error("Error en createNewItemWithoutDuplicationWithrarity", e)
        }

        return item

    }

    fun getBoutique(): Int {
        return boutique
    }

    fun setMoney(id: Int) {
        this.money = id
    }

    fun getMoney(): Int {
        return money
    }

    fun createNewTonique(posTonique: Int, StatsToadd: String): GameObject? {

        val item: GameObject = GameObject(-1, getId(), 1, posTonique, generateNewStatsFromTemplate(StatsToadd, true,0), ArrayList<Effect>(), HashMap<Int, Int>(), HashMap<Int, String>(),0,0, 0)
        item.getSpellStats().addAll(this.getSpellStatsTemplate())
        return item
    }

    fun createNewToniqueEquilibrage(stats: Stats): GameObject? {
        val item: GameObject = GameObject(-1, getId(), 1, Constant.ITEM_POS_TONIQUE_EQUILIBRAGE, stats, ArrayList<Effect>(), HashMap<Int, Int>(), HashMap<Int, String>(),0,0, 0)
        //item.getSpellStats().addAll(this.getSpellStatsTemplate())
        return item
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

