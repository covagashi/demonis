package fight.arena

import area.map.GameMap
import client.Player
import common.Formulas
import game.world.World
import `object`.GameObject

import java.util.concurrent.TimeUnit
import client.teleport
import client.addObjet
import client.removeItem

class DeathMatch {

    @JvmField
    var first: Player? = null
    @JvmField
    var second: Player? = null
    @JvmField
    var winObject: GameObject? = null

    constructor(first: Player) {
        FightManager.addDeathMatch(this)
        this.first = first
        this.first!!.sendMessage("Acabas de inscribirte a un <b>duelo a muerte</b>.")
        this.first!!.deathMatch = this
    }

    fun start() {
        if (first!!.fight != null) {
            this.first!!.sendMessage("Estás en combate, duelo a muerte imposible.")
            this.second!!.sendMessage("El jugador <b>" + this.first!!.name + "</b> está en combate, acaba de ser dado de baja.")
            this.first = this.second
            this.second = null
            return
        } else if (second!!.fight != null) {
            this.second!!.sendMessage("Estás en combate, duelo a muerte imposible.")
            this.first!!.sendMessage("El jugador <b>" + this.first!!.name + "</b> está en combate, acaba de ser dado de baja.")
            this.second = null
            return
        }

        this.first!!.sendMessage("Lanzamiento del duelo a muerte en curso.")
        this.second!!.sendMessage("Lanzamiento del duelo a muerte en curso.")
        this.first!!.setOldPosition()
        this.second!!.setOldPosition()


        val map = World.world.getMap(FightManager.maps[Formulas.random.nextInt(FightManager.maps.size)])

        FightManager.scheduler!!.schedule({
            first!!.teleport(map!!, 0)
            second!!.teleport(map, 0)
        }, 1, TimeUnit.SECONDS)

        FightManager.scheduler.schedule(Runnable { map!!.newDeathmatch(first!!, second!!, this@DeathMatch) }, 4, TimeUnit.SECONDS)
    }

    fun finish(winner: Player) {
        val looser = if (winner.id == first!!.id) second else first
        val winObject = this.getRandomObject(looser)
        this.winObject = winObject
        looser!!.removeItem(winObject.guid, 1, true, false)
        winObject.position = -1
        winner.addObjet(winObject, true)
        winner.sendMessage("Acabas de ganar el objeto : <b>" + winObject.template.name + "</b>.")
        looser.sendMessage("Acabas de perder el objeto : <b>" + winObject.template.name + "</b>.")

        looser.deathMatch = null
        winner.deathMatch = null
        FightManager.removeDeathMatch(this)
    }

    fun subscribe(player: Player) {
        this.second = player
        this.second!!.deathMatch = this
        this.second!!.sendMessage("Acabas de entrar en el duelo a muerte de <b>" + this.first!!.name + "</b>.")
        this.first!!.sendMessage("El jugador <b>" + this.second!!.name + "</b> acaba de entrar en tu duelo a muerte.")
        this.start()
    }

    fun isAvailable(player: Player): Boolean {
        if (this.first == null) {
            FightManager.removeDeathMatch(this)
            return false
        }
        if (this.second == null) {
            val first = this.first!!
            if (first.level > player.level) {
                return first.level - player.level < 15
            } else {
                return player.level - first.level < 15
            }
        }
        return false
    }

    private fun getRandomObject(player: Player?): GameObject {
        return player!!.equippedObjects[Formulas.random.nextInt(player.equippedObjects.size)]
    }
}
