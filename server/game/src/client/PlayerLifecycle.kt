package client

import area.map.labyrinth.Minotoror
import area.map.labyrinth.PigDragon
import client.Player.Companion.getCompiledEmote
import common.SocketManager
import database.Database
import entity.Collector
import event.EventManager
import feature.modernclass.ModernClassRegistry
import game.action.ExchangeAction
import game.world.World
import java.text.SimpleDateFormat
import java.util.*
import java.util.concurrent.TimeUnit
import java.util.regex.Pattern
import job.DemonisJobs
import job.JobAction
import job.JobStat
import kernel.Config
import kernel.Constant
import kernel.Logging
import kernel.Main
import kernel.Reboot
import other.Dopeul
import util.TimerWaiter

// Trasladado de `Player` en el sprint S05b: extensiones con el cuerpo original (ver `tools/audit/s05b`).

fun Player.OnJoinGame() {
    if(!feature.hdv.HdvSaleRuntime.recover(this))return
    val account = this.account!!
    account.currentPlayer = this
    this.setOnline(true)
    if (account.gameClient == null)
        return

    val client = account.gameClient
    if(!feature.gladiatrool.GladiaRuntime.login(this))return
    feature.telemetry.PlaySessions.start(this)
    feature.donations.Donations.onJoin(this)
    feature.league.League.onJoin(this) // Sprint 45: R, C y L de la liga.
    if (this.isShowSeller()) {
        this.setShowSeller(false)
        World.world.removeSeller(this.getId(), this.getCurMap().getId())
        SocketManager.GAME_SEND_ALTER_GM_PACKET(this.getCurMap(), this)
    }

    if (this._mount != null)
        SocketManager.GAME_SEND_Re_PACKET(this, "+", this._mount!!)
    if (ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe()) != this.getGfxId())
        this.send("AR3K")
    SocketManager.GAME_SEND_Rx_PACKET(this)
    // Upstream 1.8.102 (Player.java:2418).
    this.send("YRC1|" + feature.runeshield.RuneShieldSystem.config().colorMode + "|" + feature.runeshield.RuneShieldSystem.config().enabled)
    SocketManager.GAME_SEND_ASK(client!!, this)
    for (a in 1 until World.world.getItemSetNumber())
        if (this.getNumbEquipedItemOfPanoplie(a) != 0)
            SocketManager.GAME_SEND_OS_PACKET(this, a)
    if (this.fight != null) SocketManager.send(this, "ILF0")
    else SocketManager.send(this, "ILS2000")
    if (this._metiers.size > 0) {
        val list: ArrayList<JobStat> = ArrayList()
        list.addAll(this._metiers.values)
        //paquete JS
        SocketManager.GAME_SEND_JS_PACKET(this, list)
        //paquete JX
        SocketManager.GAME_SEND_JX_PACKET(this, list)
        //Paquete JO (Oficio Opción)
        SocketManager.GAME_SEND_JO_PACKET(this, list)
        val obj = getObjetByPos(Constant.ITEM_POS_ARME)
        if (obj != null)
            for (sm in list)
                if (sm.template.isValidTool(obj.getTemplate().getId()))
                    SocketManager.GAME_SEND_OT_PACKET(account.gameClient!!, sm.template.id)
    }

    SocketManager.GAME_SEND_ALIGNEMENT(client, _align.toInt())
    SocketManager.GAME_SEND_ADD_CANAL(client, _canaux + "^" + (if (this.getGroupe() != null) "@" else ""))
    if (_guildMember != null)
        SocketManager.GAME_SEND_gS_PACKET(this, _guildMember!!)
    SocketManager.GAME_SEND_ZONE_ALLIGN_STATUT(client)
    SocketManager.GAME_SEND_EMOTE_LIST(this, getCompiledEmote(this.emotes))
    SocketManager.GAME_SEND_RESTRICTIONS(client)
    SocketManager.GAME_SEND_Ow_PACKET(this)
    SocketManager.GAME_SEND_SEE_FRIEND_CONNEXION(client, _showFriendConnection)
    SocketManager.GAME_SEND_SPELL_LIST(this)
    account.sendOnline()
    //Mensajes de bienvenida
    SocketManager.GAME_SEND_Im_PACKET(this, "189")
    if (!account.lastConnectionDate.equals("") && !account.lastIP.equals(""))
        SocketManager.GAME_SEND_Im_PACKET(this, "0152;" + account.lastConnectionDate + "~" + account.lastIP)
    SocketManager.GAME_SEND_Im_PACKET(this, "0153;" + account.currentIp)
    account.lastIP = account.currentIp
    //Posta a día del lastConnectionDate
    val actDate = Date()
    var dateFormat = SimpleDateFormat("dd")
    val jour = dateFormat.format(actDate)
    dateFormat = SimpleDateFormat("MM")
    val mois = dateFormat.format(actDate)
    dateFormat = SimpleDateFormat("yyyy")
    val annee = dateFormat.format(actDate)
    dateFormat = SimpleDateFormat("HH")
    val heure = dateFormat.format(actDate)
    dateFormat = SimpleDateFormat("mm")
    val min = dateFormat.format(actDate)
    account.lastConnectionDate = annee + "~" + mois + "~" + jour + "~" + heure + "~" + min
    if (_guildMember != null)
        _guildMember!!.lastCo = annee + "~" + mois + "~" + jour + "~" + heure + "~" + min
    //Cartelería de prismas
    World.world.showPrismes(this)
    //Actualisation en la DB
    Database.getStatics().accountData.updateLastConnection(account)
    if (!Config.INSTANCE.startMessage.equals(""))//Si el motd es notifié
        SocketManager.GAME_SEND_MESSAGE(this, Config.INSTANCE.startMessage!!)
    for (`object` in this.objects.values) {
        if (`object`.getTemplate().getType() == Constant.ITEM_TYPE_FAMILIER) {
            val p = World.world.getPetsEntry(`object`.getGuid())
            val pets = World.world.getPets(`object`.getTemplate().getId())
            if (p == null || pets == null) {
                if (p != null && p.pdv > 0)
                    SocketManager.GAME_SEND_Im_PACKET(this, "025")
                continue
            }
            if (pets.type == 0 || pets.type == 1 || pets.type == -1)
                continue
            p.updatePets(this, java.util.regex.Pattern.compile(",").split(pets.gap)[1].toInt())
        } else if (`object`.getTemplate().getId() == 10207) {
            var date = `object`.getTxtStat().get(Constant.STATS_DATE)
            if (date != null) {
                if (date.contains("#")) {
                    date = java.util.regex.Pattern.compile("#").split(date)[3]
                }
                if (System.currentTimeMillis() - (date).toLong() > 604800000) {
                    `object`.getTxtStat().clear()
                    `object`.getTxtStat().putAll(Dopeul.generateStatsTrousseau())
                    SocketManager.GAME_SEND_UPDATE_ITEM(this, `object`)
                }
            }
        }
    }

    if (_morphMode && !isGladiaRun())
        setFullMorph(_morphId, true, true)
    if (Config.INSTANCE.AUTO_REBOOT)
        this.send(Reboot.toStr())
    if(Main.INSTANCE.fightAsBlocked)
        this.sendServerMessage("No puedes luchar hasta nueva orden.")
    val manager = EventManager.getInstance()
    if(manager.getCurrentEvent() != null && manager.state == EventManager.State.PROCESSED)
        this.sendMessage("(<b>Info</b>) : El evento '" + manager.getCurrentEvent()!!.getName() + "' ha comenzado, inscríbete con <b>.event</b>.")
    //this.checkVote()
    SocketManager.GAME_SEND_SETS_PACKET(this)
    World.world.logger.info("El jugador " + this.getName() + " se ha conectado.")
    if(this.needRestat.toInt() ==1){
        this.Restat_Stats(true)
        this.needRestat = 0
        Database.getStatics().playerData.update(this)
        SocketManager.GAME_SEND_MESSAGE(this, "Tras una actualización, tus características han sido reiniciadas. No olvides recolocarlas", "2997F1")
    }

    if (this.getCurMap().getSubArea() != null) {
        if (this.getCurMap().getSubArea()!!.id == 319 || this.getCurMap().getSubArea()!!.id == 210)
            TimerWaiter.addNext({ Minotoror.sendPacketMap(this) }, 3, TimeUnit.SECONDS)
        else if (this.getCurMap().getSubArea()!!.id == 200)
            TimerWaiter.addNext({ PigDragon.sendPacketMap(this) }, 3, TimeUnit.SECONDS)
    }

    if(this.getCurMap().getId().toInt() == 13000 && this.level >= 150){
        this.sendMessage("Has alcanzado el nivel máximo para permanecer en este mapa")
        this.teleport((7411).toShort(), 311)
    }

    // permet de géré si le joueurs était en gladia et qu'il n'a pas choisi son (tonique).toInt() et qu'il s'est déconnecté et ou le serveur a rédémarrer
    if(!feature.gladiatrool.GladiaRuntime.enabled() && Constant.isInGladiatorDonjon(this.getCurMap().getId().toInt())){
        val palier = Constant.getPalierByNewMap(this.getCurMap().getId().toInt())
        val toniquePos = 64 + palier
        // Si él no tenía elegido su tonique
        if(this.getObjetByPos(toniquePos) == null ) {
            // Si se lui tenía ya proposé de tonique
            if(this.lastTonicPacket !== "")
                SocketManager.send(this, this.lastTonicPacket)
            else // si no se en crear de nuevos
                SocketManager.GAME_SEND_wr(this,palier)
        }
    }

    if (this.getEnergy() == 0) this.setGhost()
    if(!feature.hdv.HdvSaleRuntime.recover(this))return
    feature.frigost.quests.FrigostQuestRuntime.join(this)
    if(feature.frigost.quests.QuestPersistenceFence.unsafe(this.getId()))return
    feature.achievements.AchievementRuntime.join(this)
    if (!feature.achievements.AchievementRuntime.allowSave(this)) return
    synchronized (this) {
        // Recompensa recovery may have committed native XP before a crash. Resume once from the persisted ledger.
        feature.prestige.PrestigeRuntime.reconcile(this)
        Database.getStatics().playerData.update(this)
    }
    feature.prestige.PrestigeRuntime.send(this, true)
}

