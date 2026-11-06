package fight

import `object`.entity.SoulStone
import area.map.GameCase
import client.Player
import client.getInitiative
import client.refreshObjectsClass
import client.teleport
import client.toggleWings
import common.Formulas
import common.PathFinding
import common.SocketManager
import entity.Collector
import entity.Prism
import entity.monster.Monster
import feature.frigost.FrigostRuntime
import feature.modernclass.combat.ZobalMaskManager
import fight.spells.EffectConstant
import game.GameClient
import game.world.World
import java.util.*
import java.util.concurrent.TimeUnit
import java.util.stream.Collectors
import kernel.Config
import kernel.Constant
import kernel.GameplayOptions
import org.apache.commons.lang3.ArrayUtils
import util.TimerWaiter

// Trasladado de `Fight` en el sprint S05c: extensiones con el cuerpo original (ver `tools/audit/s05b`).

fun Fight.scheduleTimer(time: Int) {
    TimerWaiter.addNext( {
        if(!this.beginField) {
            if (this.getState() != Constant.FIGHT_STATE_ACTIVE)
                this.startFight()
        }
    }, time.toLong(), TimeUnit.SECONDS)
}

fun Fight.startFightOnce() {
    if(getState()>=Constant.FIGHT_STATE_ACTIVE)return
    // Los recibidos de participantes deben ser confirmados antes ACTIVA,
    // eliminación de la bandera o todo paquete anunciando el inicio del combate.
    if(!feature.gladiatrool.GladiaRuntime.prepareCombat(this))return
    this.launchTime = -1
    this.startTime = System.currentTimeMillis()
    game.GameMetrics.fightStarted(getType())
    if (this.collector != null && !this.collectorProtect) {
        val protectors: ArrayList<Player> = ArrayList(collector!!.defenserId.values)
        for (player in protectors) {
            if (player.getFight() == null && !player.isAway()) {
                player.setOldPosition()
                if (player.getCurMap().getId() != this.getMapOld().getId()) {
                    player.teleport(this.getMapOld().getId(), this.collector!!.cell)
                }

                TimerWaiter.addNext({ this.joinCollectorFight(player, collector!!.id) }, 1000, TimeUnit.MILLISECONDS)
            } else {
                SocketManager.GAME_SEND_MESSAGE(player, "No has podido unirte al combate del recaudador debido a tu indisponibilidad.")
                collector!!.delDefenseFight(player)
            }
            player.send("gITP-" + collector!!.id + "|" + java.lang.Integer.toString(player.getId(), 36))
        }

        this.collectorProtect = true
        this.scheduleTimer(15)
        return
    }

    for (f in getFighters(3)) {
        if (f.getId() < ultimaInvoID) {
            ultimaInvoID = f.getId()
        }
    }

    if (getState() >= Constant.FIGHT_STATE_ACTIVE)
        return

    if (this.getType() == Constant.FIGHT_TYPE_PVM) {
        if (this.getMobGroup()!!.isFix() && isCheckTimer() && this.getMapOld().getId().toInt() != 6826 && this.getMapOld().getId().toInt() != 10332 && this.getMapOld().getId().toInt() != 7388 && !ArrayUtils.contains(Constant.HOTOMANI_MAPID,this.getMapOld().getId().toInt()) )
            this.getMapOld().spawnAfterTimeGroupFix(this.getMobGroup()!!.getCellId()) // Respawn de un grupo arregla
        if(!Config.INSTANCE.HEROIC)
            if (!this.getMobGroup()!!.isFix() && this.isCheckTimer())
                this.getMapOld().spawnAfterTimeGroup() // Respawn de un grupo
    }

    if (getType() == Constant.FIGHT_TYPE_CONQUETE) {
        getPrism()!!.inFight = -2
        for (z in World.world.getOnlinePlayers()) {
            if (z == null)
                continue
            if (z.get_align().toInt() == getPrism()!!.alignement) {
                Prism.parseAttack(z)
                Prism.parseDefense(z)
            }
        }
    }

    if (getType() == Constant.FIGHT_TYPE_PVT && getCollector() != null)
        getCollector()!!.inFight = 2
    setState(Constant.FIGHT_STATE_ACTIVE)
    setStartTime(System.currentTimeMillis())
    SocketManager.GAME_SEND_GAME_REMFLAG_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), getInit0().getId())
    for (fighter in this.getFighters(3)) {
        val player = fighter.getPlayer()
        if(player != null) {
            player.refreshObjectsClass()
        }
    }

    for (fighter in this.team0.values) {
        if(fighter.getPlayer() != null) {
            SocketManager.send(fighter.getPlayer(), "FC")
        }
    }
    for (fighter in this.team1.values) {
        if(fighter.getPlayer() != null) {
            SocketManager.send(fighter.getPlayer(), "FC")
        }
    }

    if (isHaveKnight() && getType() == Constant.FIGHT_TYPE_AGRESSION)
        addChevalier()
    setCheckTimer(false)
    SocketManager.GAME_SEND_GIC_PACKETS_TO_FIGHT(this, 7)
    SocketManager.GAME_SEND_GS_PACKET_TO_FIGHT(this, 7)
    // El Zobal empieza el combate en posture Intrépide de base, sin los bonus del hechizo de máscara.
    for (fighter in this.getFighters(3)) {
        ZobalMaskManager.INSTANCE.initializeCombatMask(this, fighter)
    }

    initOrderPlaying()
    setCurPlayer(-1)
    SocketManager.GAME_SEND_GTL_PACKET_TO_FIGHT(this, 7)
    SocketManager.GAME_SEND_GTM_PACKET_TO_FIGHT(this, 7)
   // SocketManager.GAME_SEND_GTU_PACKET_TO_FIGHT(this,7)
    /** Challenges **/
    if ((getType() == Constant.FIGHT_TYPE_PVM || getType() == Constant.FIGHT_TYPE_GLADIATROOL && feature.gladiatrool.GladiaRuntime.ready() || getType() == Constant.FIGHT_TYPE_DOPEUL)) {
        var hasMale = false
        var hasFemale = false
        var hasDisciple = false
        var hasCawotte = false
        var hasChafer = false
        var hasRoulette = false
        var hasArakne = false
        var hasArround = false
        var severalEnnemies: Boolean = false
        var severalAllies: Boolean = false
        var bothSexes: Boolean = false
        var EvenEnnemies: Boolean = false
        var MoreEnnemies: Boolean = false
        var ecartLvlPlayer = false
        var hasBoss = -1
        if (this.getTeam0().size > 1) {
            var lowLvl1 = 201
            var lowLvl2 = 201

            for (fighter in getTeam0().values)
                if (fighter.getLvl() < lowLvl1)
                    lowLvl1 = fighter.getLvl()
            for (fighter in getTeam0().values)
                if (fighter.getLvl() < lowLvl2 && fighter.getLvl() > lowLvl1)
                    lowLvl2 = fighter.getLvl()
            if (lowLvl2 - lowLvl1 > 10)
                ecartLvlPlayer = true
        }

        for (f in getTeam0().values) {
            val player = f.getPlayer()
            if (f.getPlayer() != null) {
                when (if (player!!.isGladiaRun()) player.getGladiaRun().incarnation else player.getClasse()) {
                    Constant.CLASS_OSAMODAS, Constant.CLASS_FECA, Constant.CLASS_SADIDA, Constant.CLASS_XELOR, Constant.CLASS_SRAM -> {
                        hasDisciple = true
                    }
                }

                player.setOldPosition()
                if (feature.gladiatrool.GladiaRuntime.hasChallengeSpell(player,367))
                    hasCawotte = true
                if (feature.gladiatrool.GladiaRuntime.hasChallengeSpell(player,373))
                    hasChafer = true
                if (feature.gladiatrool.GladiaRuntime.hasChallengeSpell(player,101))
                    hasRoulette = true
                if (feature.gladiatrool.GladiaRuntime.hasChallengeSpell(player,370))
                    hasArakne = true
                if (player.getSexe() == 0)
                    hasMale = true
                if (player.getSexe() == 1)
                    hasFemale = true
            }
        }

        val boss = "58 85 86 107 113 121 147 173 180 225 226 230 232 251 252 257 289 295 374 375 377 382 404 423 430 457 478 568 605 612 669 670" + " 673 675 677 681 780 792 797 799 800 827 854 926 939 940 943 1015 1027 1045 1051 1071 1072 1085 1086 1087 1159 1184 1185 1186 1187 1188"
        for (fighter in getTeam1().values) {
            if (fighter.getMob() != null) {
                if (fighter.getMob()!!.hasTemplate()) {
                    if (boss.contains(java.lang.String.valueOf(fighter.getMob()!!.template.getId())))
                        hasBoss = fighter.getMob()!!.template.getId()
                    for (fighter2 in getTeam0().values)
                        if (PathFinding.getDistanceBetween(this.getMap(), fighter2.getCell()!!.getId(), fighter.getCell()!!.getId()) >= 5)
                            hasArround = true
                }
            }
        }

        for (fighter in getTeam1().values) {
            if (fighter.getMob() != null) {
                if (fighter.getMob()!!.hasTemplate()) {
                    when ((fighter.getMob()!!.template.getId()).toInt()) {
                        98, 111, 120, 382, 473, 794, 796, 800, 801, 803, 805, 806, 807, 808, 841, 847, 868, 970, 171, 200, 666, 582 -> {
                            hasArround = false
                        }
                    }


                }
            }
        }

        severalEnnemies = (getTeam1().size >= 2)
        severalAllies = (getTeam0().size >= 2)
        bothSexes = (!(!hasMale || !hasFemale))
        EvenEnnemies = (getTeam1().size % 2 == 0)
        MoreEnnemies = (getTeam1().size >= getTeam0().size)
        val challenges = World.world.getChallengeFromConditions(severalEnnemies, severalAllies, bothSexes, EvenEnnemies, MoreEnnemies, hasCawotte, hasChafer, hasRoulette, hasArakne, hasBoss, ecartLvlPlayer, hasArround, hasDisciple, (this.getTeam0().size != 1))
        var chalInfo: Array<String>? = null
        var challengeID: Int = 0
        var challengeXP: Int = 0
        var challengeDP: Int = 0
        var bonusGroupe: Int = 0
        val challengeNumber = (if ((this.getMapOld().hasEndFightAction(this.getType()) || this.getMapOld().isArena() || this.getMapOld().isDungeon() || SoulStone.isInArenaMap(this.getMapOld().getId().toInt()))) 2 else 1)
        for (chalInfos in World.world.getRandomChallenge(challengeNumber, challenges)) {
            chalInfo = java.util.regex.Pattern.compile(",").split(chalInfos)
            challengeID = (chalInfo[0]).toInt()
            challengeXP = (chalInfo[1]).toInt()
            challengeDP = (chalInfo[2]).toInt()
            bonusGroupe = (chalInfo[3]).toInt()
            bonusGroupe *= getTeam1().size
            getAllChallenges().put(challengeID, Challenge(this, challengeID, challengeXP + bonusGroupe, challengeDP + bonusGroupe))
        }

        for (c in getAllChallenges().entries) {
            if (c.value == null)
                continue
            c.value.fightStart()
            SocketManager.GAME_SEND_CHALLENGE_FIGHT(this, 1, c.value.parseToPacket())
        }
    }
    /** Challenges **/

    for (F in getFighters(3)) {
        val player = F.getPlayer()
        if (player != null) {
            //player.checkDoubleStuff()
            if (player.isOnMount())
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (player.getId()).toString() + "", (player.getId()).toString() + "," + EffectConstant.ETAT_CHEVAUCHANT + ",1")
        }
    }

    for (F in getFighters(2)) {
        val mobgrade = F.getMob()
        if (mobgrade != null) {
            // Ya no hace falta AHORA QUE EL HECHIZO ES BIEN DEV
            /*if (mobgrade.template.getId() == 423) {
                F.setState(Constant.ETAT_ENRACINE, -1)
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 950, F.getId().toString() + "", F.getId().toString() + "," + Constant.ETAT_ENRACINE + ",1", Constant.ETAT_ENRACINE)
            }*/

            if (fightdifficulty > 0 && fightdifficulty <= 4)
                F.buffMobByDiff(fightdifficulty)
        }
    }
    if (fightdifficulty > 0 && fightdifficulty <= 4)
        SocketManager.GAME_SEND_GTM_PACKET_TO_FIGHT(this, 7)
    FrigostRuntime.INSTANCE.onFightStart(this)
    feature.frigost.quests.FrigostQuestRuntime.onFightStart(this)
    feature.gladiatrool.GladiaRuntime.combatStart(this)
    this.startTurn()
    this.getFighters(3).stream().filter { F -> F != null }.forEach { F -> getRholBack().put(F.getId(), F.getCell()!!) }
    this.setBegin()
}

