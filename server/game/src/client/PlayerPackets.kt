package client

import common.Formulas
import common.SocketManager
import database.Database
import fight.spells.EffectConstant
import game.GameServer
import game.world.World
import java.util.*
import java.util.regex.Pattern
import kernel.Config
import kernel.Constant
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("client.Player")

// Trasladado de `Player` en el sprint S05b: extensiones con el cuerpo original (ver `tools/audit/s05b`).

fun Player.parseALK(): String {
    val perso = StringBuilder()
    perso.append("|")
    perso.append(this.getId()).append(";")
    perso.append(this.getName()).append(";")
    perso.append(this.getLevel()).append(";")
    var gfx = this.gfxId
    if (this.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
        if (this.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate().getId() == 10681)
            gfx = 8037
    perso.append(gfx).append(";")
    var color1 = this.getColor1()
    var color2 = this.getColor2()
    var color3 = this.getColor3()
    if (this.getObjetByPos(Constant.ITEM_POS_MALEDICTION) != null)
        if (this.getObjetByPos(Constant.ITEM_POS_MALEDICTION)!!.getTemplate().getId() == 10838) {
            color1 = 16342021
            color2 = 16342021
            color3 = 16342021
        }
    perso.append(if (color1 != -1) java.lang.Integer.toHexString(color1) else "-1").append(";")
    perso.append(if (color2 != -1) java.lang.Integer.toHexString(color2) else "-1").append(";")
    perso.append(if (color3 != -1) java.lang.Integer.toHexString(color3) else "-1").append(";")
    perso.append(getGMStuffString()).append(";")
    perso.append(if (this.isShowSeller()) 1 else 0).append(";")
    perso.append(Config.INSTANCE.SERVER_ID).append(";")
    if (this.dead.toInt() == 1 && Config.INSTANCE.HEROIC) {
        perso.append(this.dead).append(";").append(0)
    } else {
        perso.append(0)
    }
    return perso.toString()
}

fun Player.sendGameCreate() {
    this.setOnline(true)
    val account = this.account!!
    account.currentPlayer = this
    if (account.gameClient == null)
        return

    val client = account.gameClient
    SocketManager.GAME_SEND_GAME_CREATE(client!!, this.getName())
    SocketManager.GAME_SEND_STATS_PACKET(this)
    // 1.43.7 : envoi de la shortcut bar d'items (chaque entrée comme OrA<pos>;<id>;)
    val shortcutsPacket = this.parseInventoryShortcutsListPacket()
    if (shortcutsPacket.length > 0) {
        for (p in java.util.regex.Pattern.compile("\\|").split(shortcutsPacket)) {
            client.send(p)
        }
    }
    Database.getStatics().playerData.updateLogged(this.id, 1)
    this.verifEquiped()
    if (this.needEndFight() == -1) {
        SocketManager.GAME_SEND_MAPDATA(client, this.curMap!!.getId().toInt(), this.curMap!!.getDate(), this.curMap!!.key)
        SocketManager.GAME_SEND_MAP_FIGHT_COUNT(client, this.getCurMap())
        if (this.getFight() == null) this.curMap!!.addPlayer(this)
    } else {
        try {
            client.parsePacket("GI")
        } catch (e: InterruptedException) {
            log.error("Error en sendGameCreate", e)
        }
    }
}

fun Player.parseToGM(): String {
    val str = StringBuilder()
    if (fight == null && curCell != null)// Fuera de combate
    {
        str.append(curCell!!.getId()).append(";").append(_orientation).append(";")
        str.append("0").append(";") //FIXME:?
        str.append(this.getId()).append(";").append(this.getName()).append(";").append(this.getClasse())
        val frigostWornTitle =feature.frigost.quests.QuestEquipment.displayedTitle(this)
        str.append(if (frigostWornTitle > 0) ("," + frigostWornTitle + ";") else ";")
        var gfx = gfxId
        if (this.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
            if (this.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate().getId() == 10681)
                gfx = 8037
        gfx=feature.frigost.quests.FrigostQuestRuntime.mapAppearance(this,gfx)
        str.append(gfx).append("^").append(_size) //gfxID^size
        str.append(feature.frigost.quests.FrigostQuestRuntime.escortAppearance(this))
        if (this.getObjetByPos(Constant.ITEM_POS_PNJ_SUIVEUR) != null)
            str.append(",").append(Constant.getItemIdByMascotteId(this.getObjetByPos(Constant.ITEM_POS_PNJ_SUIVEUR)!!.getTemplate().getId())).append("^100")
        str.append(";").append(this.getSexe()).append(";")
        str.append(_align).append(",")
        str.append("0").append(",") //FIXME:?
        str.append(if (_showWings) getWingGrade() else "0").append(",")
        str.append(this.getLevel() + this.getId())
        if (_showWings && _deshonor > 0) {
            str.append(",")
            str.append(if (_deshonor > 0) 1 else 0).append(';')
        } else {
            str.append(";")
        }
        var color1 = this.getColor1()
        var color2 = this.getColor2()
        var color3 = this.getColor3()
        if (this.getObjetByPos(Constant.ITEM_POS_MALEDICTION) != null)
            if (this.getObjetByPos(Constant.ITEM_POS_MALEDICTION)!!.getTemplate().getId() == 10838) {
                color1 = 16342021
                color2 = 16342021
                color3 = 16342021
            }

        str.append(if (color1 == -1) "-1" else java.lang.Integer.toHexString(color1)).append(";")
        str.append(if (color2 == -1) "-1" else java.lang.Integer.toHexString(color2)).append(";")
        str.append(if (color3 == -1) "-1" else java.lang.Integer.toHexString(color3)).append(";")
        str.append(getGMStuffString()).append(";")
        if (hasEquiped(10054) || hasEquiped(10055) || hasEquiped(10056) || hasEquiped(10058) || hasEquiped(10061) || hasEquiped(10102)) {
            str.append(3).append(";")
            set_title(2)
        } else {
            if (get_title().toInt() == 2)
                set_title(0)
            // Upstream 1.8.102 (Player.java:2691-2693): le rôle d'administration ne supprime pas l'aura de
            // puissance. L'invisibilité conserve son masquage, même sans groupe de droits.
            str.append(Player.powerAura(this.getLevel(), this.get_size())).append(";")
        }
        str.append(";") //Emote
        str.append(";") //Emote temporizador
        if (this._guildMember != null && this._guildMember!!.guild.haveTenMembers())
            str.append(this._guildMember!!.guild.name).append(";").append(this._guildMember!!.guild.emblem).append(";")
        else
            str.append(";;")
        if (this.dead.toInt() == 1 && !this.isGhost)
            str.append("-1")
        str.append(getSpeed()).append(";") //Restricción
        str.append(if (_onMount && _mount != null) _mount!!.getStringColor(parsecolortomount()) else "").append(";")
        str.append(this.isDead()).append(";")
    }
    return str.toString()
}

fun Player.getGMStuffString(): String {
    val str = StringBuilder()
    var `object` = getObjetByPos(Constant.ITEM_POS_ARME)
    if (`object` != null)
        str.append(java.lang.Integer.toHexString(`object`.getTemplate().getId()))
    str.append(",")
    `object` = getObjetByPos(Constant.ITEM_POS_COIFFE)
    if (`object` != null) {
        `object`.parseStatsString()
        val obvi = `object`.getStats().getEffects().get(970)
        if (obvi == null) {
            val mimibiote = `object`.getTxtStat().get(915)
            if(mimibiote != null)
            {
                str.append(java.lang.Integer.toHexString((mimibiote).toInt()))
            }
            else {
                str.append(java.lang.Integer.toHexString(`object`.getTemplate().getId()))
            }
        } else {
            str.append(java.lang.Integer.toHexString(obvi)).append("~16~").append(`object`.getObvijevanLook())
        }
    }

    str.append(",")
    `object` = getObjetByPos(Constant.ITEM_POS_CAPE)
    if (`object` != null) {
        `object`.parseStatsString()
        val obvi = `object`.getStats().getEffects().get(970)
        if (obvi == null) {
            val mimibiote = `object`.getTxtStat().get(915)
            if(mimibiote != null)
            {
                str.append(java.lang.Integer.toHexString((mimibiote).toInt()))
            }
            else {
                str.append(java.lang.Integer.toHexString(`object`.getTemplate().getId()))
            }
        } else {
            str.append(java.lang.Integer.toHexString(obvi)).append("~17~").append(`object`.getObvijevanLook())
        }
    }

    str.append(",")
    `object` = getObjetByPos(Constant.ITEM_POS_FAMILIER)
    if (`object` != null) {
        `object`.parseStatsString()
        val mimibiote = `object`.getTxtStat().get(915)
        if (mimibiote != null) {
            str.append(java.lang.Integer.toHexString((mimibiote).toInt()))
        } else {
            str.append(java.lang.Integer.toHexString(`object`.getTemplate().getId()))
        }
    }

    str.append(",")
    `object` = getObjetByPos(Constant.ITEM_POS_BOUCLIER)
    if (`object` != null) {
        `object`.parseStatsString()
        val mimibiote = `object`.getTxtStat().get(915)
        if (mimibiote != null) {
            str.append(java.lang.Integer.toHexString((mimibiote).toInt()))
        } else {
            str.append(java.lang.Integer.toHexString(`object`.getTemplate().getId()))
            // Upstream 1.8.102 (Player.java:2817-2818).
            if (feature.runeshield.RuneShieldSystem.isRuneShield(`object`.getTemplate()))
                str.append("~82~1~RSV2:").append(feature.runeshield.RuneShieldSystem.appearanceChoice(`object`))
        }
    }

    return str.toString()
}

fun Player.getAsPacket(): String {
    refreshStats()
    refreshLife(true)
    val ASData = StringBuilder()
    ASData.append("As").append(xpString(",")).append("|")
    ASData.append(kamas).append("|").append(_capital).append("|").append(if (gladiaRun == null) _spellPts else 0).append("|")
    ASData.append(_align).append("~").append(_align).append(",").append(_aLvl).append(",").append(getGrade()).append(",").append(_honor).append(",").append(_deshonor).append(",").append(if (_showWings) "1" else "0").append("|")
    var pdv = this.curPdv
    var pdvMax = this.maxPdv
    val curFight = fight
    if (curFight != null && !curFight.isFinish()) {
        val f = curFight.getFighterByPerso(this)
        if (f != null) {
            pdv = f.getPdv()
            pdvMax = f.getPdvMax()
        }
    }
    val stats = this.getStats()
    val sutffStats = this.getStuffStats()
    val donStats = this.getDonsStats()
    val buffStats = this.getBuffsStats()
    val totalStats = this.getTotalStats()

    ASData.append(pdv).append(",").append(pdvMax).append("|")
    ASData.append(this.getEnergy()).append(",10000|")
    ASData.append(getInitiative()).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_PROS) + sutffStats.getEffect(EffectConstant.STATS_ADD_PROS) + ((Math.ceil(((totalStats.getEffect(EffectConstant.STATS_ADD_CHAN) - getPrestigeStats().getEffect(EffectConstant.STATS_ADD_CHAN)) / 10).toDouble()).toInt())) + buffStats.getEffect(EffectConstant.STATS_ADD_PROS) + ((Math.ceil((buffStats.getEffect(EffectConstant.STATS_ADD_CHAN) / 10).toDouble()).toInt()))).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_PA)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_PA)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_PA)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_PA)).append(",").append(totalStats.getEffect(EffectConstant.STATS_ADD_PA)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_PM)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_PM)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_PM)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_PM)).append(",").append(totalStats.getEffect(EffectConstant.STATS_ADD_PM)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_FORC)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_FORC)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_FORC)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_FORC)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_VITA)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_VITA)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_VITA)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_VITA)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_SAGE)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_SAGE)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_SAGE)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_SAGE)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_CHAN)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_CHAN)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_CHAN)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_CHAN)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_AGIL)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_AGIL)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_AGIL)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_AGIL)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_INTE)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_INTE)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_INTE)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_INTE)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_PO)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_PO)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_PO)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_PO)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_CREATURE)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_CREATURE)).append(",").append(donStats.getEffect(EffectConstant.STATS_CREATURE)).append(",").append(buffStats.getEffect(EffectConstant.STATS_CREATURE)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_DOMA)+stats.getEffect(EffectConstant.STATS_ADD_DOMA2)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_DOMA)+sutffStats.getEffect(EffectConstant.STATS_ADD_DOMA2)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_DOMA)+donStats.getEffect(EffectConstant.STATS_ADD_DOMA2)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_DOMA)+buffStats.getEffect(EffectConstant.STATS_ADD_DOMA2)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_PDOM)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_PDOM)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_PDOM)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_PDOM)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_MAITRISE)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_MAITRISE)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_MAITRISE)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_MAITRISE)).append("|") //ASData.append("0,0,0,0|");//Maitrise ?
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_PERDOM)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_PERDOM)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_PERDOM)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_PERDOM)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_TRAPDOM)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_TRAPDOM)).append(",").append(donStats.getEffect(EffectConstant.STATS_TRAPDOM)).append(",").append(buffStats.getEffect(EffectConstant.STATS_TRAPDOM)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_TRAPPER)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_TRAPPER)).append(",").append(donStats.getEffect(EffectConstant.STATS_TRAPPER)).append(",").append(buffStats.getEffect(EffectConstant.STATS_TRAPPER)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_SOIN)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_SOIN)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_SOIN)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_SOIN)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_RETDOM)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_RETDOM)).append(",").append(donStats.getEffect(EffectConstant.STATS_RETDOM)).append(",").append(buffStats.getEffect(EffectConstant.STATS_RETDOM)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_CC)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_CC)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_CC)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_CC)).append(",").append(totalStats.getEffect(EffectConstant.STATS_ADD_CC)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_EC)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_EC)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_EC)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_EC)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_AFLEE)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_AFLEE)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_AFLEE)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_AFLEE)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_MFLEE)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_MFLEE)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_MFLEE)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_MFLEE)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_R_NEU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_R_NEU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_NEU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_NEU)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_RP_NEU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_RP_NEU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_NEU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_NEU)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_R_PVP_NEU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_NEU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_NEU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_NEU)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_RP_PVP_NEU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_NEU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_NEU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_NEU)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_R_TER)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_R_TER)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_TER)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_TER)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_RP_TER)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_RP_TER)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_TER)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_TER)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_R_PVP_TER)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_TER)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_TER)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_TER)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_RP_PVP_TER)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_TER)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_TER)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_TER)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_R_EAU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_R_EAU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_EAU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_EAU)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_RP_EAU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_RP_EAU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_EAU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_EAU)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_R_PVP_EAU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_EAU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_EAU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_EAU)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_RP_PVP_EAU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_EAU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_EAU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_EAU)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_R_AIR)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_R_AIR)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_AIR)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_AIR)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_RP_AIR)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_RP_AIR)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_AIR)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_AIR)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_R_PVP_AIR)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_AIR)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_AIR)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_AIR)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_RP_PVP_AIR)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_AIR)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_AIR)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_AIR)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_R_FEU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_R_FEU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_FEU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_FEU)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_RP_FEU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_RP_FEU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_FEU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_FEU)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_R_PVP_FEU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_FEU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_FEU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_FEU)).append("|")
    ASData.append(stats.getEffect(EffectConstant.STATS_ADD_RP_PVP_FEU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_FEU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_FEU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_FEU)).append("|")
    return ASData.toString()
}

