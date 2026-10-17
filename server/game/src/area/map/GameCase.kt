/*
Versión: 1.5.1
Author: Demonis contributor
Script/File: GameCase.java
Descripción: Gestiona las celdas interactives y aligne la propiedad de cofres de casa sobria el identificador de cuenta.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Demonis 1.43.7
*/

package area.map

import area.map.entity.House
import area.map.entity.InteractiveObject
import area.map.entity.MountPark
import area.map.entity.Trunk
import client.Player
import common.Formulas
import common.SocketManager
import database.Database
import fight.Fighter
import feature.modernclass.ModernClassRegistry
import game.action.ExchangeAction
import game.action.GameAction
import game.world.World
import job.JobConstant
import job.maging.BreakingObject
import kernel.Constant
import `object`.GameObject
import other.Action
import util.TimerWaiter
import java.util.ArrayList
import java.util.List
import java.util.concurrent.TimeUnit
import org.slf4j.LoggerFactory
import client.openMountPark
import client.doJobAction
import client.finishJobAction
import client.openZaapMenu
import client.teleport
import client.addObjet
import client.getMaxPod
import client.getPodUsed

private val log = LoggerFactory.getLogger("area.map.GameCase")






open class GameCase(map: GameMap, id: Int, walkable: Boolean, loS: Boolean, level: Byte, slope: Byte, activate: Boolean, objId: Int) {

    @get:JvmName("getIdProp")
    var id: Int = id
    private var walkable: Boolean = true
    private var loS: Boolean = true
    // Upstream 1.8.102 (GameCase.java:41).
    private var modernFightWalkable: Boolean? = null

    private var _players: ArrayList<Player>? = null
    @get:JvmName("getPlayersProp")
    val players: ArrayList<Player>
        get() = if (_players == null) ArrayList() else ArrayList(_players!!)
    private var _fighters: ArrayList<Fighter>? = null
    @get:JvmName("getFightersProp")
    val fighters: ArrayList<Fighter>
        get() = _fighters ?: ArrayList()
    @get:JvmName("getOnCellStopProp")
    @set:JvmName("setOnCellStopProp")
    var onCellStop: ArrayList<Action>? = null
    @get:JvmName("getObjectProp")
    @set:JvmName("setObjectProp")
    var `object`: InteractiveObject? = null
    @get:JvmName("getDroppedItemProp")
    @set:JvmName("setDroppedItemProp")
    var droppedItem: GameObject? = null
    @get:JvmName("getCoordXProp")
    var coordX: Byte = 0
    @get:JvmName("getCoordYProp")
    var coordY: Byte = 0
    // Modern combate geometry uses Retro's width, independently of legacy terrain coordinates.
    @get:JvmName("getModernCoordXProp")
    val modernCoordX: Int
    @get:JvmName("getModernCoordYProp")
    val modernCoordY: Int
    @JvmField
    var level: Byte = 0
    private var _esCaminableLevel: Boolean = false
    @JvmField
    var slope: Byte = 0
    @get:JvmName("getHeightProp")
    var height: Float = 0f
    private var activate: Boolean = false

    init {
        val modernWidth: Int = map.getW().toInt()
        val modernRow: Int = id / (modernWidth * 2 - 1)
      modernCoordY = modernRow - (id - modernRow * (modernWidth * 2 - 1)) % modernWidth
      modernCoordX = (id - (modernWidth - 1) * modernCoordY) / modernWidth
        this.walkable = walkable
        this.loS = loS
        this.level = level
        this.slope = slope
        this.activate = activate
        if (objId != -1)
            this.`object` = InteractiveObject(objId, map, this)
        // Upstream 1.8.102 (GameCase.java:72).
        val ancho: Byte = if (ModernTerrainCells.admits(map)) map.getW() else map.getH()
        val _loc5: Int = Math.floor((this.id / (ancho * 2 - 1)).toDouble()).toInt()
        val _loc6: Int = this.id - _loc5 * (ancho * 2 - 1)
        val _loc7: Int = _loc6 % ancho
      coordY = (_loc5 - _loc7).toByte()
        // es en plano inclinado, solo Y es negativo partiendo del 0 arriba negativo, abajo positivo
      coordX = ((this.id - (ancho - 1) * coordY) / ancho).toByte()
        val tempD: Int = ((coordX + coordY - 1) * 13.5f).toInt()
        val tempL: Int = (this.level - 7) * 20
      _esCaminableLevel = (tempD - tempL) >= 0
        var a: Float = 0F
        if ((slope).toInt() == 1) {
          a = 0F
        }
        else {
          a = 0.5f
        }
        val b: Int = level - 7
      height = a + b
        // Upstream 1.8.102 (GameCase.java:91).
        val terrain = ModernTerrainCells.cell(map, id)
        if (terrain != null) {
            modernFightWalkable = terrain.fight
            this.walkable = if (map.isModernTerrainFightCopy()) terrain.fight else terrain.roleplay
            this.height = terrain.floor * 27f / 860f
        }
    }