fun Fight.initOneWindow() {
    val current = getFighterByOrdreJeu()
    if (current == null || current.isInvocation() || current.getPlayer() == null || current.isDead() || current.hasLeft()) return
    val master = current.getPlayer()!!.getSlaveLeader()
    val masterFighter = if (master == null) null else getFighterByPerso(master)
    // isInFight  cubre historiquement que el equipo 0 : este control es
    // voluntariamente local a OneWindows para no e modificar las invocaciones.
    if(master != null && master != current.getPlayer() && master.getFight() == this && current.getPlayer()!!.getFight() == this && masterFighter != null && !masterFighter.hasLeft() && masterFighter.getTeam() == current.getTeam() && master.PlayerList1.contains(current.getPlayer())) {
        if(master.oneWindows) {
            if (master.getCurrentCompagnon() != null) {
                master.deleteCurrentCompagnon()
            }
            master.setCurrentCompagnon(current)
            SocketManager.send(master, "SC")
            SocketManager.SEND_AB_LEADER_OPTI(current.getPlayer()!!, master)
            SocketManager.ENVIAR_AI_CAMBIAR_ID(master, current.getId())
            SocketManager.GAME_SEND_STATS_PACKET_TO_LEADER(current.getPlayer()!!, master)
            SocketManager.ENVIAR_GM_LUCHADORES_A_PERSO2(this.map!!, current)
            SocketManager.GAME_SEND_ITEM_CLASSE_ON_LEADER(current.getPlayer()!!, master)
            SocketManager.GAME_SEND_Aa_TURN_LIDER(master, current.getPlayer()!!)
            SocketManager.GAME_SEND_SL_LISTE_FROM_INVO(current, master)
            SocketManager.GAME_SEND_XC_PACKET(current, master)
        }
    }
}

