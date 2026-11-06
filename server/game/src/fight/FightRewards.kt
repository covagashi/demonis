package fight

import `object`.GameObject
import `object`.entity.SoulStone
import area.map.GameMap
import area.map.labyrinth.Hotomani
import area.map.labyrinth.Minotoror
import client.Player
import client.addHonor
import client.addKamas
import client.addObjet
import client.addXp
import client.addXpIncarnations
import client.calculTurnCandy
import client.deleteItem
import client.getGrade
import client.getMaxPod
import client.getMetierByID
import client.getNbItemTemplate
import client.getObjetByPos
import client.getQuestPersoByQuest
import client.getTotalStats
import client.hasItemTemplate
import client.remHonor
import client.setFullMorph
import client.setMalediction
import client.setMascotte
import client.xpString
import common.ConditionParser
import common.Formulas
import common.SocketManager
import database.Database
import dynamic.FormuleOfficiel
import entity.Collector
import entity.monster.Monster
import entity.mount.Mount
import fight.arena.FightManager
import fight.arena.TeamMatch
import fight.spells.EffectConstant
import game.world.SmartLootEngine
import game.world.World
import game.world.World.Couple
import game.world.World.Drop
import java.text.DecimalFormat
import java.util.*
import java.util.concurrent.atomic.AtomicReference
import kernel.Config
import kernel.Constant
import kernel.Logging
import org.apache.commons.lang3.ArrayUtils
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("fight.Fight")

// Trasladado de `Fight` en el sprint S05c: extensiones con el cuerpo original (ver `tools/audit/s05b`).