    fun getHeight(): Float {
        return height
    }
    fun getId(): Int {
        return id
    }
    fun getCoordY(): Byte = coordY
    fun getCoordX(): Byte = coordX
    fun getModernCoordX(): Int = modernCoordX
    fun getModernCoordY(): Int = modernCoordY

    fun isWalkable(useObject: Boolean): Boolean {
        if (this.`object` != null && useObject)
            return this.walkable && this.`object`!!.isWalkable
        return this.walkable
    }

    fun isWalkable(useObject: Boolean, inFight: Boolean, targetCell: Int): Boolean {
        // Upstream 1.8.102 (GameCase.java:118).
        val modernFight = modernFightWalkable
        if (inFight && modernFight != null && !modernFight) return false
        if (inFight && modernFight != null && this.`object` == null) return modernFight
        if(this.`object` != null && useObject) {
            if((inFight || this.getId() != targetCell) && this.`object`!!.template != null) {
                when (this.`object`!!.template!!.id) {

                    7515, 7511, 7517, 7512, 7513, 7516, 7550, 7518, 7534, 7535, 7533, 7551, 7514 ->
                        return this.walkable
                    6763, 6766, 6767, 6772 ->
                        return false
                }
            }
            return this.walkable && this.`object`!!.isWalkable
        }
        return this.walkable
    }

    fun isLoS(): Boolean {
        return this.loS
    }

    fun blockLoS(): Boolean {
        if (this._fighters == null)
            return this.loS
        var hide: Boolean = true
        for (fighter in this._fighters!!)
            if (!fighter.isHide())
              hide = false
        return this.loS && hide
    }

    @Synchronized fun addPlayer(player: Player?) {
        if (player == null) {
            return
        }

        if (this._players == null) {
            this._players = ArrayList()
        }

        if (!this._players!!.contains(player)) {
            try {
                this._players!!.add(player)
            } catch (e: Exception) {
                log.info("Error al añadir jugador: " + e.message)
                log.error("Error en addPlayer", e)
                return
            }
        } else {}
    }

    @Synchronized fun removePlayer(player: Player?) {
        if(player == null)
            return

        if(this._players == null)
            this._players = ArrayList()

        if (this._players != null && !this._players!!.isEmpty()) {
            if(this._players!!.contains(player)){
                try {
                    this._players!!.remove(player)
                } catch (e: Exception) {
                    log.info("Error al eliminar jugador: " + e.message)
                    log.error("Error en removePlayer", e)
                    return
                }
            }
            else {
                log.info("Jugador no encontrado en la lista: " + player + " / " + this._players)
            }
        }
        else {}

        if (this._players != null && this._players!!.isEmpty()) this._players = null
    }

    @Synchronized fun getPlayers(): MutableList<Player> {
        if (this._players == null)
            return ArrayList()

        // Never expose the live lista after releasing the celda monitor.
        return ArrayList(this._players!!)
    }

    fun addFighter(fighter: Fighter) {
        if (this._fighters == null)
            this._fighters = ArrayList()
        if(!this._fighters!!.contains(fighter))
            this._fighters!!.add(fighter)
    }

    fun removeFighter(fighter: Fighter) {
        if (this._fighters != null) {
            if(this._fighters!!.contains(fighter))
                this._fighters!!.remove(fighter)
            if (this._fighters!!.isEmpty()) this._fighters = null
        }
    }

    fun getFighters(): ArrayList<Fighter> {
        return fighters
    }

    companion object {

        @JvmStatic fun getCaseCoordonnee(mapHandler: GameMap, cellID: Int): Coord {
        val mapWidth: Int = mapHandler.getW().toInt()

        val row: Int = Math.floor((cellID / (mapWidth * 2 - 1)).toDouble()).toInt()
        val column: Int = cellID - row * (mapWidth * 2 - 1)
        val adjustedColumn: Int = column % mapWidth

        val y: Int = row - adjustedColumn
        val x: Int = (cellID - (mapWidth - 1) * y) / mapWidth

        val coordinates: Coord = Coord(x,y)
        return coordinates
    }

        @JvmStatic fun getTargets(cells: ArrayList<GameCase>): ArrayList<Fighter> {
            val cibles: ArrayList<Fighter> = ArrayList<Fighter>()
            for (aCell in cells) {
                if (aCell == null) continue
                val f: Fighter? = aCell.getFirstFighter()
                if (f == null) continue
                if (f.isDead) continue
                cibles.add(f)
            }
            return cibles
        }
    }

    fun getFirstFighter(): Fighter? {
        if(this._fighters != null) for (fighter in this._fighters!!) return fighter; // return this._fighters[0];o
        return null
    }