fun Fight.ResetOneWindow(current: Fighter?, player: Player, fullinventory: Boolean) {
        if(current == null)
            return

        if (player.getCurrentCompagnon() != null) {
            player.deleteCurrentCompagnon()
        }
        SocketManager.send(player, "SC")
        if(fullinventory) {
            SocketManager.GAME_SEND_ASK(player.getGameClient(), player)
            //SocketManager.ENVIAR_AB_PERSONAJE_A_LIDER(player, player)
        }
        else{
            SocketManager.SEND_AB_LEADER_OPTI(player, player)
        }
        SocketManager.GAME_SEND_STATS_PACKET(player)
        SocketManager.ENVIAR_GM_LUCHADORES_A_PERSO2(this.map!!, current)
        SocketManager.GAME_SEND_ITEM_CLASSE_ON_LEADER(player, player)
        SocketManager.ENVIAR_AI_CAMBIAR_ID(player, current.getId())
        SocketManager.GAME_SEND_SL_LISTE(current)
        SocketManager.GAME_SEND_Aa_TURN_LIDER(player, player)
        SocketManager.GAME_SEND_XC_PACKET(current, player)
}

fun Fight.joinFight(perso: Player, guid: Int) {
    // Nadie se une a un combate puntuado 1 contra 1 (sprint 44).
    if (this.ranked != null)
        return
    val timeRestant = Constant.TIME_START_FIGHT
            - (System.currentTimeMillis() - launchTime)
    var currentJoin: Fighter? = null

    if (perso.isDead().toInt() == 1)
        return
    if (isBegin())
        return
    if (perso.getFight() != null)
        return

    if (getTeam0().containsKey(guid)) {
        val cell = getRandomCell(getStart0())
        if (cell == null)
            return
        if (getType() == Constant.FIGHT_TYPE_AGRESSION || this.getType() == Constant.FIGHT_TYPE_PVT) {
            var multiIp = false
            for (f in getTeam0().values)
                if (perso.getAccount().currentIp.compareTo(f.getPlayer()!!.getAccount().currentIp) == 0)
                    multiIp = true
            if (multiIp) {
                SocketManager.GAME_SEND_MESSAGE(perso, "Imposible unirse a este combate, ¡ya estás en el combate con la misma IP!")
                return
            }
        }
        if (isOnlyGroup0()) {
            val g = getInit0().getPlayer()!!.getParty()
            if (g != null) {
                if (!g.getPlayers().contains(perso)) {
                    SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'f', guid)
                    return
                }
            }
        }
        if (getType().toInt() == Constant.FIGHT_TYPE_AGRESSION) {
            if (perso.get_align().toInt() == Constant.ALIGNEMENT_NEUTRE) {
                SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'f', guid)
                return
            }
            if (getInit0().getPlayer()!!.get_align().toInt() != perso.get_align().toInt()) {
                SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'f', guid)
                return
            }
        }
        if (getType().toInt() == Constant.FIGHT_TYPE_CONQUETE) {
            if (perso.get_align().toInt() == Constant.ALIGNEMENT_NEUTRE) {
                SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'a', guid)
                return
            }
            if (getInit0().getPrism()!!.alignement != perso.get_align().toInt().toInt()) {
                SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'a', guid)
                return
            }
            perso.toggleWings('+')
        }
        if (getGuildId() > -1 && perso.getGuild() != null) {
            if (getGuildId() == perso.getGuild()!!.id) {
                SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'f', guid)
                return
            }
        }
        if (isLocked0()) {
            SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'f', guid)
            return
        }
        if (this.getTeam0().size >= maxplayer || this.start0!!.size == this.getTeam0().size) {
            SocketManager.GAME_SEND_MESSAGE(perso, "Equipe pleine")
            return
        }

        if(this.fightdifficulty >= 1){
            if (this.getTeam0().size >= maxplayer || this.start0!!.size == this.getTeam0().size) {
                perso.sendMessage("Este combate de dificultad " + fightdifficulty + " no permite más de "+ maxplayer)
                return
            }
            val tablefighter = this.getTeam0()
            var testclass = 1
            for (fighter in tablefighter.values) {
                val player = fighter.getPlayer()
                if(player != null){
                    if(player.getClasse() == perso.getClasse()){
                         testclass++
                    }
                }
            }
            if(testclass > maxclasse){
                perso.sendMessage("Este combate de dificultad "+ fightdifficulty + " no permite más de "+ maxclasse+ " veces la misma clase")
                return
            }
        }

        if (getType() == Constant.FIGHT_TYPE_GLADIATROOL) {
            if (this.getTeam0().size >= maxplayer) {
                perso.sendMessage("Este combate de gladiatrool no permite más de " + maxplayer + " jugadores")
                return
            }
            if(!feature.gladiatrool.GladiaRuntime.begin(this,perso)){perso.sendMessage("Gladiatrool: dúo o reanudación de sala incompatible.");return;}
        }

        if (getType() == Constant.FIGHT_TYPE_CHALLENGE)
            SocketManager.GAME_SEND_GJK_PACKET(perso, 2, 1, 1, 0, timeRestant, getType())
        else
            SocketManager.GAME_SEND_GJK_PACKET(perso, 2, 0, 1, 0, timeRestant, getType())
        SocketManager.GAME_SEND_FIGHT_PLACES_PACKET(perso.getGameClient(), getMap().getPlaces(), getSt1())
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (perso.getId()).toString() + "", (perso.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, perso.getId().toLong().toString() + "", perso.getId().toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(perso.getCurMap(), perso.getId().toLong())
        SocketManager.GAME_SEND_GDF_PACKET_TO_FIGHT(perso, this.getMap().getCases())
        val f = Fighter(this, perso)
        currentJoin = f
        f.setTeam(0)
        getTeam0().put(perso.getId(), f)
        perso.setFight(this)
        if(perso != null && perso.lastfightmap == perso.getCurMap().getId().toInt().toInt() && getMap().getCase(perso.lastfightcell!!.getId())!!.getFighters().isEmpty()){
            if(cell != perso.lastfightcell ){
               f.setCell(getMap().getCase(perso.lastfightcell!!.getId()))
            }
            else{
                f.setCell(cell)
            }
        }
        else{
            f.setCell(cell)
        }

        f.getCell()!!.addFighter(f)
    } else if (getTeam1().containsKey(guid)) {
        val cell = getRandomCell(getStart1())
        if (cell == null)
            return
        if (getType() == Constant.FIGHT_TYPE_AGRESSION || this.getType() == Constant.FIGHT_TYPE_PVT) {
            var multiIp = false
            for (f in getTeam1().values)
                if (perso.getAccount().currentIp.compareTo(f.getPlayer()!!.getAccount().currentIp) == 0)
                    multiIp = true
            if (multiIp) {
                SocketManager.GAME_SEND_MESSAGE(perso, "Imposible unirse a este combate, ¡ya estás en el combate con la misma IP!")
                return
            }
        }
        if (isOnlyGroup1()) {
            val g = getInit1().getPlayer()!!.getParty()
            if (g != null) {
                if (!g.getPlayers().contains(perso)) {
                    SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'f', guid)
                    return
                }
            }
        }
        if (getType().toInt() == Constant.FIGHT_TYPE_AGRESSION) {
            if (perso.get_align().toInt() == Constant.ALIGNEMENT_NEUTRE) {
                SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'f', guid)
                return
            }
            if (getInit1().getPlayer()!!.get_align().toInt() != perso.get_align().toInt()) {
                SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'f', guid)
                return
            }
        }
        if (getType().toInt() == Constant.FIGHT_TYPE_CONQUETE) {
            if (perso.get_align().toInt() == Constant.ALIGNEMENT_NEUTRE) {
                SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'a', guid)
                return
            }
            if (getInit1().getPrism()!!.alignement != perso.get_align().toInt().toInt()) {
                SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'a', guid)
                return
            }
            perso.toggleWings('+')
        }
        if (getGuildId() > -1 && perso.getGuild() != null) {
            if (getGuildId() == perso.getGuild()!!.id) {
                SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'f', guid)
                return
            }
        }
        if (isLocked1()) {
            SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'f', guid)
            return
        }
        if (this.getTeam1().size >= maxplayer || this.start1!!.size == this.getTeam0().size)
            return
        if (getType() == Constant.FIGHT_TYPE_CHALLENGE)
            SocketManager.GAME_SEND_GJK_PACKET(perso, 2, 1, 1, 0, 0, getType())
        else
            SocketManager.GAME_SEND_GJK_PACKET(perso, 2, 0, 1, 0, 0, getType())
        SocketManager.GAME_SEND_FIGHT_PLACES_PACKET(perso.getGameClient(), getMap().getPlaces(), getSt2())
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (perso.getId()).toString() + "", (perso.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, perso.getId().toLong().toString() + "", perso.getId().toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(perso.getCurMap(), perso.getId().toLong())
        val f = Fighter(this, perso)
        currentJoin = f
        f.setTeam(1)
        getTeam1().put(perso.getId(), f)
        perso.setFight(this)
        f.setCell(cell)
        f.getCell()!!.addFighter(f)
    }

    demorph(perso)
    if(currentJoin == null) return
    perso.getCurCell()!!.removePlayer(perso)
    SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(perso.getCurMap(), (if (currentJoin.getTeam() == 0) getInit0() else getInit1()).getId(), currentJoin)
    SocketManager.GAME_SEND_FIGHT_PLAYER_JOIN(this, 7, currentJoin)
    SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS(this, getMap(), perso)
    if (getCollector() != null) {
        World.world.getGuild(getGuildId()).getPlayers().stream().filter { z -> z.isOnline() }.forEach { z -> 
            Collector.parseAttaque(z, getGuildId())
            Collector.parseDefense(z, getGuildId()) }
    }
    if (getPrism() != null)
        World.world.getOnlinePlayers().stream().filter { z -> z != null }.filter { z -> z.get_align().toInt() == getPrism()!!.alignement }.forEach { z -> Prism.parseAttack(perso) }
}

