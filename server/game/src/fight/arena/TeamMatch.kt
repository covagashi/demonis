package fight.arena

import area.map.GameMap
import client.Player
import client.other.Party
import game.world.World

import java.util.ArrayList
import java.util.Random
import java.util.concurrent.TimeUnit
import client.teleport

class TeamMatch {

    private val firstTeam: MutableList<Player>
    private val secondTeam: MutableList<Player> = ArrayList()

    constructor(player: Player) {
        this.firstTeam = ArrayList()
        this.firstTeam.add(player)
        player.sendMessage("Acabas de inscribirte al Koliseo, esperando a otros jugadores...")
        player.kolizeum = this
        FightManager.addTeamMatch(this)
    }

    constructor(party: Party) {
        this.firstTeam = party.getPlayers()
        this.sendToAll("Acabas de inscribirte al Koliseo con tu grupo.")
        party.getPlayers().forEach { player -> player.kolizeum = this }
        FightManager.addTeamMatch(this)
    }

    fun start() {
        this.sendToAll("El Koliseo va a comenzar, por favor estate disponible en unos segundos.")

        FightManager.scheduler!!.schedule({
            allPlayers.forEach { player ->
                if (player.fight != null) {
                    sendToAll("El jugador " + player.name + " está en combate, acaba de ser dado de baja...")
                    unsubscribe(player)
                }
            }
        }, 5, TimeUnit.SECONDS)

        val map = World.world.getMap(FightManager.maps[Random().nextInt(FightManager.maps.size)])

        FightManager.scheduler.schedule({
            if (firstTeam.size + secondTeam.size != PER_TEAM * 2) {
                sendToAll("Búsqueda de nuevos jugadores en curso...")
            } else {

                allPlayers.forEach { player ->
                    player.setOldPosition()
                    player.teleport(map!!, 0)
                }
                FightManager.scheduler.schedule(Runnable { map!!.newKolizeum(this@TeamMatch) }, 4, TimeUnit.SECONDS)
            }
        }, 10, TimeUnit.SECONDS)

    }

    fun subscribe(player: Player) {
        player.kolizeum = this
        player.sendMessage("Acabas de inscribirte al Koliseo, esperando a otros jugadores...")
        sendToAll("Hemos encontrado " + (firstTeam.size + secondTeam.size + 1) + "/"
                + PER_TEAM * 2 + " jugadores para empezar el Kolizeum.")
        if (firstTeam.size < PER_TEAM) {
            firstTeam.add(player)
        } else {
            secondTeam.add(player)
        }
        verify()
    }

    fun unsubscribe(player: Player) {
        if (firstTeam.contains(player)) {
            firstTeam.remove(player)
        } else {
            secondTeam.remove(player)
        }
        player.sendMessage("Acabas de ser dado de baja del Koliseo.")
        player.kolizeum = null
    }

    fun subscribe(party: Party) {
        sendToAll("Hemos encontrado " + (this.firstTeam.size + this.secondTeam.size + PER_TEAM) + "/"
                + PER_TEAM * 2 + " jugadores para empezar el Kolizeum .")

        if (this.firstTeam.isEmpty()) {
            party.getPlayers().stream().filter { this.firstTeam.size < PER_TEAM }.forEach(this.firstTeam::add)
            party.getPlayers().forEach { player ->
                player.sendMessage("Acabas de inscribirte al Koliseo con tu grupo, esperando a otros jugadores...")
                player.kolizeum = this
            }
        } else {
            party.getPlayers().stream().filter { this.secondTeam.size < PER_TEAM }.forEach(this.secondTeam::add)
            party.getPlayers().forEach { player ->
                player.sendMessage("Acabas de inscribirte al Koliseo con tu grupo, esperando a otros jugadores...")
                player.kolizeum = this
            }
        }

        verify()
    }

    fun unsubscribe(party: Party) {
        party.getPlayers().forEach { player ->
            player.sendMessage("Acabas de darte de baja del Koliseo con tu grupo.")
            player.kolizeum = null
        }

        if (this.firstTeam.contains(party.getChief())) {
            this.firstTeam.clear()
        } else {
            this.secondTeam.clear()
        }
    }

    fun isAvailable(player: Player, group: Boolean): Boolean {
        if (group) {
            if (!firstTeam.isEmpty() && !secondTeam.isEmpty()) return false

            val level = getTotalLevel(player.party!!.getPlayers())
            val level2 = getTotalLevel(if (firstTeam.isEmpty()) secondTeam else firstTeam)
            if (level > level2) {
                if (level - level2 > MINIMUM_LEVEL) {
                    return false
                }
            } else {
                if (level2 - level > MINIMUM_LEVEL) {
                    return false
                }
            }
            return firstTeam.isEmpty() || secondTeam.isEmpty()
        } else {
            if (firstTeam.size + secondTeam.size == PER_TEAM * 2)
                return false
            for (other in allPlayers) {
                if (other.level > player.level && other.level - player.level > MINIMUM_LEVEL)
                    return false
                else if (player.level - other.level > MINIMUM_LEVEL)
                    return false
            }
        }
        return !(firstTeam.size + secondTeam.size == PER_TEAM * 2)
    }

    fun verify() {
        if (this.firstTeam.size + this.secondTeam.size == PER_TEAM * 2) {
            start()
        }
    }

    fun getTeam(first: Boolean): List<Player> {
        return if (first) this.firstTeam else this.secondTeam
    }

    val allPlayers: List<Player>
        get() {
            val all = ArrayList<Player>()
            all.addAll(this.firstTeam)
            all.addAll(this.secondTeam)
            return all
        }

    private fun sendToAll(message: String) {
        this.allPlayers.forEach { player -> player.sendMessage(message) }
    }

    private fun getTotalLevel(players: List<Player>): Short {
        var average: Short = 0

        for (player in players) {
            average = (average + player.level).toShort()
        }

        return average
    }

    companion object {
        const val PER_TEAM: Byte = 3
        const val QUANTITY: Byte = 3
        const val KAMAS: Short = 2500
        const val OBJECT: Short = 25001
        private const val MINIMUM_LEVEL = 50
    }
}