fun Player.checkVote() {
    val IP = this.getAccount().lastIP
    val now = System.currentTimeMillis() / 1000
    var vote = true
    for (account in World.world.getAccounts()) {
        if (account != null && account.lastVoteIP != null && !account.lastVoteIP.equals("", ignoreCase = true)) {
            if (account.lastVoteIP.equals(IP, ignoreCase = true)) {
                if ((account.heureVote + 3600 * 3) > now) {
                    vote = false
                    break
                }
            }
        }
    }

   // if (vote) this.send("Im116;<b>Server</b>~" + Lang.get(this, 13))
}

fun Player.banAccount() {
    val days = 0
    if (this == null) {
        if (Logging.USE_LOG) {
            Logging.getInstance().write("BanFail", "El jugador no ha sido encontrado para ban UseFaille")
        }
        return
    }

    if (this.getAccount() == null)
        Database.getStatics().accountData.load(this.getAccID())
    if (this.getAccount() == null) {
        if (Logging.USE_LOG) {
            Logging.getInstance().write("BanFail", "La cuenta del jugador no ha sido encontrada para ban UseFaille")
        }
        return
    }

    this.getAccount().banned = true
    Database.getStatics().accountData.updateBannedTime(this.getAccount(), (System.currentTimeMillis() + 86400000) * days)
    if (this.getGameClient() != null)
        this.getGameClient().kick()
}