private fun Fight.joinCollectorFight(player: Player, collector: Int) {
    return synchronized(this) {
        val cell = getRandomCell(getStart1())
        if (cell == null)
            return

        SocketManager.GAME_SEND_GJK_PACKET(player, 2, 0, 1, 0, 0, getType())
        SocketManager.GAME_SEND_FIGHT_PLACES_PACKET(player.getGameClient(), getMap().getPlaces(), getSt2())
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (player.getId()).toString() + "", (player.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, player.getId().toLong().toString() + "", player.getId().toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(player.getCurMap(), player.getId().toLong())
        val f = Fighter(this, player)
        f.setTeam(1)
        getTeam1().put(player.getId(), f)
        player.setFight(this)
        f.setCell(cell)
        f.getCell()!!.addFighter(f)
        player.getCurCell()!!.removePlayer(player)
        SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(player.getCurMap(), collector, f)
        SocketManager.GAME_SEND_FIGHT_PLAYER_JOIN(this, 7, f)
        SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS(this, getMap(), player)
        SocketManager.GAME_SEND_GDF_PACKET_TO_FIGHT(player, this.getMap().getCases())

    }
}

fun Fight.joinPrismFight(player: Player, team: Int) {
    val cell = getRandomCell((if (team == 1) this.start1!! else this.start0!!))
    if (cell == null)
        return

    val prismTeam = (if (this.getTeam0().containsKey(this.getPrism()!!.id)) 0 else 1)
    if (prismTeam == team) {
        if (player.get_align().toInt() != this.getPrism()!!.alignement)
            return
    } else {
        if (player.get_align().toInt() == this.getPrism()!!.alignement)
            return
    }

    SocketManager.GAME_SEND_GJK_PACKET(player, 2, 0, 1, 0, 0, getType())
    SocketManager.GAME_SEND_FIGHT_PLACES_PACKET(player.getGameClient(), getMap().getPlaces(), getSt2())
    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (player.getId()).toString() + "", (player.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, player.getId().toLong().toString() + "", player.getId().toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
    SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(player.getCurMap(), player.getId().toLong())
    val f = Fighter(this, player)
    f.setTeam(team)
    this.getTeam(team + 1).put(player.getId(), f)
    player.setFight(this)
    f.setCell(cell)
    demorph(player)
    f.getCell()!!.addFighter(f)
    player.getCurCell()!!.removePlayer(player)
    SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(player.getCurMap(), this.getTeam(team + 1).values.toTypedArray()[0].getId(), f)
    SocketManager.GAME_SEND_FIGHT_PLAYER_JOIN(this, 7, f)
    SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS(this, getMap(), player)
    SocketManager.GAME_SEND_GDF_PACKET_TO_FIGHT(player, this.getMap().getCases())
}

fun Fight.joinAsSpectator(p: Player) {
    val current = this.getFighterByOrdreJeu()
    if (current == null)
        return

    if (!isBegin() || p.getFight() != null) {
        SocketManager.GAME_SEND_Im_PACKET(p, "157")
        return
    }
    if (p.getGroupe() == null) {
        if (!isViewerOk() || getState() != Constant.FIGHT_STATE_ACTIVE) {
            SocketManager.GAME_SEND_Im_PACKET(p, "157")
            return
        }
    }
    demorph(p)
    p.getCurCell()!!.removePlayer(p)
    SocketManager.GAME_SEND_GJK_PACKET(p, getState(), 0, 0, 1, 0, getType())
    SocketManager.GAME_SEND_GS_PACKET(p)
    SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(p.getCurMap(), p.getId().toLong())
    SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS(this, getMap(), p)
    SocketManager.GAME_SEND_GAMETURNSTART_PACKET(p, current.getId(), GameplayOptions.getTurnDurationMillis())
    SocketManager.GAME_SEND_GTL_PACKET(p, this)
    getViewer().put(p.getId(), p)
    p.setSpec(true)
    p.setFight(this)
    val all: ArrayList<Fighter> = ArrayList()
    all.addAll(this.getTeam0().values)
    all.addAll(this.getTeam1().values)
    all.stream().filter { f -> f.isHide() }.forEach { f -> SocketManager.GAME_SEND_GA_PACKET(this, p, 150, f.getId().toString() + "", f.getId().toString() + ",4") }
    if (p.getGroupe() == null)
        SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 7, "036;" + p.getName())
    if ((getType() == Constant.FIGHT_TYPE_PVM || getType() == Constant.FIGHT_TYPE_DOPEUL || getType() == Constant.FIGHT_TYPE_GLADIATROOL) && !getAllChallenges().isEmpty()) {
        for (c in getAllChallenges().entries) {
            if (c.value == null)
                continue
            SocketManager.GAME_SEND_CHALLENGE_PERSO(p, c.value.parseToPacket())
            if (!c.value.loose())
                c.value.challengeSpecLoose(p)
        }
    }
}

fun Fight.toggleLockTeam(guid: Int) {
    if (getInit0() != null && getInit0().getId() == guid) {
        setLocked0(!isLocked0())
        SocketManager.GAME_SEND_FIGHT_CHANGE_OPTION_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(),if (isLocked0()) '+' else '-', 'A', guid)
        SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 1,if (isLocked0()) "095" else "096")
    } else if (getInit1() != null && getInit1().getId() == guid) {
        setLocked1(!isLocked1())
        SocketManager.GAME_SEND_FIGHT_CHANGE_OPTION_PACKET_TO_MAP(getInit1().getPlayer()!!.getCurMap(),if (isLocked1()) '+' else '-', 'A', guid)
        SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 2,if (isLocked1()) "095" else "096")
    }
}