fun Player.stringStatsComplemento(): String {
    refreshStats()
    refreshLife(true)
    val ASData = StringBuilder()
    ASData.append("As").append(xpString(",")).append("|")
    ASData.append(kamas).append("|").append(_capital).append("|").append(if (gladiaRun == null) _spellPts else 0).append("|")
    ASData.append(_align).append("~").append(_align).append(",").append(_aLvl).append(",").append(getGrade()).append(",").append(_honor).append(",").append(_deshonor).append(",").append(if (_showWings) "1" else "0").append("|")
    var pdv = this.curPdv
    var pdvMax = this.maxPdv
    val curFight = fight
    if (curFight != null && !curFight.isFinish()) {
        val f = curFight.getFighterByPerso(this)
        if (f != null) {
            pdv = f.getPdv()
            pdvMax = f.getPdvMax()
        }
    }
    ASData.append(pdv).append(",").append(pdvMax).append("|")
    ASData.append(this.getEnergy()).append(",10000|")
    ASData.append(getInitiative()).append("|")
    return ASData.toString()
}

fun Player.stringStats(): String {
    val str = StringBuilder()
    str.append(stringStatsComplemento())
    var base = 0
    var equipement = 0
    var bendMald = 0
    var buff = 0
    var total = 0
    val stats = this.getStats()
    val stuffStats = this.getStuffStats()
    val donStats = this.getDonsStats()
    val buffStats = this.getBuffsStats()
    val totalStats = this.getTotalStats()
    total = (stats.getEffect(EffectConstant.STATS_ADD_PROS) + this.getStuffStats().getEffect(EffectConstant.STATS_ADD_PROS) + ((Math.ceil(((totalStats.getEffect(EffectConstant.STATS_ADD_CHAN) - getPrestigeStats().getEffect(EffectConstant.STATS_ADD_CHAN)) / 10).toDouble()).toInt())) + buffStats.getEffect(EffectConstant.STATS_ADD_PROS) + (Math.ceil((buffStats.getEffect(EffectConstant.STATS_ADD_CHAN) / 10).toDouble()).toInt())).toInt()
    // prospeccion
    str.append(total).append("|")
    val statsArray = intArrayOf(111, 128, 118, 125, 124, 123, 119, 126, 117, 182, 112, 142, 165, 138, 178, 225, 226, 220, 115,
            122, 160, 161, 244, 214, 264, 254, 240, 210, 260, 250, 241, 211, 261, 251, 242, 212, 262, 252, 243, 213, 263, 253)
    for (s in statsArray) {
            base = stats.getEffect(s)
            equipement = stuffStats.getEffect(s)
            bendMald = donStats.getEffect(s)
            buff = buffStats.getEffect(s)
            total = totalStats.getEffect(s)
        str.append(base).append(",").append(equipement).append(",").append(bendMald).append(",").append(buff).append(",").append(total).append("|")
    }
    return str.toString()
}

