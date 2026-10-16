package client

import client.other.Stats
import common.SocketManager
import database.Database
import feature.dualclass.DualClassManager
import feature.modernclass.ModernClassRegistry
import fight.spells.EffectConstant
import game.GameServer
import game.world.World
import java.util.*
import kernel.Constant
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("client.Player")

// Trasladado de `Player` en el sprint S05b: extensiones con el cuerpo original (ver `tools/audit/s05b`).

fun Player.parseStatsParcho(): String {
    var parcho = ""
    for (i in statsParcho.getEffects().entries) {
        var value = i.value
        if(value > 101){
            value = 101
        }

        parcho += if (parcho.isEmpty()) i.key.toString() + "," + value else ";" + i.key + "," + value
    }

    return parcho
}

fun Player.setRoleplayBuff(id: Int) {
    var objTemplate = 0
    when ((id).toInt()) {
        10673 -> {
            objTemplate = 10844
        }
        10669 -> {
            objTemplate = 10681
        }
    }
    if (objTemplate == 0)
        return
    if (getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null) {
        val guid = getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)!!.getGuid()
        SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, guid)
        this.deleteItem(guid)
    }

    val obj = (World.world.getObjTemplate(objTemplate)!!.createNewRoleplayBuff())!!
    this.addObjet(obj, false)
    World.world.addGameObject(obj, true)
    SocketManager.GAME_SEND_ALTER_GM_PACKET(this.getCurMap(), this)
    SocketManager.GAME_SEND_Ow_PACKET(this)
    SocketManager.GAME_SEND_STATS_PACKET(this)
    Database.getStatics().playerData.update(this)
}

fun Player.setBenediction(id: Int) {
    if (getObjetByPos(Constant.ITEM_POS_BENEDICTION) != null) {
        val guid = getObjetByPos(Constant.ITEM_POS_BENEDICTION)!!.getGuid()
        SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, guid)
        this.deleteItem(guid)
    }
    if (id == 0) {
        SocketManager.GAME_SEND_ALTER_GM_PACKET(this.getCurMap(), this)
        return
    }
    var turn = 0
    when ((id).toInt()) {
        10682 -> {
            turn = 20
        }
        else -> {
            turn = 1
        }
    }

    val obj = (World.world.getObjTemplate(id)!!.createNewBenediction(turn))!!
    this.addObjet(obj, false)
    World.world.addGameObject(obj, true)
    SocketManager.GAME_SEND_ALTER_GM_PACKET(this.getCurMap(), this)
    SocketManager.GAME_SEND_Ow_PACKET(this)
    SocketManager.GAME_SEND_STATS_PACKET(this)
    Database.getStatics().playerData.update(this)
}

fun Player.setMalediction(id: Int) {
    var objTemplate = 0
    when ((id).toInt()) {
        10827 -> {
            objTemplate = 10838
        }
        else -> {
            objTemplate = id
        }
    }
    if (objTemplate == 0) {
        SocketManager.GAME_SEND_ALTER_GM_PACKET(this.getCurMap(), this)
        return
    }
    if (getObjetByPos(Constant.ITEM_POS_MALEDICTION) != null) {
        val guid = getObjetByPos(Constant.ITEM_POS_MALEDICTION)!!.getGuid()
        SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, guid)
        this.deleteItem(guid)
    }

    val obj = (World.world.getObjTemplate(objTemplate)!!.createNewMalediction())!!
    this.addObjet(obj, false)
    World.world.addGameObject(obj, true)
    if (this.getFight() != null) {
        SocketManager.GAME_SEND_ALTER_GM_PACKET(this.getCurMap(), this)
        SocketManager.GAME_SEND_Ow_PACKET(this)
        SocketManager.GAME_SEND_STATS_PACKET(this)
        Database.getStatics().playerData.update(this)
    }
}

