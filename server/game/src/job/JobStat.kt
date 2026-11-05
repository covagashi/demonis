package job

import area.map.GameCase
import area.map.entity.InteractiveObject
import client.Player
import common.SocketManager
import game.action.GameAction
import game.world.World

import java.util.ArrayList

class JobStat(val id: Int, val template: Job, lvl: Int, xp: Long) {

    private var lvl: Int = lvl
    private var xp: Long = xp
    private var posActions = ArrayList<JobAction>()
    private var isCheap = false
    private var freeOnFails = false
    private var noRessource = false
    private var curAction: JobAction? = null
    var slotsPublic: Int = 0
    var position: Int = 0
        private set

    init {
        this.posActions = JobConstant.getPosActionsToJob(template.id, lvl)
    }

    fun get_lvl(): Int {
        return this.lvl
    }

    fun getXp(): Long {
        return this.xp
    }

    fun getJobActionBySkill(skill: Int): JobAction? {
        for (JA in this.posActions)
            if (JA.getId() == skill)
                return JA
        return null
    }

    fun startAction(id: Int, P: Player, IO: InteractiveObject, GA: GameAction, cell: GameCase) {
        for (JA in this.posActions) {
            if (JA.getId() == id) {
                this.curAction = JA
                JA.startAction(P, IO, GA, cell, this)
                return
            }
        }
        DemonisJobs.refuse(P, GA, "Nivel de oficio insuficiente para esta acción.", "jobLevel", id)
    }

    fun clearAction(action: JobAction) {
        if (this.curAction === action) this.curAction = null
    }

    fun endAction(P: Player, IO: InteractiveObject, GA: GameAction, cell: GameCase) {
        if (this.curAction == null)
            return

        this.curAction!!.endAction(P, IO, GA, cell)
        this.curAction = null
        val list = ArrayList<JobStat>()
        list.add(this)
        SocketManager.GAME_SEND_JX_PACKET(P, list)
    }

    fun addXp(P: Player, xp: Long) {
        if (this.lvl > 99)
            return
        val exLvl = this.lvl
        this.xp += xp

        while (this.xp >= World.world.getExpLevel(this.lvl + 1)!!.metier && this.lvl < 100)
            levelUp(P, false)

        if (this.lvl > exLvl && P.isOnline) {
            val list = ArrayList<JobStat>()
            list.add(this)

            SocketManager.GAME_SEND_JS_PACKET(P, list)
            SocketManager.GAME_SEND_JN_PACKET(P, this.template.id, this.lvl)
            SocketManager.GAME_SEND_STATS_PACKET(P)
            SocketManager.GAME_SEND_Ow_PACKET(P)
            SocketManager.GAME_SEND_JO_PACKET(P, list)
        }
    }

    fun getXpString(s: String): String {
        return World.world.getExpLevel(this.lvl)!!.metier.toString() + s + this.xp + s + World.world.getExpLevel((if (this.lvl < 100) this.lvl + 1 else this.lvl))!!.metier
    }

    fun levelUp(P: Player, send: Boolean) {
        this.lvl++
        this.posActions = JobConstant.getPosActionsToJob(this.template.id, this.lvl)

        if (send) {
            //crearse la listas de JobStats a enviar (Solo aquella ci)
            val list = ArrayList<JobStat>()
            list.add(this)
            SocketManager.GAME_SEND_JS_PACKET(P, list)
            SocketManager.GAME_SEND_STATS_PACKET(P)
            SocketManager.GAME_SEND_Ow_PACKET(P)
            SocketManager.GAME_SEND_JN_PACKET(P, this.template.id, this.lvl)
            SocketManager.GAME_SEND_JO_PACKET(P, list)
        }
        feature.achievements.AchievementRuntime.snapshot(P)
    }

    fun parseJS(): String {
        val str = StringBuilder()
        str.append("|").append(this.template.id).append(";")
        var first = true
        for (JA in this.posActions) {
            if (!first)
                str.append(",")
            else
                first = false
            str.append(JA.getId()).append("~").append(JA.getMin()).append("~")
            if (JA.isCraft())
                str.append("0~0~").append(JA.getChance())
            else
                str.append(JA.getMax()).append("~0~").append(JA.getTime())
        }
        return str.toString()
    }

    fun getOptBinValue(): Int {
        var nbr = 0
        nbr += (if (this.isCheap) 1 else 0)
        nbr += (if (this.freeOnFails) 2 else 0)
        nbr += (if (this.noRessource) 4 else 0)
        return nbr
    }

    fun setOptBinValue(bin: Int) {
        this.isCheap = false
        this.freeOnFails = false
        this.noRessource = false
        this.noRessource = (bin and 4) == 4
        this.freeOnFails = (bin and 2) == 2
        this.isCheap = (bin and 1) == 1
    }

    fun isValidMapAction(id: Int): Boolean {
        for (JA in this.posActions)
            if (JA.getId() == id)
                return true
        return false
    }
}