fun Fight.toggleLockSpec(player: Player) {
    return synchronized(this) {
        //If the jugador is one of the initiator
        if (getInit0() != null && getInit0().getId() == player.getId() || getInit1() != null && getInit1().getId() == player.getId()) {
            setViewerOk(!isViewerOk())
            SocketManager.GAME_SEND_FIGHT_CHANGE_OPTION_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(),if (isViewerOk()) '+' else '-', 'S', getInit0().getId())
            SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 7,if (isViewerOk()) "039" else "040")
        }

        //Elimina all guys actually spectating
        getViewer().values.forEach { spectator -> 
            if(spectator != null && spectator.getGroupe() == null) {
                SocketManager.GAME_SEND_GV_PACKET(spectator)
                getViewer().remove(spectator.getId())
                spectator.fight = null
                spectator.setSpec(false)
                spectator.setAway(false)
            }
         }

    }
}

fun Fight.toggleOnlyGroup(guid: Int) {
    if (getInit0() != null && getInit0().getId() == guid) {
        setOnlyGroup0(!isOnlyGroup0())
        SocketManager.GAME_SEND_FIGHT_CHANGE_OPTION_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(),if (isOnlyGroup0()) '+' else '-', 'P', guid)
        SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 1,if (isOnlyGroup0()) "093" else "094")
    } else if (getInit1() != null && getInit1().getId() == guid) {
        setOnlyGroup1(!isOnlyGroup1())
        SocketManager.GAME_SEND_FIGHT_CHANGE_OPTION_PACKET_TO_MAP(getInit1().getPlayer()!!.getCurMap(),if (isOnlyGroup1()) '+' else '-', 'P', guid)
        SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 2,if (isOnlyGroup1()) "095" else "096")
    }
}

