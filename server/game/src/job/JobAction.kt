package job

import area.map.GameCase
import area.map.GameMap
import area.map.entity.InteractiveObject
import client.Player
import common.Formulas
import common.PathFinding
import common.SocketManager
import database.Database
import entity.monster.Monster
import fight.spells.Effect
import fight.spells.EffectConstant
import game.action.ExchangeAction
import game.action.GameAction
import game.world.World
import game.world.World.Couple
import job.maging.MagingIngredientPolicy
import job.maging.Rune
import kernel.Config
import kernel.Constant
import kernel.Logging
import `object`.GameObject
import `object`.ObjectTemplate
import org.apache.commons.lang3.ArrayUtils
import java.util.ArrayList
import java.util.Collections
import java.util.HashMap
import java.util.HashSet
import java.util.TreeMap
import org.slf4j.LoggerFactory
import client.getMetierBySkill
import client.addObjet
import client.getObjetByPos
import client.removeItem
import client.addXp

private val log = LoggerFactory.getLogger("job.JobAction")

@Suppress("unused")
class JobAction {

    @JvmField
    var ingredients: MutableMap<Long, Int> = TreeMap()
    @JvmField
    var lastCraft: MutableMap<Long, Int> = TreeMap()
    @JvmField
    var player: Player = World.uncheckedCast(null)
    @JvmField
    var data = ""
    @JvmField
    var broke = false
    @JvmField
    var broken = false
    @JvmField
    var isRepeat = false
    @JvmField
    var success = true
    private var id = 0
    private var min = 1
    private var max = 1
    private var isCraft = false
    private var chan = 100
    private var time = 0
    private var xpWin = 0
    private val lastCaftID = ArrayList<Int>()
    private var SM: JobStat? = null
    private var harvestAction: GameAction? = null
    private var harvestMap: GameMap? = null
    private var harvestCell: GameCase? = null
    private var harvestObject: InteractiveObject? = null
    private var harvestStarted: Long = 0
    private var jobCraft: JobCraft? = null
    @JvmField
    var oldJobCraft: JobCraft? = null

    private var reConfigingRunes = -1

    constructor(sk: Int, min: Int, max: Int, craft: Boolean, arg: Int, xpWin: Int) {
        this.min = 1
        this.max = 1
        this.chan = 100
        this.time = 0
        this.xpWin = 0
        this.ingredients = TreeMap()
        this.lastCraft = TreeMap()
        this.data = ""
        this.broke = false
        this.broken = false
        this.success = true
        this.reConfigingRunes = -1
        this.isRepeat = false
        this.id = sk
        this.min = min
        this.max = max
        this.isCraft = craft

        if (craft) this.chan = arg
        else this.time = arg / 2
        this.xpWin = xpWin
    }

    fun getId(): Int {
        return this.id
    }

    fun getMin(): Int {
        return this.min
    }

    fun getMax(): Int {
        return this.max
    }

    fun isCraft(): Boolean {
        return this.isCraft
    }

    fun getChance(): Int {
        return this.chan
    }

    fun getTime(): Int {
        return this.time
    }

    fun getXpWin(): Int {
        return this.xpWin
    }

    fun getJobStat(): JobStat {
        return World.uncheckedCast(this.SM)
    }

    fun getJobCraft(): JobCraft {
        return World.uncheckedCast(this.jobCraft)
    }

    fun setJobCraft(jobCraft: JobCraft?) {
        this.jobCraft = jobCraft
    }

    fun startCraft(P: Player) {
        this.jobCraft = JobCraft(this, P)
    }

    fun startAction(P: Player, IO: InteractiveObject, GA: GameAction, cell: GameCase, SM: JobStat) {
        this.SM = SM
        this.player = P

        if (!DemonisJobs.TOOLLESS && P.getObjetByPos(Constant.ITEM_POS_ARME) != null && SM.template.id == 36) {
            if (World.world.getMetier(36)!!.isValidTool(P.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId())) {
                val dist = PathFinding.getDistanceBetween(P.getCurMap(), P.getCurCell()!!.getId(), cell.getId())
                val distItem = JobConstant.getDistCanne(P.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId())
                if (distItem < dist) {
                    SocketManager.GAME_SEND_MESSAGE(P, "¡Estás demasiado lejos para poder pescar este pez!")
                    SocketManager.GAME_SEND_GA_PACKET(P.getGameClient(), "", "0", "", "")
                    P.setCurJobAction(null)
                    P.setExchangeAction(null)
                    P.setDoAction(false)
                    return
                }
            }
        }
        if (!this.isCraft) {
            synchronized(IO) {
                if (!IO.isInteractive || IO.state != JobConstant.IOBJECT_STATE_FULL) {
                    JobTelemetry.harvest(P, this.id, "resourceBusy", mapOf("map" to P.getCurMap().getId().toInt(), "cell" to cell.getId().toInt()))
                    P.setDoAction(false)
                    P.getGameClient().removeAction(GA)
                    SocketManager.GAME_SEND_GA_PACKET(P.getGameClient(), "", "0", "", "")
                    return
                }
                IO.isInteractive = false
                IO.state = JobConstant.IOBJECT_STATE_EMPTYING
            }
            harvestAction = GA
            harvestMap = P.getCurMap()
            harvestCell = cell
            harvestObject = IO
            harvestStarted = System.currentTimeMillis()
            P.getGameClient().action = System.currentTimeMillis()
            P.setCurJobAction(this)
            IO.isInteractive = false
            IO.state = 2
            SocketManager.GAME_SEND_GA_PACKET_TO_MAP(P.getCurMap(), "" + GA.id, 501, P.getId().toString() + "", cell.getId().toString() + "," + this.time)
            SocketManager.GAME_SEND_GDF_PACKET_TO_MAP(P.getCurMap(), cell)
        } else {
            P.setAway(true)
            IO.state = 2
            P.setCurJobAction(this)
            P.setExchangeAction(ExchangeAction(ExchangeAction.CRAFTING, this))
            SocketManager.GAME_SEND_ECK_PACKET(P, 3, this.min.toString() + ";" + this.id)
            SocketManager.GAME_SEND_GDF_PACKET_TO_MAP(P.getCurMap(), cell)
        }
    }

    fun startAction(P: Player, IO: InteractiveObject, GA: GameAction, cell: GameCase) {
        this.player = P
        P.setAway(true)
        IO.state = 2//FIXME encontrar la buena valor
        P.setCurJobAction(this)
        P.setExchangeAction(ExchangeAction(ExchangeAction.CRAFTING, this))
        SocketManager.GAME_SEND_ECK_PACKET(P, 3, this.min.toString() + ";" + this.id)//this.min => Nbr de Case de l'interface
        SocketManager.GAME_SEND_GDF_PACKET_TO_MAP(P.getCurMap(), cell)
    }

    // Called under the owning GameClient monitor, like arranque/ack/cancel.
    fun finishHarvest(owner: Player, action: GameAction, success: Boolean): Boolean {
        if (isCraft || harvestAction !== action || player !== owner) return false
        if (!success || owner.getCurMap() !== harvestMap || owner.getFight() != null
                || System.currentTimeMillis() - harvestStarted < time - 500) {
            val reason = when {
                !success -> "clientCancel"
                owner.getCurMap() !== harvestMap -> "mapChanged"
                owner.getFight() != null -> "fight"
                else -> "tooEarly"
            }
            JobTelemetry.harvest(owner, this.id, reason, mapOf("elapsedMs" to System.currentTimeMillis() - harvestStarted, "timeMs" to time))
            owner.getGameClient().cancelHarvest()
        } else {
            SM!!.endAction(owner, harvestObject!!, action, harvestCell!!)
        }
        return true
    }

    fun cancelHarvest(owner: Player): GameAction? {
        if (isCraft || harvestAction == null || player !== owner) return null
        val cancelled = harvestAction
        val resource = harvestObject
        val origin = harvestMap
        val cell = harvestCell
        clearHarvest(owner)
        SM!!.clearAction(this)
        synchronized(resource!!) {
            resource.state = JobConstant.IOBJECT_STATE_FULL
            resource.isInteractive = true
        }
        SocketManager.GAME_SEND_GDF_PACKET_TO_MAP(origin!!, cell!!)
        return cancelled
    }

    private fun clearHarvest(owner: Player) {
        harvestAction = null
        harvestMap = null
        harvestCell = null
        harvestObject = null
        harvestStarted = 0
        owner.getGameClient().action = 0
        owner.setCurJobAction(null)
        owner.setDoAction(false)
    }

    fun endAction(player: Player, IO: InteractiveObject?, GA: GameAction, cell: GameCase) {
        if (!this.isCraft) {
            if (harvestAction == null || harvestAction !== GA || this.player !== player) return
            if (player.getCurMap() !== harvestMap || IO !== harvestObject || cell !== harvestCell
                    || System.currentTimeMillis() - harvestStarted < time - 500) {
                player.getGameClient().cancelHarvest()
                return
            }
            clearHarvest(player) // Consume once before any recompensa or protector pelea.
        }

        player.setDoAction(false)
        if (IO == null)
            return
        if (!this.isCraft) {
            IO.state = 3
            IO.desactive()
            SocketManager.GAME_SEND_GDF_PACKET_TO_MAP(player.getCurMap(), cell)
            // JobConstant supplies the nivel/resource alcance advertised by the cliente.
            // rate.job scales experience, not the number of harvested resources.
            val qua = if (this.max > this.min) Formulas.getRandomValue(this.min, this.max) else this.min

            val SM = this.SM!!
            if (SM.template.id == 36) {
                if (qua > 0)
                    SM.addXp(player, (this.getXpWin() * Config.INSTANCE.RATE_JOB * World.world.getConquestBonusNew(player)).toLong())
            } else
                SM.addXp(player, (this.getXpWin() * Config.INSTANCE.RATE_JOB * World.world.getConquestBonusNew(player)).toLong())

            val tID = JobConstant.getObjectByJobSkill(this.id)

            if (SM.template.id == 36 && qua > 0) {
                if (Formulas.getRandomValue(1, 1000) <= 2) {
                    val _tID = JobConstant.getPoissonRare(tID)
                    if (_tID != -1) {
                        val _T = World.world.getObjTemplate(_tID)
                        if (_T != null) {
                            val _O = _T.createNewItem(qua, false, 0)
                            if (player.addObjet(_O!!, true))
                                World.world.addGameObject(_O, true)
                        }
                    }
                }
            }


            val T = World.world.getObjTemplate(tID) ?: run {
                JobTelemetry.harvest(player, this.id, "noTemplate", mapOf("template" to tID))
                return
            }
            val O = T.createNewItem(qua, false, 0)

            if (player.addObjet(O!!, true))
                World.world.addGameObject(O, true)
            SocketManager.GAME_SEND_IQ_PACKET(player, player.getId(), qua)
            SocketManager.GAME_SEND_Ow_PACKET(player)
            JobTelemetry.harvest(player, this.id, "ok", mapOf("template" to tID, "quantity" to qua))

            if (player.getMetierBySkill(this.id)!!.get_lvl() >= 30 && Formulas.getRandomValue(1, 15) > 14) {
                for (protector in JobConstant.JOB_PROTECTORS) {
                    if (tID == protector[1]) {
                        val monsterLvl = JobConstant.getProtectorLvl(player.getLevel())
                        player.getCurMap().startFightVersusProtectors(player, Monster.MobGroup(player.getCurMap().nextObjectId, cell.getId(), protector[0].toString() + "," + monsterLvl + "," + monsterLvl))
                        break
                    }
                }
            }
        }
        player.setAway(false)
        // Upstream 1.8.102 (JobAction.java:296-299): UI queue may advance only after the native harvest
        // was consumed and rewarded. No acknowledgement for cancellation, missing templates or a protector combat.
        if (!this.isCraft && player.fight == null)
            SocketManager.send(player, "YHQ|" + player.getCurMap().getId() + "|" + cell.getId() + "|" + GA.id)
    }


    fun isMagging(): Boolean {
        return (this.id == 1 || this.id == 113 || this.id == 115 || this.id == 116 || this.id == 117 || this.id == 118 || this.id == 119 || this.id == 120 || (this.id in 163..169))
    }