fun Player.setMascotte(id: Int) {
    val currentFollower =getObjetByPos(Constant.ITEM_POS_PNJ_SUIVEUR)
    if(currentFollower!=null&&feature.frigost.quests.QuestFollowerTemplates.gfx(currentFollower.getTemplate().getId())>0)return
    if (getObjetByPos(Constant.ITEM_POS_PNJ_SUIVEUR) != null) {
        val guid = getObjetByPos(Constant.ITEM_POS_PNJ_SUIVEUR)!!.getGuid()
        SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, guid)
        this.deleteItem(guid)
    }
    if (id == 0) {
        SocketManager.GAME_SEND_ALTER_GM_PACKET(this.getCurMap(), this)
        return
    }

    val obj = World.world.getObjTemplate(id)!!.createNewFollowPnj(1)
    if (obj != null)
        if (this.addObjet(obj, false))
            World.world.addGameObject(obj, true)
    SocketManager.GAME_SEND_ALTER_GM_PACKET(this.getCurMap(), this)
    SocketManager.GAME_SEND_Ow_PACKET(this)
    SocketManager.GAME_SEND_STATS_PACKET(this)
    Database.getStatics().playerData.update(this)
}

fun Player.setCandy(id: Int) {
    if (getObjetByPos(Constant.ITEM_POS_BONBON) != null) {
        val guid = getObjetByPos(Constant.ITEM_POS_BONBON)!!.getGuid()
        SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, guid)
        this.deleteItem(guid)
    }
    var turn = 30
    when ((id).toInt()) {
        8948, 8949, 8950, 8951, 8952, 8953, 8954, 8955 -> {
            turn = 5
        }
        10665 -> {
            turn = 20
        }
        else -> {
            turn = 30
        }
    }

    val obj = (World.world.getObjTemplate(id)!!.createNewCandy(turn))!!
    this.addObjet(obj, false)
    World.world.addGameObject(obj, true)
    SocketManager.GAME_SEND_Ow_PACKET(this)
    SocketManager.GAME_SEND_STATS_PACKET(this)
    Database.getStatics().playerData.update(this)
}

fun Player.calculTurnCandy() {
    var obj = getObjetByPos(Constant.ITEM_POS_BONBON)
    if (obj != null) {
        obj.getStats().addOneStat(Constant.STATS_TURN, -1)
        if (obj.getStats().getEffect(Constant.STATS_TURN) <= 0) {
            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, obj.getGuid())
            this.deleteItem(obj.getGuid())
        } else {
            SocketManager.GAME_SEND_UPDATE_ITEM(this, obj)
        }
        Database.getStatics().objectData.update(obj)
    }
    obj = getObjetByPos(Constant.ITEM_POS_PNJ_SUIVEUR)
    if (obj != null) {
        obj.getStats().addOneStat(Constant.STATS_TURN, -1)
        if (obj.getStats().getEffect(Constant.STATS_TURN) <= 0) {
            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, obj.getGuid())
            this.deleteItem(obj.getGuid())
        } else {
            SocketManager.GAME_SEND_UPDATE_ITEM(this, obj)
        }
        Database.getStatics().objectData.update(obj)
    }
    obj = getObjetByPos(Constant.ITEM_POS_BENEDICTION)
    if (obj != null) {
        obj.getStats().addOneStat(Constant.STATS_TURN, -1)
        if (obj.getStats().getEffect(Constant.STATS_TURN) <= 0) {
            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, obj.getGuid())
            this.deleteItem(obj.getGuid())
        } else {
            SocketManager.GAME_SEND_UPDATE_ITEM(this, obj)
        }
        Database.getStatics().objectData.update(obj)
    }
    obj = getObjetByPos(Constant.ITEM_POS_MALEDICTION)
    if (obj != null) {
        obj.getStats().addOneStat(Constant.STATS_TURN, -1)
        if (obj.getStats().getEffect(Constant.STATS_TURN) <= 0) {
            gfxId = ModernClassRegistry.getPlayerGfxId(getClasse(), getSexe())
            if (this.getFight() == null)
                SocketManager.GAME_SEND_ALTER_GM_PACKET(getCurMap(), this)
            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, obj.getGuid())
            when ((obj.getTemplate().getId()).toInt()) {
                8169, 8170 -> {
                    unsetFullMorph()
                }
            }

            this.deleteItem(obj.getGuid())
        } else {
            SocketManager.GAME_SEND_UPDATE_ITEM(this, obj)
        }
        Database.getStatics().objectData.update(obj)
    }
    obj = getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)
    if (obj != null) {
        obj.getStats().addOneStat(Constant.STATS_TURN, -1)
        if (obj.getStats().getEffect(Constant.STATS_TURN) <= 0) {
            gfxId = ModernClassRegistry.getPlayerGfxId(getClasse(), getSexe())
            SocketManager.GAME_SEND_ALTER_GM_PACKET(getCurMap(), this)
            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, obj.getGuid())
            this.deleteItem(obj.getGuid())
        } else {
            SocketManager.GAME_SEND_UPDATE_ITEM(this, obj)
        }
        Database.getStatics().objectData.update(obj)
    }
}