fun Fight.toggleHelp(guid: Int) {
    if (getInit0() != null && getInit0().getId() == guid) {
        setHelp0(!isHelp0())
        SocketManager.GAME_SEND_FIGHT_CHANGE_OPTION_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(),if (isHelp0()) '+' else '-', 'H', guid)
        SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 1,if (isHelp0()) "0103" else "0104")
    } else if (getInit1() != null && getInit1().getId() == guid) {
        setHelp1(!isHelp1())
        SocketManager.GAME_SEND_FIGHT_CHANGE_OPTION_PACKET_TO_MAP(getInit1().getPlayer()!!.getCurMap(),if (isHelp1()) '+' else '-', 'H', guid)
        SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 2,if (isHelp1()) "0103" else "0104")
    }
}

fun Fight.showCaseToTeam(guid: Int, cellID: Int) {
    val teams = getTeamId(guid) - 1
    if (teams == 4)// Los espectadores no muestran.
        return
    val PWs: ArrayList<GameClient> = ArrayList()
    if (teams == 0) {
        PWs.addAll(getTeam0().entries.stream().filter { e -> e.value.getPlayer() != null && e.value.getPlayer()!!.getGameClient() != null }.map { e -> e.value.getPlayer()!!.getGameClient() }.collect(Collectors.toList()))
    } else if (teams == 1) {
        PWs.addAll(getTeam1().entries.stream().filter { e -> e.value.getPlayer() != null && e.value.getPlayer()!!.getGameClient() != null }.map { e -> e.value.getPlayer()!!.getGameClient() }.collect(Collectors.toList()))
    }
    SocketManager.GAME_SEND_FIGHT_SHOW_CASE(PWs, guid, cellID)
}

fun Fight.showCaseToAll(guid: Int, cellID: Int) {
    val PWs: ArrayList<GameClient> = ArrayList()
    for (e in getTeam0().entries) {
        if (e.value.getPlayer() != null && e.value.getPlayer()!!.getGameClient() != null)
            PWs.add(e.value.getPlayer()!!.getGameClient())
    }
    for (e in getTeam1().entries) {
        if (e.value.getPlayer() != null && e.value.getPlayer()!!.getGameClient() != null)
            PWs.add(e.value.getPlayer()!!.getGameClient())
    }
    for (e in getViewer().entries) {
        PWs.add(e.value.getGameClient())
    }
    SocketManager.GAME_SEND_FIGHT_SHOW_CASE(PWs, guid, cellID)
}

