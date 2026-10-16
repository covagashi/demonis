package client

import common.SocketManager
import database.Database
import game.world.World
import java.util.*
import java.util.regex.Pattern
import kernel.Constant
import org.apache.commons.lang3.ArrayUtils
import quest.Quest
import quest.QuestPlayer

// Trasladado de `Player` en el sprint S05b: extensiones con el cuerpo original (ver `tools/audit/s05b`).

fun Player.haveTitrebyID(Id: Int): Boolean {
    var titres = World.world.getTitres()
    val titlepossess = this.getAllTitle()
    if(titlepossess == null || titlepossess === "" ||titlepossess.isEmpty() ||titlepossess.isBlank())
        return false
    if(titlepossess.contains(",")) {
        val words = java.util.regex.Pattern.compile(",").split(titlepossess)
        val arr = IntArray(words.size)
        for (i in 0 until words.size) {
            arr[i] = Integer.valueOf(words[i])
        }

        if( ArrayUtils.contains( arr, Id ) ){
            return true
        }
    }
    else{
        val titreid = Integer.valueOf(titlepossess)
        if(titreid == Id){
            return true
        }
    }

    return false
}

fun Player.setAllTitle(title: String) {
        var title = title
    var erreur = false
    if (title.equals("") ||title.isEmpty() || title == null)
        title = "0"
    if (_allTitle != null)
        for (i in java.util.regex.Pattern.compile(",").split(_allTitle))
            if (i.equals(title))
                erreur = true
    if (_allTitle == null && !erreur)
        _allTitle = title
    else if (!erreur)
        _allTitle += "," + title
    Database.getStatics().playerData.updateTitles(this.getId(), _allTitle!!)
}

fun Player.addChanel(chan: String) {
    if (_canaux!!.indexOf(chan) >= 0)
        return
    _canaux += chan
    SocketManager.GAME_SEND_cC_PACKET(this, '+', chan)
}

fun Player.get_wife_friendlist(): String {
    val wife = World.world.getPlayer(this.wife)
    val str = StringBuilder()
    if (wife != null) {
        var color1 = wife.getColor1()
        var color2 = wife.getColor2()
        var color3 = wife.getColor3()
        if (wife.getObjetByPos(Constant.ITEM_POS_MALEDICTION) != null)
            if (wife.getObjetByPos(Constant.ITEM_POS_MALEDICTION)!!.getTemplate().getId() == 10838) {
                color1 = 16342021
                color2 = 16342021
                color3 = 16342021
            }
        str.append(wife.getName()).append("|").append(wife.getGfxId()).append("|").append(color1).append("|").append(color2).append("|").append(color3).append("|")
        if (!wife.isOnline()) {
            str.append("|")
        } else {
            str.append(wife.parse_towife()).append("|")
        }
    } else {
        str.append("|")
    }
    return str.toString()
}

fun Player.parse_towife(): String {
    var f = 0
    if (fight != null) {
        f = 1
    }
return (curMap!!.getId()).toString()+ "|" + this.getLevel() + "|" + f
}

fun Player.meetWife(p: Player?) {
    if (p == null)
        return //  Debería theoriquement jamás se produire.

    if (this.getPodUsed() >= this.getMaxPod()) // Rechazar la téléportation si se es lleno pods.
    {
        SocketManager.GAME_SEND_Im_PACKET(this, "170")
        return
    }

    val curMap = this.curMap!!
    val dist = (curMap.getX() - p.getCurMap().getX()) * (curMap.getX() - p.getCurMap().getX()) + (curMap.getY() - p.getCurMap().getY()) * (curMap.getY() - p.getCurMap().getY())
    if (dist > 100 || p.getCurMap().getId() == this.getCurMap().getId())// La distancia es demasiado gran...
    {
        if (p.getSexe() == 0)
            SocketManager.GAME_SEND_Im_PACKET(this, "178")
        else
            SocketManager.GAME_SEND_Im_PACKET(this, "179")
        return
    }

    val cellPositiontoadd = Constant.getNearestCellIdUnused(p)
    if (cellPositiontoadd == -1) {
        if (p.getSexe() == 0)
            SocketManager.GAME_SEND_Im_PACKET(this, "141")
        else
            SocketManager.GAME_SEND_Im_PACKET(this, "142")
        return
    }

    teleport(p.getCurMap().getId(), cellPositiontoadd)
}

fun Player.Divorce() {
    if (isOnline())
        SocketManager.GAME_SEND_Im_PACKET(this, "047;" + World.world.getPlayer(wife)!!.getName())
    wife = 0
    Database.getStatics().playerData.update(this)
}

fun Player.getQuestPersoByQuest(quest: Quest): QuestPlayer? {
    for (questPlayer in this.questList.values)
        if (questPlayer != null && questPlayer.quest!!.id == quest.id)
            return questPlayer
    return null
}

fun Player.getQuestPersoByQuestId(id: Int): QuestPlayer? {
    for (qPerso in questList.values)
        if (qPerso.quest!!.id == id)
            return qPerso
    return null
}