fun Player.xpString(c: String): String {
    if (!_morphMode) {
return (this.getDisplayedNativeXp()).toString()+ c + World.world.getPersoXpMin(this.getLevel()) + c + World.world.getPersoXpMax(this.getLevel())
    } else {
        if (this.getObjetByPos(Constant.ITEM_POS_ARME) != null)
            if (Constant.isIncarnationWeapon(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId()))
                if (this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.ERR_STATS_XP) != null)
return (this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.ERR_STATS_XP)).toString()+ c + World.world.getBanditsXpMin(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.STATS_NIVEAU)!!) + c + World.world.getBanditsXpMax(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.STATS_NIVEAU)!!)
    }
return (1).toString()+ c + 1 + c + 1
}

fun Player.stringStats2(): String {
    val str = StringBuilder("Ak")
    str.append(stringStatsComplement())
    return str.toString()
}

fun Player.stringStatsComplement(): String {
    val str = StringBuilder()
    str.append(stringExperience(",")).append("|")
    str.append(kamas).append("|")
    if (_morphMode != true) {
        str.append("0|0|")
    } else {
        str.append(_capital).append("|").append(_spellPts).append("|")
    }
    str.append(_align).append("~")
    str.append(_align).append(",") // fake alineacion, si su diferentes se activa haveFakeAlignment
    str.append(_aLvl).append(",") // orden alineacion
    str.append(getGrade()).append(",") // nValue
    str.append(_honor).append(",") // nHonour
    str.append(_deshonor).append(",") // nDisgrace
    str.append(if (is_showWings()) "1" else "0").append("|") // bEnabled
    var PDV = getCurPdv()
    var PDVMax = getMaxPdv()
    val curFight2 = fight
    if (curFight2 != null && curFight2.getFighterByPerso(this) != null) {
        val luchador = curFight2.getFighterByPerso(this)
        if (luchador != null) {
            PDV = luchador.getPdv()
            PDVMax = luchador.getPdvMax()
        }
    }
    str.append(PDV).append(",").append(PDVMax).append("|")
    str.append(energy).append(",10000|")
    return str.toString()
}