fun Player.getStuffStats(): Stats {
    if (gladiaRun != null) return Stats()
    if (this.useStats) return Stats()
    var stats = Stats(false, null)
    val itemSetApplied: ArrayList<Int> = ArrayList()
    for (gameObject in this.getEquippedObjects()) {
        val position = (gameObject.getPosition()).toByte()
        if (position.toInt() != Constant.ITEM_POS_NO_EQUIPED) {
            if (position >= 35 && position <= 48)
                continue
            stats = Stats.cumulStat(stats, gameObject.getStats())
            val id = gameObject.getTemplate().getPanoId()
            if (id > 0 && !`object`.ClassSetBonus.isClassSet(id) && !itemSetApplied.contains(id)) {
                itemSetApplied.add(id)
                val objectSet = World.world.getItemSet(id)
                if (objectSet != null) {
                    stats = Stats.cumulStat(stats, objectSet.getBonusStatByItemNumb(this.getNumbEquipedItemOfPanoplie(id)))
                    if(objectSet.id ==166){
                        var NumOfPrimal = 0
                        for (Dofus in this.getEquippedObjects()) {
                            if (Dofus.getTemplate().getType() == Constant.ITEM_TYPE_DOFUS){
                                if(Dofus.getRarity() ==5)
                                    NumOfPrimal++
                            }
                        }
                        if(NumOfPrimal >= 3){
                            stats.addOneStat(EffectConstant.STATS_ADD_PM,1)
                            if(NumOfPrimal >= 6){
                                stats.addOneStat(EffectConstant.STATS_ADD_PA,1)
                            }
                        }
                    }
                }
            }
        }
    }

    stats = Stats.cumulStat(stats, `object`.ClassSetBonus.stats(`object`.ClassSetBonus.pieces(this)))
    if (this._mount != null && this._onMount)
        stats = Stats.cumulStat(stats, this._mount!!.getStats())
    return stats
}

fun Player.getBuffsStats(): Stats {
    val stats = Stats(false, null)
    if (this.fight != null)
        if (this.fight!!.getFighterByPerso(this) != null)
            for (entry in this.fight!!.getFighterByPerso(this)!!.getFightBuff())
                stats.addOneStat(entry.effectID, entry.fixvalue)
    for (entry in buffs.entries)
        stats.addOneStat(entry.value.effectID, entry.value.fixvalue)
    return stats
}

