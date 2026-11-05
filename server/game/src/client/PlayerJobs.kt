package client

import area.map.GameCase
import area.map.entity.InteractiveObject
import common.SocketManager
import game.action.GameAction
import java.util.*
import java.util.regex.Pattern
import job.DemonisJobs
import job.Job
import job.JobAction
import job.JobStat
import kernel.Constant
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("client.Player")

// Trasladado de `Player` en el sprint S05b: extensiones con el cuerpo original (ver `tools/audit/s05b`).

fun Player.learnJob(m: Job): Int {
    if (m == null || !job.DemonisJobs.playable(m.id)) return -1
    for (entry in _metiers.entries) {
        if (entry.value.template.id == m.id)//Si el jugador a déjé el oficio
            return -1
    }
    var pos = 0
    //Posición en función del oficio
    when (m.id){
        2 -> {
            pos = 0
        }
        24 -> {
            pos = 2
        }
        28 -> {
            pos = 3
        }
        25 -> {
            pos = 4
        }
        36 -> {
            pos = 5
        }
        58 -> {
            pos = 6
        }
        41 -> {
            pos = 7
        }
        56 -> {
            pos = 8
        }
        26 -> {
            pos = 9
        }
        15 -> {
            pos = 10
        }
        16 -> {
            pos = 11
        }
        27 -> {
            pos = 12
        }
        11 -> {
            pos = 13
        }
        14 -> {
            pos = 14
        }
        17 -> {
            pos = 15
        }
        20 -> {
            pos = 16
        }
        31 -> {
            pos = 17
        }
        13 -> {
            pos = 18
        }
        18 -> {
            pos = 19
        }
        19 -> {
            pos = 20
        }
        60 -> {
            pos = 21
        }
        65 -> {
            pos = 22
        }
        62 -> {
            pos = 23
        }
        63 -> {
            pos = 24
        }
        64 -> {
            pos = 25
        }
        43 -> {
            pos = 26
        }
        44 -> {
            pos = 27
        }
        45 -> {
            pos = 28
        }
        46 -> {
            pos = 29
        }
        47 -> {
            pos = 30
        }
        48 -> {
            pos = 31
        }
        49 -> {
            pos = 32
        }
        50 -> {
            pos = 33
        }
    }

    val sm = JobStat(pos, m, 1, 0)
    _metiers.put(pos, sm) //Se aprende el oficio lvl 1 con 0 xp
    if (isOnline) {
        //crearse la listas de JobStats a enviar (Solo aquella ci)
        val list: ArrayList<JobStat> = ArrayList()
        list.add(sm)
        SocketManager.GAME_SEND_Im_PACKET(this, "02;" + m.id)
        //paquete JS
        SocketManager.GAME_SEND_JS_PACKET(this, list)
        //paquete JX
        SocketManager.GAME_SEND_JX_PACKET(this, list)
        //Paquete JO (Oficio Opción)
        SocketManager.GAME_SEND_JO_PACKET(this, list)
        //GameObject obj = getObjetByPos(Constant.ITEM_POS_ARME)
        //if (obj != null)
            //if (sm.getTemplate().isValidTool(obj.getTemplate().id))
                SocketManager.GAME_SEND_OT_PACKET(account!!.gameClient!!, m.id)
    }
    return pos
}

fun Player.getPosByJob(jobID: Int): Int {
    var pos =0
    when (jobID){
        2 -> {
            pos = 0
        }
        24 -> {
            pos = 2
        }
        28 -> {
            pos = 3
        }
        25 -> {
            pos = 4
        }
        36 -> {
            pos = 5
        }
        58 -> {
            pos = 6
        }
        41 -> {
            pos = 7
        }
        56 -> {
            pos = 8
        }
        26 -> {
            pos = 9
        }
        15 -> {
            pos = 10
        }
        16 -> {
            pos = 11
        }
        27 -> {
            pos = 12
        }
        11 -> {
            pos = 13
        }
        14 -> {
            pos = 14
        }
        17 -> {
            pos = 15
        }
        20 -> {
            pos = 16
        }
        31 -> {
            pos = 17
        }
        13 -> {
            pos = 18
        }
        18 -> {
            pos = 19
        }
        19 -> {
            pos = 20
        }
        60 -> {
            pos = 21
        }
        65 -> {
            pos = 22
        }
        62 -> {
            pos = 23
        }
        63 -> {
            pos = 24
        }
        64 -> {
            pos = 25
        }
        43 -> {
            pos = 26
        }
        44 -> {
            pos = 27
        }
        45 -> {
            pos = 28
        }
        46 -> {
            pos = 29
        }
        47 -> {
            pos = 30
        }
        48 -> {
            pos = 31
        }
        49 -> {
            pos = 32
        }
        50 -> {
            pos = 33
        }
    }
    return pos
}

fun Player.startActionOnCell(GA: GameAction) {
    var cellID = -1
    var action = -1
    try {
        cellID = java.util.regex.Pattern.compile(";").split(GA.args!!)[0].toInt()
        action = java.util.regex.Pattern.compile(";").split(GA.args!!)[1].toInt()
    } catch (e: Exception) {
        log.error("Error en startActionOnCell", e)
    }
    if (cellID == -1 || action == -1)
        return
    //Si casilla inválido

    if (job.JobConstant.isJobAction(action)) {
        val cell = this.curMap!!.getCase(cellID)
        if (cell == null) { job.DemonisJobs.refuse(this, GA, "Casilla de oficio inválida.", "cell", action); return; }
        synchronized (cell) {
            if (job.DemonisJobs.allowed(this, GA, cell, action)) cell.startAction(this, GA)
        }
        return
    }
    val curMap = this.curMap!!
    if (curMap.getCase(cellID) == null || !curMap.getCase(cellID)!!.canDoAction(action))
        return
    curMap.getCase(cellID)!!.startAction(this, GA)
}