fun Player.parseToPM(): String {
    val str = StringBuilder()
    str.append(this.getId()).append(";")
    str.append(this.getName()).append(";")
    str.append(gfxId).append(";")
    var color1 = this.getColor1()
    var color2 = this.getColor2()
    var color3 = this.getColor3()
    if (this.getObjetByPos(Constant.ITEM_POS_MALEDICTION) != null)
        if (this.getObjetByPos(Constant.ITEM_POS_MALEDICTION)!!.getTemplate().getId() == 10838) {
            color1 = 16342021
            color2 = 16342021
            color3 = 16342021
        }
    str.append(color1).append(";")
    str.append(color2).append(";")
    str.append(color3).append(";")
    str.append(getGMStuffString()).append(";")
    str.append(this.curPdv).append(",").append(this.maxPdv).append(";")
    str.append(this.getLevel()).append(";")
    str.append(getInitiative()).append(";")
    str.append(getProspection()).append(";")
    str.append("0") //Side = ?
    return str.toString()
}

fun Player.getStringVar(str: String): String {
    when (str) {
        "name" -> {
            return this.getName()
        }
        "bankCost" -> {
return (getBankCost()).toString()+ ""
        }
        "points" -> {
return (this.getAccount().getBoutiquePoints()).toString()+ ""
        }
        "nbrOnline" -> {
return (GameServer.getClients().size).toString()+ ""
        }
        "align" -> {
            return World.world.getStatOfAlign()
        }
    }
    return ""
}