fun Player.getInitiative(): Int {
    if (!useStats ) {
        if(!this.isInvocControlable && !Constant.isInGladiatorDonjon(this.getCurMap().getId().toInt()) && this.getCurMap().getId().toInt()!=12277) {
            var fact = 4
            val maxPdv = this.maxPdv - 55
            val curPdv = this.curPdv - 55
            if (this.getClasse() == Constant.CLASS_SACRIEUR)
                fact = 8
            var coef = maxPdv / fact
            coef += getStuffStats().getEffect(EffectConstant.STATS_ADD_INIT)
            coef += getTotalStats().getEffect(EffectConstant.STATS_ADD_AGIL)
            coef += getTotalStats().getEffect(EffectConstant.STATS_ADD_CHAN)
            coef += getTotalStats().getEffect(EffectConstant.STATS_ADD_INTE)
            coef += getTotalStats().getEffect(EffectConstant.STATS_ADD_FORC)
            var init = 1
            if (maxPdv != 0)
                init = ((coef * ((curPdv).toDouble() / (maxPdv)))).toInt()
            if (init < 0)
                init = 0
            return init
        }
        else{
            return this.initiative
        }
    } else {
        return this.initiative
    }
}

fun Player.getTotalStats(): Stats {
    if (gladiaRun != null) return if (fight == null) gladiaStats!! else Stats.cumulStat(gladiaStats!!, getBuffsStats())
    var total = Stats(false, null)
    if (!useStats) {
        total = Stats.cumulStat(total, this.getStats())
        total = Stats.cumulStat(total, this.getStuffStats())
        total = Stats.cumulStat(total, this.getDonsStats())
        if (fight != null)
            total = Stats.cumulStat(total, this.getBuffsStats())
    } else {
        return newStatsMorph()
    }
    return total
}

fun Player.getDonsStats(): Stats {
    // Existing native stat-source slot; dedicated Prestige UI gives it an explicit identity.
    // Derived afresh: never capital, parchottage, item jets || persisted invested stats.
    return getPrestigeStats()
}

/** Explicit modern-invocación inheritance: getTotalStats includes pelea buffs even
 * when called through Fighter.getTotalStatsLessBuff on a player. */
fun Player.getTotalStatsWithoutFightBuffs(): Stats {
    if(gladiaRun!=null)return Stats.cumulStat(Stats(false,null),gladiaStats!!)
    if(useStats)return newStatsMorph()
    var total =Stats.cumulStat(Stats(false,null),getStats())
    total=Stats.cumulStat(total,getStuffStats())
    return Stats.cumulStat(total,getDonsStats())
}

fun Player.refreshLife(refresh: Boolean) {
    if(isGladiaRun()){regenTime=System.currentTimeMillis();return;}
    if (get_isClone())
        return
    val time = (System.currentTimeMillis() - regenTime)
    regenTime = System.currentTimeMillis()
    if (fight != null)
        return
    if (regenRate == 0)
        return
    if (this.curPdv > this.maxPdv) {
        this.curPdv = this.maxPdv - 1
        if (!refresh)
            SocketManager.GAME_SEND_STATS_PACKET(this)
        return
    }

    val diff = (time).toInt() / regenRate
    if (diff >= 10 && this.curPdv < this.maxPdv && regenRate == 500)
        SocketManager.send(this, "ILF" + diff)
    setPdv(this.curPdv + diff)
}

fun Player.get_pdvper(): Int {
    refreshLife(false)
    var pdvper = 100
    pdvper = (100 * this.curPdv) / this.maxPdv
    if (pdvper > 100)
        return 100
    return pdvper
}

