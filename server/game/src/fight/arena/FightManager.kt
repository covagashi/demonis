package fight.arena

import client.Player
import kernel.Config

import java.util.ArrayList
import java.util.Collections
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService


class FightManager {

    companion object {
        @JvmField
        val scheduler: ScheduledExecutorService?

        @JvmField
        var maps = shortArrayOf(7280, 7281, 7282, 7283, 7285, 7286)

        private val deathMatchs = Collections.synchronizedList(ArrayList<DeathMatch>())
        private val kolizeums = Collections.synchronizedList(ArrayList<TeamMatch>())

        init {
            if (Config.INSTANCE.TEAM_MATCH || Config.INSTANCE.DEATH_MATCH) {
                scheduler = Executors.newSingleThreadScheduledExecutor()
            } else {
                scheduler = null
            }
        }

        @JvmStatic
        fun subscribeDeathMatch(player: Player) {
            var match: DeathMatch? = null

            if (deathMatchs.isEmpty()) {
                DeathMatch(player)
                return
            } else {
                for (current in deathMatchs) {
                    if (current.isAvailable(player)) {
                        match = current
                    }
                }
            }
            if (match == null) {
                DeathMatch(player)
            } else {
                match.subscribe(player)
            }
        }

        @JvmStatic
        @Synchronized
        fun subscribeKolizeum(player: Player, group: Boolean) {
            var match: TeamMatch? = null

            if (kolizeums.isEmpty()) {
                if (group) {
                    TeamMatch(player.getParty()!!)
                } else {
                    TeamMatch(player)
                }
                return
            } else {
                for (current in kolizeums) {
                    if (current.isAvailable(player, group)) {
                        match = current
                    }
                }
            }
            if (match == null) {
                if (group) {
                    TeamMatch(player.getParty()!!)
                } else {
                    TeamMatch(player)
                }
            } else if (group) {
                match.subscribe(player.getParty()!!)
            } else {
                match.subscribe(player)
            }
        }

        @JvmStatic
        @Synchronized
        fun addTeamMatch(match: TeamMatch) {
            kolizeums.add(match)
        }

        @JvmStatic
        @Synchronized
        fun removeTeamMatch(match: TeamMatch) {
            for (player in match.allPlayers) {
                player.kolizeum = null
            }
            kolizeums.remove(match)
        }

        @JvmStatic
        @Synchronized
        fun addDeathMatch(match: DeathMatch) {
            deathMatchs.add(match)
        }

        @JvmStatic
        @Synchronized
        fun removeDeathMatch(match: DeathMatch) {
            deathMatchs.remove(match)
        }
    }
}