fun Player.parseToFriendList(guid: Int): String {
    val str = StringBuilder()
    str.append(";")
    str.append("?;")
    str.append(this.getName()).append(";")
    if (account!!.isFriendWith(guid)) {
        str.append(this.getLevel()).append(";")
        str.append(_align).append(";")
    } else {
        str.append("?;")
        str.append("-1;")
    }
    str.append(this.getClasse()).append(";")
    str.append(this.getSexe()).append(";")
    str.append(gfxId)
    return str.toString()
}

fun Player.parseToEnemyList(guid: Int): String {
    val str = StringBuilder()
    str.append(";")
    str.append("?;")
    str.append(this.getName()).append(";")
    if (account!!.isFriendWith(guid)) {
        str.append(this.getLevel()).append(";")
        str.append(_align).append(";")
    } else {
        str.append("?;")
        str.append("-1;")
    }
    str.append(this.getClasse()).append(";")
    str.append(this.getSexe()).append(";")
    str.append(gfxId)
    return str.toString()
}

fun Player.parseEmoteToDB(): String {
    val str = StringBuilder()
    var isFirst = true
    for (i in emotes) {
        if (isFirst)
            str.append(i).append("")
        else
            str.append(";").append(i)
        isFirst = false
    }
    return str.toString()
}