    fun isEmpty(): Fighter? {
        if(this._fighters != null) {
            for (fighter in this._fighters!!) {
                if(fighter != null && !fighter.isHide()) {
                    return fighter; // return this._fighters[0];o
                }
            }
        }
        return null
    }


    fun addOnCellStopAction(id: Int, args: String, cond: String, map: GameMap?) {
        if (this.onCellStop == null)
            this.onCellStop = ArrayList()
        this.onCellStop!!.add(Action(id, args, cond, map))
    }
    fun deleteOnCellStopAction(id: Int)
    {
        if(this.onCellStop != null)
        {
            for (a in onCellStop!!)
            {
                if(a.id == id)
                {
                    onCellStop!!.remove(a)
                }
            }
        }
    }
    fun applyOnCellStopActions(perso: Player) {
        if (this.onCellStop != null)
            for (action in this.onCellStop!!)
                action.apply(perso, null, -1, -1)
    }

    fun getOnCellStopAction(): Boolean {
        return this.onCellStop != null
    }

    fun getOnCellStop(): ArrayList<Action>? {
        return onCellStop
    }

    fun setOnCellStop(onCellStop: ArrayList<Action>) {
        this.onCellStop = onCellStop
    }
    fun clearOnCellAction() {
        this.onCellStop = null
    }

    fun getObject(): InteractiveObject? {
        return this.`object`
    }

    fun addDroppedItem(obj: GameObject) {
        this.droppedItem = obj
    }

    fun getDroppedItem(delete: Boolean): GameObject? {
        val obj: GameObject? = this.droppedItem
        if (delete)
            this.droppedItem = null
        return obj
    }

    fun clearDroppedItem() {
        this.droppedItem = null
    }

