package feature.frigost

import common.SocketManager
import fight.Fight
import fight.Fighter

object FrigostVisualField {

    private const val DEFAULT_COLOR = 1

    @JvmStatic
    fun showCell(fight: Fight?, owner: Fighter?, cellId: Int) {
        if (fight == null || owner == null || cellId < 0) {
            return
        }
        val zone = "GDZ+" + cellId + ";0;" + DEFAULT_COLOR
        val cell = "GDC" + cellId + ";Haaaaaaaaa3005;"
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 999,
            owner.getId().toString(), zone, 999)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 999,
            owner.getId().toString(), cell, 999)
    }

    @JvmStatic
    fun hideCell(fight: Fight?, cellId: Int) {
        if (fight == null || cellId < 0) {
            return
        }
        SocketManager.GAME_SEND_GDZ_PACKET_TO_FIGHT_DONE(fight, 7,
            "GDZ-" + cellId + ";0;" + DEFAULT_COLOR)
        SocketManager.GAME_SEND_GDC_PACKET_TO_FIGHT_DONE(fight, 7,
            "GDC" + cellId)
    }
}