fun Player.boostStatFixedCount(stat: Int, countVal: Int) {
    if (gladiaRun != null) return
    for (i in 0 until countVal) {
        var value = 0
        when ((stat).toInt()) {
            10 -> {
                value = this.getStats().getEffect(EffectConstant.STATS_ADD_FORC)
            }
            13 -> {
                value = this.getStats().getEffect(EffectConstant.STATS_ADD_CHAN)
            }
            14 -> {
                value = this.getStats().getEffect(EffectConstant.STATS_ADD_AGIL)
            }
            15 -> {
                value = this.getStats().getEffect(EffectConstant.STATS_ADD_INTE)
            }
        }
        val cout = Constant.getReqPtsToBoostStatsByClass(this.getClasse(), stat, value)
        if (cout <= _capital) {
            when ((stat).toInt()) {
                11 -> {
                    if (this.getClasse() != Constant.CLASS_SACRIEUR)
                        this.getStats().addOneStat(EffectConstant.STATS_ADD_VITA, 1)
                    else
                        this.getStats().addOneStat(EffectConstant.STATS_ADD_VITA, 2)
                }
                12 -> {
                    this.getStats().addOneStat(EffectConstant.STATS_ADD_SAGE, 1)
                }
                10 -> {
                    this.getStats().addOneStat(EffectConstant.STATS_ADD_FORC, 1)
                }
                13 -> {
                    this.getStats().addOneStat(EffectConstant.STATS_ADD_CHAN, 1)
                }
                14 -> {
                    this.getStats().addOneStat(EffectConstant.STATS_ADD_AGIL, 1)
                }
                15 -> {
                    this.getStats().addOneStat(EffectConstant.STATS_ADD_INTE, 1)
                }
                else -> {
                    return
                }
            }
            _capital -= cout
        }
    }
    SocketManager.GAME_SEND_STATS_PACKET(this)
    Database.getStatics().playerData.update(this)
}

fun Player.refreshStats() {
    if (gladiaRun != null) { maxPdv=Math.max(1,gladiaStats!!.getEffect(EffectConstant.STATS_ADD_VITA));curPdv=Math.min(curPdv,maxPdv);return; }
    val actPdvPer = (100 * (this.curPdv)).toDouble() / (this.maxPdv).toDouble()
    if (!useStats)
        this.maxPdv = (this.getLevel() - 1) * 5 + (50).toInt() + (getTotalStats().getEffect(EffectConstant.STATS_ADD_VITA)).toInt()
    if(_morphMode && (Constant.isInGladiatorDonjon(this.curMap!!.getId().toInt()) || this.getCurMap().getId().toInt() == 12277))
        this.maxPdv = getTotalStats().getEffect(EffectConstant.STATS_ADD_VITA)
    this.curPdv = (Math.round(maxPdv * actPdvPer / 100)).toInt()
}

fun Player.levelUp(send: Boolean, addXp: Boolean): Boolean {
    return synchronized(this) {
        if (this.getLevel() >= Math.min(200, World.world.getExpLevelSize()))
            return false
        this.level++
        _capital += 5
        _spellPts++
        this.maxPdv += 5
        this.setPdv(this.getMaxPdv())
        if (this.getLevel() == 100)
            this.getStats().addOneStat(EffectConstant.STATS_ADD_PA, 1)
        if (this.getLevel() == 200)
            this.getStats().addOneStat(EffectConstant.STATS_ADD_PM, 1)
        Constant.onLevelUpSpells(this, this.getLevel())
        DualClassManager.INSTANCE.onLevelUp(this, this.getLevel())
        if (addXp)
            this.exp = World.world.getExpLevel(this.getLevel())!!.perso
        if (send && isOnline) {
            SocketManager.GAME_SEND_STATS_PACKET(this)
            SocketManager.GAME_SEND_SPELL_LIST(this)
        }
        if(this.getCurMap().getId().toInt() == 13000 && this.level >= 150){
            this.sendMessage("Has alcanzado el nivel máximo para permanecer en este mapa")
            this.teleport((7411).toShort(), 311)
        }

        feature.achievements.AchievementRuntime.snapshot(this)
        return true

    }
}

fun Player.addXp(winxp: Long): Boolean {
    return synchronized(this) {
        var up = false
        this.exp = Math.addExact(this.exp, winxp)
        while (this.getExp() >= World.world.getPersoXpMax(this.getLevel()) && this.getLevel() < Math.min(200, World.world.getExpLevelSize())) {
            up = levelUp(true, false)
        }
        feature.prestige.PrestigeRuntime.reconcile(this)
        if (isOnline) {
            if (up) {
                SocketManager.GAME_SEND_NEW_LVL_PACKET(account!!.gameClient!!, this.getLevel())
            }
            //SocketManager.ENVIAR_Ak_KAMAS_PDV_EXP_PJ(this)
            SocketManager.GAME_SEND_STATS_PACKET(this)
        }
        return up

    }
}