private fun Fight.initOrderPlaying() {
    var j = 0
    var k = 0
    var start0 = 0
    var start1 = 0
    var curMaxIni0 = 0
    var curMaxIni1 = 0
    var curMax0: Fighter? = null
    var curMax1: Fighter? = null
    var team1_ready = false
    var team2_ready = false
    do {
        if (!team1_ready) {
            team1_ready = true
            val team = getTeam0()
            for (entry in team.entries) {
                if (this.haveFighterInOrdreJeu(entry.value))
                    continue
                team1_ready = false
                if (entry.value.getInitiative() >= curMaxIni0) {

                    curMaxIni0 = entry.value.getInitiative()
                    curMax0 = entry.value
                }
                if (curMaxIni0 > start0)
                    start0 = curMaxIni0
            }
        }
        if (!team2_ready) {
            team2_ready = true
            for (entry in getTeam1().entries) {
                if (this.haveFighterInOrdreJeu(entry.value))
                    continue
                team2_ready = false
                if (entry.value.getInitiative() >= curMaxIni1) {
                    curMaxIni1 = entry.value.getInitiative()
                    curMax1 = entry.value
                }
                if (curMaxIni1 > start1)
                    start1 = curMaxIni1
            }
        }
        if (curMax1 == null && curMax0 == null) {
            return
        }
        if (start0 > start1) {
            if (getFighters(1).size > j) {
                this.orderPlaying!!.add(curMax0!!)
                j++
            }
            if (getFighters(2).size > k) {
                this.orderPlaying!!.add(curMax1!!)
                k++
            }
        } else {
            if (getFighters(2).size > j) {
                this.orderPlaying!!.add(curMax1!!)
                j++
            }
            if (getFighters(1).size > k) {
                this.orderPlaying!!.add(curMax0!!)
                k++
            }
        }

        curMaxIni0 = 0
        curMaxIni1 = 0
        curMax0 = null
        curMax1 = null
    }
    while (this.getOrderPlayingSize() != getFighters(3).size)
}

private fun Fight.getSpecificCell(cell2: GameCase): GameCase? {
    var cell: GameCase? = null
    var limit = 0
    do {
        cell = cell2
        limit++
    }
    while ((cell == null || !cell.getFighters().isEmpty()) && limit < 80)
    if (limit == 80) {
        return null
    }
    return cell
}

fun Fight.getRandomCell(cells: MutableList<GameCase>): GameCase? {
    var cell: GameCase? = null
    if (cells.isEmpty())
        return null
    var limit = 0
    do {
        val id = Formulas.random.nextInt(cells.size)
        cell = cells.get(id)
        limit++
    }
    while ((cell == null || !cell.getFighters().isEmpty()) && limit < 80)
    if (limit == 80) {
        return null
    }
    return cell
}

fun Fight.exchangePlace(perso: Player, cell: Int) {
    return synchronized(this) {
        if (perso == null || perso.getFight() != this || getState() != 2) return
        val fighter = getFighterByPerso(perso)
        if (fighter == null || fighter.getCell() == null || getMap().getCase(cell) == null) return
        val team = fighter.getTeam()
        if (collector != null && this.collectorProtect && collector!!.defenserId != null && !collector!!.defenserId.containsValue(perso))
            return
        var valid1 = false
        var valid2 = false

        for (a in 0 until getStart0().size)
            if (getStart0().get(a).getId() == cell)
                valid1 = true
        for (a in 0 until getStart1().size)
            if (getStart1().get(a).getId() == cell)
                valid2 = true
        if (getState() != 2 || isOccuped(cell) || perso.isReady() || (team == 0 && !valid1) || (team == 1 && !valid2))
            return
        fighter.getCell()!!.getFighters().clear()
        fighter.setCell(getMap().getCase(cell))
        getMap().getCase(cell)!!.addFighter(fighter)
        SocketManager.GAME_SEND_FIGHT_CHANGE_PLACE_PACKET_TO_FIGHT(this, 3, getMap(), perso.getId(), cell)

    }
}

fun Fight.exchangePlace2(perso: Player, FighterID: Int) {
    return synchronized(this) {
        if (perso == null || perso.getFight() != this || getState() != 2) return
        val fighter = getFighterByPerso(perso)
        var fightercible = getTeam0().get(FighterID)
        if (fightercible == null) fightercible = getTeam1().get(FighterID)
        if (fighter == null || fightercible == null || fighter == fightercible || fightercible.getPlayer() == null || fightercible.getPlayer()!!.getFight() != this || fighter.getTeam() != fightercible.getTeam() || fighter.getCell() == null || fightercible.getCell() == null) return
        val cell = fightercible.getCell()!!.getId()
        val cell2 = fighter.getCell()!!.getId()
        //println("La cellule voulu :" + cell)
        //println("Le fighter dessus :" + fightercible)
        //println("La celda que tengo :" + cell2)
        val team = fighter.getTeam()
        if (collector != null && this.collectorProtect && collector!!.defenserId != null && !collector!!.defenserId.containsValue(perso))
            return

        var valid1 = false
        var valid2 = false

        for (a in 0 until getStart0().size)
            if (getStart0().get(a).getId() == cell)
                valid1 = true
        for (a in 0 until getStart1().size)
            if (getStart1().get(a).getId() == cell)
                valid2 = true
        if (getState() != 2  || perso.isReady() || fightercible.getPlayer()!!.isReady() || (team == 0 && !valid1) || (team == 1 && !valid2)){
            perso.sendMessage("El jugador no está en tu equipo")
            return
        }

        if(perso.getParty() == null){
            perso.sendMessage("Solo puedes intercambiar los puestos con miembros de tu grupo, que no pareces tener")
            return
        }

        val Players = perso.getParty()!!.getPlayers()
        if (!Players.contains(fightercible.getPlayer())){
            perso.sendMessage("El jugador no está en tu equipo")
            return

        }

        fightercible.getCell()!!.getFighters().clear()
        fighter.getCell()!!.getFighters().clear()
        fightercible.setCell(getMap().getCase(cell2))
        fighter.setCell(getMap().getCase(cell))
        getMap().getCase(cell)!!.addFighter(fighter)
        getMap().getCase(cell2)!!.addFighter(fightercible)
        SocketManager.GAME_SEND_FIGHT_CHANGE_PLACE_PACKET_TO_FIGHT(this, 3, getMap(), perso.getId(), cell)
        SocketManager.GAME_SEND_FIGHT_CHANGE_PLACE_PACKET_TO_FIGHT(this, 3, getMap(), fightercible.getPlayer()!!.getId(), cell2)

    }
}