fun Player.disconnectInFight() {
    //Si en grupo
    if (getParty() != null)
        getParty()?.leave(this)
    resetVars()
    Database.getStatics().playerData.update(this)
    set_isClone(true)
    World.world.unloadPerso(this.getId())
}

fun Player.resetVars() {
    cancelHarvest()
    if (this.getExchangeAction() != null) {
        if (this.getExchangeAction().value is JobAction && ((this.getExchangeAction().value as JobAction)).getJobCraft() != null)
            ((this.getExchangeAction().value as JobAction)).getJobCraft().jobAction.broke = true
        this.setExchangeAction(null)
    }
    this._curJobAction = null
    doAction = false
    this.setGameAction(null)
    away = false
    _emoteActive = 0
    fight = null
    duelId = 0
    ready = false
    party = null
    _inviting = 0
    sitted = false
    _onMount = false
    _isClone = false
    _isAbsent = false
    _isInvisible = false
    follower.clear()
    follow = null
    _curHouse = null
    isGhost = false
    _livreArti = false
    _spec = false
    afterFight = false
}

fun Player.die(type: Byte, id: Long) {
    ArrayList(this.getItems().values).stream().filter { `object` -> `object` != null }.forEach { `object` -> this.removeItem(`object`.getGuid(), `object`.getQuantity(), true, false) }
    this.setFuneral()
    //this.deathCount++
    this.deadType = (type).toByte()
    this.killByTypeId = id
}

fun Player.revive() {
    val revive = Database.getStatics().playerData.canRevive(this)
    if(revive.toInt() == 1) {
        this.curMap = World.world.getMap(7411.toShort())
        this.curCell = World.world.getMap((7411).toShort())!!.getCase(311)
    } else {
        this.getStats().addOneStat(125, -this.getStats().getEffect(125))
        this.getStats().addOneStat(124, -this.getStats().getEffect(124))
        this.getStats().addOneStat(118, -this.getStats().getEffect(118))
        this.getStats().addOneStat(123, -this.getStats().getEffect(123))
        this.getStats().addOneStat(119, -this.getStats().getEffect(119))
        this.getStats().addOneStat(126, -this.getStats().getEffect(126))
        this.addCapital((this.getLevel() - 1) * 5 - this.get_capital())
        this.getStatsParcho().getEffects().clear()
        this._sorts = Constant.getStartSorts(classe)
        this._sortsPlaces = Constant.getStartSortsPlaces(classe)
        this.level = 1
        this.exp = 0
        this.curMap = World.world.getMap(Constant.getStartMap(ModernClassRegistry.getVisualFallbackClassId(this.classe)))
        this.curCell = this.curMap!!.getCase(Constant.getStartCell(ModernClassRegistry.getVisualFallbackClassId(this.classe)))
    }
    this._honor = 0
    this._deshonor = 0
    this._align = 0
    this.kamas = 0
    this._metiers.clear()
    job.DemonisJobs.ensureAll(this)
    if(this._mount != null) {
        for (gameObject in this._mount!!.getObjects().values)
            World.world.removeGameObject(gameObject.getGuid())
        this._mount!!.getObjects().clear()
        this.setMount(null)
        this.setMountGiveXp(0)
    }
    this.isGhost = false
    this.dead = 0
    this.setEnergy(10000)
    this.setGfxId(ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe()))
    this.setCanAggro(true)
    this.setAway(false)
    this.setSpeed(0)
    Database.getStatics().playerData.setRevive(this)
}