fun Player.levelUpIncarnations(send: Boolean, addXp: Boolean): Boolean {
    var level = this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.STATS_NIVEAU)!!
    if (level == 50)
        return false
    level++
    this.setPdv(this.getMaxPdv())
    SocketManager.GAME_SEND_STATS_PACKET(this)
    when ((level).toInt()) {
        10, 20, 30, 40, 50 -> {
            boostSpellIncarnation()
        }
    }

    if (send && isOnline) {
        SocketManager.GAME_SEND_STATS_PACKET(this)
        SocketManager.GAME_SEND_SPELL_LIST(this)
    }

    this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().clear()
    this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().put(Constant.STATS_NIVEAU, level)
    this.getObjetByPos(Constant.ITEM_POS_ARME)
    SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(this, this.getObjetByPos(Constant.ITEM_POS_ARME)!!)
    return true
}

fun Player.addXpIncarnations(winxp: Long): Boolean {
    var up = false
    var level = this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.STATS_NIVEAU)!!
    var exp = this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.ERR_STATS_XP)!!
    exp += winxp.toInt()
    if ((Constant.isBanditsWeapon(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId()))){
        while (exp >= World.world.getBanditsXpMax(level) && level < 50) {
            up = levelUpIncarnations(true, false)
            level = this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.STATS_NIVEAU)!!
        }
    } else if ((Constant.isTourmenteurWeapon(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId()))){
        while (exp >= World.world.getTourmenteursXpMax(level) && level < 50) {
            up = levelUpIncarnations(true, false)
            level = this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.STATS_NIVEAU)!!
        }
    }
    if (isOnline)
        SocketManager.GAME_SEND_STATS_PACKET(this)
    level = this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.STATS_NIVEAU)!!
    this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().clear()
    this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().put(Constant.STATS_NIVEAU, level)
    this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().put(Constant.ERR_STATS_XP, (exp))!!.toInt()
    return up
}

fun Player.Restat_Stats(resetParcho: Boolean) {
    try {
        getStats().addOneStat(125, -getStats().getEffect(125))
        getStats().addOneStat(124, -getStats().getEffect(124))
        getStats().addOneStat(118, -getStats().getEffect(118))
        getStats().addOneStat(123, -getStats().getEffect(123))
        getStats().addOneStat(119, -getStats().getEffect(119))
        getStats().addOneStat(126, -getStats().getEffect(126))
        addCapital((getLevel() - 1) * 5 - get_capital())
        if(resetParcho) {
            getStatsParcho().getEffects().clear()
        } else {
            // Los características de base contienen également la parte acquise por parchotage.
            // Esta parte es réinjectée después de la remise a zéro desde el seguimiento persistant del parchotage.
            getStats().addOneStat(125, getStatsParcho().getEffect(125))
            getStats().addOneStat(124, getStatsParcho().getEffect(124))
            getStats().addOneStat(118, getStatsParcho().getEffect(118))
            getStats().addOneStat(123, getStatsParcho().getEffect(123))
            getStats().addOneStat(119, getStatsParcho().getEffect(119))
            getStats().addOneStat(126, getStatsParcho().getEffect(126))
        }
        SocketManager.GAME_SEND_STATS_PACKET(this)
    } catch (e: Exception) {
        log.error("Error en Restat_Stats", e)
        GameServer.a(e.message!!)
    }
}