fun Player.getQuestGmPacket(): String {
    val packet = StringBuilder()
    var nb = 0
    packet.append("+")
    for (qPerso in questList.values) {
        packet.append(qPerso.quest!!.id).append(";")
        packet.append(if (qPerso.isFinish) 1 else 0)
        if (nb < questList.size - 1)
            packet.append("|")
        nb++
    }
    return packet.toString()
}

// para gusano las celdas de combate del personaje (sobria su mapa)
fun Player.showFightCells() {
    val places = this.getCurMap().getPlaces()
    if (places.indexOf('|') == -1 || places.length < 2) {
        val mess = "Las plazas no han sido definidas"
        this.sendMessage(mess)
        return
    }
    SocketManager.send(this, "GZB"+ places)
    //SocketManager.send(this, "GZB"+ places)
}

fun Player.getWrPacket(palier: Int): String {

    var packet = ""
    try {
        val WrData = StringBuilder()
        WrData.append("wr")
        val tonics0 = Formulas.getRandomsInt(Constant.TONIQUE1, 7)
        val tonics1 = Formulas.getRandomsInt(Constant.TONIQUE2, 7)
        val classeid = Constant.getClasseByMorphWeapon(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId())
        val tonics2spell = Constant.getToniques3byclasse(classeid)
        val tonics2final: ArrayList<Int> = ArrayList()
        val tonics2toIgnore = this.getAllToniqueID()
        for (tonicid in tonics2spell) {
            if (!tonics2toIgnore.contains(tonicid)) {
                tonics2final.add(tonicid)
            }
        }
        val tonics2nospell: ArrayList<Int> = ArrayList()
        tonics2nospell.add(16024)
        tonics2nospell.add(16025)
        tonics2nospell.add(16026)
        tonics2final.addAll(tonics2nospell)
        val nombresAleatoires = IntArray(tonics2final.size)
        var k = 0
        for (id in tonics2final) {
            nombresAleatoires[k] = id
            k++
        }

        val tonics2 = Formulas.getRandomsInt( nombresAleatoires, 7)
        var tonic0 = 0
        var tonic1 = 0
        var tonic2 = 0
        for (i in 0 until tonics0.size) {
            if (i == 0 || i == tonics0.size - 1) {
                WrData.append((tonics0[i]).toString()+ ";")
                if (tonic0 == 0) {
                    tonic0 = tonics0[i]
                }
            } else {
                WrData.append((tonics0[i]).toString()+ ",")
            }
        }
        WrData.append(Constant.getStatStringbyPalier(palier+1) + "|")
        for (i in 0 until tonics1.size) {
            if (i == 0 || i == tonics1.size - 1) {
                WrData.append((tonics1[i]).toString()+ ";")
                if (tonic1 == 0) {
                    tonic1 = tonics1[i]
                }
            } else {
                WrData.append((tonics1[i]).toString()+ ",")
            }
        }
        WrData.append(Constant.getStatStringbyPalier(palier+1) + "|")
        for (i in 0 until tonics2.size) {
            if (i == 0 || i == tonics2.size - 1) {
                WrData.append((tonics2[i]).toString()+ ";")
                if (tonic2 == 0) {
                    tonic2 = tonics2[i]
                }
            } else {
                WrData.append((tonics2[i]).toString()+ ",")
            }
        }
        WrData.append(Constant.getStatStringbyPalier(palier+1) + "|")
        WrData.append((palier).toString()+ "|")
        WrData.append("10;20;40;60;90;120;160;200;250;300")
        packet = WrData.toString()
        this.LastTonicProposed[0] =tonic0
        this.LastTonicProposed[1] =tonic1
        this.LastTonicProposed[2] =tonic2
        this.lastTonicPacket = packet
    }
    catch (e: Exception){
        log.info(e.toString())
    }
    return packet
}
