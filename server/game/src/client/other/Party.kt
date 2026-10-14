package client.other;

import area.map.GameCase;
import client.Player;
import common.PathFinding;
import common.SocketManager;

import java.util.ArrayList;

class Party(p1: Player, p2: Player) {

    private val chief: Player = p1
    private var master: Player? = null
    private val players: ArrayList<Player> = ArrayList()

    init {
        this.players.add(p1)
        this.players.add(p2)
    }

    fun getPlayers(): ArrayList<Player> {
        return this.players
    }

    fun getChief(): Player {
        return this.chief
    }

    fun isChief(id: Int): Boolean {
        return this.chief.getId() == id
    }

    fun getMaster(): Player? {
        return master
    }

    fun setMaster(master: Player?) {
        this.master = master
    }

    fun addPlayer(player: Player) {
        this.players.add(player)
    }

    fun leave(player: Player) {
        if (!this.players.contains(player)) return

        player.follow = null
        player.follower.clear()
        player.setParty(null)
        this.players.remove(player)

        // TODO a gusano si eso corrige los bugs
        val iterator = this.players.iterator()
        while (iterator.hasNext()) {
            val member = iterator.next()
            if (member == null)
                continue

            if (member.follow === player) {
                member.follow = null
            }
            if (member.follower.containsKey(player.getId())) {
                member.follower.remove(player.getId())
            }
            //iterator.remove(); // Remove the current element using the iterator
        }
        /* for(Player member : this.players) {
            if(member.follow == player) member.follow = null;
            if(member.follower.containsKey(player.getId()))
                member.follower.remove(player.getId());
        }*/

        if (this.players.size == 1) {
            this.players[0].setParty(null)
            if (this.players[0].getAccount() == null || this.players[0].getGameClient() == null)
                return
            SocketManager.GAME_SEND_PV_PACKET(this.players[0].getGameClient(), "")
        } else {
            SocketManager.GAME_SEND_PM_DEL_PACKET_TO_GROUP(this, player.getId())
        }
    }

    fun moveAllPlayersToMaster(cell: GameCase?) {
        if (this.master != null) {
            this.players.stream().filter { follower1 -> isWithTheMaster(follower1, false) }.forEach { follower -> follower.setBlockMovement(true) }
            this.players.stream().filter { follower1 -> isWithTheMaster(follower1, false) }.forEach { follower ->
                try {
                    val newCell = cell ?: this.master!!.getCurCell()
                    val path = PathFinding.getShortestStringPathBetween(this.master!!.getCurMap(), follower.getCurCell()!!.getId(), newCell!!.getId(), 0)
                    if (path != null) {
                        follower.getCurCell()!!.removePlayer(follower)
                        follower.setCurCell(newCell)
                        follower.getCurCell()!!.addPlayer(follower)

                        SocketManager.GAME_SEND_GA_PACKET_TO_MAP(follower.getCurMap(), "0", 1, follower.getId().toString(), path)
                    }
                } catch (ignored: Exception) {
                }
            }
            this.players.stream().filter { follower1 -> isWithTheMaster(follower1, false) }.forEach { follower -> follower.setBlockMovement(false) }
        }
    }

    fun isWithTheMaster(follower: Player?, inFight: Boolean): Boolean {
        return follower != null && follower.getName() != this.master!!.getName() && this.players.contains(follower) && follower.getGameClient() != null && this.master!!.getCurMap().getId() == follower.getCurMap().getId() && (if (inFight) follower.getFight() === this.master!!.getFight() else follower.getFight() == null)
    }
}