fun Fight.getGE(win: Int): String {
    // Combate puntuado (sprint 44): sin experiencia ni objetos, y el fantasma cuenta como combatiente.
    if (this.ranked != null)
        return feature.league.ghost.GhostFights.ge(this, win)
    var type = Constant.FIGHT_TYPE_CHALLENGE
    if (this.getType() == Constant.FIGHT_TYPE_AGRESSION || getType() == Constant.FIGHT_TYPE_CONQUETE)
        type = 1
    if (this.getType() == Constant.FIGHT_TYPE_PVT)
        type = Constant.FIGHT_TYPE_CHALLENGE
    val packet = StringBuilder()
    packet.append("GE").append(System.currentTimeMillis() - getStartTime())
    if (getType() == Constant.FIGHT_TYPE_PVM && getMobGroup() != null)
        packet.append(';').append(getMobGroup()!!.getStarBonus())
    packet.append("|").append(this.getInit0().getId()).append("|").append(type).append("|")
    var winners: ArrayList<Fighter> = ArrayList()
    val loosers: ArrayList<Fighter> = ArrayList()
    var iterator = this.getTeam0().entries.iterator()
    while (iterator.hasNext()) {
        val entry = iterator.next()
        val fighter = entry.value
        if(fighter.isInvocation() && fighter.getMob() != null && fighter.getMob()!!.template.getId() != 285) iterator.remove()
        if(fighter.isDouble()) iterator.remove()
        if(fighter.isControllable() || fighter.isMultiman()) iterator.remove()
    }

    iterator = this.getTeam1().entries.iterator()
    while (iterator.hasNext()) {
        val entry = iterator.next()
        val fighter = entry.value
        if(fighter.isInvocation() && fighter.getMob() != null && fighter.getMob()!!.template.getId() != 285) iterator.remove()
        if(fighter.isDouble()) iterator.remove()
        if(fighter.isControllable() || fighter.isMultiman()) iterator.remove()
    }

    if (win == 1) {
        winners.addAll(this.getTeam0().values)
        loosers.addAll(this.getTeam1().values)
    } else {
        winners.addAll(this.getTeam1().values)
        loosers.addAll(this.getTeam0().values)
    }
    
    if(this.kolizeum != null) {
        for (f in winners) {
            packet.append("2;").append(f.getId()).append(";").append(f.getPacketsName()).append(";")
                    .append(f.getLvl()).append(";0;").append(if ((f.getPdv() == 0 || f.hasLeft())) 1 else 0)
                    .append(";").append(f.xpString(";")).append(";0;;;").append(TeamMatch.OBJECT)
                    .append("~").append(TeamMatch.QUANTITY).append(";").append(TeamMatch.KAMAS).append("|")
            f.getPlayer()!!.setCurrentPositionToOldPosition()
            f.getPlayer()!!.sendMessage("Acabas de ganar " + TeamMatch.KAMAS + " kamas y 3 kolisetas tras tu victoria en el Koliseo !")
            f.getPlayer()!!.addKamas(TeamMatch.KAMAS.toLong())
            f.getPlayer()!!.addObjet(World.world.getObjTemplate(TeamMatch.OBJECT.toInt())!!.createNewItem(TeamMatch.QUANTITY.toInt(), true,0)!!, true)
        }

        for (f in loosers) {
            f.getPlayer()!!.setCurrentPositionToOldPosition()
            packet.append("0;").append(f.getId()).append(";").append(f.getPacketsName()).append(";").append(f.getLvl())
                    .append(";0;1").append(";").append(f.xpString(";")).append(";;;;|")
            f.getPlayer()!!.sendMessage("Acabas de perder el Koliseo, ¡ganarás la próxima vez!")
        }

        FightManager.removeTeamMatch(kolizeum!!)
        return packet.toString()
    } else if(this.deathMatch != null) {
        for (f in winners) {
            val deathMatch = this.deathMatch!!
            deathMatch.finish(f.getPlayer()!!)
            f.getPlayer()!!.setCurrentPositionToOldPosition()
            packet.append("2;").append(f.getId()).append(";").append(f.getPacketsName()).append(";")
                    .append(f.getLvl()).append(";0;").append(if ((f.getPdv() == 0 || f.hasLeft())) 1 else 0)
                    .append(";").append(f.xpString(";")).append(";0;;;").append(deathMatch.winObject!!.getTemplate().getId())
                    .append("~").append(1).append(";").append(0).append("|")
        }

        for (f in loosers) {

            f.getPlayer()!!.setCurrentPositionToOldPosition()
            packet.append("0;").append(f.getId()).append(";").append(f.getPacketsName()).append(";").append(f.getLvl())
                    .append(";0;1").append(";").append(f.xpString(";")).append(";;;;|")
        }
        return packet.toString()
    }

    //region Gladitroll
    if (this.getType() == Constant.FIGHT_TYPE_GLADIATROOL) {
        try {
            val time = System.currentTimeMillis() - getStartTime()
            val initGUID = getInit0().getId()
            val Packet = StringBuilder()
            Packet.append("GE").append(time)
            Packet.append("|").append(initGUID).append("|").append(0).append("|")
            for (i in winners)//Los Ganador
            {
                val player = i.getPlayer()
                var gfx = ""
                if(player != null){
                    gfx=player.getGfxId().toString()+""
                }

                if (i.isInvocation() && i.getMob() != null)
                    continue //No de invocación en los ganancias
                if (i.getMob() != null)
                    continue
                if (i.getDouble() != null)
                    continue //No de doble en los ganancias
                if (i.getPdv() == 0 || i.hasLeft() || i.isDead()) {
                    Packet.append("2;")
                            .append(i.getId()).append(";")
                            .append(i.getPacketsName()).append(";")
                            .append(i.getLvl()).append(";").append("1;;;;0;;;;0").append(";|")
                            //append(gfx).append(";")

                }
                else {
                    Packet.append("2;")
                            .append(i.getId()).append(";")
                            .append(i.getPacketsName()).append(";")
                            .append(i.getLvl()).append(";").append("0;;;;0;;;;0").append(";|")
                            //.append(gfx).append(";")

                }
            }
            // Fin ganador
            for (i in loosers)//Los perdedores
            {
                if (i.isInvocation() && i.getMob() != null)
                    continue //No de invocación en los ganancias
                if (i.getDouble() != null)
                    continue //No de doble en los ganancias

                if (i.isDead() || i.hasLeft() || i.isDead() ) {
                    Packet.append("0;")
                            .append(i.getId()).append(";")
                            .append(i.getPacketsName()).append(";")
                            .append(i.getLvl()).append(";").append(";")
                            //.append("1")
                            .append(";;;;;;;;;|")
                }
                else{
                    Packet.append("0;")
                            .append(i.getId()).append(";")
                            .append(i.getPacketsName()).append(";")
                            .append(i.getLvl()).append(";").append(";")
                            //.append("0")
                            .append(";;;;;;;;;|")
                }

            }
            return Packet.toString()
        } catch (e: Exception) {
            log.error("Error en getGE", e)
        }
    }
    //endregion

    try {
        /* Var heroic mod **/
        var team = false
        var totalXP = 0L
        for (F in loosers) {
            if (F.getMob() != null)
                totalXP += F.getMob()!!.getBaseXp()
            if(F.getPlayer() != null)
                team = true
        }

        /* Capture de émes **/
        var mobCapturable = feature.frigost.quests.QuestCombats.captureAllowed(this.getMobGroup())
        for (fighter in loosers) {
            if(fighter.getMob() == null || !fighter.getMob()!!.hasTemplate() || !fighter.getMob()!!.template.isCapturable()) {
                mobCapturable = false
            }
            /*if(fighter.getMob() != null && fighter.getMob().hasTemplate()) {
                for (protector in JobConstant.JOB_PROTECTORS) {
                    if(protector[0] == fighter.getMob().template.getId()) {
                        mobCapturable = false
                    }
                }
            }*/
        }

        if (mobCapturable && !SoulStone.isInArenaMap(this.getMapOld().getId().toInt()) && !this.getMapOld().isArena()) {
            var maxLvl = 0
            var maxGrade = 0
            var isBossSoulStone = false
            var isArchiSoulStone = false
            var stats: String? = ""
            for (fighter in loosers) {
                if(fighter.isInvocation() || fighter.getInvocator() != null || fighter.getMob() == null)
                    continue
                if (fighter.getMob()!!.grade <= 5) {
                    maxGrade = fighter.getMob()!!.grade
                }
                else{
                    maxGrade = 5
                }
                stats += "274#"+maxGrade+"#0#"+ java.lang.Integer.toHexString(fighter.getMob()!!.template.getId()) +","
                if ( fighter.getMob()!!.template.getGrade(maxGrade)!!.getLevel() > maxLvl)
                    maxLvl = fighter.getMob()!!.template.getGrade(maxGrade)!!.getLevel()
                if(ArrayUtils.contains(Constant.MONSTRE_TYPE_ARCHI,fighter.getMob()!!.template.getType())){
                    isArchiSoulStone = true
                }
                if(ArrayUtils.contains(Constant.BOSS_ID,fighter.getMob()!!.template.getId())){
                    isBossSoulStone = true
                }
            }
            stats = Formulas.removeLastChar(stats!!)
            if(isBossSoulStone) {
                this.setFullSoul(SoulStone(Database.getStatics().objectData.getNextId(), 1, 10417, Constant.ITEM_POS_NO_EQUIPED, stats)) // Crea la piedra de éme
            }
            else if(isArchiSoulStone) {
                this.setFullSoul(SoulStone(Database.getStatics().objectData.getNextId(), 1, 10418, Constant.ITEM_POS_NO_EQUIPED, stats)) // Crea la piedra de éme
            }
            else{
                this.setFullSoul(SoulStone(Database.getStatics().objectData.getNextId(), 1, 7010, Constant.ITEM_POS_NO_EQUIPED, stats)) // Crea la piedra de éme
            }
            winners.stream().filter { F -> !F.isInvocation() && F.haveState(EffectConstant.ETAT_CAPT_AME) }.forEach { F -> getCapturer().add(F) }
            if (this.getCapturer().size > 0 && !SoulStone.isInArenaMap(this.getMapOld().getId().toInt()) && !this.getMapOld().isArena()) // Se hay de captureurs
            {
                for (i in 0 until this.getCapturer().size) {
                    try {
                        val f = this.getCapturer().get(Formulas.getRandomValue(0, this.getCapturer().size - 1)) // Récupére un captureur al azar en la lista
                        if(f != null && f.getPlayer() != null) {
                            // Upstream 1.8.102 (Fight.java:5491-5500): la piedra va en su casilla dedicada.
                            if(!feature.inventory.SoulStoneSlot.emptyStone(f.getPlayer()!!.getObjetByPos(Constant.ITEM_POS_PIERRE_AME))) {
                                this.getCapturer().remove(f)
                                continue
                            }
                            val playerSoulStone = Formulas.decompPierreAme(f.getPlayer()!!.getObjetByPos(Constant.ITEM_POS_PIERRE_AME)) // Stats natives de la pierre dédiée.

                            if (playerSoulStone.second < maxLvl) {// Si la piedra es demasiado débil
                                this.getCapturer().remove(f)
                                continue
                            }
                            if (Formulas.getRandomValue(1, 100) <= Formulas.totalCaptChance(playerSoulStone.first, f.getPlayer()!!)) {// Si el jugador obtiens la capture Quita la piedra vacío al personaje y lui envía este cambio
                                val emptySoulStone = f.getPlayer()!!.getObjetByPos(Constant.ITEM_POS_PIERRE_AME)!!.getGuid()
                                f.getPlayer()!!.deleteItem(emptySoulStone)
                                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(f.getPlayer()!!, emptySoulStone)
                                this.setCaptWinner(f.getId())
                                break
                            }
                        }
                    } catch (e: NullPointerException) {
                        log.error("Error en getGE", e)
                    }
                }
            }
        }
        /* Capture de émes **/

        /* Misión **/
        if (this.getType() == Constant.FIGHT_TYPE_PVM || this.getType() == Constant.FIGHT_TYPE_DOPEUL) {
            for (fighter in winners) {
                val player = fighter.getPlayer()
                if (player == null) continue
                if (!player.getQuestPerso().isEmpty()) {
                    for (ennemy in loosers) {
                        if (ennemy.getMob() == null) continue
                        if (!ennemy.getMob()!!.hasTemplate()) continue
                        for (questP in player.getQuestPerso().values) {
                            if(questP == null) continue
                            val quest = questP.quest
                            if(quest == null) continue
                            quest.questSteps.stream().filter { qEtape -> !questP.isQuestStepIsValidate(qEtape) && (qEtape.type.toInt() == 0 || qEtape.type.toInt() == 6) }.filter { qEtape -> qEtape.monsterId == ennemy.getMob()!!.template.getId() }.forEach { qEtape -> 
                                try {
                                    player.getQuestPersoByQuest(qEtape.getQuestData()!!)!!.monsterKill.put(ennemy.getMob()!!.template.getId(), 1.toShort())
                                    qEtape.getQuestData()!!.updateQuestData(player, false, 2)
                                } catch (e: Exception) {
                                    log.error("Error en getGE", e)
                                    player.sendMessage("Report to an admin : " + e.message)
                                }
                             }
                        }
                    }
                }
            }
        }
        /* Apprivoisement **/
        var amande = false
        var rousse = false
        var doree = false

        for (fighter in loosers) {
            try {
                if (fighter.getMob()!!.template.getId() == 171)
                    amande = true
                if (fighter.getMob()!!.template.getId() == 200)
                    rousse = true
                if (fighter.getMob()!!.template.getId() == 666)
                    doree = true
            } catch (e: Exception) {
                amande = false
                rousse = false
                doree = false
                break
            }
        }
        if (amande || rousse || doree) {
            winners.stream().filter { fighter -> !fighter.isInvocation()  }.forEach { F -> getTrainer().add(F) }
            if (getTrainer().size > 0) {
                for (i in 0 until getTrainer().size) {
                    try {
                        val f = getTrainer().get(Formulas.getRandomValue(0, getTrainer().size - 1)) // Récupére un captureur al azar en la lista
                        val player = f.getPlayer()
                        var boostChance = 0
                        var appriChance = 0
                        if (player!!.getObjetByPos(Constant.ITEM_POS_ARME) == null || !(player.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getType() == Constant.ITEM_TYPE_FILET_CAPTURE)) {
                            appriChance = 5
                        }
                        else{
                            appriChance = 33
                            if( f.haveState(EffectConstant.ETAT_APPRIVOISEMENT) ){
                                appriChance += Formulas.totalAppriChance(amande, rousse, doree, player) 
                            }
                        }
                        val chance = Formulas.getRandomValue(1, 100)
                        //appriChance = Formulas.totalAppriChance(amande, rousse, doree, player)
                        if (chance <= appriChance) {
                            if (player.getObjetByPos(Constant.ITEM_POS_ARME) == null || !(player.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getType() == Constant.ITEM_TYPE_FILET_CAPTURE)) {
                                // getTrainer().remove(f)
                                // continúa
                            }
                            else {
                                // Quita el filet al personaje y lui envía este cambio
                                val filet = player.getObjetByPos(Constant.ITEM_POS_ARME)!!.getGuid()
                                player.deleteItem(filet)
                                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(player, filet)
                            }
                            setTrainerWinner(f.getId())
                            break
                        }
                    } catch (e: NullPointerException) {
                        log.error("Error en getGE", e)
                    }
                }
            }
        }
        /** Apprivoisement **/
        var memberGuild = 0
        if (this.getType() == Constant.FIGHT_TYPE_PVT && win == 1)
            for (i in winners)
                if (i.getPlayer() != null)
                    if (i.getPlayer()!!.getGuildMember() != null)
                        memberGuild++
        var lvlLoosers = 0
        var lvlWinners = 0
        var lvlMaxLooser = 0
        var lvlMax: Int = 0
        var lvlMin: Int = 0
        var challXp = 0
        var nbbonus = 0
        for (c in getAllChallenges().values)
            if (c != null && c.getWin())
                challXp += c.getXp()
        for (entry in loosers) {
            if(!entry.isInvocation() && !entry.isDouble())
                lvlLoosers += entry.getLvl()
        }
        for (entry in winners) {
            if(!entry.isInvocation() && !entry.isDouble())
                lvlWinners += entry.getLvl()
            if (entry.getLvl() > lvlMaxLooser && entry.getPlayer() != null)
                lvlMaxLooser = entry.getLvl()
        }
        if (lvlLoosers > lvlWinners) {
            lvlMax = lvlLoosers
            lvlMin = lvlWinners
        } else {
            lvlMax = lvlWinners
            lvlMin = lvlLoosers
        }
        for (entry in winners)
            if (entry.getLvl() > (lvlMaxLooser / 3) && entry.getPlayer() != null)
                nbbonus += 1
        if (lvlWinners <= 0)
            lvlWinners = 1
        val mobs: MutableMap<Int, Int> = HashMap()
        loosers.stream().filter { mob -> mob.getMob() != null }.forEach { mob -> 
            if (mobs.get(mob.getMob()!!.template.getId()) != null)
                mobs.put(mob.getMob()!!.template.getId(), mobs.get(mob.getMob()!!.template.getId())!! + 1) // cantidad
            else
                mobs.put(mob.getMob()!!.template.getId(), 1) }
        Collections.sort(winners)
        val gains: MutableMap<Int, StringBuilder> = HashMap()
        /**********************/
        /**       Drop       **/
        /**********************/
        // Cálculo the total prospecting.
        var totalProspecting = 0
        var challengeFactor = 0
        var starFactor = if (this.getMobGroup() != null) (this.getMobGroup()!!.getStarBonus() / 100) + 1 else 1
        val chancebase = 1.0
        for (fighter in winners)
            if(fighter != null && !fighter.isDouble())
                if (!fighter.isInvocation() || (fighter.getMob() != null && fighter.getMob()!!.hasTemplate() && fighter.getMob()!!.template.getId() == 285))
                    totalProspecting += fighter.getPros()
        if (starFactor < 1) starFactor = 1
        if (totalProspecting < 0) totalProspecting = 0
        // Cálculo the total desafío percent.
        if (this.getType() == Constant.FIGHT_TYPE_PVM && this.getAllChallenges().size > 0)
            for (challenge in this.getAllChallenges().values)
                if (challenge.getWin()) challengeFactor += challenge.getDrop()
        if (challengeFactor < 1) challengeFactor = 1
        challengeFactor = 1 + (challengeFactor / 100)
        val dropsPlayers: ArrayList<Drop> = ArrayList()
        val dropsMeats: ArrayList<Drop> = ArrayList()
        var dropsCollector: Collection<GameObject>? = null
        var kamas: Couple<Int, Int>? = null
        val levels: MutableList<Int> = ArrayList() 
        if (this.getType() == Constant.FIGHT_TYPE_PVT && win == 1) {
            val kamasCollector = (Math.ceil(collector!!.kamas.toDouble()).toInt() / winners.size)
            kamas = Couple(kamasCollector, kamasCollector)
            dropsCollector = this.getCollector()!!.getDrops() as MutableCollection<GameObject>
        } else {
            var minKamas = 0
            var maxKamas = 0
            for (fighter in loosers) {
                if (!fighter.isInvocation() && fighter.getMob() != null && !fighter.isDouble()) {
                    minKamas += fighter.getMob()!!.template.getMinKamas()
                    maxKamas += fighter.getMob()!!.template.getMaxKamas()
                    levels.add(fighter.getLvl())
                    for (drop1 in fighter.getMob()!!.template.getDrops()) {
                        when ((drop1.getAction()).toInt()) {
                            1 -> {
                                val drop = drop1.copy(fighter.getMob()!!.grade)
                                if(drop == null) break
                                dropsMeats.add(drop)
                            }
                            else -> {
                                if (fighter.getMob() != null) {
                                    val drop = drop1.copy(fighter.getMob()!!.grade)
                                    if(drop == null) break
                                    val test = World.world.getTemplateById(drop.getObjectId())
                                    if(  ArrayUtils.contains( Constant.FILTER_EQUIPEMENT,test!!.getType()) ){
                                        var IsAlreadyOnlist = false
                                        for (c in dropsPlayers) {
                                            if (drop.getObjectId() == c.getObjectId() ) {
                                                c.setLocalPercent( c.getLocalPercent()*2 )
                                                IsAlreadyOnlist = true
                                                break
                                            }
                                        }
                                        if(!IsAlreadyOnlist){

                                            // TODO : hacer un truc más limpia para los eventos doble drop para un tipo de objeto
                                            /*if( World.world.getObjTemplate(drop.getObjectId()).getType() == Constant.ITEM_TYPE_DOFUS  ){
                                                drop.setLocalPercent(drop.getLocalPercent()*2) // ON double le drop temporairement
                                            }*/

                                            dropsPlayers.add(drop)
                                        }

                                    }
                                    else{
                                        dropsPlayers.add(drop)
                                    }
                                }
                            }
                        }
                    }
                }
                else{
                    //levels.add(1)
                }
            }

            kamas = Couple(minKamas, maxKamas)
        }

        var sum = 0
        for (level in levels) {
            sum +=level
        }
        if(levels.size <= 0){
            levels.add(1)
        }
        val Maxlvlgroupe =  Collections.max(levels)
        var lvlMoygroupe = Math.round((sum / levels.size).toFloat())
        if(lvlMoygroupe>=200){
            lvlMoygroupe = 200
        }

        // Hechizo luchador by prospecting.
        val temporary1: ArrayList<Fighter> = ArrayList()
        var higherFighter: Fighter? = null
        while (temporary1.size < winners.size) {
            var currentProspecting = -1
            for (fighter in winners) {
                if (fighter.getTotalStats().getEffect(EffectConstant.STATS_ADD_PROS) > currentProspecting && !temporary1.contains(fighter)) {
                    higherFighter = fighter
                    currentProspecting = fighter.getTotalStats().getEffect(EffectConstant.STATS_ADD_PROS)
                }
            }
            temporary1.add(higherFighter!!)
        }
        winners.clear()
        winners.addAll(temporary1)
        val formatter = DecimalFormat("#0.000")
        /**********************/
        /**     Fin Drop     **/
        /**********************/

        /** Stalk **/
        var curPlayer: Player? = null
        var stalk = false
        var quantity = 2
        if (this.getType() == Constant.FIGHT_TYPE_AGRESSION) {
            var isAlone = true
            for (fighter in winners)
                if (!fighter.isInvocation())
                    curPlayer = fighter.getPlayer()
            for (fighter in winners)
                if (fighter.getPlayer() != curPlayer && !fighter.isInvocation())
                    isAlone = false
            if (isAlone) {
                for (fighter in loosers) {
                    if (!fighter.isInvocation() && curPlayer != null && curPlayer.get_traque() != null && curPlayer.get_traque()!!.getTraque() == fighter.getPlayer()) {
                        SocketManager.GAME_SEND_MESSAGE(curPlayer, "Thomas Sacre : Contrato terminado, vuelve a verme para recuperar tu recompensa.", "000000")
                        curPlayer.get_traque()!!.setTime(-2)
                        stalk = true
                        fighter.setTraqued(true)
                        val stalkTarget = fighter.getPlayer()!!.get_traque()
                        if (stalkTarget != null)
                            if (stalkTarget.getTraque() == curPlayer)
                                quantity = 4
                        val `object` = World.world.getObjTemplate(10275)!!.createNewItem(quantity, false,0)
                        if (curPlayer.addObjet(`object`!!, true))
                            World.world.addGameObject(`object`, true)
                        kamas = Couple(1000 * quantity, 1000 * quantity)
                        curPlayer.addKamas(1000L * quantity)
                    }
                }
            }

            if (!stalk) {
                var traqued: Player? = null
                curPlayer = null
                for (fighter in loosers)
                    if (fighter.getPlayer() != null)
                        if (fighter.getPlayer()!!.get_traque() != null)
                            traqued = fighter.getPlayer()!!.get_traque()!!.getTraque()
                if (traqued != null)
                    for (fighter in winners)
                        if (fighter.getPlayer() == traqued)
                            curPlayer = traqued
                if (curPlayer != null) {
                    kamas = Couple(1000 * quantity, 1000 * quantity)
                    curPlayer.addKamas(1000L * quantity)
                    val `object` = World.world.getObjTemplate(10275)!!.createNewItem(quantity, false,0)
                    if (curPlayer.addObjet(`object`!!, true))
                        World.world.addGameObject(`object`, true)
                    stalk = true
                }
            }
        }
        /** Stalk **/

        /** Heroic **/
        var list: MutableMap<Player, String>? = null
        var objects: ArrayList<GameObject>? = null

        if(Config.INSTANCE.HEROIC) {
            when (this.getType()) {
                Constant.FIGHT_TYPE_AGRESSION -> {
                    val objects1: ArrayList<GameObject> = ArrayList()
                    for (fighter in loosers) {
                        val player = fighter.getPlayer()
                        if (player != null) objects1.addAll(player.getItems().values)
                    }

                    list = Fight.give(objects1, winners)
                }
                Constant.FIGHT_TYPE_PVM -> {
                    try {
                        val group = this.getMobGroup()!!
                        if (team) { // Jugadores have loose the pelea, mob victoria the pelea
                            objects = ArrayList()
                            for (fighter in loosers) {
                                val player = fighter.getPlayer()
                                if (player != null)
                                    objects.addAll(player.getItems().values)
                            }

                            if(group.isFix()) {
                                val infos = this.getMapOld().getId().toString() + "," + group.getCellId()
                                if(GameMap.fixMobGroupObjects.get(infos) != null) {
                                    objects.addAll(GameMap.fixMobGroupObjects.get(infos)!!)
                                    GameMap.fixMobGroupObjects.remove(infos)
                                    GameMap.fixMobGroupObjects.put(infos, objects)
                                } else {
                                    GameMap.fixMobGroupObjects.put(infos, objects)
                                    Database.getDynamics().heroicMobsGroups.insertFix(this.getMapOld().getId(), group, objects)
                                }
                            } else {
                                group.getObjects().addAll(objects)
                                this.getMapOld().respawnGroup(group)
                                Database.getDynamics().heroicMobsGroups.insert(this.getMapOld().getId(), group, objects)
                            }
                        } else { // mob loose..
                            list = Fight.give(if (group.isFix()) GameMap.fixMobGroupObjects.get(this.getMapOld().getId().toString() + "," + group.getCellId())!! else group.getObjects(), winners)
                            if(!group.isFix() && !feature.frigost.quests.QuestCombats.ephemeral(group)) this.getMapOld().spawnAfterTimeGroup()
                        }
                    } catch (e: Exception) { log.error("Error en getGE", e); }
                }
            }
        }

        /** Fin heroic **/

        /** New Bonuses **/
        var playersip: ArrayList<String> = ArrayList()
        val playersclass: ArrayList<Int> = ArrayList()
        var k =0
        for (i in winners) {
            if(i.isInvocation() && i.getMob() != null)
                continue
            if(i.isDouble())
                continue
            val player = i.getPlayer()
            if(player != null) {
                k++
                if (!(playersclass.contains(player.getClasse()))) {
                    playersclass.add(player.getClasse())
                }
                if (!(playersip.contains(player.getAccount().currentIp))) {
                    playersip.add(player.getAccount().currentIp)
                }
            }
        }

        var Maxlvlmob = Maxlvlgroupe
        if(Maxlvlmob>200){
            Maxlvlmob=200
        }

        if(k ==0){
            k =1
        }

        val lvlMoyenPlayer = lvlWinners /k
        var BonuslvlMoyen = 1.0
        if(lvlMoyenPlayer >= Maxlvlmob){
            BonuslvlMoyen = (Maxlvlmob / lvlMoyenPlayer).toDouble() 
        }
        else{
            BonuslvlMoyen = (lvlMoyenPlayer / Maxlvlmob).toDouble() 
        }

        var BonusPerdiffclasse = 1 + ((playersclass.size.toDouble() / k.toDouble()) * 0.8)
        var BonusPerdiffip = 1 + ((playersip.size.toDouble() / k.toDouble()) * 0.8F.toDouble()) 
        if(BonusPerdiffclasse < 1 ){
            BonusPerdiffclasse = 1.0
        }
        if(BonusPerdiffip < 1 ){
            BonusPerdiffip = 1.0
        }

        /** Fin New Bonuses **/

        /** Winners **/
        // Upstream 1.8.102 (Fight.java:5954-5956): prospección del grupo para el bouclier runique.
        var runicGroupProspecting = 0
        for (runicFighter in winners) if (runicFighter != null && runicFighter.getPlayer() != null && !runicFighter.isInvocation() && !runicFighter.isDouble())
            runicGroupProspecting = Math.min(Int.MAX_VALUE.toLong(), runicGroupProspecting.toLong() + Math.max(0, runicFighter.getPros())).toInt()
        for (i in winners) {
            if(i.isInvocation() && i.getMob() != null && i.getMob()!!.template.getId() != 285)
                continue
            if(i.isDouble())
                continue
            var bonusVip = 1.0
            val player = i.getPlayer()
            if (player != null) {
                if (player.getAccount().vip == 1) {
                    bonusVip = 1.15
                }
            }
            if (player != null && getType() != Constant.FIGHT_TYPE_CHALLENGE)
                player.calculTurnCandy()
            if (getType() == Constant.FIGHT_TYPE_PVT || getType() == Constant.FIGHT_TYPE_PVM || getType() == Constant.FIGHT_TYPE_CHALLENGE || getType() == Constant.FIGHT_TYPE_DOPEUL) {
                var drops = ""
                var xpPlayer = 0L
                var xpGuild = 0L
                var xpMount = 0L
                var xpPlayer2 = 0L
                var percentBonusFinal = 0L
                var winKamas: Int = 0
                val XP: AtomicReference<Long> = AtomicReference()
                /** Xp,kamas **/
                if (player != null) {
                    //xpPlayer = FormuleOfficiel.getXp(i, winners, totalXP, nbbonus, (getMobGroup() != null ? getMobGroup().getStarBonus() : 0), challXp, lvlMax, lvlMin, lvlLoosers, lvlWinners)
                    xpPlayer2 = FormuleOfficiel.getXp2(i, winners, totalXP.toLong(),BonuslvlMoyen , (if (getMobGroup() != null) getMobGroup()!!.getStarBonus() else 0), challXp, lvlMax, lvlMin, lvlLoosers, lvlWinners,BonusPerdiffip,BonusPerdiffclasse,player.isXpOffilike)
                    //player.sendMessage("Con el antiguo método de cálculo habrías ganado " + xpPlayer+ " XP")
                    XP.set(xpPlayer2)
                    if(player.isXpOffilike)
                        percentBonusFinal =0
                    else
                        percentBonusFinal = (Math.round(BonusPerdiffip * 100) - 100) + (Math.round(BonusPerdiffclasse * 100) - 100) + (Math.round(bonusVip * 100) - 100)
                    if (this.getType() == Constant.FIGHT_TYPE_PVT && win == 1) {
                        if (player != null && memberGuild != 0)
                            if (player.getGuildMember() != null)
                                xpGuild = Math.floor((this.getCollector()!!.xp / memberGuild).toDouble()).toLong()
                    } else
                        xpGuild = Formulas.getGuildXpWin(i, XP)
                    if (player.isOnMount()) {
                        xpMount = Formulas.getMountXpWin(i, XP)
                        player.getMount()!!.addXp(xpMount)
                        SocketManager.GAME_SEND_Re_PACKET(player, "+", player.getMount()!!)
                    }

                    if(player.noxp) {
                        XP.set(0L)
                    }

                }

                winKamas = if ((this.getType()).toInt() == Constant.FIGHT_TYPE_PVT && win == 1)
                        Math.floor((kamas!!.first / winners.size).toDouble()).toInt() else Formulas.getKamasWin(i, winners, kamas!!.first, kamas.second)
                /** Xp,kamas **/
                /**********************/
                /**       Drop       **/
                /**********************/
                var objectsWon: MutableMap<Int, Int> = HashMap()
                val itemWon2: MutableMap<Int, Int> = HashMap()
                val nativeWon: MutableMap<Int, Int> = HashMap()
                if (this.getType() == Constant.FIGHT_TYPE_PVT && win == 1 && dropsCollector != null) {
                    val objectPerPlayer = (Math.floor(dropsCollector.size.toDouble()).toInt() / winners.size)
                    var counter = 0
                    val temporary2: ArrayList<GameObject> = ArrayList(dropsCollector)
                    Collections.shuffle(temporary2)
                    for (`object` in temporary2) {
                        if (counter <= objectPerPlayer) {
                            objectsWon.put(`object`.getTemplate().getId(), `object`.getQuantity())
                            (dropsCollector as MutableCollection<GameObject>).remove(`object`)
                            World.world.removeGameObject(`object`.getGuid())
                            counter++
                        }
                    }
                } else {
                    val temporary3: ArrayList<Drop> = ArrayList(dropsPlayers)
                    //temporary3.addAll(World.world.getEtherealWeapons(i.isInvocation() ? i.getInvocator().getLvl() : i.getLvl()).stream().map { objectTemplate -> //Drop(objectTemplate.getId(), 0.001, 0) }.collect(Collectors.toList()))
                    try {
                        if (this.getType() == Constant.FIGHT_TYPE_PVM && win == 1) {

                           //temporary3.addAll(World.world.getPotentialBlackItem((Maxlvlmob).toInt(), this.fightdifficulty).stream().map { objectTemplate -> //             Drop(objectTemplate.getId(), 0.01, 0) }.collect(Collectors.toList()))
                            for (entry in loosers) {
                                temporary3.add( World.world.getPotentialRuneReini( entry.getLvl() , this.fightdifficulty ))
                                var boost = ((entry.getLvl()).toDouble()/100.0)
                                if(boost<=1.0) {
                                    boost = 1.0
                                }

                                // TODO : Hacer un truc más limpia para los eventos drop sobria los boss temporal
                                /*if(ArrayUtils.contains(Constant.BOSS_ID, entry.getMob().template.getId())) {
                                    temporary3.add(Drop(9617, (0.05D * (boost)), 0, true))
                                    temporary3.add(Drop(8693, (0.05D * (boost)), 0, true))
                                }*/

                                if (ArrayUtils.contains(Constant.BOSS_ID, entry.getMob()!!.template.getId()) && this.fightdifficulty == 3) {
                                    temporary3.add(Drop(12827, 0.1*(boost*2), 0,true))
                                }
                                if (ArrayUtils.contains(Constant.BOSS_ID, entry.getMob()!!.template.getId()) && this.fightdifficulty == 4) {
                                    temporary3.add(Drop(12780, 0.1*(boost*2), 0,true))
                                }
                                if (this.fightdifficulty == 4) {
                                    temporary3.add(Drop(12885, 5*boost, 0,true))
                                    temporary3.add(Drop(12839, 0.1*(boost), 0,true))
                                }
                            }

                        }
                    }
                    catch (e: Exception) {
                        if(player != null) {
                            player.sendMessage(e.toString())
                        }
                    }

                    Collections.shuffle(temporary3)
                    val conquestFactor = World.world.getConquestBonusNew(player)
                    for (drop in temporary3) {
                        // Upstream 1.8.102 (Fight.java:6082-6084).
                        if (feature.runeshield.RuneShieldSystem.isRuneShield(drop.getObjectId())
                                && (!feature.runeshield.RuneShieldSystem.config().enabled || !feature.runeshield.RuneShieldSystem.config().dropEnabled
                                || this.getType() != Constant.FIGHT_TYPE_PVM || runicGroupProspecting < Math.max(drop.getCeil(), feature.runeshield.RuneShieldSystem.config().dropMinProspecting))) continue
                        var prospecting = i.getPros() / 100.0
                        if (prospecting < 1) prospecting = 1.0
                        val jet = java.lang.Double.parseDouble(formatter.format(Math.random() * 100).replace(',', '.'))
                        var chance = 0.0
                        if (drop.isNoPPInfluence())
                            chance = java.lang.Double.parseDouble(formatter.format(drop.getLocalPercent() * 1 * conquestFactor * challengeFactor * 1 * 1 * chancebase * BonusPerdiffip * BonusPerdiffclasse * bonusVip ).replace(',', '.'))
                        else
                            chance = java.lang.Double.parseDouble(formatter.format(drop.getLocalPercent() * prospecting * conquestFactor * challengeFactor * starFactor * Config.INSTANCE.RATE_DROP * chancebase * BonusPerdiffip * BonusPerdiffclasse * bonusVip ).replace(',', '.'))
                        var ok = false
                        when ((drop.getAction()).toInt()) {
                            4 -> {
                                if (player != null && ConditionParser.validConditions(player, "QE=" + drop.getCondition()))
                                    ok = true
                            }
                        }

                        /*if(player != null) {
                            if (fightdifficulty == 3 && drop.getObjectId() == 12827) {
                                player.sendMessage("Tenías " + chance + "% de drop la montura en este jefe")
                            }
                            if (fightdifficulty == 4 && drop.getObjectId() == 12780) {
                                player.sendMessage("Tenías " + chance + "% de drop la montura en este jefe")
                            }
                        }*/

                        if (jet < chance || ok) {
                            val objectTemplate = World.world.getObjTemplate(drop.getObjectId())
                            if (objectTemplate == null)
                                continue
                            if(fightdifficulty == 4){
                                if(!feature.runeshield.RuneShieldSystem.isRuneShield(objectTemplate) && objectTemplate.getType() != Constant.ITEM_TYPE_DOFUS && objectTemplate.getType() != Constant.ITEM_TYPE_FAMILIER && objectTemplate.getId() != 12780 && objectTemplate.getId() != 12885 && objectTemplate.getType() != Constant.ITEM_TYPE_RUNE_FORGEMAGIE  )
                                    continue
                            }

                            quantity = 1
                            var minQuantity = quantity+fightdifficulty
                            var maxQuantity = Config.INSTANCE.RATE_DROP + (fightdifficulty)
                            /*minQuantity = Math.round(minQuantity * (4/k) )
                            maxQuantity = Math.round(maxQuantity * (4/k) );*/

                            if(fightdifficulty == 2 ){
                                minQuantity = Math.round(minQuantity.toFloat())
                                maxQuantity = Math.round(maxQuantity*1.5f)
                            }
                            if(fightdifficulty == 3 ){
                                minQuantity = minQuantity
                                maxQuantity = maxQuantity*2
                            }
                            if( ArrayUtils.contains( Constant.FILTER_RESSOURCES, objectTemplate.getType() ) && (objectTemplate.getType() != Constant.ITEM_TYPE_CLEFS) && (objectTemplate.getId() != 12885) ) {
                                quantity = Formulas.getRandomValue(minQuantity, maxQuantity)
                            }

                            if( quantity ==1 && drop.getLocalPercent() >= 100) {
                                quantity = (Math.round(drop.getLocalPercent()).toInt()/100) 
                            }

                            var itsOk = false
                            var unique = false
                            when (drop.getAction()) {
                                -2 -> {
                                    unique = true
                                    itsOk = true
                                }
                                -1 -> {
                                    itsOk = true
                                }
                                1 -> {

                                }
                                2 -> {
                                    for (id in java.util.regex.Pattern.compile(",").split(drop.getCondition()))
                                        if (id.equals(java.lang.String.valueOf(getMap().getId())))
                                            itsOk = true
                                }
                                3 -> {
                                    if (this.getMapOld().getSubArea() == null)
                                        break
                                    when (drop.getCondition()) {
                                        "0" -> {
                                            if (this.getMapOld().getSubArea()!!.alignement == 2)
                                                itsOk = true
                                        }
                                        "1" -> {
                                            if (this.getMapOld().getSubArea()!!.alignement == 1)
                                                itsOk = true
                                        }
                                        "2" -> {
                                            if (this.getMapOld().getSubArea()!!.alignement == 2)
                                                itsOk = true
                                        }
                                        "3" -> {
                                            if (this.getMapOld().getSubArea()!!.alignement == 3)
                                                itsOk = true
                                        }
                                        else -> {
                                            itsOk = true
                                        }
                                    }

                                }
                                4 -> {
                                    if (ConditionParser.validConditions(player, "QE=" + drop.getCondition()))
                                        itsOk = true
                                }
                                5 -> {
                                    if (player == null) break
                                    if (player.getNbItemTemplate(objectTemplate.getId()) > 0) break
                                    itsOk = true
                                }
                                6 -> {
                                    if (player == null) break
                                    val item = (drop.getCondition()).toInt()
                                    if (item == 2039) {
                                        if (this.getMap().id == (7388).toShort()) {
                                            if (player.hasItemTemplate(item, 1))
                                                itsOk = true
                                        } else
                                            itsOk = false
                                    } else if (player.hasItemTemplate(item, 1))
                                        itsOk = true
                                }
                                7 -> {
                                    if (player == null) break
                                    if (player.hasItemTemplate(objectTemplate.getId(), 1))
                                        break
                                    for (id in java.util.regex.Pattern.compile(",").split(drop.getCondition())) {
                                        if (id.equals(java.lang.String.valueOf(this.getMap().getId()))) {
                                            itsOk = true
                                        }
                                    }

                                }
                                8 -> {
                                    val split = java.util.regex.Pattern.compile(",").split(drop.getCondition())
                                    quantity = Formulas.getRandomValue((split[0]).toInt(), (split[1]).toInt())
                                    itsOk = true
                                }
                                9 -> {
                                    if (player != null && Minotoror.isValidMap(player.getCurMap()))
                                        itsOk = true
                                }
                                10 -> {
                                    if (player == null) break
                                    val diff = (drop.getCondition()).toInt()
                                    if (this.fightdifficulty  >= diff)
                                        itsOk = true
                                }
                                999 -> {
                                    itsOk = true
                                }
                                else -> {
                                    itsOk = true
                                }
                            }
                            if (itsOk) {
                                // GESTIÓN BLACK OBJETO
                                if (player != null || (i.getMob() != null && i.getMob()!!.template.getId() == 285)) {
                                    val target = if (player != null) player else i.getInvocator()!!.getPlayer()
                                    val chief = target!!.getSlaveLeader()
                                    if (chief != null) { // Si el jefe a noitem
                                        if (chief.noblackitems) {
                                            if (drop.isBlackitem()) {
                                                continue
                                            }
                                        }
                                    }
                                    if (target.noblackitems) {
                                        if (drop.isBlackitem()) {
                                            continue
                                        }
                                    }
                                }

                                objectsWon.put(objectTemplate.getId(), (if (objectsWon.get(objectTemplate.getId()) == null) quantity else objectsWon.get(objectTemplate.getId())!! + quantity))
                                if (unique) dropsPlayers.remove(drop)
                            }
                        }
                    }
                    nativeWon.putAll(objectsWon)
                    SmartLootEngine.apply(objectsWon, i, loosers, totalProspecting)
                    // Upstream 1.8.102 (Fight.java:6280-6283): native eligibility only; SmartLoot cannot
                    // originate or duplicate shields.
                    val runicNative = nativeWon.getOrDefault(feature.runeshield.RuneShieldConfig.TEMPLATE_ID, 0)
                    if (runicNative == 0) objectsWon.remove(feature.runeshield.RuneShieldConfig.TEMPLATE_ID)
                    else objectsWon[feature.runeshield.RuneShieldConfig.TEMPLATE_ID] = runicNative
                    /** Drop Cazador **/
                    if (player != null) {
                        val temporary: ArrayList<Drop> = ArrayList(dropsMeats)
                        Collections.shuffle(temporary)
                        val weapon = player.getObjetByPos(Constant.ITEM_POS_ARME)
                        val ok = job.DemonisJobs.TOOLLESS || (weapon != null && weapon.getStats().getEffect(795) == 1)
                        if(ok) {
                            for (drop in temporary) {
                                val jet = java.lang.Double.parseDouble(formatter.format(Math.random() * 100).replace(',', '.'))
                                val chance = java.lang.Double.parseDouble(formatter.format(drop.getLocalPercent() * (i.getPros() / 100.0)).replace(',', '.'))
                                if (jet < chance) {
                                    val objectTemplate = World.world.getObjTemplate(drop.getObjectId())
                                    if (drop.getAction() == 1 && objectTemplate != null && player.getMetierByID(41) != null && player.getMetierByID(41)!!.get_lvl() >= drop.getLevel())
                                        itemWon2.put(objectTemplate.getId(), (if (itemWon2.get(objectTemplate.getId()) == null) 0 else itemWon2.get(objectTemplate.getId())!!) + 1)
                                }
                            }
                        }
                    }
                }

                // La se atribuye los drops
                if (player != null || (i.getMob() != null && i.getMob()!!.template.getId() == 285)) {
                    if (player != null) {
                        if (this.getTrainerWinner() != -1 && i.getId() == this.getTrainerWinner() && player.getMount() == null) {
                            val color = Formulas.getCouleur(amande, rousse, doree)
                            val mount = Mount(color, i.getId(), false)
                            player.setMount(mount)
                            SocketManager.GAME_SEND_Re_PACKET(player, "+", mount)
                            SocketManager.GAME_SEND_Rx_PACKET(player)
                            SocketManager.GAME_SEND_STATS_PACKET(player)
                            if (drops.length > 0) drops += ","
                            when ((color).toInt()) {
                                20 -> {
                                    drops += "7807~1"
                                }
                                10 -> {
                                    drops += "7809~1"
                                }
                                18 -> {
                                    drops += "7864~1"
                                }
                            }
                        }
                        if (i.getId() == this.getCaptWinner() && this.getFullSoul() != null) {
                            if (drops.length > 0)
                                drops += ","
                            drops += this.getFullSoul().getTemplate().getId().toString() + "~" + 1
                            if (player.addObjet(this.getFullSoul(), false))
                                World.world.addGameObject(this.getFullSoul(), true)
                        }
                        if(list != null) {
                            val value = list.get(i.getPlayer())
                            if(value != null && !value.isEmpty())
                                drops += (if (drops.isEmpty()) "" else ",") + value
                        }
                    }

                    for (entry in objectsWon.entries) {
                        val objectTemplate = World.world.getObjTemplate(entry.key)
                        if(player == null && i.getInvocator() == null) break
                        if (objectTemplate == null) continue
                        //if (drops.length > 0) drops += ","
                        var target = if (player != null) player else i.getInvocator()!!.getPlayer()
                        val chief = target!!.getSlaveLeader()
                        if(chief != null){ // Si el jefe a noitem
                            if(chief.noitems ){
                                if(ArrayUtils.contains( Constant.ITEM_TYPE_WITH_RARITY, objectTemplate.getType() ) && objectTemplate.getType() != Constant.ITEM_TYPE_DOFUS ){
                                    //target.sendMessage("El objeto " + objectTemplate.getName().toString() + " ignorado del drop porque " + target.getName().toString() + " Ha lanzado .noitems")
                                    continue
                                }
                            }
                        }

                        if(target.noitems){ // Si la objetivo a noitem
                            if(ArrayUtils.contains( Constant.ITEM_TYPE_WITH_RARITY, objectTemplate.getType() ) && objectTemplate.getType() != Constant.ITEM_TYPE_DOFUS ){
                                //target.sendMessage("El objeto " + objectTemplate.getName().toString() + " ignorado del drop porque " + target.getName().toString() + " Ha lanzado .noitems")
                                continue
                            }
                        }

                        val rarityDrop =this.getType()==Constant.FIGHT_TYPE_PVM && feature.rarity.ItemRarity.eligible(objectTemplate)
                        if(!rarityDrop && !feature.runeshield.RuneShieldSystem.isRuneShield(objectTemplate)){if (drops.length > 0) drops += ",";drops += objectTemplate.getId().toString() + "~" + entry.value;}
                        //target.sendMessage(drops)
                        try{

                            if(chief != null ){
                                if(target.redirectHeroLootTo(chief)){
                                    if(objectTemplate.getType() != Constant.ITEM_TYPE_CLEFS && objectTemplate.getType() != Constant.ITEM_TYPE_OBJET_MISSION && objectTemplate.getType() != Constant.ITEM_TYPE_QUETES){
                                        target = chief
                                    }
                                }
                            }
                        }
                        catch (e: Exception){
                            target.sendMessage("Error :"+ e.toString())
                            if (Logging.USE_LOG)
                                Logging.getInstance().write("getGE", "drop error" + e.message + " " + e.localizedMessage)
                        }

                        if (objectTemplate.getType() == 32 && player != null) {
                            player.setMascotte(entry.key)
                        } else {

                            // Upstream 1.8.102 (Fight.java:6397-6405).
                            if (feature.runeshield.RuneShieldSystem.isRuneShield(objectTemplate)) {
                                if (this.getType() != Constant.FIGHT_TYPE_PVM || !feature.runeshield.RuneShieldSystem.config().enabled || !feature.runeshield.RuneShieldSystem.config().dropEnabled) continue
                                val runicQuantity = nativeWon.getOrDefault(entry.key, 0)
                                for (unit in 0 until runicQuantity) {
                                    val awarded = feature.runeshield.RuneShieldSystem.createDrop(objectTemplate)
                                    if (target?.addObjet(awarded, true) == true) World.world.addGameObject(awarded, true)
                                    if (drops.length > 0) drops += ","
                                    drops += objectTemplate.getId().toString() + "~1"
                                }
                                continue
                            }
                            if(rarityDrop){
                                val nativeQuantity =nativeWon.getOrDefault(entry.key,0)
                                for (unit in 0 until entry.value){
                                    val origin =if (unit < nativeQuantity) feature.rarity.ItemRarity.Origin.DROP_PVM_NATIVE else feature.rarity.ItemRarity.Origin.DROP_PVM_SMARTLOOT
                                    val awarded =feature.rarity.ItemRarity.createPvm(objectTemplate,origin)
                                    if(target!!.addObjet(awarded!!,true))World.world.addGameObject(awarded,true)
                                    if(drops.length>0)drops+=","
                                    drops+=objectTemplate.getId().toString()+"~1~"+awarded.getRarity()
                                }
                                continue
                            }
                            val newObj = World.world.getObjTemplate(objectTemplate.getId())!!.createNewItemWithoutDuplicationAndRarityBoost(target!!.getItems().values, entry.value, false,fightdifficulty)
                            if (newObj != null) {
                                if (target.addObjet(newObj, true))
                                    World.world.addGameObject(newObj, true)
                            }

                            if(newObj!!.getTemplate().getType() == Constant.ITEM_TYPE_CERTIF_MONTURE && newObj.getTemplate().getId() != 7807 && newObj.getTemplate().getId() != 7809 && newObj.getTemplate().getId() != 7864 && player!= null){
                                val mount = Mount(Constant.getMountColorByParchoTemplate(newObj.getTemplate().getId()), player.getId(), false)
                                newObj.clearStats()
                                newObj.getStats().addOneStat(995, - (mount.getId()))
                                newObj.getTxtStat().put(996, player.getName())
                                newObj.getTxtStat().put(997, mount.getName())
                                mount.setCastrated()
                            }
                        }

                    }

                    for (entry in itemWon2.entries) {
                        val objectTemplate = World.world.getObjTemplate(entry.key)
                        if(player == null && i.getInvocator()!!.getPlayer() == null) break
                        if (objectTemplate == null) continue
                        if (drops.length > 0) drops += ","
                        drops += entry.key.toString() + "~" + entry.value
                        val target = if (player != null) player else i.getInvocator()!!.getPlayer()
                        val newObj = World.world.getObjTemplate(objectTemplate.getId())!!.createNewItemWithoutDuplication(target!!.getItems().values, entry.value, false)
                        if (newObj != null) {
                            if (target.addObjet(newObj, true))
                                World.world.addGameObject(newObj, true)
                        }

                    }

                    if (this.getType() == Constant.FIGHT_TYPE_DOPEUL) {
                        for (F in loosers) {
                            val mob = F.getMob()
                            val m = mob!!.template
                            if (m == null)
                                continue
                            val IDmob = m.getId()
                            if (drops.length > 0)
                                drops += ","
                            drops += Constant.getCertificatByDopeuls(IDmob).toString() + "~1"
                            // Certificado :
                            val OT2 = World.world.getObjTemplate(Constant.getCertificatByDopeuls(IDmob))
                            if(OT2 != null) {
                                val obj2 = OT2.createNewItem(1, false,0)
                                if (player!!.addObjet(obj2!!, true))// Si el jugador no tenía de objeto similar
                                    World.world.addGameObject(obj2, true)
                                obj2.refreshStatsObjet("325#0#0#" + System.currentTimeMillis())
                                SocketManager.GAME_SEND_Ow_PACKET(player)
                            }
                        }
                    }
                    if (this.getType() == Constant.FIGHT_TYPE_PVM && player != null) {
                        var bouftou = 0
                        var tofu = 0

                        for (mob in getMobGroup()!!.getMobs().values) {
                            when ((mob.template.getId()).toInt()) {
                                793 -> {
                                    bouftou++
                                }
                                794 -> {
                                    tofu++
                                }
                                289 -> {
                                    if (player.getCurMap().getSubArea()!!.id == 211)
                                        Monster.MobGroup.MAITRE_CORBAC.repop(player.getCurMap().getId())
                                }
                            }
                        }

                        if (Config.INSTANCE.HALLOWEEN) {
                            if ((bouftou > 0 || tofu > 0) && !player.hasEquiped(976)) {
                                if (bouftou > tofu) {
                                    drops += (if (drops.length > 0) "," else "") + "8169~1"
                                    player.setMalediction(8169)
                                    player.setFullMorph(Formulas.getRandomValue(16, 20), false, false)
                                } else if (tofu > bouftou) {
                                    drops += (if (drops.length > 0) "," else "") + "8170~1"
                                    player.setMalediction(8170)
                                    player.setFullMorph(Formulas.getRandomValue(21, 25), false, false)
                                } else {
                                    when ((Formulas.getRandomValue(1, 2)).toInt()) {
                                        1 -> {
                                            drops += (if (drops.length > 0) "," else "") + "8169~1"
                                            player.setMalediction(8169)
                                            player.setFullMorph(Formulas.getRandomValue(16, 20), false, false)
                                        }
                                        2 -> {
                                            drops += (if (drops.length > 0) "," else "") + "8170~1"
                                            player.setMalediction(8170)
                                            player.setFullMorph(Formulas.getRandomValue(21, 25), false, false)
                                        }
                                    }
                                }
                            }
                        }
                        if(!player.isMultiman()) {
                            when ((player.getCurMap().getId()).toInt()) {
                                8984 -> {
                                    val obj = World.world.getObjTemplate(8012)!!.createNewItem(1, false, 0)
                                    if (player.addObjet(obj!!, true))
                                        World.world.addGameObject(obj, true)
                                    drops += (if (drops.length > 0) "," else "") + "8012~1"
                                }
                            }
                        }
                    }
                    /**********************/
                    /**     Fin Drop     **/
                    /**********************/

                    if (player != null) {
                        xpPlayer = XP.get()
                        if (xpPlayer != 0L) {
                            if (player.getMorphMode()) {
                                val obj = player.getObjetByPos(Constant.ITEM_POS_ARME)
                                if (obj != null)
                                    if (Constant.isIncarnationWeapon(obj.getTemplate().getId()))
                                        if (player.addXpIncarnations(xpPlayer))
                                            i.setLevelUp(true)
                            } else if (player.addXp(xpPlayer))
                                i.setLevelUp(true)
                        }

                        if (winKamas != 0)
                            player.addKamas(winKamas.toLong())
                        if (xpGuild > 0 && player.getGuildMember() != null)
                            player.getGuildMember()!!.giveXpToGuild(xpGuild)
                    }
                    if (winKamas != 0 && i.isInvocation() && !i.isDouble() && i.getInvocator()!!.getPlayer() != null)
                        i.getInvocator()!!.getPlayer()!!.addKamas(winKamas.toLong())
                }

                val p = StringBuilder()
                p.append("2;")
                p.append(i.getId()).append(";")
                p.append(i.getPacketsName()).append(";")
                p.append(i.getLvl()).append(";")
                p.append(percentBonusFinal).append(";")
                p.append((if (i.isDead()) "1" else "0")).append(";")
                p.append(i.xpString(";")).append(";")
                p.append((if (xpPlayer == 0L) "" else xpPlayer)).append(";")
                p.append((if (xpGuild == 0L) "" else xpGuild)).append(";")
                p.append((if (xpMount == 0L) "" else xpMount)).append(";")
                p.append(drops).append(";") // Drop
                p.append((if (winKamas == 0) "" else winKamas)).append("|")
                gains.put(i.getId(), p)
            } else {
                // Si es un neutro, no se gana de puntos
                var winH = 0
                var winD = 0

                if (this.getType() == Constant.FIGHT_TYPE_AGRESSION) {
                    if (i.isInvocation() || i.isPrisme() || i.isMob() || i.isDouble())
                        continue
                    if (this.getType() == Constant.FIGHT_TYPE_AGRESSION) {
                        if (getInit1().getPlayer()!!.get_align().toInt() != 0 && getInit0().getPlayer()!!.get_align().toInt() != 0) {
                            if (getInit1().getPlayer()!!.getAccount().currentIp.compareTo(getInit0().getPlayer()!!.getAccount().currentIp) != 0)
                                winH = Formulas.calculHonorWin(winners, loosers, i)
                            if (player!!.getDeshonor() > 0)
                                winD = -1
                        }
                    } else if (this.getType() == Constant.FIGHT_TYPE_CONQUETE)
                        winH = Formulas.calculHonorWin(winners, loosers, i)
                    if (player!!.get_align().toInt() != 0) {
                        if (player.get_honor() + winH < 0)
                            winH = -player.get_honor()
                        player.addHonor(winH)
                        player.setDeshonor(player.getDeshonor() + winD)
                    }

                    var maxHonor = World.world.getExpLevel(player.getGrade() + 1)!!.pvp
                    if (maxHonor == -1) maxHonor = World.world.getExpLevel(player.getGrade())!!.pvp
                    val temporary = StringBuilder()
                    temporary.append("2;").append(i.getId()).append(";").append(i.getPacketsName()).append(";").append(i.getLvl()).append(";0;").append((if (i.isDead()) "1" else "0")).append(";")
                    temporary.append(if (player.get_align().toInt() != Constant.ALIGNEMENT_NEUTRE) World.world.getExpLevel(player.getGrade())!!.pvp else 0).append(";")
                    temporary.append(player.get_honor()).append(";")
                    temporary.append(if (player.get_align().toInt() != Constant.ALIGNEMENT_NEUTRE) maxHonor else 0).append(";")
                    temporary.append(winH).append(";")
                    temporary.append(player.getGrade()).append(";")
                    temporary.append(player.getDeshonor()).append(";")
                    temporary.append(winD)
                    temporary.append(";")
                    temporary.append(if (stalk) "10275~" + quantity else "")
                    if(Config.INSTANCE.HEROIC && list != null) {
                        var value: String? = null
                        value = list.get(player)
                        if(value != null)
                            if(!value.isEmpty())
                                temporary.append(if (stalk) "," else "").append(value)
                    }
                    temporary.append(";").append(Formulas.getRandomValue(kamas!!.first, kamas.second)).append(";0;0;0;0|")
                    temporary.append(";;0;0;0;0;0|")
                    gains.put(i.getId(), temporary)
                } else if(this.getType() == Constant.FIGHT_TYPE_PVT) {
                  if(i.isCollector())
                  {
                      i.getCollector()!!.isDead = false
                  }
                } else if (this.getType() == Constant.FIGHT_TYPE_CONQUETE) {
                    if (player != null) {
                        if (player.get_honor() + winH < 0)
                            winH = -player.get_honor()
                        player.addHonor(winH)
                        if (player.getDeshonor() - winD < 0)
                            winD = 0
                        player.setDeshonor(player.getDeshonor() - winD)
                        var maxHonor = World.world.getExpLevel(player.getGrade() + 1)!!.pvp
                        if (maxHonor == -1)
                            maxHonor = World.world.getExpLevel(player.getGrade())!!.pvp
                        val temporary = StringBuilder()
                        temporary.append("2;").append(i.getId()).append(";").append(i.getPacketsName()).append(";").append(i.getLvl()).append(";0;").append((if (i.isDead()) "1" else "0")).append(";")
                        temporary.append(if (player.get_align().toInt() != Constant.ALIGNEMENT_NEUTRE) World.world.getExpLevel(player.getGrade())!!.pvp else 0).append(";")
                        temporary.append(player.get_honor()).append(";")
                        temporary.append(if (player.get_align().toInt() != Constant.ALIGNEMENT_NEUTRE) maxHonor else 0).append(";")
                        temporary.append(winH).append(";")
                        temporary.append(player.getGrade()).append(";")
                        temporary.append(player.getDeshonor()).append(";")
                        temporary.append(winD)
                        temporary.append(";;0;0;0;0;0|")
                        gains.put(i.getId(), temporary)
                    } else {
                        val prism = i.getPrism()
                        winH = winH * 5
                        if (prism!!.honor + winH < 0) winH = -prism.honor
                        winH *= 3
                        prism.addHonor(winH)
                        var maxHonor = World.world.getExpLevel(prism.level + 1)!!.pvp
                        if (maxHonor == -1)
                            maxHonor = World.world.getExpLevel(prism.level)!!.pvp
                        val temporary = StringBuilder()
                        temporary.append("2;").append(i.getId()).append(";").append(i.getPacketsName()).append(";").append(i.getLvl()).append(";0;").append((if (i.isDead()) "1" else "0")).append(";")
                        temporary.append(World.world.getExpLevel(prism.level)!!.pvp).append(";")
                        temporary.append(prism.honor).append(";")
                        temporary.append(maxHonor).append(";")
                        temporary.append(winH).append(";")
                        temporary.append(prism.level).append(";")
                        temporary.append("0;0;;0;0;0;0;0|")
                        gains.put(i.getId(), temporary)
                    }
                }
            }
        }

        Collections.shuffle(winners)
        val invoks: MutableMap<Int, Int> = HashMap()
        winners.stream().filter { i -> i.isInvocation() && i.getMob() != null }.filter { i -> i.getMob()!!.template.getId() == 285 }.forEach { i -> invoks.put(i.getId(), i.getInvocator()!!.getId()) }
        if (invoks != null && invoks.size > 0)
            for (entry in invoks.entries)
                winners = this.deplace(winners, entry.value, entry.key)
        winners.stream().filter { fighter -> !(fighter.isInvocation() && fighter.getMob() != null && fighter.getMob()!!.template.getId() != 285) }.filter { fighter -> !fighter.isDouble() && gains.get(fighter.getId()) != null }.forEach { fighter -> packet.append(gains.get(fighter.getId()).toString()) }
        /** Fin winner **/

        /** Looser **/
        for (i in loosers) {
            if(i.isInvocation() && i.getMob() != null && i.getMob()!!.template.getId() != 285)
                continue
            if(i.isDouble())
                continue
            val player = i.getPlayer()
            if (player != null && this.getType() != Constant.FIGHT_TYPE_CHALLENGE)
                player.calculTurnCandy()
            if (this.getType() != Constant.FIGHT_TYPE_AGRESSION && this.getType() != Constant.FIGHT_TYPE_CONQUETE) {
                val temporary = StringBuilder()
                if (i.getPdv() == 0 || i.hasLeft() || i.isDead())
                    temporary.append("0;").append(i.getId()).append(";").append(i.getPacketsName()).append(";").append(i.getLvl()).append(";0;1").append(";").append(i.xpString(";")).append(";;;;|")
                else
                    temporary.append("0;").append(i.getId()).append(";").append(i.getPacketsName()).append(";").append(i.getLvl()).append(";0;0").append(";").append(i.xpString(";")).append(";;;;|")
                packet.append(temporary)
            } else {
                // Si es un neutro, no se gana de puntos
                var winH = 0
                var winD = 0
                if (this.getType() == Constant.FIGHT_TYPE_AGRESSION) {
                    if (getInit1().getPlayer()!!.get_align().toInt() != 0 && getInit0().getPlayer()!!.get_align().toInt() != 0)
                        if (getInit1().getPlayer()!!.getAccount().currentIp.compareTo(getInit0().getPlayer()!!.getAccount().currentIp) != 0)
                            winH = Formulas.calculHonorWin(winners, loosers, i)
                    if (player == null)
                        continue
                    if (player.get_align().toInt() != 0) {
                        player.remHonor(if (player.get_honor() + winH < 0) -player.get_honor() else -winH)
                        if (player.getDeshonor() - winD < 0)
                            winD = 0
                        player.setDeshonor(player.getDeshonor() - winD)
                    }

                    var maxHonor = World.world.getExpLevel(player.getGrade() + 1)!!.pvp
                    if (maxHonor == -1)
                        maxHonor = World.world.getExpLevel(player.getGrade())!!.pvp
                    packet.append("0;").append(i.getId()).append(";").append(i.getPacketsName()).append(";").append(i.getLvl()).append(";0;").append((if (i.isDead()) "1" else "0")).append(";")
                    packet.append(if (player.get_align().toInt() != Constant.ALIGNEMENT_NEUTRE) World.world.getExpLevel(player.getGrade())!!.pvp else 0).append(";")
                    packet.append(player.get_honor()).append(";")
                    packet.append(if (player.get_align().toInt() != Constant.ALIGNEMENT_NEUTRE) maxHonor else 0).append(";")
                    packet.append(winH).append(";")
                    packet.append(player.getGrade()).append(";")
                    packet.append(player.getDeshonor()).append(";")
                    packet.append(winD)
                    packet.append(";;0;0;0;0;0|")
                } else if(this.getType() == Constant.FIGHT_TYPE_PVT) {
                    if(i.isCollector())
                    {
                        i.getCollector()!!.isDead = true
                    }
                } else if (this.getType() == Constant.FIGHT_TYPE_CONQUETE) {
                    winH = Formulas.calculHonorWin(winners, loosers, i)
                    if (player != null) {
                        winH = 0
                        if (player.getDeshonor() - winD < 0)
                            winD = 0
                        var maxHonor = World.world.getExpLevel(player.getGrade() + 1)!!.pvp
                        if (maxHonor == -1)
                            maxHonor = World.world.getExpLevel(player.getGrade())!!.pvp
                        player.setDeshonor(player.getDeshonor() - winD)
                        packet.append("0;").append(i.getId()).append(";").append(i.getPacketsName()).append(";").append(i.getLvl()).append(";0;").append((if (i.isDead()) "1" else "0")).append(";")
                        packet.append(if (player.get_align().toInt() != Constant.ALIGNEMENT_NEUTRE) World.world.getExpLevel(player.getGrade())!!.pvp else 0).append(";")
                        packet.append(player.get_honor()).append(";")
                        packet.append(if (player.get_align().toInt() != Constant.ALIGNEMENT_NEUTRE) maxHonor else 0).append(";")
                        packet.append(winH).append(";")
                        packet.append(player.getGrade()).append(";")
                        packet.append(player.getDeshonor()).append(";")
                        packet.append(winD)
                        packet.append(";;0;0;0;0;0|")
                    } else {
                        val prism = i.getPrism()
                        if (prism!!.honor + winH < 0)
                            winH = -prism.honor
                        var maxHonor = World.world.getExpLevel(prism.level + 1)!!.pvp
                        if (maxHonor == -1)
                            maxHonor = World.world.getExpLevel(prism.level)!!.pvp
                        prism.addHonor(winH)
                        packet.append("0;").append(i.getId()).append(";").append(i.getPacketsName()).append(";").append(i.getLvl()).append(";0;").append((if (i.isDead()) "1" else "0")).append(";")
                        packet.append(World.world.getExpLevel(prism.level)!!.pvp).append(";")
                        packet.append(prism.honor).append(";")
                        packet.append(maxHonor).append(";")
                        packet.append(winH).append(";")
                        packet.append(prism.level).append(";")
                        packet.append("0;0;;0;0;0;0;0|")
                    }
                }
            }
        }
        /** Fin Looser **/

        /** Respawn Hotomani **/
        if(getType() == Constant.FIGHT_TYPE_PVM){
            if(fightdifficulty == 4) {
                var playersWin = false
                for (i in winners) {
                    if (i.isInvocation() && i.getMob() != null && i.getMob()!!.template.getId() != 285)
                        continue
                    if (i.isDouble())
                        continue
                    if (i.getPlayer() != null) {
                        playersWin = true
                        break
                    }
                }

                if (playersWin) {
                    // La se hace repop un grupo hotomani
                    if (ArrayUtils.contains(Constant.HOTOMANI_MAPID, map!!.getId().toInt())) {
                        Hotomani.spawnGroupHotomani(map!!.getId())
                    }
                } else {
                    // La se hace repop el grupo hotomani
                    val group = this.getMobGroup()!!
                    if (ArrayUtils.contains(Constant.HOTOMANI_MAPID, map!!.getId().toInt())) {
                        Hotomani.spawnOldGroupHotomani(map!!.getId(), group)
                    }
                }
            }
        }
        /** Fin Respawn Hotomani **/

        if (Collector.getCollectorByMapId(getMap().getId()) != null && getType() == Constant.FIGHT_TYPE_PVM) {
            val collector = Collector.getCollectorByMapId(getMap().getId())!!
            val winxp = FormuleOfficiel.getXp(collector, winners, totalXP, nbbonus.toByte(), (if (getMobGroup() != null) getMobGroup()!!.getStarBonus() else 0), challXp, lvlMax, lvlMin, lvlLoosers, lvlWinners) / 10
            val winkamas = Math.floor(Formulas.getKamasWinPerco(kamas!!.first, kamas.second).toDouble()).toLong()
            collector.xp = collector.xp + winxp
            collector.kamas = collector.kamas + winkamas
            val guild = World.world.getGuild(collector.guildId)
            packet.append("5;").append(collector.id).append(";").append(collector.getFullName()).append(";").append(World.world.getGuild(collector.guildId).lvl).append(";0;")
            packet.append(guild.lvl).append(";")
            packet.append(guild.xp).append(";")
            packet.append("0").append(";")
            packet.append(World.world.getGuildXpMax(guild.lvl)).append(";")
            packet.append(";") // XpGagner
            packet.append(winxp).append(";") // XpGuilde
            packet.append(";") // Montura

            var drops = ""
            val temporary: ArrayList<Drop> = ArrayList(dropsPlayers)
            Collections.shuffle(temporary)
            val objectsWon: MutableMap<Int, Int> = HashMap()
            if (collector.getPodsTotal() < collector.getMaxPod()) {
                for (drop in temporary) {
                    val jet = java.lang.Double.parseDouble(formatter.format(Math.random() * 100).replace(',', '.'))
                            val chance = ((drop.getLocalPercent()).toInt() * (World.world.getGuild(collector.guildId).getStats(EffectConstant.STATS_ADD_PROS) / 100.0))
                    if (jet < chance) {
                        val objectTemplate = World.world.getObjTemplate(drop.getObjectId())
                        if (objectTemplate == null)
                            continue
                        var itsOk = false
                        var unique = false
                        when (drop.getAction()) {
                            -2 -> {
                                unique = true
                                itsOk = true
                            }
                            -1 -> {
                                itsOk = true
                            }
                            1 -> {

                            }
                            2 -> {
                                for (id in java.util.regex.Pattern.compile(",").split(drop.getCondition()))
                                    if (id.equals(getMap().getId().toString() + ""))
                                        itsOk = true
                            }
                            3 -> {
                                if (this.getMapOld().getSubArea() == null)
                                    break
                                when (drop.getCondition()) {
                                    "0" -> {
                                        if (this.getMapOld().getSubArea()!!.alignement == 2)
                                            itsOk = true
                                    }
                                    "1" -> {
                                        if (this.getMapOld().getSubArea()!!.alignement == 1)
                                            itsOk = true
                                    }
                                    "2" -> {
                                        if (this.getMapOld().getSubArea()!!.alignement == 2)
                                            itsOk = true
                                    }
                                    "3" -> {
                                        if (this.getMapOld().getSubArea()!!.alignement == 3)
                                            itsOk = true
                                    }
                                    else -> {
                                        itsOk = true
                                    }
                                }

                            }
                            4 -> {
                                if (objectTemplate.getId() == 2553)//Gran boulet
                                    itsOk = true
                            }
                            5 -> {
                                itsOk = false
                            }
                            6, 7 -> {

                            }
                            else -> {
                                itsOk = true
                            }
                        }

                        if (itsOk) {
                            objectsWon.put(objectTemplate.getId(), (if (objectsWon.get(objectTemplate.getId()) == null) 0 else objectsWon.get(objectTemplate.getId())!!) + 1)
                            if (unique)
                                dropsPlayers.remove(drop)
                        }
                    }
                }

                for (entry in objectsWon.entries) {
                    val objectTemplate = World.world.getObjTemplate(entry.key)
                    if (objectTemplate == null || collector.getPodsTotal() + objectTemplate.getPod() * entry.value >= collector.getMaxPod())
                        continue
                    if (drops.length > 0) drops += ","
                    drops += entry.key.toString() + "~" + entry.value
                    val newObj = World.world.getObjTemplate(objectTemplate.getId())!!.createNewItemWithoutDuplication(collector.objects.values, entry.value, false)
                    if (newObj != null && collector.objects.get(newObj.getGuid()) == null) {
                        if (collector.addObjet(newObj))
                            World.world.addGameObject(newObj,true)
                    }
                }
            }
            packet.append(drops).append(";") // Drop
            packet.append(winkamas).append("|")
            Database.getDynamics().collectorData.update(collector)
        }
        return packet.toString()
    } catch (e: Exception) {
        log.error("Error en getGE", e)
        logger.error("Error cuando el servidor iba a enviar el paquete 'GE' : " + e.message + " " + e.localizedMessage)
        if (Logging.USE_LOG)
            Logging.getInstance().write("Error", "Send fail : GE " + e.message + " " + e.localizedMessage )
        //println("Error cuando el servidor iba a enviar el paquete 'GE' : " + e.message + " " + e.localizedMessage)
    }
    return ""
}