fun Player.finishActionOnCell(GA: GameAction) {
    var cellID = -1
    try {
        cellID = java.util.regex.Pattern.compile(";").split(GA.args!!)[0].toInt()
    } catch (e: Exception) {
        log.error("Error en finishActionOnCell", e)
    }
    if (cellID == -1)
        return
    this.curMap!!.getCase(cellID)!!.finishAction(this, GA)
}

fun Player.getJobs(): ArrayList<Job>? {
    val list: ArrayList<Job> = ArrayList()
    for (js in _metiers.values)
        if (js.template != null)
            list.add(js.template)
    return if (list.isEmpty()) null else list
}

fun Player.doJobAction(actionID: Int, `object`: InteractiveObject, GA: GameAction, cell: GameCase) {
    val SM = getMetierBySkill(actionID)
    if (SM == null) {
        when ((actionID).toInt()) {
            151 -> {
                JobAction(151, 4, 0, true, 100, 0).startAction(this, `object`, GA, cell)
                return
            }
            121 -> {
                JobAction(121, 8, 0, true, 100, 0).startAction(this, `object`, GA, cell)
                return
            }
            110 -> {
                JobAction(110, 2, 0, true, 100, 0).startAction(this, `object`, GA, cell)
                return
            }
            22 -> {
                JobAction(22, 1, 0, true, 100, 0).startAction(this, `object`, GA, cell)
                return

            }
        }
        job.DemonisJobs.refuse(this, GA, "Oficio ausente o nivel insuficiente para esta acción.", "noJob", actionID)
        return
    }
    SM.startAction(actionID, this, `object`, GA, cell)
}

fun Player.finishJobAction(actionID: Int, `object`: InteractiveObject, GA: GameAction, cell: GameCase) {
    val SM = getMetierBySkill(actionID)
    if (SM == null)
        return
    SM.endAction(this, `object`, GA, cell)
}

fun Player.parseJobData(): String {
    val str = StringBuilder()
    if (_metiers.isEmpty())
        return ""
    for (SM in _metiers.values) {
        if (SM == null)
            continue
        if (str.length > 0)
            str.append(";")
        str.append(SM.template.id).append(",").append(SM.getXp())
    }
    return str.toString()
}

fun Player.totalJobBasic(): Int {
    var i = 0
    for (SM in _metiers.values) {
        // Si es un oficio 'basic' :
        if (SM.template.id == 2 || SM.template.id == 11 || SM.template.id == 13 || SM.template.id == 14 || SM.template.id == 15 || SM.template.id == 16 || SM.template.id == 17 || SM.template.id == 18 || SM.template.id == 19 || SM.template.id == 20 || SM.template.id == 24 || SM.template.id == 25 || SM.template.id == 26 || SM.template.id == 27 || SM.template.id == 28 || SM.template.id == 31 || SM.template.id == 36 || SM.template.id == 41 || SM.template.id == 56 || SM.template.id == 58 || SM.template.id == 60 || SM.template.id == 65) {
            i++
        }
    }
    return i
}

fun Player.totalJobFM(): Int {
    var i = 0
    for (SM in _metiers.values) {
        // Si es una spécialisation 'FM' :
        if (SM.template.id == 43 || SM.template.id == 44 || SM.template.id == 45 || SM.template.id == 46 || SM.template.id == 47 || SM.template.id == 48 || SM.template.id == 49 || SM.template.id == 50 || SM.template.id == 62 || SM.template.id == 63 || SM.template.id == 64) {
            i++
        }
    }
    return i
}

fun Player.getMetierBySkill(skID: Int): JobStat? {
    for (SM in _metiers.values)
        if (SM.isValidMapAction(skID))
            return SM
    return null
}

fun Player.getMetierByID(job: Int): JobStat? {
    for (SM in _metiers.values)
        if (SM.template.id == job)
            return SM
    return null
}

fun Player.refreshCraftSecure(unequip: Boolean) {
    for (player in this.getCurMap().getPlayers()) {
        if(player == null)
            continue
        val jobs = player.getJobs()
        if (jobs != null) {
            val `object` = player.getObjetByPos(Constant.ITEM_POS_ARME)
            if (!job.DemonisJobs.TOOLLESS && `object` == null) {
                if (unequip) {
                    for (target in this.getCurMap().getPlayers())
                        target.send("EW+" + player.getId() + "|")
                }
                continue
            }

            val packet = "EW+" + player.getId() + "|"
            var data = ""

            for (job in jobs) {
                if (job.skills.isEmpty())
                    continue
                if (!DemonisJobs.TOOLLESS && !job.isValidTool(`object`!!.getTemplate().getId()))
                    continue
                for (cell in this.getCurMap().getCases()) {
                    if (cell.getObject() != null) {
                        if (cell.getObject()!!.template != null) {
                            val io = cell.getObject()!!.template!!.id
                            val skills = job.skills.get(io)
                            if (skills != null)
                                for (skill in skills)
                                    if (player.getMetierBySkill(skill) != null && !java.util.Arrays.asList(*java.util.regex.Pattern.compile(";").split(data)).contains(java.lang.String.valueOf(skill)))
                                        data += if (data.isEmpty()) skill else ";" + skill
                        }
                    }
                }

                /*if (!data.isEmpty())
                    break;*/
            }

            for (target in this.getCurMap().getPlayers())
                target.send(packet + data)
        }
    }
}