    @Synchronized
    fun craft(isRepeat: Boolean, repeat: Int) {
        var repeat = repeat
        if (!this.isCraft) return
        if (!DemonisJobs.atWorkshop(this.player, this.id)) {
            rejectMagingAttempt("Este taller no es accesible desde tu posición actual.", "workshop"); return
        }

        if (this.id == 1 || this.id == 113 || this.id == 115 || this.id == 116 || this.id == 117 || this.id == 118 || this.id == 119 || this.id == 120 || (this.id in 163..169)) {
            this.craftMaging(isRepeat, repeat)
            return
        }
        var isMassiveCraft = false
        if (repeat == -1) {
            repeat = 1
        }
        if (repeat < 1 || ingredients.isEmpty() || ingredients.size > min) {
            rejectMagingAttempt("Receta vacía o número de casillas superior al nivel del oficio.", "slots"); return
        }
        for (e in ingredients.entries) {
            val item = World.world.getGameObject(e.key)
            val required = e.value.toLong() * repeat
            if (item == null || !player.hasItemGuid(e.key) || e.value <= 0
                    || required > item.getQuantity() || required > Integer.MAX_VALUE
                    || item.getPosition() != Constant.ITEM_POS_NO_EQUIPED) {
                rejectMagingAttempt("Ingredientes inválidos o cantidades insuficientes.", "ingredients"); return
            }
            if (item.getTemplate().getId() == 7508 && (SM == null || SM!!.get_lvl() < 100)) {
                rejectMagingAttempt("Se requiere el nivel 100 para firmar un objeto.", "signLevel"); return
            }
        }
        val items = HashMap<Int, Int>()
        //se ajoutes los ingrediente a una lista
        for (e in this.ingredients.entries) {
            if (!this.player.hasItemGuid(e.key)) {
                failCraft("itemMissing")
                return
            }
            val obj = World.world.getGameObject(e.key)
            items.merge(obj!!.getTemplate().getId(), e.value) { a: Int, b: Int -> Math.addExact(a, b) }
        }
        var signed = false

        if (items.containsKey(7508)) {
            signed = true
            items.remove(7508)
        }

        SocketManager.GAME_SEND_Ow_PACKET(this.player)

        val isUnjobSkill = this.SM == null
        if (!isUnjobSkill) {
            val SM = this.player.getMetierBySkill(this.id)
            if (SM == null || SM !== this.SM || ingredients.size > JobConstant.getTotalCaseByJobLevel(SM.get_lvl())) {
                rejectMagingAttempt("Oficio ausente o nivel insuficiente para esta receta.", "jobLevel"); return
            }
            val templateId = World.world.getObjectByIngredientForJob(SM.template.getListBySkill(this.id)!!, items)
            //Recette no existante o no adapté al oficio
            if (templateId == -1 || !SM.template.canCraft(this.id, templateId)) {
                this.lastCaftID.add(templateId)
                failCraft("noRecipe", items)
                SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "-")
                this.ingredients.clear()
                return
            }
            // se los elimina que Si es bueno para todos
            for (e in this.ingredients.entries) {
                val obj = World.world.getGameObject(e.key) ?: run {
                    failCraft("itemGone")
                    return
                }
                if (obj.getQuantity() < e.value * repeat) {
                    this.player.sendMessage("Te falta " + Math.abs(obj.getQuantity() - e.value * repeat) + "*" + obj.getTemplate().getName() + " para fabricar " + repeat + "*" + World.world.getObjTemplate(templateId)!!.getName())
                    this.success = false
                    failCraft("notEnough")
                    return
                }
            }

            // Está bien para todos
            for (e in this.ingredients.entries) {
                val obj = World.world.getGameObject(e.key) ?: run {
                    failCraft("itemGone")
                    return
                }
                if (obj.getQuantity() < e.value * repeat) {
                    failCraft("notEnough")
                    return
                }

                val newQua = obj.getQuantity() - e.value * repeat
                if (newQua < 0) return

                if (newQua == 0) {
                    this.player.removeItem(e.key)
                    World.world.removeGameObject(e.key)
                    SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player, e.key)
                } else {
                    obj.setQuantity(newQua)
                    SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, obj)
                }

            }

            val chan = JobConstant.getChanceByNbrCaseByLvl(SM.get_lvl(), this.ingredients.size)
            val chan2 = JobConstant.getChanceByNbrCaseByLvlnormal(SM.get_lvl(), this.ingredients.size)
            val jet = Formulas.getRandomValue(1, 100)
            var success = chan >= jet

            when (this.id) {
                109 -> success = true
            }


            if (repeat > 1) {
                isMassiveCraft = true
            }
            JobTelemetry.crafted(this.player, this.id, templateId, success, repeat, this.ingredients.size)
            if (Logging.USE_LOG)
                Logging.getInstance().write("Craft", this.player.getName() + " a fabricar con " + (if (success) "SUCCES" else "ECHEC") + " el objeto " + templateId + " (" + World.world.getObjTemplate(templateId)!!.getName() + ") " + repeat + "fois")

            for (j in 1..repeat) {
                if (!success) {
                    SocketManager.GAME_SEND_Ec_PACKET(this.player, "EF")
                    SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "-$templateId")
                    SocketManager.GAME_SEND_Im_PACKET(this.player, "0118")
                } else {

                    val newObj = World.world.getObjTemplate(templateId)!!.createNewItemWithoutDuplicationForJobs(this.player.getItems().values, 1, false, chan2)!!
                    var guid = newObj.getGuid()//FIXME: no e recrée un objeto para el empiler después

                    if (guid == -1L) { // Don't exist
                        guid = newObj.setId()
                        this.player.getItems()[guid] = newObj
                        SocketManager.GAME_SEND_OAKO_PACKET(this.player, newObj)
                        World.world.addGameObject(newObj, true)
                    } else {
                        newObj.setQuantity(newObj.getQuantity() + 1)
                        SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, newObj)
                    }
                    SocketManager.GAME_SEND_Ow_PACKET(this.player)

                    if (signed) newObj.addTxtStat(Constant.STATS_SIGNATURE, this.player.getName())


                    SocketManager.GAME_SEND_Em_PACKET(this.player, "KO+" + guid + "|1|" + templateId + "|" + newObj.parseStatsString().replace(";", "#"))

                }

                var winXP = 0
                if (success)
                    winXP = Formulas.calculXpWinCraft(SM.get_lvl(), this.ingredients.size) * Config.INSTANCE.RATE_JOB
                else if (!SM.template.isMaging())
                    winXP = Formulas.calculXpWinCraft(SM.get_lvl(), this.ingredients.size) * Config.INSTANCE.RATE_JOB


                if (winXP > 0) {
                    SM.addXp(this.player, winXP.toLong())
                    val SMs = ArrayList<JobStat>()
                    SMs.add(SM)
                    SocketManager.GAME_SEND_JX_PACKET(this.player, SMs)
                }
            }

            SocketManager.GAME_SEND_Ec_PACKET(this.player, "K;$templateId")
            SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "+$templateId")

        } else {

            val templateId = World.world.getObjectByIngredientForJob(World.world.getMetier(this.id)!!.getListBySkill(this.id)!!, items)

            if (templateId == -1 || !World.world.getMetier(this.id)!!.canCraft(this.id, templateId)) {
                failCraft("noRecipe", items)
                SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "-")
                this.ingredients.clear()
                return
            }

            // se los elimina que Si es bueno para todos
            for (e in this.ingredients.entries) {
                val obj = World.world.getGameObject(e.key) ?: run {
                    failCraft("itemGone")
                    return
                }
                if (obj.getQuantity() < e.value * repeat) {
                    this.player.sendMessage("Te falta " + Math.abs(obj.getQuantity() - e.value * repeat) + "*" + obj.getTemplate().getName() + " para fabricar " + repeat + "*" + World.world.getObjTemplate(templateId)!!.getName())
                    this.success = false
                    failCraft("notEnough")
                    return
                }
            }

            // Está bien para todos
            for (e in this.ingredients.entries) {
                val obj = World.world.getGameObject(e.key) ?: run {
                    failCraft("itemGone")
                    return
                }
                if (obj.getQuantity() < e.value * repeat) {
                    failCraft("notEnough")
                    return
                }

                val newQua = obj.getQuantity() - e.value * repeat
                if (newQua < 0) return

                if (newQua == 0) {
                    this.player.removeItem(e.key)
                    World.world.removeGameObject(e.key)
                    SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player, e.key)
                } else {
                    obj.setQuantity(newQua)
                    SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, obj)
                }

            }


            if (repeat > 1) {
                isMassiveCraft = true
            }
            JobTelemetry.crafted(this.player, this.id, templateId, success, repeat, this.ingredients.size)
            if (Logging.USE_LOG)
                Logging.getInstance().write("Craft", this.player.getName() + " a fabricar con " + (if (success) "SUCCES" else "ECHEC") + " el objeto " + templateId + " (" + World.world.getObjTemplate(templateId)!!.getName() + ") " + repeat + "fois")

            for (j in 1..repeat) {
                var newObj: GameObject?

                newObj = World.world.getObjTemplate(templateId)!!.createNewItemWithoutDuplication(this.player.getItems().values, 1, false)
                if (newObj != null) {
                    if (this.player.addObjet(newObj, true))
                        World.world.addGameObject(newObj, true)
                }
                if (ArrayUtils.contains(Constant.FILTER_EQUIPEMENT, World.world.getObjTemplate(templateId)!!.getType())) {
                    if (signed) newObj!!.addTxtStat(Constant.STATS_SIGNATURE, this.player.getName())
                }


                val guid = newObj!!.getGuid()
                SocketManager.GAME_SEND_Em_PACKET(this.player, "KO+" + guid + "|1|" + templateId + "|" + newObj.parseStatsString().replace(";", "#"))
            }

            SocketManager.GAME_SEND_Ow_PACKET(this.player)
            SocketManager.GAME_SEND_Ec_PACKET(this.player, "K;$templateId")
            SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "+$templateId")
        }


        this.lastCraft.clear()
        this.lastCraft.putAll(this.ingredients)
        this.ingredients.clear()

        if (!isRepeat || isMassiveCraft) {
            this.oldJobCraft = this.jobCraft
            this.jobCraft = null
        }
    }

    private fun addCraftObject(player: Player, newObj: GameObject): Long {
        for (entry in player.getItems().entries) {
            val obj = entry.value
            if (obj.getTemplate().getId() == newObj.getTemplate().getId() && obj.getTxtStat() == newObj.getTxtStat()
                    && obj.getStats().isSameStats(newObj.getStats()) && obj.isSameStats(newObj) && obj.isSametxtStats(newObj) && obj.getRarity() == newObj.getRarity() && obj.getMimibiote() == newObj.getMimibiote() && obj.getPosition() == Constant.ITEM_POS_NO_EQUIPED) {
                obj.setQuantity(obj.getQuantity() + newObj.getQuantity())//Se añade QUA objeto a la cantidad de el objeto existant
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(player, obj)
                return obj.getGuid()
            }
        }

        player.getItems()[newObj.getGuid()] = newObj
        SocketManager.GAME_SEND_OAKO_PACKET(player, newObj)
        World.world.addGameObject(newObj, true)
        return -1
    }

    private fun validatePublicCraft(crafter: Player, receiver: Player?, list: Map<Player, ArrayList<Couple<Long, Int>>>): Boolean {
        val job = crafter.getMetierBySkill(id)
        if (job == null || job.template.isMaging() || receiver == null || receiver.getFight() != null
                || receiver.getCurMap() !== crafter.getCurMap() || !DemonisJobs.atWorkshop(crafter, id)) return false
        val recipe = HashMap<Int, Int>()
        val seen = HashSet<Long>()
        var slots = 0
        for (row in list.entries) {
            if (row.key !== crafter && row.key !== receiver) return false
            for (amount in row.value) {
                val item = World.world.getGameObject(amount.first)
                if (!seen.add(amount.first) || item == null || !row.key.hasItemGuid(amount.first)
                        || amount.second <= 0 || item.getQuantity() < amount.second
                        || item.getPosition() != Constant.ITEM_POS_NO_EQUIPED) return false
                slots++
                if (item.getTemplate().getId() == 7508) {
                    if (job.get_lvl() < 100 || amount.second != 1) return false
                } else {
                    val total = (recipe[item.getTemplate().getId()] ?: 0).toLong() + amount.second
                    if (total > Integer.MAX_VALUE) return false
                    recipe[item.getTemplate().getId()] = total.toInt()
                }
            }
        }
        if (slots == 0 || slots > JobConstant.getTotalCaseByJobLevel(job.get_lvl())) return false
        val output = World.world.getObjectByIngredientForJob(job.template.getListBySkill(id)!!, recipe)
        return output > 0 && job.template.canCraft(id, output)
    }

    fun craftPublicMode(crafter: Player, receiver: Player, list: Map<Player, ArrayList<Couple<Long, Int>>>): Boolean {
        if (!this.isCraft) return false
        if (!validatePublicCraft(crafter, receiver, list)) {
            crafter.sendMessage("Fabricación rechazada : taller, nivel, receta o ingredientes inválidos.")
            SocketManager.GAME_SEND_Ec_PACKET(crafter, "EI")
            return false
        }
        this.player = crafter
        var signed = false

        val items = HashMap<Int, Int>()

        for (entry in list.entries) {
            val player = entry.key
            val playerItems = HashMap<Long, Int>()

            for (couple in entry.value)
                playerItems[couple.first] = couple.second

            for (e in playerItems.entries) {
                if (!player.hasItemGuid(e.key)) {
                    SocketManager.GAME_SEND_Ec_PACKET(player, "EI")
                    SocketManager.GAME_SEND_Ec_PACKET(this.player, "EI")
                    return false
                }

                val gameObject = World.world.getGameObject(e.key)
                if (gameObject == null) {
                    SocketManager.GAME_SEND_Ec_PACKET(player, "EI")
                    SocketManager.GAME_SEND_Ec_PACKET(this.player, "EI")
                    return false
                }
                if (gameObject.getQuantity() < e.value) {
                    SocketManager.GAME_SEND_Ec_PACKET(player, "EI")
                    SocketManager.GAME_SEND_Ec_PACKET(this.player, "EI")
                    return false
                }

                val newQua = gameObject.getQuantity() - e.value

                if (newQua < 0)
                    return false

                if (newQua == 0) {
                    player.removeItem(e.key)
                    World.world.removeGameObject(e.key)
                    SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(player, e.key)
                } else {
                    gameObject.setQuantity(newQua)
                    SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(player, gameObject)
                }

                items.merge(gameObject.getTemplate().getId(), e.value) { a: Int, b: Int -> Math.addExact(a, b) }
            }
        }

        SocketManager.GAME_SEND_Ow_PACKET(this.player)
        val SM = this.player.getMetierBySkill(this.id)!!

        //Runa de firma
        if (items.containsKey(7508))
            if (SM.get_lvl() == 100)
                signed = true
        items.remove(7508)

        val template = World.world.getObjectByIngredientForJob(SM.template.getListBySkill(this.id)!!, items)

        if (template == -1 || !SM.template.canCraft(this.id, template)) {
            SocketManager.GAME_SEND_Ec_PACKET(this.player, "EI")
            receiver.send("EcEI")
            SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "-")
            items.clear()
            return false
        }

        val success = JobConstant.getChanceByNbrCaseByLvl(SM.get_lvl(), items.size) >= Formulas.getRandomValue(1, 100)

        //if (Logging.USE_LOG)
        //Logging.getInstance().write("SecureCraft", this.player.getName() + " a fabricar con " + (success ? "SUCCES" : "ECHEC") + " el objeto " + template + " (" + World.world.getObjTemplate(template).getName() + ") para " + receiver.getName());
        if (!success) {
            SocketManager.GAME_SEND_Ec_PACKET(this.player, "EF")
            SocketManager.GAME_SEND_Ec_PACKET(receiver, "EF")
            SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "-$template")
            SocketManager.GAME_SEND_Im_PACKET(this.player, "0118")
        } else {
            val newObj = World.world.getObjTemplate(template)!!.createNewItem(1, false, 0)!!
            if (signed) newObj.addTxtStat(Constant.STATS_SIGNATURE, this.player.getName())
            var guid = this.addCraftObject(receiver, newObj)
            if (guid == -1L) guid = newObj.getGuid()
            val stats = newObj.parseStatsString()

            this.player.send("ErKO+" + guid + "|1|" + template + "|" + stats)
            receiver.send("ErKO+" + guid + "|1|" + template + "|" + stats)
            this.player.send("EcK;" + template + ";T" + receiver.getName() + ";" + stats)
            receiver.send("EcK;" + template + ";B" + crafter.getName() + ";" + stats)

            SocketManager.GAME_SEND_Ow_PACKET(this.player)
            SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "+$template")
        }

        var winXP = Formulas.calculXpWinCraft(SM.get_lvl(), this.ingredients.size) * Config.INSTANCE.RATE_JOB
        if (SM.template.id == 28 && winXP == 1)
            winXP = 10
        if (success) {
            SM.addXp(this.player, winXP.toLong())
            val SMs = ArrayList<JobStat>()
            SMs.add(SM)
            SocketManager.GAME_SEND_JX_PACKET(this.player, SMs)
        }

        this.ingredients.clear()
        return success
    }

    fun addIngredient(player: Player, id: Long, quantity: Int) {
        var oldQuantity = this.ingredients[id] ?: 0
        if (quantity < 0) if (-quantity > oldQuantity) return

        this.ingredients.remove(id)
        oldQuantity += quantity

        if (oldQuantity > 0) {
            this.ingredients[id] = oldQuantity
            var rarity = 0
            if (World.world.getGameObject(id) != null) {
                val `object` = World.world.getGameObject(id)
                rarity = `object`!!.getRarity()
            }
            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(player, 'O', "+", "$id|$oldQuantity|$rarity")
        } else {
            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(player, 'O', "-", "$id")
        }
    }

    fun sizeList(list: Map<Player, ArrayList<Couple<Long, Int>>>): Byte {
        var size: Byte = 0

        for (entry in list.values) {
            for (couple in entry) {
                val `object` = World.world.getGameObject(couple.first)
                if (`object` != null) {
                    val objectTemplate = `object`.getTemplate()
                    if (objectTemplate != null && objectTemplate.getId() != 7508) size++
                }
            }
        }
        return size
    }

    fun putLastCraftIngredients() {
        if (this.player == null || this.lastCraft == null || !this.ingredients.isEmpty()) return

        this.ingredients.clear()
        this.ingredients.putAll(this.lastCraft)
        this.ingredients.entries.stream().filter { e -> World.world.getGameObject(e.key) != null }
                .filter { e -> World.world.getGameObject(e.key)!!.getQuantity() >= e.value }
                .forEach { e -> SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(this.player, 'O', "+", e.key.toString() + "|" + e.value) }
    }

    fun resetCraft() {
        this.ingredients.clear()
        this.lastCraft.clear()
        this.oldJobCraft = null
        this.jobCraft = null
    }

    //FM empieza a ser OK

    fun modifIngredient(P: Player, guid: Long, qua: Int) {
        //se toma el antigua valor
        var q = this.ingredients[guid] ?: 0
        if (qua < 0) if (-qua > q) return
        //se quita el entrada en el mapa
        this.ingredients.remove(guid)
        //se añade (o quita, en fct del signo) X objeto
        q += qua
        if (q > 0) {
            this.ingredients[guid] = q
            var rarity = 0
            if (World.world.getGameObject(guid) != null) {
                val `object` = World.world.getGameObject(guid)
                rarity = `object`!!.getRarity()
            }
            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(P, 'O', "+", guid.toString() + "|"
                    + q + "|" + rarity)
        } else
            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(P, 'O', "-", "$guid")
    }

    fun modifIngredient2(P: Player, guid: Long, qua: Int) {
        var q = if (this.ingredients[guid] == null) 0 else this.ingredients[guid]!!
        this.ingredients.remove(guid)
        q += qua
        if (q > 0) {
            this.ingredients[guid] = q
            var rarity = 0
            if (World.world.getGameObject(guid) != null) {
                val `object` = World.world.getGameObject(guid)
                rarity = `object`!!.getRarity()
            }
            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(P, 'O', "+", "$guid|$q|$rarity")
        } else {
            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(P, 'O', "-", guid.toString())
        }
    }

    fun lastDigit(number: Int): Int {
        return Math.abs(number) % 10
    }

    /** `EcEI` de una fabricación con su motivo para la telemetría (sprint 41). */
    private fun failCraft(reason: String, items: Map<Int, Int>? = null) {
        JobTelemetry.rejected(this.player, "craft", this.id, reason,
            if (items == null) emptyMap() else mapOf("recipe" to JobTelemetry.recipe(items)))
        SocketManager.GAME_SEND_Ec_PACKET(this.player, "EI")
    }

    private fun rejectMagingAttempt(message: String?, reason: String = "maging") {
        JobTelemetry.rejected(this.player, "craft", this.id, reason, mapOf("message" to message))
        if (message != null && !message.isEmpty())
            this.player.sendMessage(message)
        SocketManager.GAME_SEND_Ec_PACKET(this.player, "EI")
        SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "-")
        this.ingredients.clear()
    }

    @Synchronized
    private fun craftMaging(isReapeat: Boolean, repeat: Int) {
        val limitPerLigne = 151 // Máx por línea
        var isRestating = false
        var isSigningRune = false // Si se usa una runa de firma
        var objectFm: GameObject?
        var signingRune: GameObject?
        var runeOrPotion: GameObject?
        var lvlElementRune = 0 // De mismo
        var lvlQuaStatsRune = 0

        var statsID = -1
        var statsAdd = 0
        val deleteID: Long
        var poidRune = 0f
        val idRune: Long
        val bonusRune = false // Runa "Bonus" je suppose que por eso los servidores trampa
        var statsObjectFm = "-1"  // La stats que el se quiere FM
        var loi = "" // La ley de FM que va a ser usado por el algo (Potencialmente inútil si corrigé totalmente)

        val resolvedIngredients = HashMap<Long, GameObject>()
        val candidates = ArrayList<MagingIngredientPolicy.Candidate>()
        for (entry in this.ingredients.entries) {
            val ingredient = World.world.getGameObject(entry.key)
            if (ingredient == null || !this.player.hasItemGuid(entry.key)) {
                this.rejectMagingAttempt("Un ingrediente de forjamagia es inencontrable.")
                return
            }

            val type = ingredient.getTemplate().getType()
            // Upstream 1.8.102 (JobAction.java:919-921).
            if (feature.runeshield.RuneShieldSystem.isRuneShield(ingredient.getTemplate())) {
                this.rejectMagingAttempt("Usa la mejora específica del Escudo Rúnico."); return
            }
            val attached = ingredient.isAttach()
            val modifiable = MagingIngredientPolicy.isModifiableObject(type,
                    ingredient.getTemplate().getPACost(), ingredient.getPosition(), ingredient.getObvijevanPos(),
                    ingredient.getMimibiote(), attached)
            candidates.add(MagingIngredientPolicy.Candidate(entry.key, ingredient.getTemplate().getId(),
                    type, entry.value, ingredient.getQuantity(),
                    Rune.getRuneById(ingredient.getTemplate().getId()) != null, modifiable))
            resolvedIngredients[entry.key] = ingredient
        }

        val expectedObjectType = MagingIngredientPolicy.getExpectedItemTypeForSkill(this.id)
        val selection = MagingIngredientPolicy.validate(candidates, expectedObjectType)
        if (!selection.valid) {
            this.rejectMagingAttempt(selection.error)
            return
        }
        if (this.SM == null || this.player.getMetierBySkill(this.id) !== this.SM) {
            this.rejectMagingAttempt("El oficio de forjamagia asociado a este taller es inencontrable.")
            return
        }
        if (selection.signatureId != -1L && this.SM!!.get_lvl() < 100) {
            this.rejectMagingAttempt("Se requiere el nivel 100 del oficio para usar una runa de firma.")
            return
        }

        val sourceObject = resolvedIngredients[selection.objectId]
        val SM = this.SM!!
        if (SM.get_lvl() < sourceObject!!.getTemplate().getLevel() / 2) {
            this.rejectMagingAttempt("Nivel de oficio insuficiente para mejorar este objeto.")
            return
        }
        runeOrPotion = resolvedIngredients[selection.componentId]
        signingRune = if (selection.signatureId == -1L) null else resolvedIngredients[selection.signatureId]
        isSigningRune = signingRune != null
        idRune = selection.componentId
        deleteID = selection.objectId

        val componentTemplateID = runeOrPotion!!.getTemplate().getId()
        if (componentTemplateID in 17202..17205) {
            this.rejectMagingAttempt("La rareza superior solo se obtiene en botín PvM.")
            return // Before removing the equipment or consuming any component.
        }
        when (componentTemplateID) {
            17197, 17198, 17199, 17200, 17202, 17203, 17204, 17205 -> isRestating = true
            1333, 1343, 1345 -> {
                statsID = 99
                lvlElementRune = runeOrPotion.getTemplate().getLevel()
            }
            1335, 1341, 1346 -> {
                statsID = 96
                lvlElementRune = runeOrPotion.getTemplate().getLevel()
            }
            1337, 1342, 1347 -> {
                statsID = 98
                lvlElementRune = runeOrPotion.getTemplate().getLevel()
            }
            1338, 1340, 1348 -> {
                statsID = 97
                lvlElementRune = runeOrPotion.getTemplate().getLevel()
            }
            else -> {
                val runetype = Rune.getRuneById(componentTemplateID)
                if (runetype == null) {
                    this.rejectMagingAttempt("Esta runa no está referenciada para la forjamagia.")
                    return
                }
                statsObjectFm = runetype.getCharacteristicString()!!
                statsAdd = runetype.bonus.toInt()
                poidRune = runetype.weight
                lvlQuaStatsRune = runeOrPotion.getTemplate().getLevel()
            }
        }

        // El objeto no es quitado de el inventario que después validación completa de todos los ingredientes.
        objectFm = feature.maging.ModernFmRuntime.cloneForAttempt(sourceObject)
        if (sourceObject.getQuantity() > 1) {
            sourceObject.setQuantity(sourceObject.getQuantity() - 1)
            SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, sourceObject)
        } else {
            World.world.removeGameObject(sourceObject.getGuid())
            this.player.removeItem(sourceObject.getGuid())
            SocketManager.GAME_SEND_DELETE_STATS_ITEM_FM(this.player, sourceObject.getGuid())
        }
        if (runeOrPotion.getTemplate().getId() >= 17197 && runeOrPotion.getTemplate().getId() <= 17200) {
            if (SM == null || objectFm == null) {
                this.player.sendMessage("No tienes Ni oficio apropiado, Ni runa, ni objeto")
                if (objectFm != null) {
                    World.world.addGameObject(objectFm, true)
                    this.player.addObjet(objectFm)
                    //SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, objectFm);
                }
                SocketManager.GAME_SEND_Ec_PACKET(this.player, "EI") // paquete de fallo
                SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "-")  // paquete de icone rojo je creo


                this.ingredients.clear() // Se limpia los ingredientes


                return
            }

            var maxLvlItem = 1
            when (runeOrPotion.getTemplate().getId()) {
                17197 -> maxLvlItem = 100
                17198 -> maxLvlItem = 150
                17199 -> maxLvlItem = 180
                17200 -> maxLvlItem = 200
            }

            val rarity = objectFm.getRarity()
            val templateID = objectFm.getMimibiote()

            val objTemplate = objectFm.getTemplate()
            if (objTemplate.getLevel() > maxLvlItem) {
                this.player.sendMessage("La runa de reinicio usada no sirve para un item de este nivel, Nivel máximo : $maxLvlItem")
                if (objectFm != null) {
                    World.world.addGameObject(objectFm, true)
                    this.player.addObjet(objectFm)
                    //SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, objectFm);
                }
                SocketManager.GAME_SEND_Ec_PACKET(this.player, "EI") // paquete de fallo
                SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "-")  // paquete de icone rojo je creo

                this.ingredients.clear() // Se limpia los ingredientes

                return
            }

            val newObj = World.world.getObjTemplate(objTemplate.getId())!!.createNewItemWithoutDuplicationWithrarity(Collections.emptyList(), 1, false, 0)
            feature.rarity.ItemRarity.retainOnReroll(objectFm, newObj)
            //GameObject newObj = new GameObject(id, getId(), 1, Constant.ITEM_POS_NO_EQUIPED, ObjectTemplate.generateNewStatsFromTemplate(objTemplate.getStrTemplate(), false,rarity), ObjectTemplate.getEffectTemplate(objTemplate.getStrTemplate()), new HashMap<Integer, Integer>(), Stat, 0,rarity);
            objectFm = newObj
            var guid = newObj!!.getGuid()//FIXME: no e recrée un objeto para el empiler después

            if (guid == -1L) { // Don't exist
                guid = newObj.setId()
                World.world.addGameObject(newObj, true)
                this.player.addObjet(newObj)
            } else {
                newObj.setQuantity(newObj.getQuantity() + 1)
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, newObj)
            }

            SocketManager.GAME_SEND_Ow_PACKET(this.player)

            val data = newObj.getGuid().toString() + "|1|" + newObj.getTemplate().getId() + "|" + newObj.parseStatsString() + "|" + newObj.getRarity()


            if (deleteID != -1L) {
                //this.player.sendMessage("Se retira el ingrediente (Runa) :"+deleteID);
                this.ingredients.remove(deleteID)
            }
            if (runeOrPotion != null) {
                val newQua = runeOrPotion.getQuantity() - 1
                if (newQua <= 0) {
                    this.player.removeItem(runeOrPotion.getGuid())
                    World.world.removeGameObject(runeOrPotion.getGuid())
                    SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player, runeOrPotion.getGuid())
                } else {
                    runeOrPotion.setQuantity(newQua)
                    SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, runeOrPotion)
                }
            }

            if (!this.isRepeat) {
                this.reConfigingRunes = -1
            }
            if (this.reConfigingRunes != 0 || this.broken) {
                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK_FM(this.player, 'O', "+", data)
            }

            SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "+" + objTemplate.getId())
            SocketManager.GAME_SEND_Ec_PACKET(this.player, "K;" + objTemplate.getId())

        } // Runa de poder
        else if (runeOrPotion.getTemplate().getId() == 17202 || runeOrPotion.getTemplate().getId() == 17203
                || runeOrPotion.getTemplate().getId() == 17204 || runeOrPotion.getTemplate().getId() == 17205) {

            if (SM == null || objectFm == null) {
                this.player.sendMessage("No tienes Ni oficio apropiado, Ni runa, ni objeto")
                if (objectFm != null) {
                    World.world.addGameObject(objectFm, true)
                    this.player.addObjet(objectFm)
                    //SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, objectFm);
                }
                SocketManager.GAME_SEND_Ec_PACKET(this.player, "EI") // paquete de fallo
                SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "-")  // paquete de icone rojo je creo


                this.ingredients.clear() // Se limpia los ingredientes


                return
            }
            if (objectFm != null) {
                this.player.sendMessage("La rareza superior solo se obtiene en botín PvM.")
                World.world.addGameObject(objectFm, true); this.player.addObjet(objectFm)
                SocketManager.GAME_SEND_Ec_PACKET(this.player, "EI"); this.ingredients.clear(); return
            }
            val rarity = objectFm.getRarity()
            val objTemplate = objectFm.getTemplate()
            val lastDigit = lastDigit(runeOrPotion.getTemplate().getId())
            //System.out.println("lastDigit" + lastDigit);

            if (lastDigit <= rarity) {

                this.player.sendMessage("El objeto ya es de rareza superior o igual")
                if (objectFm != null) {
                    World.world.addGameObject(objectFm, true)
                    this.player.addObjet(objectFm)
                    //SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, objectFm);
                }
                SocketManager.GAME_SEND_Ec_PACKET(this.player, "EI") // paquete de fallo
                SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "-")  // paquete de icone rojo je creo


                this.ingredients.clear() // Se limpia los ingredientes
                return
            }

            if (lastDigit - 1 != rarity) {
                this.player.sendMessage("El objeto no posee la rareza suficiente para ser aumentado con esta runa")
                if (objectFm != null) {
                    World.world.addGameObject(objectFm, true)
                    this.player.addObjet(objectFm)
                    //SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, objectFm);
                }
                SocketManager.GAME_SEND_Ec_PACKET(this.player, "EI") // paquete de fallo
                SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "-")  // paquete de icone rojo je creo


                this.ingredients.clear() // Se limpia los ingredientes

                return
            }


            val newObj = World.world.getObjTemplate(objTemplate.getId())!!.createNewItemWithoutDuplicationWithrarity(this.player.getItems().values, 1, false, lastDigit)
            //GameObject newObj = new GameObject(id, getId(), 1, Constant.ITEM_POS_NO_EQUIPED, ObjectTemplate.generateNewStatsFromTemplate(objTemplate.getStrTemplate(), false,rarity), ObjectTemplate.getEffectTemplate(objTemplate.getStrTemplate()), new HashMap<Integer, Integer>(), Stat, 0,rarity);
            objectFm = newObj
            var guid = newObj!!.getGuid()//FIXME: no e recrée un objeto para el empiler después

            if (guid == -1L) { // Don't exist
                guid = newObj.setId()
                World.world.addGameObject(newObj, true)
                this.player.addObjet(newObj)
            } else {
                newObj.setQuantity(newObj.getQuantity() + 1)
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, newObj)
            }
            SocketManager.GAME_SEND_Ow_PACKET(this.player)

            val data = newObj.getGuid().toString() + "|1|" + newObj.getTemplate().getId() + "|" + newObj.parseStatsString() + "|" + newObj.getRarity()


            if (deleteID != -1L) {
                //this.player.sendMessage("Se retira el ingrediente (Runa) :"+deleteID);
                this.ingredients.remove(deleteID)
            }
            if (runeOrPotion != null) {
                val newQua = runeOrPotion.getQuantity() - 1
                if (newQua <= 0) {
                    this.player.removeItem(runeOrPotion.getGuid())
                    World.world.removeGameObject(runeOrPotion.getGuid())
                    SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player, runeOrPotion.getGuid())
                } else {
                    runeOrPotion.setQuantity(newQua)
                    SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, runeOrPotion)
                }
            }
            //World.world.addGameObject(objectFm, true);
            //this.player.addObjet(objectFm);
            //SocketManager.GAME_SEND_Ow_PACKET(this.player);
            //final String data = String.valueOf(objectFm.getGuid()) + "|1|" + objectFm.getTemplate().getId() + "|"
            //		+ objectFm.parseStatsString()+ "|"+objectFm.getRarity();
            if (!this.isRepeat) {
                this.reConfigingRunes = -1
            }
            if (this.reConfigingRunes != 0 || this.broken) {
                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK_FM(this.player, 'O', "+", data)
            }

            //this.player.sendMessage(""+data);
            //this.data = data;
            SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "+" + objTemplate.getId())
            SocketManager.GAME_SEND_Ec_PACKET(this.player, "K;" + objTemplate.getId())

        } //Runa de poder rareté
        else {

            val StatEnInt = Integer.parseInt(statsObjectFm, 16)
            val poidUnitaire = getPwrPerEffet(StatEnInt) // Se cálculo el peso unitaire de la runa
            val poidStatsAfter = 0.0
            val poidStatsBefore = 0.0

            /*if (poidUnitaire > 0.0) {
                poidRune = (int)Math.round(statsAdd * poidUnitaire); // On le multiplie par sa valur logiquement pour avoir le poid total
            }*/

            //this.player.sendMessage("peso de la stat por unidad :"+poidUnitaire);
            //this.player.sendMessage("poid de la rune :"+poidRune);

            if (SM == null || objectFm == null || runeOrPotion == null) { // Se verificación antes de empezar el procesamiento si todos los prado-requerido y recupération han fonctionné
                this.player.sendMessage("No tienes ni oficio apropiado, ni runa, ni objeto")

                //System.out.println("On rentre forcement la " );
                if (objectFm != null) {
                    World.world.addGameObject(objectFm, true)
                    this.player.addObjet(objectFm)
                }

                SocketManager.GAME_SEND_Ec_PACKET(this.player, "EI") // paquete de fallo
                SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "-")  // paquete de icone rojo je creo
                //this.ingredients.clear(); // On nettoie les ingrédients
                return
            }

            if (SM == null || objectFm == null || runeOrPotion == null) { // Se verificación antes de empezar el procesamiento si todos los prado-requerido y recupération han fonctionné
                this.player.sendMessage("No tienes ni oficio apropiado, ni runa, ni objeto")

                //System.out.println("On rentre forcement la " );
                if (objectFm != null) {
                    World.world.addGameObject(objectFm, true)
                    this.player.addObjet(objectFm)
                }

                SocketManager.GAME_SEND_Ec_PACKET(this.player, "EI") // paquete de fallo
                SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "-")  // paquete de icone rojo je creo
                //this.ingredients.clear(); // On nettoie les ingrédients
                return
            }

            val rarity = 0 // V1 effective bounds below; old codes are Common
            val objTemplate = objectFm.getTemplate() // Se recupera el template de el objeto
            var chance = 0
            val lvlJob = SM.get_lvl()    // el nivel del oficio
            var PoidTotItemActuel = 0
            var pwrPerte = 0
            var chances = ArrayList<Int>() // El tabla de suertes
            val objTemplateID = objTemplate.getId()    // El id del template
            val statStringObj = objectFm.parseStatsString()  // Los stats de el objetos en formato String

            if (lvlElementRune > 0 && lvlQuaStatsRune == 0) { // El caso de runas élémentaire es único, El nivel del oficio definido la éxito
                //this.player.sendMessage("Es una runa elemental (para CAC)"+lvlElementRune);
                chance = Formulas.calculChanceByElement(lvlJob, objTemplate.getLevel(), lvlElementRune)
                if (chance > 100 - (lvlJob / 20))
                    chance = 100 - (lvlJob / 20)
                if (chance < (lvlJob / 20))
                    chance = (lvlJob / 20)
                chances.add(0, chance)
                chances.add(1, 0)
                chances.add(2, 100 - chance)
            } else if (lvlQuaStatsRune > 0 && lvlElementRune == 0) {

                // El caso del FM normal es muy complèxe !

                var PoidActuelStatAFm = 1
                var PoidTotStatsExoItemActuel = 1

                if (!statStringObj.isEmpty()) {

                    PoidTotItemActuel = currentTotalWeigthBase(statStringObj, objectFm) // Peso total de el objeto
                    PoidTotStatsExoItemActuel = currentWeithStatsExo(statStringObj, objectFm) // Peso de stats EXO (porque si eso supera 151 eso fallo)
                } else {
                    PoidActuelStatAFm = 0
                    PoidTotStatsExoItemActuel = 0
                }

                var PoidMaxItem = 1
                if (rarity > 3) {
                    PoidMaxItem = WeithTotalBaseLegendary(objTemplateID).toInt() // Peso de el objeto en stat Máx y legendario (así que teóricamente el peso máx)
                } else {
                    PoidMaxItem = feature.rarity.ItemRarity.naturalWeight(objectFm, true)
                }
                var PoidMiniItem = feature.rarity.ItemRarity.naturalWeight(objectFm, false)
                // TODO : Rajouter el peso mini en Legendario (je no sé si es útil)

                // Bueno si los peso su négatifs, se los positionne a 0 para evitar los bugs, mismo si faudrait gestionar el caso différemment
                if (PoidMaxItem <= 0) {
                    PoidMaxItem = 1
                }
                if (PoidMiniItem <= 0) {
                    PoidMiniItem = 1
                }
                if (PoidTotItemActuel < 0) {
                    PoidTotItemActuel = 0
                }
                if (PoidActuelStatAFm < 0) {
                    PoidActuelStatAFm = 0
                }
                if (PoidTotStatsExoItemActuel < 0) {
                    PoidTotStatsExoItemActuel = 0
                }

                var coef = 1f
                var statJetActuel = 0

                // Gestión de daños raros
                if (statsObjectFm == "70" || statsObjectFm == "79") {
                    val statJetActuel1 = getActualJet(objectFm, "79")
                    val statJetActuel2 = getActualJet(objectFm, "70")// Tirada actual de el objeto para rendre más complicado si se se acerca del peso teórico o de la stats máx si eso supera el peso teórico
                    if (statJetActuel1 > statJetActuel2) {
                        statsObjectFm = "79"
                        statJetActuel = statJetActuel1

                    } else {
                        statsObjectFm = "70"
                        statJetActuel = statJetActuel2
                    }
                    //System.out.println("Se ha elegido "+ statsObjectFm + " " +statJetActuel1 + " y " + statJetActuel2);
                }

                var CheckStatItemTemplate = viewBaseStatsItem(objectFm, statsObjectFm).toInt() // Verificación si La stats es sobria el objeto de base
                var CheckStatItemActuel = viewActualStatsItem(objectFm, statsObjectFm).toInt() // Verificación si La stats es sobria el objeto 1 = sí 2 = sí 0 = no

                // Caso de DO, es-lo que es presente sobria el objeto ?
                if (statsObjectFm == "70" || statsObjectFm == "79") {
                    val statJetBase1 = viewBaseStatsItem(objectFm, "79")
                    val statJetBase2 = viewBaseStatsItem(objectFm, "70")// Tirada actual de el objeto para rendre más complicado si se se acerca del peso teórico o de la stats máx si eso supera el peso teórico
                    if (statJetBase1 > statJetBase2) {
                        statsObjectFm = "79"
                        CheckStatItemTemplate = statJetBase1.toInt()

                    } else {
                        statsObjectFm = "70"
                        CheckStatItemTemplate = statJetBase2.toInt()
                    }

                    val statJetActuel1 = viewActualStatsItem(objectFm, statsObjectFm)
                    CheckStatItemActuel = statJetActuel1.toInt()
                    //System.out.println("Se ha elegido "+ statsObjectFm + " " +statJetActuel1 + " y " + statJetActuel2);
                }
                // útil ? je no creo
                /*if(statsObjectFm.equals("70") || statsObjectFm.equals("79") ) {
                    int statJetActuel1 = viewActualStatsItem(objectFm, "79");
                    int statJetActuel2 = viewActualStatsItem(objectFm, "70");// Jet actuel de l'item pour rendre plus compliqué si on approche du poid théorique ou de la stats max si ca dépasse le poid théorique
                    if(statJetActuel1 > statJetActuel2) {
                        //statsObjectFm = "79";
                        CheckStatItemTemplate = statJetActuel1;

                    }
                    else {
                        //statsObjectFm = "70";
                        CheckStatItemTemplate = statJetActuel2;
                    }
                    //System.out.println("Se ha elegido "+ statsObjectFm + " " +statJetActuel1 + " y " + statJetActuel2);
                }*/

                // TODO : Encontrar un moment para disminuir una stats négative plutot que la considéré como un stat diferente
                var statMax = 0

                if (rarity > 3) {
                    statMax = getStatBaseMaxLegendaire(objTemplate, statsObjectFm)// stat máximo de el obj Legendaire intéressant para los caso o los stats supera el peso teórico máx
                    /*if(statMax == 0 && (statsObjectFm.equals("70") || statsObjectFm.equals("79")) ) {
                        int statJetActuel1 = getStatBaseMaxLegendaire(objTemplate, "79");
                        int statJetActuel2 = getStatBaseMaxLegendaire(objTemplate, "70");// Jet actuel de l'item pour rendre plus compliqué si on approche du poid théorique ou de la stats max si ca dépasse le poid théorique
                        if(statJetActuel1 > statJetActuel2) {
                            //statsObjectFm = "79";
                            statMax = statJetActuel1;

                        }
                        else {
                            //statsObjectFm = "70";
                            statMax = statJetActuel2;
                        }
                        //System.out.println("Se ha elegido "+ statsObjectFm + " " +statJetActuel1 + " y " + statJetActuel2);
                    }*/
                } else {
                    statMax = feature.rarity.ItemRarity.natural(objectFm, Integer.parseInt(statsObjectFm, 16), true)
                    /*if(statMax == 0 && (statsObjectFm.equals("70") || statsObjectFm.equals("79")) ) {
                        int statJetActuel1 = getStatBaseMaxLegendaire(objTemplate, "79");
                        int statJetActuel2 = getStatBaseMaxLegendaire(objTemplate, "70");// Jet actuel de l'item pour rendre plus compliqué si on approche du poid théorique ou de la stats max si ca dépasse le poid théorique
                        if(statJetActuel1 > statJetActuel2) {
                            //statsObjectFm = "79";
                            statMax = statJetActuel1;

                        }
                        else {
                            //statsObjectFm = "70";
                            statMax = statJetActuel2;
                        }
                        //System.out.println("Se ha elegido "+ statsObjectFm + " " +statJetActuel1 + " y " + statJetActuel2);
                    }*/
                }

                val statMin = feature.rarity.ItemRarity.natural(objectFm, Integer.parseInt(statsObjectFm, 16), false)
                /*if(statMin == 0 && (statsObjectFm.equals("70") || statsObjectFm.equals("79")) ) {
                    int statJetActuel1 = getStatBaseMaxLegendaire(objTemplate, "79");
                    int statJetActuel2 = getStatBaseMaxLegendaire(objTemplate, "70");// Jet actuel de l'item pour rendre plus compliqué si on approche du poid théorique ou de la stats max si ca dépasse le poid théorique
                    if(statJetActuel1 > statJetActuel2) {
                        //statsObjectFm = "79";
                        statMin = statJetActuel1;

                    }
                    else {
                        //statsObjectFm = "70";
                        statMin = statJetActuel2;
                    }
                    //System.out.println("Se ha elegido "+ statsObjectFm + " " +statJetActuel1 + " y " + statJetActuel2);
                }*/

                statJetActuel = getActualJet(objectFm, statsObjectFm)

                val statJetFutur = statJetActuel + statsAdd


                PoidActuelStatAFm = Math.floor(statJetActuel * poidUnitaire).toInt() // Peso de stats de base

                // La se hace de controles para saber si el FM teórico es posible o no
                var canFM = true
                var x = 1f

                if (statMax * poidUnitaire > limitPerLigne) { // Si el peso de la línea de stats de base de el objeto superior como máximo teórico por línea de 101(151 en leg)
                    // Se autoriza cuando mismo el fm si se supera no el tirada máx
                    if (statJetActuel + statsAdd > statMax) { // Se compara en estadística porque el peso no cuenta para estos caso
                        this.player.sendMessage("Esta estadística no subirá más")
                        canFM = false
                    }
                } else {
                    // Si la stats que quiere hacer pasar, supera la límite teórico
                    if ((statJetActuel * poidUnitaire) + poidRune > limitPerLigne) {
                        this.player.sendMessage("Esta estadística no subirá más")
                        canFM = false
                    }
                }

                if ((CheckStatItemTemplate == 0 && CheckStatItemActuel == 0) || (CheckStatItemTemplate == 0 && CheckStatItemActuel == 1)) {
                    // La stat que se añade es un over y su peso es de PoidRune
                    if (PoidTotStatsExoItemActuel + poidRune > limitPerLigne) {
                        canFM = false
                        this.player.sendMessage("No puedes añadir más Exo")
                        this.player.sendMessage("El peso de los Exo :$PoidTotStatsExoItemActuel")
                    }
                } else {
                    // TIEN aquí se va usar el X para plutot simplifier si se es loin de la límite teórico pero que no es un exo por supuesto
                    if (statJetActuel != 0) {
                        x = (limitPerLigne / (statJetActuel * poidUnitaire)).toFloat()
                        if (x > 5.0f) {
                            x = 5.0f
                        }
                    } else {
                        x = 5.0f
                    }
                    //this.player.sendMessage("¿Pasamos a la simplificación?");
                }

                // La su los contraintes de oficio ETC
                if (lvlJob < Math.floor(objTemplate.getLevel() / 2.0).toInt()) {
                    this.player.sendMessage("¡Tu oficio no es suficiente para mejorar este objeto! Reintenta cuando seas nivel " + (Math.floor(objTemplate.getLevel() / 2.0).toInt() + 1))
                    canFM = false // Se rate el FM si el oficio no es suffidant
                }
                //System.out.println( statMax + " para " + statJetFutur + " Jet actuel " + statJetActuel);
                // La notien de ley + permite cibler el coef
                if (poidRune > 30) {
                    if (statMax < statJetFutur) {
                        loi = "exo"
                        coef = 0.25f
                    } else {
                        loi = "normal"
                        coef = 1.0f
                    }
                } else {
                    if (statMax < statJetFutur) {
                        loi = "over"
                        coef = 0.8f
                    } else {
                        loi = "normal"
                        coef = 1.0f
                    }
                }


                if (canFM) {
                    chances = Formulas.chanceFM2(PoidMaxItem, PoidMiniItem, PoidTotItemActuel, PoidActuelStatAFm, PoidTotStatsExoItemActuel, poidRune, statMax, statMin, statJetActuel, statsAdd, poidUnitaire, statJetFutur, x, coef, this.player, objectFm.getPuit(), loi)
                    // Se quita la runa porque se puede FM
                    if (deleteID != -1L) {
                        //this.player.sendMessage("Se retira el ingrediente (Runa) :"+deleteID);
                        this.ingredients.remove(deleteID)
                    }
                } else {    // CORRIGE UN TRUC LA PARA QUE el USUARIO PERDER NO SUS OBJETOS MALGRES UNA INTENTO DE FM NO LEGAL
                    World.world.addGameObject(objectFm, true)
                    this.player.addObjet(objectFm)


                    val nbRunes = this.ingredients[idRune]!!

                    this.ingredients.clear() // SE REFRESCA LOS INGREDIENTS (quita)

                    if (nbRunes > 0) // Se remet la runa
                        this.modifIngredient(this.player, idRune, nbRunes) // Rajout de runas menos una

                    try {
                        this.player.getCurJobAction()!!.modifIngredient2(this.player, objectFm.getGuid(), 1) // Se remet l"objeto
                    } catch (e: Exception) {
                        //this.player.sendMessage("On est la  :"+ e );
                        (this.player.getExchangeAction().value as JobAction).modifIngredient2(this.player, objectFm.getGuid(), 1) // Se remet el objeto en la casilla de FM
                    }

                    return
                }
            }

            val aleatoryChance = Formulas.getRandomValue(1, 100)
            val SC = chances[0]
            val SN = chances[1]
            val successC = (aleatoryChance <= SC)
            val successN = (aleatoryChance <= (SC + SN))

            //this.player.sendMessage("le Jet :"+aleatoryChance);
            if (successC || successN) {
                val winXP = (Formulas.calculXpWinFm(objectFm.getTemplate().getLevel(), poidRune)
                        * Config.INSTANCE.RATE_JOB)
                if (winXP > 0) {
                    feature.maging.ModernFmRuntime.addXp(SM, this.player, winXP.toLong())
                    val SMs = ArrayList<JobStat>()
                    SMs.add(SM)
                    SocketManager.GAME_SEND_JX_PACKET(this.player, SMs)
                }
            }

            SocketManager.GAME_SEND_MESSAGE(this.player, "Chances [SC $SC%| SN $SN%| EC ${100 - (SC + SN)}%]", Constant.COULEUR_INFO)
            var Result = ""
            if (successC) // SC
            {
                Result = "Succes Critique"
                var coef = 0
                pwrPerte = 0
                if (lvlElementRune == 1)
                    coef = 50
                else if (lvlElementRune == 25)
                    coef = 65
                else if (lvlElementRune == 50)
                    coef = 85
                if (isSigningRune) {
                    objectFm.addTxtStat(Constant.STATS_CHANGE_BY, this.player.getName() + "")
                }
                if (lvlElementRune > 0 && lvlQuaStatsRune == 0) {
                    for (effect in objectFm.getEffects()) {
                        if (effect.getEffectID() != 100)
                            continue

                        //String[] infos = effect.getArgs().javaSplit(";");

                        try {
                            val min = effect.args1
                            val max = effect.args2
                            var newMin = (min * coef) / 100
                            val newMax = (max * coef) / 100
                            if (newMin == 0)
                                newMin = 1
                            val newRange = "1d" + (newMax - newMin + 1) + "+" + (newMin - 1)

                            //System.out.println(objectFm.getGuid() );
                            effect.args1 = newMin
                            effect.args2 = newMax
                            effect.jet = newRange
                            effect.effectID = statsID
                        } catch (e: Exception) {
                            log.error("Error en craftMaging", e)
                        }
                    }

                    //System.out.println(objectSave.getEffects().get(0).getArgs() );
                    //System.out.println(objectFm.getEffects().get(0).getArgs() );

                    //System.out.println("CAC Fm");
                } else if (lvlQuaStatsRune > 0 && lvlElementRune == 0) {
                    objectFm.setNewStats(statsObjectFm, statsAdd)
                    val StatID = Integer.parseInt(statsObjectFm, 16)
                    SocketManager.GAME_SEND_MESSAGE(this.player, "+ " + statsAdd + " " + getEffetName(StatID), Constant.COULEUR_SUCCES)
                    objectFm.setModification()
                }
                if (signingRune != null) {
                    val newQua = signingRune.getQuantity() - 1
                    if (newQua <= 0) {
                        this.player.removeItem(signingRune.getGuid())
                        World.world.removeGameObject(signingRune.getGuid())
                        SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player, signingRune.getGuid())
                    } else {
                        signingRune.setQuantity(newQua)
                        SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, signingRune)
                    }
                }
                if (runeOrPotion != null) {
                    //System.out.println(runeOrPotion + " quantité " + runeOrPotion.getQuantity() );
                    val newQua = runeOrPotion.getQuantity() - 1
                    if (newQua <= 0) {
                        this.player.removeItem(runeOrPotion.getGuid())
                        World.world.removeGameObject(runeOrPotion.getGuid())
                        SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player, runeOrPotion.getGuid())
                    } else {
                        runeOrPotion.setQuantity(newQua)
                        SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, runeOrPotion)
                    }
                }

                World.world.addGameObject(objectFm, true)
                this.player.addObjet(objectFm)
                SocketManager.GAME_SEND_Ow_PACKET(this.player)
                val data = objectFm.getGuid().toString() + "|1|" + objectFm.getTemplate().getId() + "|" + objectFm.parseStatsString() + "|" + objectFm.getRarity()
                if (!this.isRepeat) {
                    this.reConfigingRunes = -1
                }
                if (this.reConfigingRunes != 0 || this.broken) {
                    SocketManager.GAME_SEND_EXCHANGE_MOVE_OK_FM(this.player, 'O', "+", data)
                }
                //this.player.sendMessage(""+data);
                this.data = data
                SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "+$objTemplateID")
                SocketManager.GAME_SEND_Ec_PACKET(this.player, "K;$objTemplateID")

            } else if (successN) {
                Result = "Succes Neutre"
                pwrPerte = 0
                if (isSigningRune) {
                    objectFm.addTxtStat(Constant.STATS_CHANGE_BY, this.player.getName() + "")
                }

                // GESTIÓN DE STATS NEGATIVAS A DEVOLVER
                objectFm = CalculPerteAndPuit(successN, statsAdd, statsObjectFm, objectFm, poidRune, poidUnitaire, loi, PoidTotItemActuel, this.player)

                if (signingRune != null) {
                    val newQua = signingRune.getQuantity() - 1
                    if (newQua <= 0) {
                        this.player.removeItem(signingRune.getGuid())
                        World.world.removeGameObject(signingRune.getGuid())
                        SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player, signingRune.getGuid())
                    } else {
                        signingRune.setQuantity(newQua)
                        SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, signingRune)
                    }
                }
                if (runeOrPotion != null) {
                    val newQua = runeOrPotion.getQuantity() - 1
                    if (newQua <= 0) {
                        this.player.removeItem(runeOrPotion.getGuid())
                        World.world.removeGameObject(runeOrPotion.getGuid())
                        SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player, runeOrPotion.getGuid())
                    } else {
                        runeOrPotion.setQuantity(newQua)
                        SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, runeOrPotion)
                    }
                }

                World.world.addGameObject(objectFm, true)
                this.player.addObjet(objectFm)

                SocketManager.GAME_SEND_Ow_PACKET(this.player)
                val data = objectFm.getGuid().toString() + "|1|" + objectFm.getTemplate().getId() + "|" + objectFm.parseStatsString()
                if (!this.isRepeat)
                    this.reConfigingRunes = -1
                if (this.reConfigingRunes != 0 || this.broken)
                    SocketManager.GAME_SEND_EXCHANGE_MOVE_OK_FM(this.player, 'O', "+", data)
                this.data = data
                SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "+$objTemplateID")
                if (pwrPerte > 0) {
                    SocketManager.GAME_SEND_Ec_PACKET(this.player, "EF")
                    SocketManager.GAME_SEND_Im_PACKET(this.player, "0194")
                } else
                    SocketManager.GAME_SEND_Ec_PACKET(this.player, "K;$objTemplateID")
            } else
            // EC
            {
                Result = "Echec"
                pwrPerte = 0
                if (signingRune != null) { // Se pierde la runa firma
                    val newQua = signingRune.getQuantity() - 1
                    if (newQua <= 0) {
                        this.player.removeItem(signingRune.getGuid())
                        World.world.removeGameObject(signingRune.getGuid())
                        SocketManager.GAME_SEND_DELETE_STATS_ITEM_FM(this.player, signingRune.getGuid())
                    } else {
                        signingRune.setQuantity(newQua)
                        SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, signingRune)
                    }
                }
                if (runeOrPotion != null) { // Se pierde la poción
                    val newQua = runeOrPotion.getQuantity() - 1
                    if (newQua <= 0) {
                        this.player.removeItem(runeOrPotion.getGuid())
                        World.world.removeGameObject(runeOrPotion.getGuid())
                        SocketManager.GAME_SEND_DELETE_STATS_ITEM_FM(this.player, runeOrPotion.getGuid())
                    } else {
                        runeOrPotion.setQuantity(newQua)
                        SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player, runeOrPotion)
                    }
                }

                objectFm = CalculPerteAndPuit(successN, statsAdd, statsObjectFm, objectFm, poidRune, poidUnitaire, loi, PoidTotItemActuel, this.player)

                //this.player.sendMessage("Estamos ahí el objeto no ha perdido stat :"+ objectFm.getPuit() );
                World.world.addGameObject(objectFm, true) // Se añade el objeto al mapa
                this.player.addObjet(objectFm) // Se añade el obj al jugador
                SocketManager.GAME_SEND_Ow_PACKET(this.player) // Eso je veo no demasiado a parte el fallo

                val data = objectFm.getGuid().toString() + "|1|" + objectFm.getTemplate().getId() + "|" + objectFm.parseStatsString() // Eso ya no se pero eso pone un obj undefined ?

                if (!this.isRepeat)
                    this.reConfigingRunes = -1

                if (this.reConfigingRunes != 0 || this.broken)
                    SocketManager.GAME_SEND_EXCHANGE_MOVE_OK_FM(this.player, 'O', "+", data) // Eso je no sé

                this.data = data

                SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player.getCurMap(), this.player.getId(), "-$objTemplateID") // Esto es el fallo en el icono je opense
                SocketManager.GAME_SEND_Ec_PACKET(this.player, "EF") // Esto es el fallo en el jugador ?

                if (pwrPerte > 0)
                    SocketManager.GAME_SEND_Im_PACKET(this.player, "0117") // Esto es ganancia de reliquia
                else
                    SocketManager.GAME_SEND_Im_PACKET(this.player, "0183") // Eso es pérdida ?

            }
            feature.maging.ModernFmRuntime.outcome(this.player, if (Result == "Succes Critique") "SC" else if (Result == "Succes Neutre") "SN" else "EC")
            SocketManager.GAME_SEND_MESSAGE(this.player, "Resultado -> " + Result + " | Puit restant : " + objectFm.getPuit(), Constant.COULEUR_INFO)
        } //Runa de FM

        this.lastCraft.clear()
        this.lastCraft.putAll(this.ingredients)
        this.lastCraft[objectFm!!.getGuid()] = 1
        var nbRunes = 0
        //System.out.println("Estamos aquí " + idRune );
        if (!this.ingredients.isEmpty() && this.ingredients[idRune] != null) {
            //System.out.println("On est la +"+ this.ingredients.get(idRune) );
            if (this.isRepeat) {
                nbRunes = this.ingredients[idRune]!! - 1
                //System.out.println("On est la +"+ this.ingredients);
            } else {
                nbRunes = this.ingredients[idRune]!! - 1
            }
        }

        Database.getStatics().playerData.update(this.player)
        this.ingredients.clear() // SE REFRESCA LOS INGREDIENTS (quita)

        if (nbRunes > 0) // Se remet la runa
            this.modifIngredient(this.player, idRune, nbRunes) // Rajout de runas menos una

        try {
            this.player.getCurJobAction()!!.modifIngredient2(this.player, objectFm.getGuid(), 1) // Se remet l"objeto
        } catch (e: Exception) {
            //this.player.sendMessage("On est la  :"+ e );

            (this.player.getExchangeAction().value as JobAction).modifIngredient2(this.player, objectFm.getGuid(), 1) // Se remet el objeto en la casilla de FM
        }
    }

    companion object {
        // NUEVA FUNCIÓN DE GESTON PÉRDIDA + POZOS ENCORE A CORRIGER UN POCO
        @JvmStatic
        fun CalculPerteAndPuit(succesN: Boolean, statsAdd: Int, statsObjectFm: String, objectFm: GameObject, poidTotal: Float, poidUnitaire: Double, loi: String, currentWeightTotal: Int, player: Player): GameObject {
            var poidTotal = poidTotal
            var statsStr = ""
            val StatID = Integer.parseInt(statsObjectFm, 16)
            val statStringObj = objectFm.parseStatsString()
            val puit = objectFm.getPuit()
            when (loi) {
                "exo", "normal", "over" -> {
                    if (succesN) {
                        // el caso de el over depende del pozo quedando
                        if (puit >= poidTotal) { // Si el pozo puede absorber el SN él el toma
                            objectFm.setPuit(Math.round(objectFm.getPuit() - poidTotal))
                            SocketManager.GAME_SEND_MESSAGE(player, "- $poidTotal pozo", Constant.COULEUR_ECHEC)
                            objectFm.setNewStats(statsObjectFm, statsAdd)
                            SocketManager.GAME_SEND_MESSAGE(player, "+ " + statsAdd + " " + getEffetName(StatID), Constant.COULEUR_SUCCES)
                            return objectFm
                        } else {
                            // Se queda del pozos a pesar de que eso sea no suficiente se toma dentro para limitado la pérdida
                            if (puit > 0) {
                                poidTotal -= puit
                                SocketManager.GAME_SEND_MESSAGE(player, "- $puit pozo", Constant.COULEUR_ECHEC)
                                objectFm.setPuit(0)
                            }

                            // Se pierde de características également (si es posible, antes de añadido la stats) (Caract adapté con el pozo quedando)
                            if (!statStringObj.isEmpty()) {
                                statsStr = objectFm.parseStringStatsEC_FM(objectFm, poidTotal.toDouble(), Integer.parseInt(statsObjectFm, 16), player)
                                objectFm.clearStats()
                                objectFm.refreshStatsObjet(statsStr)
                                objectFm.setNewStats(statsObjectFm, statsAdd)
                                SocketManager.GAME_SEND_MESSAGE(player, "+ " + statsAdd + " " + getEffetName(StatID), Constant.COULEUR_SUCCES)
                            } else { // Si no es posible, se añadido uniquement el número de stat con el pozo, arrondi al sup
                                var StatToAdd = Math.floor(poidTotal / poidUnitaire * statsAdd).toInt() // NO FINITO
                                if (StatToAdd == 0)
                                    StatToAdd = 1
                                // Se añade la stats así que
                                objectFm.setNewStats(statsObjectFm, StatToAdd)
                                SocketManager.GAME_SEND_MESSAGE(player, "+ " + StatToAdd + " " + getEffetName(StatID), Constant.COULEUR_SUCCES)
                            }

                            return objectFm
                        }
                    } else {
                        // el caso de el over depende del pozo quedando
                        if (puit >= poidTotal) { // Si el pozo puede absorber el fallo él el toma
                            //player.sendMessage("On a du puit, on prend dedant");
                            objectFm.setPuit(Math.round(objectFm.getPuit() - poidTotal))
                            SocketManager.GAME_SEND_MESSAGE(player, "- $poidTotal pozo", Constant.COULEUR_ECHEC)
                        } else {
                            // Si no se quita el pozo + Se pierde de características (Caract adapté con el pozo quedando)
                            poidTotal -= puit
                            SocketManager.GAME_SEND_MESSAGE(player, "- $poidTotal pozo", Constant.COULEUR_ECHEC)
                            objectFm.setPuit(0)

                            // Si los caracteristique no su vacío
                            if (!statStringObj.isEmpty()) {
                                statsStr = objectFm.parseStringStatsEC_FM(objectFm, poidTotal.toDouble(), -1, player)
                                objectFm.clearStats()
                                objectFm.refreshStatsObjet(statsStr)
                                /*pwrPerte = currentWeightTotal
                                        - currentTotalWeigthBase(statsStr, objectFm);*/

                            }
                        }

                    }
                }
                "autre" -> {
                    // EL caso de el exo es critique obligatorio o fallo, si los stats no peuevent absorber el fallo se quita todas los stats pero no se cambio el pozo
                    //player.sendMessage("Sin pérdida de pozo porque EXO intentado");

                    // Se pierde cuando mismo de caractérique si y en como
                    if (!statStringObj.isEmpty()) {
                        statsStr = objectFm.parseStringStatsEC_FM(objectFm, poidTotal.toDouble(), -1, player)
                        objectFm.clearStats()
                        objectFm.refreshStatsObjet(statsStr)
                    }

                }
            }
            return objectFm

        }

        // FUNCIÓN NO USA PUEDE SER A QUITAR
        @JvmStatic
        fun setNewPuit(success: Boolean, loi: String, player: Player, objectFm: GameObject, poid: Int, pwrPerte: Int) {        // La gestión del pozo era codificado con el cu

            if (!success) {
                // JobAction.java:1915: los case "over" y "exo" no tienen break y caen en
                // "normal" ("over" -> "exo" -> "normal"); "exo" solo trae un comentario.
                // Se factoriza el cuerpo de "normal" y se ejecuta tras "over" y "exo".
                fun casoNormal() {
                    // el caso normal depende del pozo quedando también
                    if (objectFm.getPuit() > poid) { // Si el pozo puede absorber el fallo o el SN él el toma
                        objectFm.setPuit(objectFm.getPuit() - poid)
                    } else { // Si no se quita el pozo + Los características perdido (Caract adapté con el pozo quedando)
                        if (((objectFm.getPuit() + pwrPerte) - poid) < 0) { // Si el pozo + carac es caído debajo de 0 se el pone a 0
                            objectFm.setPuit(0)
                        } else {
                            objectFm.setPuit((objectFm.getPuit() + pwrPerte) - poid) // Si el pozo + Carac es positif se recupera el pozo quedando
                        }
                    }
                }
                when (loi) {
                    "over" -> {
                        // el caso de el over depende del pozo quedando
                        if (objectFm.getPuit() > poid) { // Si el pozo puede absorber el fallo o el SN él el toma
                            objectFm.setPuit(objectFm.getPuit() - poid)
                        } else { // Si no se quita el pozo + Los características perdido (Caract adapté con el pozo quedando)
                            if (((objectFm.getPuit() + pwrPerte) - poid) < 0) { // Si el pozo + carac es caído debajo de 0 se el pone a 0
                                objectFm.setPuit(0)
                            } else {
                                objectFm.setPuit((objectFm.getPuit() + pwrPerte) - poid) // Si el pozo + Carac es positif se recupera el pozo quedando
                            }
                        }
                        casoNormal()
                    }
                    "exo" -> {
                        // EL caso de el exo es critique obligatorio o fallo, si los stats no peuevent absorber el fallo se quita todas los stats pero no se cambio el pozo
                        //player.sendMessage("Sin pérdida de pozo porque EXO intentado");
                        casoNormal()
                    }
                    "normal" -> casoNormal()
                }
            } else {
                player.sendMessage("Sin pérdida de pozo porque SC")
            }
        }

        // Se da el máx para una línea (Atención a bien gestionar los négatif en el futuro)
        @JvmStatic
        fun getStatBaseMax(objMod: ObjectTemplate, statsModif: String): Int {
            val split = objMod.getStrTemplate().javaSplit(",")
            for (s in split) {
                val stats = s.javaSplit("#")
                if (stats[0].lowercase().compareTo(statsModif.lowercase()) > 0) {
                } else if (stats[0].lowercase().compareTo(statsModif.lowercase()) == 0) {
                    //World.world.logger.trace(stats[0].lowercase()+" AQUÍ/ "+statsModif.lowercase());
                    var max = Integer.parseInt(stats[2], 16)
                    if (max == 0)
                        max = Integer.parseInt(stats[1], 16)
                    return max
                }
            }
            return 0
        }

        // Se da el máx para una línea con el legendaire (Atención a bien gestionar los négatif en el futuro)
        @JvmStatic
        fun getStatBaseMaxLegendaire(objMod: ObjectTemplate, statsModif: String): Int {
            val split = objMod.getStrTemplate().javaSplit(",")
            for (s in split) {
                val stats = s.javaSplit("#")
                if (stats[0].lowercase().compareTo(statsModif.lowercase()) > 0) {
                } else if (stats[0].lowercase().compareTo(statsModif.lowercase()) == 0) {
                    var max = 0
                    try {
                        max = Integer.parseInt(stats[2], 16)
                    } catch (e: Exception) {
                        max = 0
                        //System.out.println("1-"+ e.getMessage() + " " + objMod.getId() + " " + statsModif);
                    }

                    if (max == 0) {
                        try {
                            max = Integer.parseInt(stats[1], 16)
                        } catch (e: Exception) {
                            max = 0
                            //System.out.println("2-"+ e.getMessage() + " " + objMod.getId() + " " + statsModif);
                        }
                    }

                    max = Math.floor(max * 1.5).toInt()
                    return max
                }
            }
            return 0
        }

        // Se da el mín para una línea de stat dado (Atención a bien gestionar los négatif en el futuro)
        @JvmStatic
        fun getStatBaseMin(objMod: ObjectTemplate, statsModif: String): Int {
            val split = objMod.getStrTemplate().javaSplit(",")
            for (s in split) {
                val stats = s.javaSplit("#")
                if (stats[0].lowercase().compareTo(statsModif.lowercase()) > 0) {
                } else if (stats[0].lowercase().compareTo(statsModif.lowercase()) == 0) {
                    return Integer.parseInt(stats[1], 16)
                }
            }
            return 0
        }

        @JvmStatic
        fun WeithTotalBaseMin(objTemplateID: Int): Int {  // El peso de el objeto en Mini
            var weight = 0
            var alt = 0
            var statsTemplate = ""
            statsTemplate = World.world.getObjTemplate(objTemplateID)!!.getStrTemplate()
            if (statsTemplate == null || statsTemplate.isEmpty())
                return 0
            val split = statsTemplate.javaSplit(",")
            for (s in split) {
                val stats = s.javaSplit("#")
                val statID = Integer.parseInt(stats[0], 16)
                var sig = true
                for (a in Constant.ARMES_EFFECT_IDS)
                    if (a == statID)
                        sig = false
                if (!sig)
                    continue
                var jet = ""
                var value = 1
                try {
                    jet = stats[4]
                    value = Formulas.getRandomJet(jet)
                    try {
                        val min = Integer.parseInt(stats[1], 16)
                        value = min
                    } catch (e: Exception) {
                        value = Formulas.getRandomJet(jet)
                        log.error("Error en WeithTotalBaseMin", e)
                    }
                } catch (e: Exception) {
                    log.error("Error en WeithTotalBaseMin", e)
                }

                val coef = getPwrPerEffet(statID)   // Se recupera el peso de la stat a el unité
                weight = Math.floor(value * coef).toInt()
                alt += weight
            }
            return alt
        }

        @JvmStatic
        fun WeithTotalBase(objTemplateID: Int): Float {   // Peso máx de el objeto de base
            var weight = 0
            var alt = 0
            var statsTemplate = ""
            statsTemplate = World.world.getObjTemplate(objTemplateID)!!.getStrTemplate()
            if (statsTemplate == null || statsTemplate.isEmpty())
                return 0f
            val split = statsTemplate.javaSplit(",")
            for (s in split) {
                val stats = s.javaSplit("#")
                val statID = Integer.parseInt(stats[0], 16)
                var sig = true
                for (a in Constant.ARMES_EFFECT_IDS)
                    if (a == statID)
                        sig = false
                if (!sig)
                    continue
                var jet = ""
                var value = 1
                try {
                    jet = stats[4]
                    value = Formulas.getRandomJet(jet)
                    try {
                        val min = Integer.parseInt(stats[1], 16)
                        val max = Integer.parseInt(stats[2], 16)
                        value = min
                        if (max != 0)
                            value = max
                    } catch (e: Exception) {
                        log.error("Error en WeithTotalBase", e)
                        value = Formulas.getRandomJet(jet)
                    }
                } catch (e: Exception) {
                    log.error("Error en WeithTotalBase", e)
                    log.info("El objeto $objTemplateID tiene una stat de base $statID que no tiene un valor de tirada correcto $s caso a gestionar")
                    //value = Integer.parseInt(stats[2], 16);
                }
                val coef = getPwrPerEffet(statID)   // Se recupera el peso de la stat a el unité
                weight = Math.floor(value * coef).toInt()
                alt += weight
            }
            return alt.toFloat()
        }

        @JvmStatic
        fun WeithTotalBaseLegendary(objTemplateID: Int): Float {   // Peso máx de el objeto de base
            var weight = 0
            var alt = 0
            var statsTemplate = ""
            statsTemplate = World.world.getObjTemplate(objTemplateID)!!.getStrTemplate()
            if (statsTemplate == null || statsTemplate.isEmpty())
                return 0f
            val split = statsTemplate.javaSplit(",")
            for (s in split) {
                val stats = s.javaSplit("#")
                val statID = Integer.parseInt(stats[0], 16)
                var sig = true
                for (a in Constant.ARMES_EFFECT_IDS)
                    if (a == statID)
                        sig = false
                if (!sig)
                    continue
                var jet = ""
                var value = 1
                try {
                    jet = stats[4]
                    value = Formulas.getRandomJet(jet)
                    try {
                        val min = Integer.parseInt(stats[1], 16)
                        val max = Integer.parseInt(stats[2], 16)
                        value = min
                        if (max != 0)
                            value = max
                    } catch (e: Exception) {
                        log.error("Error en WeithTotalBaseLegendary", e)
                        value = Formulas.getRandomJet(jet)
                    }
                } catch (e: Exception) {
                    log.error("Error en WeithTotalBaseLegendary", e)
                    log.info("El objeto $objTemplateID tiene una stat de base $statID que no tiene un valor de tirada correcto $s caso a gestionar")
                }
                val coef = getPwrPerEffet(statID)   // Se recupera el peso de la stat a el unité
                weight = Math.round((value + value * 0.5) * coef).toInt()
                alt += weight
            }
            return alt.toFloat()
        }

        @JvmStatic
        fun currentWeithStatsExo(statsModelo: String, obj: GameObject): Int {     // Peso de exos
            if (statsModelo.equals(""))
                return 0
            var Weigth = 0
            var Alto = 0
            val rarity = obj.getRarity()
            val split = statsModelo.javaSplit(",")
            for (s in split) { // Se bucle sobria todas los stats de el objeto de base
                val stats = s.javaSplit("#")
                if (stats[0].isNotEmpty()) {
                    val statID = Integer.parseInt(stats[0], 16)


                    val StatsHex = Integer.toHexString(statID)
                    //if (StatsHex.equals("79")) {
                    //    StatsHex = "70";
                    //}
                    //System.out.println("On test :" + StatsHex);
                    var BaseStats = viewBaseStatsItem(obj, StatsHex)

                    if ((StatsHex == "79" || StatsHex == "70") && BaseStats.toInt() == 0) {
                        //    StatsHex = "70";
                        val stats1 = viewBaseStatsItem(obj, "79")
                        val stats2 = viewBaseStatsItem(obj, "70")

                        if (stats1 > stats2) {
                            BaseStats = viewBaseStatsItem(obj, "79")
                        } else {
                            BaseStats = viewBaseStatsItem(obj, "70")
                        }
                    }

                    if (BaseStats.toInt() == 2 || BaseStats.toInt() == 1) {
                        continue
                    }

                    if (statID == 985 || statID == 988)
                        continue
                    var xy = false
                    for (a in Constant.ARMES_EFFECT_IDS)
                        if (a == statID)
                            xy = true
                    if (xy)
                        continue
                    var jet = ""
                    var qua = 1

                    //System.out.println("La stat :" + statID + "considerado como exo");
                    try {
                        jet = stats[4]
                        try {
                            val min = Integer.parseInt(stats[1], 16)
                            val max = Integer.parseInt(stats[2], 16)
                            qua = min
                            if (max != 0)
                                qua = max // se toma la statMAX
                        } catch (e: Exception) {
                            log.error("Error en currentWeithStatsExo", e)
                            qua = Formulas.getRandomJet(jet)
                        }
                    } catch (e: Exception) {
                        // Ok :/
                    }
                    //World.world.logger.trace("Etrange cette stats"+statID);
                    val coef = getPwrPerEffet(statID)   // Se recupera el peso de la stat a el unité
                    Weigth = Math.round(qua * coef).toInt()
                    Alto += Weigth
                } else {
                    continue
                }
            }
            return Alto
        }

        @JvmStatic
        fun currentTotalWeigthBase(statsModelo: String, obj: GameObject): Int { // Se recupera el peso total de el objeto actual
            if (statsModelo.equals(""))
                return 0
            var Weigth = 0
            var Alto = 0
            val split = statsModelo.javaSplit(",")
            for (s in split) { // Se bucle sobria todas los stats de el objeto de base
                val stats = s.javaSplit("#")
                if (stats[0].isNotEmpty()) {
                    val statID = Integer.parseInt(stats[0], 16)
                    if (statID == 985 || statID == 988)
                        continue
                    var xy = false
                    for (a in Constant.ARMES_EFFECT_IDS)
                        if (a == statID)
                            xy = true
                    if (xy)
                        continue
                    var jet = ""
                    var qua = 1
                    try {
                        jet = stats[4]
                        try {
                            val min = Integer.parseInt(stats[1], 16)
                            val max = Integer.parseInt(stats[2], 16)
                            qua = min
                            if (max != 0)
                                qua = max // se toma la statMAX
                        } catch (e: Exception) {
                            log.error("Error en currentTotalWeigthBase", e)
                            qua = Formulas.getRandomJet(jet)
                        }
                    } catch (e: Exception) {
                        // Ok :/
                    }


                    val coef = getPwrPerEffet(statID)   // Se recupera el peso de la stat a el unité
                    Weigth = Math.floor(qua * coef).toInt() // Se multiplica por el tirada
                    Alto += Weigth
                } else {
                    continue
                }
            }
            return Alto
        }

        @JvmStatic
        fun getPwrPerEffet(effect: Int): Double {
            var r = 0.0
            when (effect) {
                EffectConstant.STATS_ADD_PA,
                EffectConstant.STATS_ADD_PA2,
                EffectConstant.STATS_MULTIPLY_DOMMAGE -> r = 100.0
                EffectConstant.STATS_ADD_PM2,
                EffectConstant.STATS_ADD_PM -> r = 90.0
                EffectConstant.STATS_ADD_PO -> r = 51.0
                EffectConstant.STATS_ADD_CC,
                EffectConstant.STATS_CREATURE -> r = 30.0
                EffectConstant.STATS_ADD_FORC,
                EffectConstant.STATS_ADD_AGIL,
                EffectConstant.STATS_ADD_CHAN,
                EffectConstant.STATS_ADD_INTE,
                EffectConstant.STATS_ADD_EC,
                EffectConstant.STATS_ADD_AFLEE,
                EffectConstant.STATS_ADD_MFLEE -> r = 1.0
                EffectConstant.STATS_ADD_DOMA,
                EffectConstant.STATS_ADD_DOMA2,
                EffectConstant.STATS_RETDOM,
                EffectConstant.STATS_ADD_SOIN -> r = 20.0
                EffectConstant.STATS_TRAPDOM -> r = 15.0
                EffectConstant.STATS_TRAPPER,
                EffectConstant.STATS_ADD_PERDOM,
                EffectConstant.STATS_ADD_PDOM -> r = 2.0
                EffectConstant.STATS_ADD_VIE,
                EffectConstant.STATS_ADD_VITA -> r = 0.25
                EffectConstant.STATS_ADD_INIT,
                EffectConstant.STATS_ADD_PODS -> r = 0.1
                EffectConstant.STATS_ADD_SAGE,
                EffectConstant.STATS_ADD_PROS -> r = 3.0
                EffectConstant.STATS_ADD_RP_TER,
                EffectConstant.STATS_ADD_RP_FEU,
                EffectConstant.STATS_ADD_RP_NEU,
                EffectConstant.STATS_ADD_RP_AIR,
                EffectConstant.STATS_ADD_RP_EAU,
                EffectConstant.STATS_ADD_RP_PVP_TER,
                EffectConstant.STATS_ADD_RP_PVP_NEU,
                EffectConstant.STATS_ADD_RP_PVP_EAU,
                EffectConstant.STATS_ADD_RP_PVP_AIR,
                EffectConstant.STATS_ADD_RP_PVP_FEU -> r = 6.0
                EffectConstant.STATS_ADD_R_TER,
                EffectConstant.STATS_ADD_R_EAU,
                EffectConstant.STATS_ADD_R_AIR,
                EffectConstant.STATS_ADD_R_FEU,
                EffectConstant.STATS_ADD_R_NEU,
                EffectConstant.STATS_ADD_R_PVP_TER,
                EffectConstant.STATS_ADD_R_PVP_EAU,
                EffectConstant.STATS_ADD_R_PVP_AIR,
                EffectConstant.STATS_ADD_R_PVP_FEU,
                EffectConstant.STATS_ADD_R_PVP_NEU -> r = 2.0
            }
            //System.out.println("On retourne "+r);
            return r
        }


        @JvmStatic
        fun getEffetName(effect: Int): String {
            var r = ""
            when (effect) {
                EffectConstant.STATS_ADD_PA,
                EffectConstant.STATS_ADD_PA2 -> r = "PA"
                EffectConstant.STATS_ADD_PM2,
                EffectConstant.STATS_ADD_PM -> r = "PM"
                EffectConstant.STATS_ADD_PO -> r = "PO"
                EffectConstant.STATS_ADD_CC -> r = "CC"
                EffectConstant.STATS_CREATURE -> r = "Criatura invocable"
                EffectConstant.STATS_ADD_FORC -> r = "Fuerza"
                EffectConstant.STATS_ADD_AGIL -> r = "Agilidad"
                EffectConstant.STATS_ADD_CHAN -> r = "Suerte"
                EffectConstant.STATS_ADD_INTE -> r = "Inteligencia"
                EffectConstant.STATS_ADD_EC -> r = "Fallo Crítico"
                EffectConstant.STATS_ADD_AFLEE -> r = "% Esquive PA"
                EffectConstant.STATS_ADD_MFLEE -> r = "% Esquive PM"
                EffectConstant.STATS_ADD_DOMA,
                EffectConstant.STATS_ADD_DOMA2,
                EffectConstant.STATS_RETDOM -> r = "Daño"
                EffectConstant.STATS_ADD_SOIN -> r = "Curación"
                EffectConstant.STATS_TRAPDOM -> r = "Daño trampa"
                EffectConstant.STATS_TRAPPER -> r = "% Daño trampa"
                EffectConstant.STATS_ADD_PERDOM,
                EffectConstant.STATS_ADD_PDOM -> r = "% Daño"
                EffectConstant.STATS_ADD_VIE,
                EffectConstant.STATS_ADD_VITA -> r = "Vitalidad"
                EffectConstant.STATS_ADD_INIT -> r = "Iniciativa"
                EffectConstant.STATS_ADD_PODS -> r = "Pods"
                EffectConstant.STATS_ADD_SAGE -> r = "Sabiduría"
                EffectConstant.STATS_ADD_PROS -> r = "Prospección"
                EffectConstant.STATS_ADD_RP_TER -> r = "% Resistencia Tierra"
                EffectConstant.STATS_ADD_RP_FEU -> r = "% Resistencia Fuego"
                EffectConstant.STATS_ADD_RP_NEU -> r = "% Resistencia Neutral"
                EffectConstant.STATS_ADD_RP_AIR -> r = "% Resistencia Aire"
                EffectConstant.STATS_ADD_RP_EAU -> r = "% Resistencia Agua"
                EffectConstant.STATS_ADD_RP_PVP_TER -> r = "% Resistencia Tierra contra combatientes"
                EffectConstant.STATS_ADD_RP_PVP_NEU -> r = "% Resistencia Neutral contra combatientes"
                EffectConstant.STATS_ADD_RP_PVP_EAU -> r = "% Resistencia Agua contra combatientes"
                EffectConstant.STATS_ADD_RP_PVP_AIR -> r = "% Resistencia Aire contra combatientes"
                EffectConstant.STATS_ADD_RP_PVP_FEU -> r = "% Resistencia Fuego contra combatientes"
                EffectConstant.STATS_ADD_R_TER -> r = "Resistencia fija Tierra"
                EffectConstant.STATS_ADD_R_EAU -> r = "Resistencia fija Agua"
                EffectConstant.STATS_ADD_R_AIR -> r = "Resistencia fija Aire"
                EffectConstant.STATS_ADD_R_FEU -> r = "Resistencia fija Fuego"
                EffectConstant.STATS_ADD_R_NEU -> r = "Resistencia fija Neutral"
                EffectConstant.STATS_ADD_R_PVP_TER -> r = "Resistencia fija Tierra contra combatientes"
                EffectConstant.STATS_ADD_R_PVP_EAU -> r = "Resistencia fija Agua contra combatientes"
                EffectConstant.STATS_ADD_R_PVP_AIR -> r = "Resistencia fija Aire contra combatientes"
                EffectConstant.STATS_ADD_R_PVP_FEU -> r = "Resistencia fija Fuego contra combatientes"
                EffectConstant.STATS_ADD_R_PVP_NEU -> r = "Resistencia fija Neutral contra combatientes"
            }
            //System.out.println("On retourne "+r);
            return r
        }

        @JvmStatic
        fun getBaseMaxJet(templateID: Int, statsModif: String): Int {
            val t = World.world.getObjTemplate(templateID)
            val splitted = t!!.getStrTemplate().javaSplit(",")
            for (s in splitted) {
                val stats = s.javaSplit("#")
                if (stats[0].compareTo(statsModif) > 0)//Efectos no existe de base
                {
                } else if (stats[0].compareTo(statsModif) == 0)//El efecto existe bien !
                {

                    var max = Integer.parseInt(stats[2], 16)

                    if (max == 0)
                        max = Integer.parseInt(stats[1], 16)//No de tirada máximo se toma el mínimo
                    return max
                }
            }
            return 0
        }

        @JvmStatic
        fun getActualJet(obj: GameObject, statsModif: String): Int {
            for (entry in obj.getStats().getMap().entries) {
                //World.world.logger.trace(Integer.toHexString(entry.getKey())+" / "+statsModif);

                if (Integer.toHexString(entry.key).compareTo(statsModif) > 0)//Efectos inutiles
                {

                } else if (Integer.toHexString(entry.key).compareTo(statsModif) == 0)//El efecto existe bien !
                {
                    val JetActual = entry.value
                    return JetActual
                }
            }
            return 0
        }

        @JvmStatic
        fun viewActualStatsItem(obj: GameObject, stats: String): Byte//vuelve verdadero si el stats es actualmente sobria el objeto
        {
            if (!obj.parseStatsString().isEmpty()) { // si el obj no es vacío
                for (entry in obj.getStats().getMap().entries) { // Todas las entradas
                    if (Integer.toHexString(entry.key).compareTo(stats) > 0)//Efectos inutiles
                    {
                        if (Integer.toHexString(entry.key).compareTo("98") == 0  // Es un caso négatif
                                && stats.compareTo("7b") == 0) {
                            return 2
                        } else if (Integer.toHexString(entry.key).compareTo("9a") == 0
                                && stats.compareTo("77") == 0) {
                            return 2
                        } else if (Integer.toHexString(entry.key).compareTo("9b") == 0
                                && stats.compareTo("7e") == 0) {
                            return 2
                        } else if (Integer.toHexString(entry.key).compareTo("9d") == 0
                                && stats.compareTo("76") == 0) {
                            return 2
                        } else if (Integer.toHexString(entry.key).compareTo("74") == 0
                                && stats.compareTo("75") == 0) {
                            return 2
                        } else if (Integer.toHexString(entry.key).compareTo("99") == 0
                                && stats.compareTo("7d") == 0) {
                            return 2
                        }
                    } else if (Integer.toHexString(entry.key).compareTo(stats) == 0)//El efecto existe bien !
                    {
                        return 1
                    }
                }
                return 0
            } else {
                return 0
            }
        }

        @JvmStatic
        fun viewBaseStatsItem(obj: GameObject, ItemStats: String): Byte//vuelve verdadero si el stats existe de base sobria el objeto
        {
            val splitted = obj.getTemplate().getStrTemplate().javaSplit(",")
            for (s in splitted) {
                val stats = s.javaSplit("#")

                //System.out.println("On compare :" + stats[0] + "a " + ItemStats);

                if (stats[0].compareTo(ItemStats) > 0)//Efectos no existe de base
                {
                    if (stats[0].compareTo("98") == 0
                            && ItemStats.compareTo("7b") == 0) {
                        return 2 //
                    } else if (stats[0].compareTo("9a") == 0
                            && ItemStats.compareTo("77") == 0) {
                        return 2
                    } else if (stats[0].compareTo("9b") == 0
                            && ItemStats.compareTo("7e") == 0) {
                        return 2
                    } else if (stats[0].compareTo("9d") == 0
                            && ItemStats.compareTo("76") == 0) {
                        return 2
                    } else if (stats[0].compareTo("74") == 0
                            && ItemStats.compareTo("75") == 0) {
                        return 2
                    } else if (stats[0].compareTo("99") == 0
                            && ItemStats.compareTo("7d") == 0) {
                        return 2 // Vuelve sí pero es un négatif
                    } else if (stats[0].compareTo("99") == 0
                            && ItemStats.compareTo("7d") == 0) {
                        return 2 // Vuelve sí pero es un négatif
                    } else {
                    }
                } else if (stats[0].compareTo(ItemStats) == 0)//El efecto existe bien !
                {
                    return 1
                }
            }
            return 0 // Vuelve falso
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