fun Player.setFuneral() {
    this.dead = 1
    this.deadTime = System.currentTimeMillis()
    this.setEnergy(-1)
    if (this.isOnMount())
        this.toogleOnMount()
    if (this.get_orientation() == 2) {
        this.set_orientation(1)
        SocketManager.GAME_SEND_eD_PACKET_TO_MAP(this.getCurMap(), this.getId().toLong(), 1)
    }
    this.setGfxId(ModernClassRegistry.getClassGfxId(this.getClasse(), 3))
    SocketManager.send(this, "AR3K") //Block el orientación
    SocketManager.send(this, "M112") //T'es mort!! t'es mort!! Mouhhahahahahaaaarg
    SocketManager.GAME_SEND_ALTER_GM_PACKET(getCurMap(), this)
}

fun Player.setGhost() {
    if (isOnMount())
        toogleOnMount()
    if(Config.INSTANCE.HEROIC) {
        this.setGfxId(ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe()))
        this.send("GO")
        return
    }
    if(this.getEnergy() != 0)
        Constant.tpCim(this.getCurMap().getSubArea()!!.area!!.id, this)
    this.dead = 0
    this.isGhost = true
    this.setEnergy(0)
    setGfxId(8004)
    setCanAggro(false)
    setAway(true)
    setSpeed(-40)
    this.regenRate = 0
    SocketManager.send(this, "IH" + Constant.ALL_PHOENIX)
}

fun Player.setAlive() {
    if (!this.isGhost)
        return
    this.isGhost = false
    this.dead = 0
    this.setEnergy(1000)
    this.setPdv(1)
    this.setGfxId(ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe()))
    this.setCanAggro(true)
    this.setAway(false)
    this.setSpeed(0)
    SocketManager.GAME_SEND_MESSAGE(this, "Has ganado <b>1000</b> puntos de energía.", "009900")
    SocketManager.GAME_SEND_STATS_PACKET(this)
    SocketManager.GAME_SEND_ALTER_GM_PACKET(this.curMap!!, this)
    SocketManager.send(this, "IH")
    SocketManager.send(this, "AR6bk") //Block el orientación
}

fun Player.castEndFightAction(): Boolean {
    if(this.endFightAction != null) {
        this.endFightAction!!.apply(this, null, -1, -1)
        this.endFightAction = null
    } else
        return true
    return false
}

fun Player.DialogTimer() {
    TimerWaiter.addNext( {
        if (this.getExchangeAction() == null || this.getExchangeAction().type != ExchangeAction.TRADING_WITH_COLLECTOR)
            return@addNext
        if ((this.getExchangeAction().value as Int) != 0) {
            val collector = World.world.getCollector((this.getExchangeAction().value as Int))
            if (collector == null)
                return@addNext
            collector.reloadTimer()
            for (z in World.world.getGuild(collector.guildId).getPlayers()) {
                if (z == null)
                    continue
                if (z.isOnline()) {
                    SocketManager.GAME_SEND_gITM_PACKET(z, entity.Collector.parseToGuild(z.getGuild()!!.id))
                    var str = "G" + collector.getFullName() + "|.|" + World.world.getMap(collector.map)!!.getX() + "|" + World.world.getMap(collector.map)!!.getY() + "|" + getName() + "|" + collector.xp + ";"
                    if (!collector.getLogObjects().equals(""))
                        str += collector.getLogObjects()
                    this@DialogTimer.getGuildMember()?.giveXpToGuild(collector.xp)
                    SocketManager.GAME_SEND_gT_PACKET(z, str)
                }
            }
            getCurMap().RemoveNpc(collector.id)
            SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(getCurMap(), collector.id.toLong())
            collector.delCollector(collector.id)
            Database.getDynamics().collectorData.delete(collector.id)
        }
        Database.getStatics().playerData.update(getAccount().currentPlayer!!)
        SocketManager.GAME_SEND_EV_PACKET(getGameClient())
        setAway(false)
    }, 5, TimeUnit.MINUTES)
}