fun Player.boostStat(stat: Int, capital: Boolean) {
    if (gladiaRun != null) return
    var value = 0
    when ((stat).toInt()) {
        10 -> {
            value = this.getStats().getEffect(EffectConstant.STATS_ADD_FORC)
        }
        13 -> {
            value = this.getStats().getEffect(EffectConstant.STATS_ADD_CHAN)
        }
        14 -> {
            value = this.getStats().getEffect(EffectConstant.STATS_ADD_AGIL)
        }
        15 -> {
            value = this.getStats().getEffect(EffectConstant.STATS_ADD_INTE)
        }
    }
    var cout = Constant.getReqPtsToBoostStatsByClass(this.getClasse(), stat, value)
    if (!capital)
        cout = 0
    if (cout <= _capital) {
        when ((stat).toInt()) {
            11 -> {
                if (this.getClasse() != Constant.CLASS_SACRIEUR)
                    this.getStats().addOneStat(EffectConstant.STATS_ADD_VITA, 1)
                else
                    this.getStats().addOneStat(EffectConstant.STATS_ADD_VITA,if (capital) 2 else 1)
            }
            12 -> {
                this.getStats().addOneStat(EffectConstant.STATS_ADD_SAGE, 1)
            }
            10 -> {
                this.getStats().addOneStat(EffectConstant.STATS_ADD_FORC, 1)
            }
            13 -> {
                this.getStats().addOneStat(EffectConstant.STATS_ADD_CHAN, 1)
            }
            14 -> {
                this.getStats().addOneStat(EffectConstant.STATS_ADD_AGIL, 1)
            }
            15 -> {
                this.getStats().addOneStat(EffectConstant.STATS_ADD_INTE, 1)
            }
            else -> {
                return
            }
        }
        _capital -= cout
        SocketManager.GAME_SEND_STATS_PACKET(this)
        Database.getStatics().playerData.update(this)
    }
}

fun Player.boostStats2(type: Int, pointsRequested: Int) {
    if (gladiaRun != null) return
    // Client 1.43.7 envoie "AB<statID>|<nbStatsVoulus>" (cf. AS2 Account.boost).
    // pointsRequested = número de PUNTOS DE STAT a añadir, no presupuesto de capital.
    // El servidor gasto el coste correspondiente y añade el bueno número de stats,
    // en tenant cuenta de rellanos (1:1 → 2:1 → 3:1 …).
    if (this.getMorphMode()) {
        this.sendMessage("¡Estás encarnado, no puedes añadirte puntos de característica!")
        return
    }
    if (_capital <= 0 || pointsRequested <= 0) {
        return
    }
    var statID: Int = 0
    when ((type).toInt()) {
        10 -> statID = EffectConstant.STATS_ADD_FORC
        11 -> statID = EffectConstant.STATS_ADD_VITA
        12 -> statID = EffectConstant.STATS_ADD_SAGE
        13 -> statID = EffectConstant.STATS_ADD_CHAN
        14 -> statID = EffectConstant.STATS_ADD_AGIL
        15 -> statID = EffectConstant.STATS_ADD_INTE
        else -> return
    }

    var mod = false
    var totalAdded = 0
    while (totalAdded < pointsRequested) {
        val valorStat = this.stats!!.getEffect(statID)
        val boost = classeinit!!.getBoostStat(statID, valorStat)
        if (_capital < boost.cost) break // más bastante de capital para el rellano siguiente
        _capital -= boost.cost
        this.getStats().addOneStat(statID, boost.puntos)
        totalAdded += boost.puntos
        mod = true
    }

    if (statID == EffectConstant.STATS_ADD_VITA) refreshLife(true)
    if (mod) {
        SocketManager.GAME_SEND_STATS_PACKET(this)
        Database.getStatics().playerData.update(this)
    }
}

fun Player.restat() {
    this.getStatsParcho().getMap().clear()
    this.getStats().addOneStat(125,-this.getStats().getEffect(125))
    this.getStats().addOneStat(124,-this.getStats().getEffect(124))
    this.getStats().addOneStat(118,-this.getStats().getEffect(118))
    this.getStats().addOneStat(123,-this.getStats().getEffect(123))
    this.getStats().addOneStat(119,-this.getStats().getEffect(119))
    this.getStats().addOneStat(126,-this.getStats().getEffect(126))
    this.addCapital((this.getLevel() - 1) * 5 - this.get_capital())
    SocketManager.GAME_SEND_STATS_PACKET(this)
    SocketManager.GAME_SEND_Im_PACKET(this,"023;" + (this.getLevel() * 5 - 5))
}