/** Placement only; never grant control based on an arbitrary client ID. */
fun Fight.moveControlledPreparation(actor: Player, targetId: Int, cell: Int) {
    return synchronized(this) {
        if (actor == null || getState() != 2 || actor.getFight() != this) return
        val from = getFighterByPerso(actor)
        var target = getTeam0().get(targetId)
        if (target == null) target = getTeam1().get(targetId)
        if (from == null || target == null || target.getPlayer() == null || from.getTeam() != target.getTeam() || actor.isReady()) return
        val controlled = target.getPlayer()
        if (controlled != actor) {
            val leader = if (actor.getSlaveLeader() == null) actor else actor.getSlaveLeader()
            if (leader != controlled && controlled!!.getSlaveLeader() != leader) return
            if (actor.getParty() == null || controlled!!.getParty() != actor.getParty()) return
            if (!actor.isOnline() || !controlled.isOnline() || actor.getAccount() == null || controlled.getAccount() == null || actor.getAccount().currentIp == null || actor.getAccount().currentIp.isEmpty() || !java.util.Objects.equals(actor.getAccount().currentIp, controlled.getAccount().currentIp)) return
        }
        // Reuse the native swap verificaciones (party, equipo, listo estado and arranque celdas).
        // The actor's authority over the dragged luchador was verificado above.
        if (controlled.getFight() != this || controlled.isReady() || target.getCell() == null) return
        if (getMap().getCase(cell) == null) return
        if (isOccuped(cell)) {
            if (getMap().getCase(cell)!!.getFighters().size != 1) return
            val occupant = getMap().getCase(cell)!!.getFighters().get(0)
            if (occupant == target || occupant.getPlayer() == null || controlled.getParty() == null || occupant.getPlayer()!!.getParty() != controlled.getParty()) return
            val starts = if (target.getTeam() == 0) getStart0() else getStart1()
            val sourceCell = target.getCell()!!.getId()
            if (starts.stream().noneMatch { start -> start.getId() == sourceCell }) return
            exchangePlace2(controlled, occupant.getId())
        } else exchangePlace(controlled, cell)

    }
}

private fun Fight.addChevalier() {
    var groupData = ""
    var a = 0
    for (F in getTeam0().values) {
        if (F.getPlayer() == null)
            continue
        if (getTeam1().size > getTeam0().size)
            continue
        groupData = groupData + "394," + Constant.getLevelForChevalier(F.getPlayer()!!) + "," + Constant.getLevelForChevalier(F.getPlayer()!!)
        if (a < getTeam0().size - 1)
            groupData = groupData + ";"
        a++
    }
    setMobGroup(Monster.MobGroup(getMapOld().nextObjectId, getInit0().getPlayer()!!.getCurCell()!!.getId(), groupData))
    for (entry in getMobGroup()!!.getMobs().entries) {
        entry.value.setInFightID(entry.key)
        getTeam1().put(entry.key, Fighter(this, entry.value))
    }
    val e: MutableList<MutableMap.MutableEntry<Int, Fighter>> = ArrayList()
    e.addAll(getTeam1().entries)
    for (entry in e) {
        if (entry.value.getPlayer() != null)
            continue
        val f = entry.value
        val cell = getRandomCell(getStart1())
        if (cell == null) {
            getTeam1().remove(f.getId())
        } else {
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, f.getId().toString() + "", f.getId().toString() + "," + EffectConstant.ETAT_PORTE + ",0")
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, f.getId().toString() + "", f.getId().toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
            f.setCell(cell)
            f.getCell()!!.addFighter(f)
            f.setTeam(1)
            SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), getMobGroup()!!.getId(), entry.value)
            SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(getInit1().getPlayer()!!.getCurMap(), getMobGroup()!!.getId(), entry.value)
        }
    }
    SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS_TO_FIGHT(this, 7, getMap())
}

fun Fight.verifIfAllReady() {
    var `val` = true
    if (getType() == Constant.FIGHT_TYPE_DOPEUL) {
        for (f in getTeam0().values) {
            if (f == null || f.getPlayer() == null)
                continue
            val perso = f.getPlayer()
            if (!perso!!.isReady())
                `val` = false
        }
        if (`val`)
            startFight()
        return
    }

    // Se cambio de método para gusano Si es eso que empechait los reboots.
    if (getType() == Constant.FIGHT_TYPE_PVM || getType()==Constant.FIGHT_TYPE_GLADIATROOL&&feature.gladiatrool.GladiaRuntime.ready()) {
        for (f in getTeam0().values) {
            if (f == null || f.getPlayer() == null)
                continue
            val perso = f.getPlayer()
            if (!perso!!.isReady())
                `val` = false
            perso.lastfightmap = perso.getCurMap().getId().toInt().toInt()
            perso.lastfightcell = f.getCell()
        }
    }

    /*for (a in 0 until getTeam0().size) {
        if()
        if (!getTeam0().get(getTeam0().keys.toTypedArray()[a])!!.getPlayer().isReady())
            `val` = false
        getTeam0().get(getTeam0().keys.toTypedArray()[a])!!.getPlayer().lastfightmap = getTeam0().get(getTeam0().keys.toTypedArray()[a])!!.getPlayer().getCurMap().getId()
        getTeam0().get(getTeam0().keys.toTypedArray()[a])!!.getPlayer().lastfightcell = getTeam0().get(getTeam0().keys.toTypedArray()[a]).getCell()
    }*/

    if (getType() != 4 && getType() != 5 && getType() != 7 && getType() != Constant.FIGHT_TYPE_CONQUETE)
        for (a in 0 until getTeam1().size) {
            if(getTeam1()[getTeam1().keys.toTypedArray()[a]]!!.getPlayer() != null)
                if (!getTeam1()[getTeam1().keys.toTypedArray()[a]]!!.getPlayer()!!.isReady())
                    `val` = false
        }

    if (getType() == 5 || getType() == 2)
        `val` = false
    if (`val`)
        startFight()
}
