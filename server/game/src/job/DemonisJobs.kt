package job

import area.map.GameCase
import client.Player
import common.PathFinding
import common.SocketManager
import game.action.GameAction
import game.world.World
import `object`.ObjectTemplate
import client.getMetierByID
import client.getMetierBySkill
import client.learnJob

/** Audited 1.8.52 catálogo: playable oficios with native skills and cliente icons.  */
object DemonisJobs {
    @JvmField
    val TOOLLESS = true
    private val IDS = intArrayOf(2, 11, 13, 14, 15, 16, 17, 18, 19, 20, 24, 25, 26, 27, 28, 31, 36, 41, 43, 44, 45, 46, 47, 48, 49, 50, 56, 58, 60, 62, 63, 64, 65)

    @JvmStatic
    fun ids(): IntArray {
        return IDS.clone()
    }

    @JvmStatic
    fun playable(id: Int): Boolean {
        return java.util.Arrays.binarySearch(IDS, id) >= 0
    }

    @JvmStatic
    fun ensureAll(player: Player) {
        for (id in IDS) if (World.world.getMetier(id) == null)
            throw IllegalStateException("Incomplete Demonis jobs catalogue: $id")
        for (id in IDS) if (player.getMetierByID(id) == null) player.learnJob(World.world.getMetier(id)!!)
    }

    @JvmStatic
    fun fishingRange(level: Int): Int {
        var range = 2
        for (id in intArrayOf(8541, 6661, 596, 1866, 1865, 1864, 1867, 2188, 1863, 1862, 1868, 1861, 1860, 2366)) {
            val tool = World.world.getObjTemplate(id)
            if (tool != null && tool.level <= level) range = Math.max(range, JobConstant.getDistCanne(id))
        }
        return Math.min(9, range)
    }

    @JvmStatic
    fun refuse(player: Player, action: GameAction, message: String, reason: String = "refused", skill: Int = -1) {
        JobTelemetry.rejected(player, "use", skill, reason, mapOf("message" to message))
        if (player.gameClient != null) {
            player.gameClient.removeAction(action)
            SocketManager.GAME_SEND_GA_PACKET(player.gameClient, "", "0", "", "")
            SocketManager.GAME_SEND_MESSAGE(player, message)
        }
        // A rejected request must not cancel another acción already in progress.
        if (player.curJobAction == null) {
            player.doAction = false
            if (player.gameAction === action) player.gameAction = null
        }
    }

    @JvmStatic
    fun allowed(player: Player, action: GameAction, cell: GameCase?, skill: Int): Boolean {
        if (player.fight != null || player.isDead().toInt() != 0 || player.isBusyForJob()
            || player.exchangeAction != null || player.curJobAction != null || player.doAction
        ) {
            val state = when {
                player.fight != null -> "fight"
                player.isDead().toInt() != 0 -> "dead"
                player.exchangeAction != null -> "exchange"
                player.curJobAction != null -> "jobAction"
                player.doAction -> "doAction"
                else -> "busy"
            }
            refuse(player, action, "Imposible ejercer un oficio en tu estado actual.", "state:$state", skill); return false
        }
        if (cell == null || cell.`object` == null || !cell.canDoAction(skill)) {
            refuse(player, action, "Este recurso o taller no permite esta acción.", "cell", skill); return false
        }
        val job = player.getMetierBySkill(skill)
        val technical = skill == 22 || skill == 110 || skill == 121 || skill == 151
        if (job == null && !technical) {
            refuse(player, action, "Oficio ausente o nivel de oficio insuficiente para esta acción.", "noJob", skill); return false
        }
        val work = job?.getJobActionBySkill(skill)
        val range =
            if (work == null || work.isCraft()) 3 else if (job.template.id == 36) fishingRange(job.get_lvl()) else 1
        // Upstream 1.8.102 (DemonisJobs.java:60-61).
        val adjacentHarvest = work != null && !work.isCraft() && job.template.id != 36
        val fromCell = player.curCell
        if (fromCell == null || !withinInteractionRange(player.curMap, fromCell.id, cell, range, adjacentHarvest)) {
            refuse(player, action, "Estás demasiado lejos del recurso o del taller.", "distance", skill); return false
        }
        if (work != null && !work.isCraft() && (!cell.`object`!!.isInteractive || cell.`object`!!.state != JobConstant.IOBJECT_STATE_FULL)) {
            refuse(player, action, "Este recurso no está disponible actualmente.", "resourceBusy", skill); return false
        }
        if (player.podUsed > player.maxPod
            || (player.mount != null && player.mount!!.getActualPods() > player.mount!!.getMaxPods())
        ) {
            refuse(player, action, "Tu inventario o tu montura están demasiado cargados para ejercer este oficio.", "pods", skill); return false
        }
        return true
    }

    // Upstream 1.8.102 (DemonisJobs.java:75-83): outside combat the native client can interact from eight
    // neighbouring cells. Combat's Manhattan range rejects four of them at distance two.
    // Do not widen fishing/workshop ranges or accept a row-wrap/foreign cell.
    @JvmStatic
    fun withinInteractionRange(map: area.map.GameMap?, from: Int, target: area.map.GameCase?, range: Int, adjacentHarvest: Boolean): Boolean {
        if (map == null || map.getW() < 2 || range < 0 || target == null
                || map.getCase(from) == null || map.getCase(target.id) !== target) return false
        val dx = Math.abs(PathFinding.getCellXCoord(map, from) - PathFinding.getCellXCoord(map, target.id))
        val dy = Math.abs(PathFinding.getCellYCoord(map, from) - PathFinding.getCellYCoord(map, target.id))
        return dx + dy <= range || adjacentHarvest && range == 1 && dx == 1 && dy == 1
    }

    @JvmStatic
    fun atWorkshop(player: Player?, skill: Int): Boolean {
        if (player == null || player.curMap == null || player.curCell == null
            || player.fight != null || player.isDead().toInt() != 0
        ) return false
        for (cell in player.getCurMap().cases)
            if (cell.`object` != null && cell.canDoAction(skill)
                && PathFinding.getDistanceBetween(player.getCurMap(), player.getCurCell()!!.id, cell.id) < 4
            ) return true
        return false
    }
}