    fun canDoAction(id: Int): Boolean {
        if (this.`object` == null)
            return false
        when (id) {

            // Recursos Frigost 1.8.0.
            200 ->
                return this.`object`!!.id == 7558 && this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
            201 ->
                return this.`object`!!.id == 7559 && this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
            202 ->
                return this.`object`!!.id == 7560 && this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
            203 ->
                return this.`object`!!.id == 7561 && this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
            204 ->
                return this.`object`!!.id == 7562 && this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
            //Atelier de Fées
            151 ->
                return this.`object`!!.id == 7028

            //Fuente jouvence
            62 ->
                return this.`object`!!.id == 7004
            //Moudre y egrenner - Campesino
            122, 47 ->
                return this.`object`!!.id == 7007
            //Segar Trigo
            45 -> {
                when (this.`object`!!.id) {

                    7511 ->  //Trigo
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Segar Cebada
            53 -> {
                when (this.`object`!!.id) {

                    7515 ->  //Cebada
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }

            //Segar Avena
            57 -> {
                when (this.`object`!!.id) {

                    7517 ->  //Avena
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Segar Lúpulo
            46 -> {
                when (this.`object`!!.id) {

                    7512 ->  //Lúpulo
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Segar Lino
            50, 68 -> {
                when (this.`object`!!.id) {

                    7513 ->  //Lino
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Segar Arroz
            159 -> {
                when (this.`object`!!.id) {

                    7550 ->  //Arroz
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Segar Centeno
            52 -> {
                when (this.`object`!!.id) {

                    7516 ->  //Centeno
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Segar Malt
            58 -> {
                when (this.`object`!!.id) {

                    7518 ->  //Malt
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Segar Cáñamo - Cueillir Cáñamo
            69, 54 -> {
                when (this.`object`!!.id) {

                    7514 ->  //Cáñamo
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Serrar - Leñador
            101 ->
                return this.`object`!!.id == 7003
            //Cortar Fréne
            6 -> {
                when (this.`object`!!.id) {

                    7500 ->  //Fréne
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Cortar Chétaignier
            39 -> {
                when (this.`object`!!.id) {

                    7501 ->  //Chétaignier
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Cortar Ahogar
            40 -> {
                when (this.`object`!!.id) {

                    7502 ->  //Ahogar
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Cortar Chéne
            10 -> {
                when (this.`object`!!.id) {

                    7503 ->  //Chéne
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Cortar Oliviolet
            141 -> {
                when (this.`object`!!.id) {

                    7542 ->  //Oliviolet
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Cortar Bombu
            139 -> {
                when (this.`object`!!.id) {

                    7541 ->  //Bombu
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Cortar Erable
            37 -> {
                when (this.`object`!!.id) {

                    7504 ->  //Erable
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Cortar Bambou
            154 -> {
                when (this.`object`!!.id) {

                    7553 ->  //Bambou
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Cortar If
            33 -> {
                when (this.`object`!!.id) {

                    7505 ->  //If
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Cortar Merisier
            41 -> {
                when (this.`object`!!.id) {

                    7506 ->  //Merisier
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Cortar Ebéne
            34 -> {
                when (this.`object`!!.id) {

                    7507 ->  //Ebéne
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Cortar Kalyptus
            174 -> {
                when (this.`object`!!.id) {

                    7557 ->  //Kalyptus
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Cortar Encanto
            38 -> {
                when (this.`object`!!.id) {

                    7508 ->  //Encanto
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Cortar Orme
            35 -> {
                when (this.`object`!!.id) {

                    7509 ->  //Orme
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Cortar Bambou Sombrío
            155 -> {
                when (this.`object`!!.id) {

                    7554 ->  //Bambou Sombrío
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Cortar Bambou Coronado
            158 -> {
                when (this.`object`!!.id) {

                    7552 ->  //Bambou Coronado
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Puiser
            102 -> {
                when (this.`object`!!.id) {

                    7519 ->  //Pozos
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Pulir
            48 ->
                return this.`object`!!.id == 7005
            //Montón de patate
            42 ->
                return this.`object`!!.id == 7510
            //Molde/Fondre - Minero
            32 ->
                return this.`object`!!.id == 7002
            22 ->
                return this.`object`!!.id == 7006
            //Miner Hierro
            24 -> {
                when (this.`object`!!.id) {

                    7520 ->  //Miner
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Miner Cobre
            25 -> {
                when (this.`object`!!.id) {

                    7522 ->  //Miner
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Miner Bronceado
            26 -> {
                when (this.`object`!!.id) {

                    7523 ->  //Miner
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Miner Kobalte
            28 -> {
                when (this.`object`!!.id) {

                    7525 ->  //Miner
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Miner Manga
            56 -> {
                when (this.`object`!!.id) {

                    7524 ->  //Miner
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Miner Sili
            162 -> {
                when (this.`object`!!.id) {

                    7556 ->  //Miner
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Miner Etain
            55 -> {
                when (this.`object`!!.id) {

                    7521 ->  //Miner
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Miner Plata
            29 -> {
                when (this.`object`!!.id) {

                    7526 ->  //Miner
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Miner Bauxite
            31 -> {
                when (this.`object`!!.id) {

                    7528 ->  //Miner
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Miner Or
            30 -> {
                when (this.`object`!!.id) {

                    7527 ->  //Miner
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Miner Dolomite
            161 -> {
                when (this.`object`!!.id) {

                    7555 ->  //Miner
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Fabricar poción - Alquimista
            23 ->
                return this.`object`!!.id == 7019
            //Cueillir Tréfle
            71 -> {
                when (this.`object`!!.id) {

                    7533 ->  //Tréfle
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Cueillir Hierbabuena
            72 -> {
                when (this.`object`!!.id) {

                    7534 ->  //Hierbabuena
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Cueillir Orchidée
            73 -> {
                when (this.`object`!!.id) {

                    7535 ->  // Orchidée
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Cueillir Edelweiss
            74 -> {
                when (this.`object`!!.id) {

                    7536 ->  //Edelweiss
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Cueillir Semilla de Pandouille
            160 -> {
                when (this.`object`!!.id) {

                    7551 ->  //Semilla de Pandouille
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Vaciar - Pécheur
            133 ->
                return this.`object`!!.id == 7024
            //Pécher Petits peces de mar
            128 -> {
                when (this.`object`!!.id) {

                    7530 ->  //Petits peces de mar
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Pécher Petits peces de riviére
            124 -> {
                when (this.`object`!!.id) {

                    7529 ->  //Petits peces de riviére
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Pécher Pichon
            136 -> {
                when (this.`object`!!.id) {

                    7544 ->  //Pichon
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Pécher Umbra Etrange
            140 -> {
                when (this.`object`!!.id) {

                    7543 ->  //Umbra Etrange
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Pécher Peces de riviére
            125 -> {
                when (this.`object`!!.id) {

                    7532 ->  //Peces de riviére
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Pécher Peces de mar
            129 -> {
                when (this.`object`!!.id) {

                    7531 ->  //Peces de mar
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Pécher Gran peces de riviére
            126 -> {
                when (this.`object`!!.id) {

                    7537 ->  //Gran peces de riviére
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Pécher Gran peces de mares
            130 -> {
                when (this.`object`!!.id) {

                    7538 ->  //Gran peces de mares
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Pécher Peces gigantes de riviére
            127 -> {
                when (this.`object`!!.id) {

                    7539 ->  //Peces gigantes de riviére
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Pécher Peces gigantes de mar
            131 -> {
                when (this.`object`!!.id) {

                    7540 ->  //Peces gigantes de mar
                        return this.`object`!!.state == JobConstant.IOBJECT_STATE_FULL
                }
                return false
            }
            //Panadero
            109, 27 ->
                return this.`object`!!.id == 7001
            //Poissonier
            135 ->  //Hacer un pez (mangeable)
                return this.`object`!!.id == 7022
            //Cazador
            134 ->
                return this.`object`!!.id == 7023
            //Obturar
            132 ->
                return this.`object`!!.id == 7025
            157 ->
                return (this.`object`!!.id == 7030 || this.`object`!!.id == 7031)
            44, 114 -> {
                when (this.`object`!!.id) {

                    //Zaaps
                    7000, 7026, 7029, 4287 ->
                        return true
                }
                return false
            }

            175, 176, 177, 178 -> {
                when (this.`object`!!.id) {

                    //Cercado
                    6763, 6766, 6767, 6772 ->
                        return true
                }
                return false
            }

            179 ->  //Levier
                return this.`object`!!.id == 7045
            //Se rendre é incarnam
            183 -> {
                when (this.`object`!!.id) {

                    1845, 1853, 1854, 1855, 1856, 1857, 1858, 1859, 1860, 1861, 1862, 2319 ->
                        return true
                }
                return false
            }

            //Enclume mágico
            1, 113, 115, 116, 117, 118, 119, 120 ->
                return this.`object`!!.id == 7020

            //Enclume
            19, 143, 145, 144, 142, 146, 67, 21, 65, 66, 20, 18 ->
                return this.`object`!!.id == 7012

            //Disfraz Mago
            167, 165, 166 ->
                return this.`object`!!.id == 7036

            //Coordo Mago
            164, 163 ->
                return this.`object`!!.id == 7037

            //Joai Mago
            168, 169 ->
                return this.`object`!!.id == 7038

            //Manitas
            171, 182 ->
                return this.`object`!!.id == 7039

            //Forgeur Escudo
            156 ->
                return this.`object`!!.id == 7027

            //Coordonier
            13, 14 ->
                return this.`object`!!.id == 7011

            //Sastre (Espalda)
            123, 64 ->
                return this.`object`!!.id == 7015

            //Sculteur
            17, 16, 147, 148, 149, 15 ->
                return this.`object`!!.id == 7013
            //Sastre (Alto)
            63 ->
                return (this.`object`!!.id == 7014 || this.`object`!!.id == 7016)
            //Atelier : Crear Amu // Anillo
            11, 12 ->
                return (this.`object`!!.id >= 7008 && this.`object`!!.id <= 7010)
            //Casa
            81, 84, 97, 98, 108 ->
                return (this.`object`!!.id >= 6700 && this.`object`!!.id <= 6776)
            //Cofre
            104, 105 ->
                return (this.`object`!!.id == 7350
                        || this.`object`!!.id == 7351 || this.`object`!!.id == 7353)
            170 ->  //Entrega de artisants.
                return this.`object`!!.id == 7035
            121, 181 ->
                return this.`object`!!.id == 7021
            110 ->
                return this.`object`!!.id == 7018
            153 ->
                return this.`object`!!.id == 7352

            else ->
                return false
        }
    }

    fun startAction(player: Player, GA: GameAction) {
        if(player.getExchangeAction() != null) return
        var actionID: Int = -1
        var CcellID: Short = -1
        try {
          actionID = Integer.parseInt(GA.args!!.javaSplit(";")[1])
          CcellID = GA.args!!.javaSplit(";")[0].toShort()
        } catch (e: Exception) {
            log.error("Error en startAction", e)
        }
        if (actionID == -1) {
            SocketManager.GAME_SEND_MESSAGE(player, "Error action id null.")
            return
        }
        if (player.getDoAction()) {
            SocketManager.GAME_SEND_MESSAGE(player, "Ya tienes una acción en curso. Avísanos si el problema persiste.")
            return
        }
        if (JobConstant.isJobAction(actionID) && player.getFight() == null) {
            // Los nuevas récoltes deben corresponder exactement a el objeto de la celda.
            if (JobConstant.isFrigostHarvestAction(actionID) && !this.canDoAction(actionID))
                return
            if (player.getPodUsed() > player.getMaxPod()) {
                SocketManager.GAME_SEND_Im_PACKET(player, "112")
                return
            }
            if (player.getMount() != null) {
                if (player.getMount()!!.getActualPods() > player.getMount()!!.getMaxPods()) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "112")
                    return
                }
            }
            player.setDoAction(true)
            player.doJobAction(actionID, this.`object`!!, GA, this)
            return
        }
        var house: House? = null
        var trunk: Trunk? = null
        when (actionID) {

            62 -> {  //Fuente de jouvence
                if (player.getLevel() > 5)
                    return
                SocketManager.GAME_SEND_MESSAGE(player, "La magia opera y te devuelve tu salud al máximo..")
                player.fullPDV()
            }
            42 -> {  //Montón de patate
                if (!this.`object`!!.isInteractive)
                    return;//Si el objeto es usado
                if (this.`object`!!.state != JobConstant.IOBJECT_STATE_FULL)
                    return;//Si el pozos es vacío
                this.`object`!!.state = JobConstant.IOBJECT_STATE_EMPTYING
                this.`object`!!.isInteractive = false
                SocketManager.GAME_SEND_GA_PACKET_TO_MAP(player.getCurMap(), ""
                        + GA.id, 501, player.getId().toString() + "", "" + this.id + ","
                        + this.`object`!!.getUseDuration() + ","
                        + this.`object`!!.getUnknowValue())
                SocketManager.GAME_SEND_GDF_PACKET_TO_MAP(player.getCurMap(), this)

                TimerWaiter.addNext({
                    this.getObject()!!.state = JobConstant.IOBJECT_STATE_EMPTY
                    this.getObject()!!.isInteractive = false
                    this.getObject()!!.disable()
                    SocketManager.GAME_SEND_GDF_PACKET_TO_MAP(player.getCurMap(), this)
                    val qua: Int = Formulas.getRandomValue(1, 5);//Se a entra 1 y 10 aguas
                    val obj: GameObject? = World.world.getObjTemplate(537)!!.createNewItem(qua, false,0)
                    if(player.addObjet(obj!!, true))
                        World.world.addGameObject(obj, true)
                    SocketManager.GAME_SEND_IQ_PACKET(player, player.getId(), qua)
                }, this.getObject()!!.getUseDuration().toLong(), TimeUnit.MILLISECONDS)
            }
            44 -> {  //Guardar pos
                if (!player.verifOtomaiZaap())
                    return
                val map: Short = player.getCurMap().getId()
                val str: String = "" + map + "," + World.world.getZaapCellIdByMapId(map)
                player.set_savePos(str)
                SocketManager.GAME_SEND_Im_PACKET(player, "06")
            }
            102 -> {  //Puiser
                if (!this.getObject()!!.isInteractive)
                    return;//Si el objeto es usado
                if (this.getObject()!!.state != JobConstant.IOBJECT_STATE_FULL)
                    return;//Si el pozos es vacío
                this.getObject()!!.state = JobConstant.IOBJECT_STATE_EMPTYING
                this.getObject()!!.isInteractive = false
                SocketManager.GAME_SEND_GA_PACKET_TO_MAP(player.getCurMap(), ""
                        + GA.id, 501, player.getId().toString() + "", "" + this.id + ","
                        + this.getObject()!!.getUseDuration() + ","
                        + this.getObject()!!.getUnknowValue())
                SocketManager.GAME_SEND_GDF_PACKET_TO_MAP(player.getCurMap(), this)

                TimerWaiter.addNext({
                    this.getObject()!!.state = JobConstant.IOBJECT_STATE_EMPTY
                    this.getObject()!!.isInteractive = false
                    this.getObject()!!.disable()
                    SocketManager.GAME_SEND_GDF_PACKET_TO_MAP(player.getCurMap(), this)
                    val qua: Int = Formulas.getRandomValue(1, 10);//Se a entra 1 y 10 aguas
                    val obj: GameObject? = World.world.getObjTemplate(311)!!.createNewItem(qua, false,0)
                    if(player.addObjet(obj!!, true))
                        World.world.addGameObject(obj, true)
                    SocketManager.GAME_SEND_IQ_PACKET(player, player.getId(), qua)
                }, this.getObject()!!.getUseDuration().toLong(), TimeUnit.MILLISECONDS)
            }
            114 -> {  //Usar (zaap)
                player.openZaapMenu()
                player.getGameClient().removeAction(GA)
            }
            157 -> {  //Zaapis
                var ZaapiList: String = ""
                var Zaapis: kotlin.collections.List<String> = emptyList()
                var count: Int = 0
                var price: Int = 20

                if (player.getCurMap().getSubArea()!!.area!!.id == 7 && (player.get_align().toInt() == 1 || player.get_align().toInt() == 0 || player.get_align().toInt() == 3))//Ángel, Neutro o Sérianne
                {
                  Zaapis = Constant.ZAAPI[Constant.ALIGNEMENT_BONTARIEN]!!.javaSplit(",")
                    if (player.get_align().toInt() == 1)
                      price = 10
                } else if (player.getCurMap().getSubArea()!!.area!!.id == 11
                        && (player.get_align().toInt() == 2 || player.get_align().toInt() == 0 || player.get_align().toInt() == 3))//Demonios, Neutro o Sérianne
                {
                  Zaapis = Constant.ZAAPI[Constant.ALIGNEMENT_BRAKMARIEN]!!.javaSplit(",")
                    if (player.get_align().toInt() == 2)
                      price = 10
                } else {
                  Zaapis = Constant.ZAAPI[Constant.ALIGNEMENT_NEUTRE]!!.javaSplit(",")
                }

                if (Zaapis.size > 0) {
                    for (s in Zaapis) {
                        if (count == Zaapis.size)
                            ZaapiList += s + ";" + price
                        else
                            ZaapiList += s + ";" + price + "|"
                        count++
                    }
                    player.setExchangeAction(ExchangeAction(ExchangeAction.IN_ZAPPI, 0))
                    SocketManager.GAME_SEND_ZAAPI_PACKET(player, ZaapiList)
                }
            }
            175 -> {  //Acceder a un cercado
                val park: MountPark? = player.getCurMap().getMountPark()
                if (park == null)
                    return

                try {
                    park.etable.stream().filter { mount -> mount != null }.forEach { mount -> mount.checkBaby(player) }
                    park.getListOfRaising().stream().filter { integer -> World.world.getMountById(integer) != null }.forEach { integer -> World.world.getMountById(integer).checkBaby(player) }
                } catch (e: Exception) {
                    log.error("Error en startAction", e)
                }

                if(park.guild != null)
                    for (target in park.guild!!.getPlayers())
                        if(target != null && target.getExchangeAction() != null && target.getExchangeAction().type == ExchangeAction.IN_MOUNTPARK && target.getCurMap().getId() == player.getCurMap().getId()) {
                            player.send("Im120")
                            return
                        }

                player.openMountPark()
            }
            176 -> {  //Compra enclo
                val MP: MountPark? = player.getCurMap().getMountPark()
                if (MP!!.owner == -1)//Público
                {
                    SocketManager.GAME_SEND_Im_PACKET(player, "196")
                    return
                }
                if (MP.price == 0)//No en venta
                {
                    SocketManager.GAME_SEND_Im_PACKET(player, "197")
                    return
                }
                if (player.getGuild() == null)//No de gremio
                {
                    SocketManager.GAME_SEND_Im_PACKET(player, "1135")
                    return
                }
                if (player.getGuildMember()!!.rank != 1)//No meneur
                {
                    SocketManager.GAME_SEND_Im_PACKET(player, "198")
                    return
                }
                SocketManager.GAME_SEND_R_PACKET(player, "D" + MP.map.id + "|" + MP.price + "|0")
            }
            177, 178 -> {
                val MP1: MountPark? = player.getCurMap().getMountPark()
                if (MP1!!.owner == -1) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "194")
                    return
                }
                if (MP1.owner != player.getId()) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "195")
                    return
                }
                SocketManager.GAME_SEND_R_PACKET(player, "D" + MP1.map.id + "|" + MP1.price + "|0")
            }
            183 -> {  //Devolver sobria Incarnam
                if (player.getLevel() > 15) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "1127")
                    player.getGameClient().removeAction(GA)
                    return
                }
                val mapID: Short = Constant.getStartMap(ModernClassRegistry.getVisualFallbackClassId(player.getClasse()))
                val cellID: Int = Constant.getStartCell(ModernClassRegistry.getVisualFallbackClassId(player.getClasse()))
                player.teleport(mapID, cellID)
                player.getGameClient().removeAction(GA)
            }
            81 -> {  //Vérouiller casa
                val house: House? = World.world.getHouseManager().getHouseIdByCoord(player.getCurMap().getId().toInt(), CcellID.toInt())
                if (house == null)
                    return
                player.setInHouse(house)
                house.lock(player)
            }
            84 -> {  //Volver en una casa
              house = World.world.getHouseManager().getHouseIdByCoord(player.getCurMap().getId().toInt(), CcellID.toInt())
                if (house == null)
                    return

                val mapHouse: GameMap? = World.world.getMap(house.houseMapId.toShort())
                if (mapHouse == null) {
                    SocketManager.GAME_SEND_MESSAGE(player, "La casa está rota.. Contacta con un administrador en el foro.")
                    return
                }
                val caseHouse: GameCase? = mapHouse.getCase(house.houseCellId)
                if (caseHouse == null || !caseHouse.isWalkable(true)) {
                    SocketManager.GAME_SEND_MESSAGE(player, "La casa está rota.. Contacta con un administrador en el foro.")
                    return
                }
                if (player.isOnMount()) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "1118")
                    return
                }
                house.enter(player)
                player.setInHouse(house)
            }
            97 -> {  //Comprar casa
              house = World.world.getHouseManager().getHouseIdByCoord(player.getCurMap().getId().toInt(), CcellID.toInt())
                if (house == null)
                    return
                player.setInHouse(house)
                house.buyIt(player)
            }
            104 -> {  //Abrir cofre privado
                var trunk: Trunk? = Trunk.getTrunkIdByCoord(player.getCurMap().getId().toInt(), CcellID.toInt())

                if (trunk == null) {
                    if(player.getInHouse() != null) {
                      trunk = Trunk(Database.getStatics().trunkData.getNextId(), player.getInHouse()!!.id, player.getCurMap().getId(), CcellID.toInt())
                        trunk.ownerId = player.getInHouse()!!.ownerId
                        trunk.key = "-"
                        trunk.kamas = 0
                        World.world.addTrunk(trunk)
                        Database.getStatics().trunkData.insert(trunk)
                    }
                }
                if(trunk != null && player.getInHouse() != null && trunk.ownerId != player.getAccID()
                        && trunk.houseId == player.getInHouse()!!.id
                        && player.getAccID() == player.getInHouse()!!.ownerId) {
                    // Casa y cofre usan todos dos el identificador del cuenta propietario.
                    trunk.ownerId = player.getAccID()
                    Database.getDynamics().trunkData.update(player, player.getInHouse()!!)
                }

              trunk = Trunk.getTrunkIdByCoord(player.getCurMap().getId().toInt(), CcellID.toInt())

                if(trunk != null)
                    trunk.enter(player)
            }
            105 -> {  //Vérouiller cofre
                val t: Trunk? = Trunk.getTrunkIdByCoord(player.getCurMap().getId().toInt(), CcellID.toInt())

                if (t == null)
                    return
                t.Lock(player)
            }
            153 -> {
              trunk = Trunk.getTrunkIdByCoord(player.getCurMap().getId().toInt(), CcellID.toInt())

                if(trunk != null) {
                    if (trunk.player != null) {
                        player.send("Im120")
                        return
                    }
                    player.setExchangeAction(ExchangeAction(ExchangeAction.IN_TRUNK, trunk))
                    Trunk.open(player, "-", true)
                }
            }
            98, 108 -> {
                val h4: House? = World.world.getHouseManager().getHouseIdByCoord(player.getCurMap().getId().toInt(), CcellID.toInt())
                if (h4 == null)
                    return
                player.setInHouse(h4)
                h4.sellIt(player)
            }
            170 -> {  // Entrega de artesanos
                player.setLivreArtisant(true)
                player.setExchangeAction(ExchangeAction(ExchangeAction.CRAFTING_BOOK, BreakingObject()))
                SocketManager.GAME_SEND_ECK_PACKET(player, 14, "2;11;13;14;15;16;17;18;19;20;24;25;26;27;28;31;33;36;41;43;44;45;46;47;48;49;50;56;58;62;63;64;65")
            }
            181 -> {
                SocketManager.SEND_GDF_PERSO(player, CcellID.toInt(), 3, 1)
                SocketManager.GAME_SEND_ECK_PACKET(player, 3, "8;181")
                player.setExchangeAction(ExchangeAction(ExchangeAction.BREAKING_OBJECTS, BreakingObject()))
            }
        }
        player.getGameClient().removeAction(GA)
    }

    fun finishAction(perso: Player, GA: GameAction) {
        var actionID: Int = -1
        try {
          actionID = Integer.parseInt(GA.args!!.javaSplit(";")[1])
        } catch (e: Exception) {
            log.error("Error en finishAction", e)
        }
        if (actionID == -1)
            return

        if (JobConstant.isJobAction(actionID)) {
            perso.finishJobAction(actionID, this.`object`!!, GA, this)
            perso.setDoAction(false)
            return
        }
        perso.setDoAction(false)
        var qua = 0
        var obj: GameObject? = null
        when (actionID) {

            44, 81, 84, 97, 98, 104, 105, 108, 157, 121, 181, 110, 153, 183 -> { 
            
            }
            42 -> {  //Montón de patate
                if (this.`object` == null)
                    return
                this.`object`!!.state = JobConstant.IOBJECT_STATE_EMPTY
                this.`object`!!.isInteractive = false
                this.`object`!!.disable()
                SocketManager.GAME_SEND_GDF_PACKET_TO_MAP(perso.getCurMap(), this)
                qua = Formulas.getRandomValue(1, 5);//Se a entra 1 y 5 patates
                obj = World.world.getObjTemplate(537)!!.createNewItem(qua, false,0)
                if(perso.addObjet(obj!!, true))
                    World.world.addGameObject(obj, true)
                SocketManager.GAME_SEND_IQ_PACKET(perso, perso.getId(), qua)
            }
            102 -> {  //Puiser
                if (this.`object` == null)
                    return

                this.`object`!!.state = JobConstant.IOBJECT_STATE_EMPTY
                this.`object`!!.isInteractive = false
                this.`object`!!.disable()
                SocketManager.GAME_SEND_GDF_PACKET_TO_MAP(perso.getCurMap(), this)
                qua = Formulas.getRandomValue(1, 10);//Se a entra 1 y 10 aguas
                obj = World.world.getObjTemplate(311)!!.createNewItem(qua, false,0)
                if(perso.addObjet(obj!!, true))
                    World.world.addGameObject(obj, true)
                SocketManager.GAME_SEND_IQ_PACKET(perso, perso.getId(), qua)
            }
        }
    }

    fun isActivate(): Boolean {
        return activate
    }

    class Coord {
        var x: Int = 0
        var y: Int = 0
        var z: Int = 0

        constructor(x: Int, y: Int) {
            this.x = x
            this.y = y
            this.z = 0
        }

    }

}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

