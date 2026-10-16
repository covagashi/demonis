
package entity.mount

import area.map.GameMap
import area.map.entity.MountPark
import client.Player
import client.other.Stats
import common.Formulas
import common.PathFinding
import common.SocketManager
import entity.mount.Generation
import database.Database
import game.scheduler.Updatable
import game.world.World
import kernel.Constant
import `object`.GameObject
import util.TimerWaiter
import java.util.concurrent.TimeUnit
import org.slf4j.LoggerFactory
import client.getSimilarItem
import client.removeItem

private val log = LoggerFactory.getLogger("entity.mount.Mount")





open class Mount {

    companion object {
        @JvmField
        val updatable: Updatable = object : Updatable(360000) {
            override fun update() {
                if(this.verify()) {
                    for (mount in World.world.getMounts().values) {
                        if (mount.getFatigue() <= 0) continue
                        mount.setFatigue(mount.getFatigue() - 1)
                        if (mount.getFatigue() < 0) mount.setFatigue(0)
                    }
                }
            }

            override fun get(): Any? {
                return null
            }
        }
    }

    @get:JvmName("getIdProp") @set:JvmName("setIdProp") var id: Int = 0
    @get:JvmName("getColorProp") @set:JvmName("setColorProp") var color: Int = 0
    @get:JvmName("getSexProp") @set:JvmName("setSexProp") var sex: Int = 0
    @get:JvmName("getSizeProp") @set:JvmName("setSizeProp") var size: Int = 0
    @get:JvmName("getNameProp") @set:JvmName("setNameProp") var name: String = ""
    @get:JvmName("getLevelProp") @set:JvmName("setLevelProp") var level: Int = 0
    @get:JvmName("getExpProp") @set:JvmName("setExpProp") var exp: Long = 0
    @get:JvmName("getOwnerProp") @set:JvmName("setOwnerProp") var owner: Int = 0
    @get:JvmName("getMapIdProp") @set:JvmName("setMapIdProp") var mapId: Short = 0
    @get:JvmName("getCellIdProp") @set:JvmName("setCellIdProp") var cellId: Int = 0
    @get:JvmName("getOrientationProp") @set:JvmName("setOrientationProp") var orientation: Int = 0
    @get:JvmName("getFatigueProp") @set:JvmName("setFatigueProp") var fatigue: Int = 0
    @get:JvmName("getEnergyProp") @set:JvmName("setEnergyProp") var energy: Int = 0
    @get:JvmName("getReproductionProp") @set:JvmName("setReproductionProp") var reproduction: Int = 0
    @get:JvmName("getAmourProp") @set:JvmName("setAmourProp") var amour: Int = 0
    @get:JvmName("getEnduranceProp") @set:JvmName("setEnduranceProp") var endurance: Int = 0
    @get:JvmName("getMaturityProp") @set:JvmName("setMaturityProp") var maturity: Int = 0
    @get:JvmName("getStateProp") @set:JvmName("setStateProp") var state: Int = 0
    @get:JvmName("getSavageProp") @set:JvmName("setSavageProp") var savage: Int = 0
    @get:JvmName("getAncestorsProp") @set:JvmName("setAncestorsProp") var ancestors: String = "?,?,?,?,?,?,?,?,?,?,?,?,?,?"
    @get:JvmName("getFecundatedDateProp") @set:JvmName("setFecundatedDateProp") var fecundatedDate: Long = -1
    @get:JvmName("getCoupleProp") @set:JvmName("setCoupleProp") var couple: Int = 0
    @get:JvmName("getTypeLocationProp") @set:JvmName("setTypeLocationProp") var typeLocation: Int = 0 // 0 : Etable, 1 : Cercado, 2 : En pergamino
    @get:JvmName("getStatsProp") @set:JvmName("setStatsProp") var stats: Stats = Stats()
    @get:JvmName("getObjectsProp") @set:JvmName("setObjectsProp") var objects: MutableMap<Long, GameObject> = HashMap()
    @get:JvmName("getCapacitysProp") @set:JvmName("setCapacitysProp") var capacitys: MutableList<Int> = ArrayList(2)

    constructor(color: Int, owner: Int, savage: Boolean) {
        this.id = Database.getStatics().mountData.getNextId()
        this.color = color
        if(color == 75 || color == 88 || color == 90 || color == 91 || color == 92){
            this.sex = 0
        }
        else {
            this.sex = Formulas.getRandomValue(0, 1)
        }
        this.level = 5
        this.exp = 4000
        this.name = "SansNom"
        this.fatigue = 0
        this.energy = 1000
        this.reproduction = (if (color == 75 || color == 88 || color == 90 || color == 91 || color == 92) -1 else 0)
        this.maturity = getMaxMaturity()
        this.state = 0
        this.stats = Constant.getMountStats(this.color, this.level)
        this.ancestors = "?,?,?,?,?,?,?,?,?,?,?,?,?,?"
        this.size = 100
        this.owner = owner
        this.cellId = -1
        this.mapId = -1
        this.orientation = 1
        this.savage = (if (savage) 1 else 0)
        this.setToMax()
        World.world.addMount(this)
        Database.getStatics().mountData.add(this)
    }

    constructor(color: Int, mother: Mount, father: Mount) {
        this.id = Database.getStatics().mountData.getNextId()
        this.color = color
        this.sex = Formulas.getRandomValue(0, 1)
        this.level = 5
        this.exp = 4000
        this.name = "SansNom"
        this.fatigue = 0
        this.energy = 1000
        this.reproduction = 0
        this.maturity = getMaxMaturity()
        this.state = Formulas.getRandomValue(-10000, 10000)
        this.stats = Constant.getMountStats(this.color, this.level)

        val fatherStr: kotlin.collections.List<String> = father.ancestors.javaSplit(",")
        val motherStr: kotlin.collections.List<String> = mother.ancestors.javaSplit(",")
        val firstFather: String = fatherStr[0] + "," + fatherStr[1]
        val firstMother: String = motherStr[0] + "," + motherStr[1]
        val secondFather: String = fatherStr[2] + "," + fatherStr[3] + "," + fatherStr[4] + "," + fatherStr[5]
        val secondMother: String = motherStr[2] + "," + motherStr[3] + "," + motherStr[4] + "," + motherStr[5]

        this.ancestors = father.getColor().toString() + "," + mother.getColor() + "," + firstFather + "," + firstMother + "," + secondFather + "," + secondMother

        if(Formulas.getRandomValue(0, 20) == 0)
            this.capacitys.add(Formulas.getRandomValue(1, 8))

        // Añadido de 1% de suerte para que la DD sea Camé
        if(Formulas.getRandomValue(1, 100) == 1)
            this.capacitys.add(9)

        if(!father.getCapacitys().isEmpty() || !mother.getCapacitys().isEmpty()) {
            if(Formulas.getRandomValue(0, 10) == 0) {
                if(Formulas.getRandomValue(0, 1) == 0)
                    if(!father.getCapacitys().isEmpty())
                        this.capacitys.add(father.getCapacitys().get(Formulas.getRandomValue(0, father.getCapacitys().size - 1)).toInt())
                else
                    if(!mother.getCapacitys().isEmpty())
                        this.capacitys.add(mother.getCapacitys().get(Formulas.getRandomValue(0, mother.getCapacitys().size - 1)).toInt())
            }
        }

        this.cellId = -1
        this.mapId = -1
        this.owner = mother.getOwner()
        this.size = 50
        this.orientation = 1
        this.fecundatedDate = -1
        this.couple = -1
        this.savage = 0
        World.world.addMount(this)
        Database.getStatics().mountData.add(this)
    }

    constructor(id: Int, color: Int, sexe: Int, amour: Int, endurance: Int, level: Int, exp: Long, name: String, fatigue: Int,
            energy: Int, reproduction: Int, maturity: Int, state: Int, objects: String, ancestors: String, capacitys: String, size: Int,
            cellId: Int, mapId: Short, owner: Int, orientation: Int, fecundatedHour: Long, couple: Int, savage: Int) {
        this.id = id
        this.color = color
        this.sex = sexe
        this.amour = amour
        this.endurance = endurance
        this.level = level
        this.exp = exp
        this.name = name
        this.fatigue = fatigue
        this.energy = energy
        this.reproduction = reproduction
        this.maturity = maturity
        this.state = state
        this.ancestors = ancestors
        this.stats = Constant.getMountStats(this.color, this.level)
        this.size = size
        this.cellId = cellId
        this.mapId = mapId
        this.owner = owner
        this.orientation = orientation
        this.fecundatedDate = fecundatedHour
        this.couple = couple
        this.savage = savage

        for (str in objects.javaSplit(";")) {
            if(str.isEmpty()) continue
            try {
                val gameObject: GameObject? = World.world.getGameObject(str.toLong())
                if(gameObject != null)
                    this.objects.put(gameObject.getGuid(), gameObject)
            } catch (e: Exception) {
                log.error("Error en get", e)
            }
        }

        for (str in capacitys.split(",", limit = 2)) {
            if(str.isEmpty()) continue
            try {
                this.capacitys.add(str.toInt())
            } catch (e: Exception) {
                log.error("Error en get", e)
            }
        }
    }

	private fun checkCanKen(park: MountPark, mount: Mount, cellTest: Int, action: Int): Int {
		if(park.getListOfRaising().size > 1) {
			for (arg in park.getListOfRaising()) {
				val mountArg: Mount = World.world.getMountById(arg)
				if(mountArg == null) continue
                if(mountArg.getSex() !=	mount.getSex() && mountArg.isFecund() != 0 && mount.isFecund() != 0 && mountArg.getOwner() == mount.getOwner()) {
					if(mountArg.getReproduction() < 20 && mount.getReproduction() < 20 && !mountArg.isCastrated() && !mount.isCastrated()) {
						if(mountArg.getSex() == 1) {
							mountArg.fecundatedDate = System.currentTimeMillis()
							mountArg.setCouple(mount.id)
							mountArg.resAmor(2500)
							mountArg.resEndurance(2500)
							mount.resAmor(2500)
							mount.resEndurance(2500)
							mount.aumReproduction()
							if (mount.getSavage() == 1) {
								park.getListOfRaising().remove(mount.id)
								park.map.send("GM|-" + mount.getId())
								val player: Player? = World.world.getPlayer(mount.getOwner())
								if (player != null && player.isOnline()) {
									player.send("Im0111;~" + park.map.getX() + "," + park.map.getY())
									SocketManager.GAME_SEND_Ee_PACKET(player, '-', mount.getId().toString())
								}
								mount.setMapId((-1).toShort())
								mount.setCellId(-1)
								mount.setOwner(-1)
							}
						} else if(mount.getSex() == 1) {
							//System.out.println("On est la 4")
							mount.fecundatedDate = System.currentTimeMillis()
							mount.setCouple(mountArg.getId())
							mount.resAmor(2500)
							mount.resEndurance(2500)
							mountArg.resAmor(2500)
							mountArg.resEndurance(2500)
							mountArg.aumReproduction()
							if (mountArg.getSavage() == 1) {
								park.getListOfRaising().remove(mountArg.id)
								park.map.send("GM|-" + mountArg.getId())
								val player: Player? = World.world.getPlayer(mountArg.getOwner())
								if (player != null && player.isOnline()) {
									player.send("Im0111;~" + park.map.getX() + "," + park.map.getY())
									SocketManager.GAME_SEND_Ee_PACKET(player, '-', mountArg.getId().toString())
								}
								mountArg.setMapId((-1).toShort())
								mountArg.setCellId(-1)
								mountArg.setOwner(-1)
							}
						}
						return 4
					}
				}
			}
		}
		return action
	}

	@Synchronized fun checkBaby(player: Player) {
        if(this.fecundatedDate == -1L) return
		val time: Int = Generation.getTimeGestation(Constant.getGeneration(this.getColor())).toInt()
		val time2: Long = 0
		val actualHours: Long = ((System.currentTimeMillis() - this.getFecundatedDate()) / 3600000) + 1

        if(time2 < actualHours && actualHours < time + 24 * 7) {
            val coupleReprod: Boolean = World.world.getMountById(this.getCouple()) != null && World.world.getMountById(this.getCouple()).getCapacitys().contains(3)
            val reproductrice: Boolean = this.getCapacitys().contains(3) || coupleReprod
			var offspring: Int = 2 + (if (reproductrice) 2 else 0)
			val value: Int = Formulas.getRandomValue(0, 16)
			val max: Int = 4 + (if (reproductrice) 2 else 0)

			if(value >= 5 && value <= 10)
				offspring = if (reproductrice) 4 else 3
			else if(value < 1)
				offspring = max
			if(this.getCapacitys().contains(3) && coupleReprod)
				offspring *= 2

			SocketManager.GAME_SEND_Im_PACKET(player, "1111;" + offspring)
			val father: Mount? = World.world.getMountById(this.getCouple())
			try {
				for (i in 0 until offspring) {
					val color: Int = Constant.colorToEtable(player, this, (father ?: this))
					val baby: Mount = Mount(color, this, (father ?: this))
					player.getCurMap().getMountPark()!!.etable.add(baby)
					baby.state = 0
					baby.setToMax()
				}
			}
			catch (e: Exception){
				log.error("Error en checkBaby", e)
				//System.out.println(e)
			}

            this.aumReproduction()
            this.setFecundatedDate(-1)

            if (player.getCurMap().getMountPark()!!.hasEtableFull(player.getId()))
				player.send("Im1105")
			if(father != null && father.getSavage() == 1) {
                Database.getStatics().mountData.delete(father.getId())
				World.world.removeMount(father.getId().toLong())
			}
			if(this.getSavage() == 1) {
                Database.getStatics().mountData.delete(this.getId())
				World.world.removeMount(this.getId().toLong())
				(player.getExchangeAction().value as MountPark).delRaising(this.getId())
               	player.send("Im0112; " + this.getName())
			}
		} else if(actualHours >= time + 24 * 7) {
			SocketManager.GAME_SEND_Im_PACKET(player, "1112")
			//this.aumReproduction()
			//this.resAmor(7500)
			//this.resEndurance(7500)
			this.setFecundatedDate(-1)
		}
	}

	//region getter/setter
	fun getId(): Int {
		return id
	}

	fun setId(id: Int) {
		this.id = id
	}

	fun getColor(): Int {
		return color
	}

	fun setColor(color: Int) {
		this.color = color
	}

	fun getSex(): Int {
		return sex
	}

	fun getSize(): Int {
		return size
	}

	fun setSize(size: Int) {
		this.size = size
	}

	fun getName(): String {
		return name
	}

	fun setName(name: String) {
		this.name = name
	}

	fun getLevel(): Int {
		return level
	}

	fun setLevel(level: Int) {
		this.level = level
	}

	fun getExp(): Long {
		return exp
	}

	fun getOwner(): Int {
		return owner
	}

	fun setOwner(owner: Int) {
		this.owner = owner
	}

	fun getMapId(): Short {
		return mapId
	}

	fun setMapId(mapId: Short) {
		this.mapId = mapId
	}

	fun getCellId(): Int {
		return cellId
	}

	fun setCellId(cellId: Int) {
		this.cellId = cellId
	}

	fun getOrientation(): Int {
		return orientation
	}

	fun setOrientation(orientation: Int) {
		this.orientation = orientation
	}

    fun getFatigue(): Int {
        return fatigue
    }

	private @Synchronized fun setFatigue(fatigue: Int) {
        this.fatigue = fatigue
    }

    fun getEnergy(): Int {
		return energy
	}

	fun setEnergy(energy: Int) {
		this.energy = energy
	}

	fun getReproduction(): Int {
		return reproduction
	}

	fun getAmour(): Int {
		return amour
	}

	fun getEndurance(): Int {
		return endurance
	}

	fun getMaturity(): Int {
		return maturity
	}

	fun getState(): Int {
		if(this.state > 10000) this.state = 10000
		return state
	}

	fun setState(state: Int) {
		this.state = state
	}

	fun getSavage(): Int {
		return savage
	}

	fun getAncestors(): String {
		return ancestors
	}

	fun getFecundatedDate(): Long {
		return fecundatedDate
	}

	private fun setFecundatedDate(fecundatedDate: Int) {
		if(this.reproduction != -1)
			this.fecundatedDate = fecundatedDate.toLong()
	}

	fun getCouple(): Int {
		return couple
	}

	fun setCouple(couple: Int) {
		this.couple = couple
	}

	fun getStats(): Stats {
		return stats
	}
	//endregion getter/setter

	fun getObjects(): MutableMap<Long, GameObject> {
		return objects
	}

	fun getCapacitys(): MutableList<Int> {
		return capacitys
	}

	fun setCapacitys(capacity: Int) {
		this.capacitys.add(capacity)
		//return capacitys
	}

	fun getStringColor(color: String): String {
		var secondColor: String = ""
		if(this.capacitys.contains(9))
			secondColor = "," + color
		if(this.color == 75)
			secondColor = "," + Constant.getStringColorDragodinde(Formulas.getRandomValue(1, 87))
		return this.color.toString() + secondColor
	}

	fun isMontable(): Int {
        val mountable: Int = if (this.maturity < this.getMaxMaturity() || this.fatigue == 240 || this.savage == 1) 0 else 1
        if(mountable == 1 && this.size == 50)
            this.size = 100
		return mountable
	}

	private fun isFecund(): Int {
		if(this.reproduction != -1 && this.amour >= 7500 && this.endurance >= 7500 && this.maturity == this.getMaxMaturity() && (this.savage == 1 || (this.savage == 0 && this.level >= 5)))
			return 10
		return 0
	}

	fun setCastrated() {
		this.reproduction = -1
	}

	private fun isCastrated(): Boolean {
		return this.reproduction == -1
	}

	fun getActualPods(): Int {
		var pods: Int = 0
		for (gameObject in this.objects.values)
			pods += gameObject.getTemplate().getPod() * gameObject.getQuantity()
		return pods
	}

	fun getMaxPods(): Int {
		return Generation.getPods(Constant.getGeneration(this.color), this.level)
	}

	fun addXp(amount: Long) {
		this.exp += amount
		while(this.exp >= World.world.getExpLevel(this.level+1)!!.mount && this.level < 150)
			this.addLvl()
        Database.getStatics().mountData.update(this)
	}

	private fun addLvl() {
		this.level++
		this.stats = Constant.getMountStats(this.color, this.level)
	}

	private fun stateMale() {
		this.state -= 1
		if(this.state < -10000) this.state = -10000
	}

	private fun stateFemale() {
		this.state += 1
		if(this.state < -10000)	this.state = -10000
	}

	private fun setMaxEnergy() {
		this.energy = this.getMaxEnergy()
        Database.getStatics().mountData.update(this)
	}

	private fun getMaxEnergy(): Int {
		return Generation.getEnergy(Constant.getGeneration(this.color))
	}

	private fun setMaxMaturity() {
		this.maturity = this.getMaxMaturity()
	}

	private fun getMaxMaturity(): Int {
		return Generation.getMaturity(Constant.getGeneration(this.color))
	}

	private fun aumFatige() {
		this.fatigue += 9
		if(this.fatigue > 239) this.fatigue = 239
        Database.getStatics().mountData.update(this)
	}

	private fun aumEndurance(endurance: Int) {
		this.endurance += ((endurance / 10) * this.getBonusFatigue()).toInt() ;// * Generation.getLearningRate(Constant.getGeneration(this.color))
		if(this.capacitys.contains(5)) this.endurance += 1
		if(this.endurance > 10000) this.endurance = 10000
        Database.getStatics().mountData.update(this)
	}

	private fun aumMaturity(Resist: Int) {
		if(this.maturity < this.getMaxMaturity()) {
			this.maturity += ((Resist / 10) * this.getBonusFatigue()).toInt()
			if(this.capacitys.contains(7))
				this.maturity += Resist / 5
			if(this.size < 100) {
                val map: GameMap = World.world.getMap(this.mapId)!!
				if((this.getMaxMaturity() / this.maturity) <= 1) {
					this.size = 100
					SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(map, this.id.toLong())
					SocketManager.GAME_SEND_GM_MOUNT_TO_MAP(map, this)
					return
				} else
				if(this.size < 75 && (this.getMaxMaturity() / this.maturity) == 2) {
					this.size = 75
					SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(map, this.id.toLong())
					SocketManager.GAME_SEND_GM_MOUNT_TO_MAP(map, this)
					return
				} else
				if(this.size < 50 && (this.getMaxMaturity() / this.maturity) == 3) {
					this.size = 50
					SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(map, this.id.toLong())
					SocketManager.GAME_SEND_GM_MOUNT_TO_MAP(map, this)
					return
				}
			}
		}
		if(this.maturity > this.getMaxMaturity()) this.setMaxMaturity()
	}

	private fun aumAmor(amour: Int) {
		this.amour += ((amour / 10) * this.getBonusFatigue()).toInt()
		if(this.capacitys.contains(6)) this.amour += amour / 50
		if(this.amour > 10000) this.amour = 10000
	}

	private fun aumState(state: Int) {
		this.state += ((state / 10) * this.getBonusFatigue()).toInt()
		if(this.state > 10000) this.state = 10000
	}

	fun aumEnergy(energy: Int) {
		this.energy += ((energy / 50) * this.getBonusFatigue()).toInt()
		if(this.capacitys.contains(1)) this.energy += energy / 50
		if(this.energy > this.getMaxEnergy()) this.setMaxEnergy()
	}

	private fun aumReproduction() {
		if(this.reproduction != -1)	this.reproduction += 1
	}

	private fun resFatige() {
		this.fatigue -= 20
		if(this.fatigue < 0) this.fatigue = 0
	}

	private fun resAmor(amor: Int) {
		this.amour -= (amor * this.getBonusFatigue()).toInt()
		if(this.amour < 0) this.amour = 0
	}

	private fun resEndurance(endurance: Int) {
		this.endurance -= (endurance * this.getBonusFatigue()).toInt()
		if(this.endurance < 0) this.endurance = 0
	}

	private fun resState(state: Int) {
		this.state -= ((state / 100) * this.getBonusFatigue()).toInt()
		if(this.state < -10000)	this.state = -10000
	}

    fun setToMax() {
        this.amour = 10000
        this.endurance = 10000
		this.energy = this.getMaxEnergy()
        this.setMaxMaturity()
    }

	private fun getBonusFatigue(): Double {
		if(this.fatigue > 0 && this.fatigue <= 160)
			return 1.5
		if(this.fatigue > 160 && this.fatigue <= 170)
			return 2.0
		if(this.fatigue > 170 && this.fatigue <= 180)
			return 2.5
		if(this.fatigue > 180 && this.fatigue <= 200)
			return 3.0
		if(this.fatigue > 200 && this.fatigue <= 210)
			return 3.5
		if(this.fatigue > 210 && this.fatigue <= 220)
			return 4.0
		if(this.fatigue > 220 && this.fatigue <= 230)
			return 4.50
		if(this.fatigue > 230 && this.fatigue <= 239)
			return 5.0
		return if (fatigue == 240) 0.0 else 5.0
	}

	@Synchronized fun moveMounts(player: Player, cellules: Int, remove: Boolean) {
		var action: Int = 0
		if(player == null)
			return
		if(player.getCurCell()!!.getId() == this.cellId)
			return
		var path: String = ""
        val map: GameMap = player.getCurMap()
		if(map.getMountPark() == null)
			return
		val MP: MountPark = map.getMountPark()!!
		var dir: Char
		val azar: Int = Formulas.getRandomValue(1, 10)
		dir = PathFinding.getDirBetweenCells(map, this.cellId, player.getCurCell()!!.getId())
		if(remove)
			dir = PathFinding.getOpositeDirection(dir)
		var cell: Int = this.cellId
		var cellTest: Int = this.cellId
		for (i in 0 until cellules)
		{
			cellTest = PathFinding.GetCaseIDFromDirrection(cellTest, dir, map.getMountPark()!!.map, false)
			if(map.getCase(cellTest) == null)
				return
            if(MP.cellAndObject.containsKey(cellTest) && (this.fatigue >= 240 || this.isFecund() == 10))
                break
			if(MP.cellAndObject.containsKey(cellTest))
			{
				val item: Int = MP.cellAndObject.get(cellTest)!!
				// lista objeto elevage
				if(item == 7755 || item == 7756 || item == 7757 || item == 7758 || item == 7759 || item == 7760 || item == 7761 || item == 7762 || item == 7763 || item == 7764 || item == 7765 || item == 7766 || item == 7767 || item == 7768 || item == 7769 || item == 7770 || item == 7771 || item == 7772 || item == 7773 || item == 7774 || item == 7625 || item == 7626 || item == 7627 || item == 7629)
				{// Baffeur
					resState(GameMap.getObjResist(player, cellTest, item))
					if(this.sex == 0)
					{
						this.stateMale()
					}else
					{
						this.stateFemale()
					}
					aumFatige()
				}else
				if(item == 7775 || item == 7776 || item == 7777 || item == 7778 || item == 7779 || item == 7780 || item == 7781 || item == 7782 || item == 7783 || item == 7784 || item == 7785 || item == 7786 || item == 7787 || item == 7788 || item == 7789 || item == 7790 || item == 7791 || item == 7792 || item == 7793 || item == 7794 || item == 7795 || item == 7796 || item == 7797 || item == 7798)
				{//Foudroyeur
					if(this.state < 2000)
						this.aumEndurance(GameMap.getObjResist(player, cellTest, item))
					if(this.sex == 0)
					{
						this.stateMale()
					}else
					{
						this.stateFemale()
					}
					aumFatige()
				}else
				if(item == 7606 || item == 7607 || item == 7608 || item == 7609 || item == 7610 || item == 7611 || item == 7612 || item == 7613 || item == 7614 || item == 7615 || item == 7616 || item == 7617 || item == 7618 || item == 7619 || item == 7620 || item == 7621 || item == 7683 || item == 7684 || item == 7685 || item == 7686 || item == 7687 || item == 7688 || item == 7689 || item == 7690)
				{// Mangeoire
					resFatige()
					this.aumEnergy(GameMap.getObjResist(player, cellTest, item))
					if(this.sex == 0)
					{
						this.stateMale()
					}else
					{
						this.stateFemale()
					}
				}else
				if(item == 7634 || item == 7635 || item == 7636 || item == 7637 || item == 7691 || item == 7692 || item == 7693 || item == 7694 || item == 7695 || item == 7696 || item == 7697 || item == 7698 || item == 7699 || item == 7700)
				{// Dragofesse
					if(this.state >= -2000) {
						this.aumAmor(GameMap.getObjResist(player, cellTest, item))
					}
					if(this.sex == 0)
					{
						this.stateMale()
					}else
					{
						this.stateFemale()
					}
					aumFatige()
				}else
				if(item == 7628 || item == 7622 || item == 7623 || item == 7624 || item == 7733 || item == 7734 || item == 7735 || item == 7736 || item == 7737 || item == 7738 || item == 7739 || item == 7740 || item == 7741 || item == 7742 || item == 7743 || item == 7744 || item == 7745 || item == 7746)
				{// Caresseur
					aumState(GameMap.getObjResist(player, cellTest, item))
					if(this.sex == 0)
					{
						this.stateMale()
					}else
					{
						this.stateFemale()
					}
					aumFatige()
				}else
				if(item == 7590 || item == 7591 || item == 7592 || item == 7593 || item == 7594 || item == 7595 || item == 7596 || item == 7597 || item == 7598 || item == 7599 || item == 7600 || item == 7601 || item == 7602 || item == 7603 || item == 7604 || item == 7605 || item == 7673 || item == 7674 || item == 7675 || item == 7676 || item == 7677 || item == 7678 || item == 7679 || item == 7682)
				{// Abreuvoir
					if(this.state <= 2000 && this.state >= -2000)
						this.aumMaturity(GameMap.getObjResist(player, cellTest, item))
					if(this.sex == 0)
					{
						this.stateMale()
					}else
					{
						this.stateFemale()
					}
					aumFatige()
				}
				if(item != 7590 && item != 7591 && item != 7592 && item != 7593 && item != 7594 && item != 7595 && item != 7596 && item != 7597
				&& item != 7598 && item != 7599 && item != 7600 && item != 7601 && item != 7602 && item != 7603 && item != 7604 && item != 7605
				&& item != 7673 && item != 7674 && item != 7675 && item != 7676 && item != 7677 && item != 7678 && item != 7679 && item != 7682
				&& item != 7606 && item != 7607 && item != 7608 && item != 7609 && item != 7610 && item != 7611 && item != 7612 && item != 7613
				&& item != 7614 && item != 7615 && item != 7616 && item != 7617 && item != 7618 && item != 7619 && item != 7620 && item != 7621
				&& item != 7683 && item != 7684 && item != 7685 && item != 7686 && item != 7687 && item != 7688 && item != 7689 && item != 7690
				&& item != 7755 && item != 7756 && item != 7757 && item != 7758 && item != 7759 && item != 7760 && item != 7761 && item != 7762
				&& item != 7763 && item != 7764 && item != 7765 && item != 7766 && item != 7767 && item != 7768 && item != 7769 && item != 7770
				&& item != 7771 && item != 7772 && item != 7773 && item != 7774 && item != 7625 && item != 7626 && item != 7627 && item != 7629
				&& item != 7628 && item != 7622 && item != 7623 && item != 7624 && item != 7733 && item != 7734 && item != 7735 && item != 7736
				&& item != 7737 && item != 7738 && item != 7739 && item != 7740 && item != 7741 && item != 7742 && item != 7743 && item != 7744
				&& item != 7745 && item != 7746 && item != 7634 && item != 7635 && item != 7636 && item != 7637 && item != 7691 && item != 7692
				&& item != 7693 && item != 7694 && item != 7695 && item != 7696 && item != 7697 && item != 7698 && item != 7699 && item != 7700
				&& item != 7775 && item != 7776 && item != 7777 && item != 7778 && item != 7779 && item != 7780 && item != 7781 && item != 7782
				&& item != 7783 && item != 7784 && item != 7785 && item != 7786 && item != 7787 && item != 7788 && item != 7789 && item != 7790
				&& item != 7791 && item != 7792 && item != 7793 && item != 7794 && item != 7795 && item != 7796 && item != 7797 && item != 7798)
				{

				}
				break
			}
			if(map.getCase(cellTest)!!.isWalkable(true) && MP.door != cellTest && !map.cellSide(cell, cellTest))
			{
				cell = cellTest
				path += dir + World.world.getCryptManager().cellID_To_Code(cell)
			}else
			{
				break
			}
		}
		if(cell == this.cellId)
		{
			this.orientation = World.world.getCryptManager().getIntByHashedValue(dir)
			SocketManager.GAME_SEND_eD_PACKET_TO_MAP(map, this.id.toLong(), this.orientation)
			SocketManager.SEND_GDE_FRAME_OBJECT_EXTERNAL(map, cellTest.toString() + ";4")
			SocketManager.GAME_SEND_eUK_PACKET_TO_MAP(map, this.id.toLong(), action)
			return
		}
		if(azar == 5)
			action = 8
		val nb: Int = checkCanKen(MP, this, cellTest, action)
        if(nb == 4) action = 4
		SocketManager.GAME_SEND_GA_PACKET_TO_MAP(map, "" + 0, 1, this.id.toString() + "", "a" + World.world.getCryptManager().cellID_To_Code(this.cellId) + path)
		this.cellId = cell
		this.orientation = World.world.getCryptManager().getIntByHashedValue(dir)
		val ID: Int = this.id

        val finalCell: Int = cellTest
        val finalAction: Int = action

		TimerWaiter.addNext({
            SocketManager.SEND_GDE_FRAME_OBJECT_EXTERNAL(map, finalCell.toString() + ";4")
            if(finalAction != 0)
                SocketManager.GAME_SEND_eUK_PACKET_TO_MAP(map, ID.toLong(), finalAction)
        }, if (action == 4) 2500L else 1500L, TimeUnit.MILLISECONDS)
	}

	@Synchronized fun moveMountsAuto(direction: Char, cellules: Int, remove: Boolean)
	{
		var action: Int = 0
		var path: String = ""
        val map: GameMap? = World.world.getMap(this.mapId)
		if(map == null)
			return
		if(map.getMountPark() == null)
			return
		val MP: MountPark = map.getMountPark()!!
		val dir: Char = direction
		val random: Int = Formulas.getRandomValue(1, 10)
		var cell: Int = this.cellId
		var cellTest: Int = this.cellId
		for (i in 0 until cellules)
		{
			cellTest = PathFinding.getCellArroundByDir(cellTest, dir, World.world.getMap(this.mapId))
			if(map.getCase(cellTest) == null)
				return
			if(MP.cellAndObject.containsKey(cellTest) && (this.fatigue >= 240 || this.isFecund() == 10))
				break
			if(MP.cellAndObject.containsKey(cellTest) && this.fatigue < 240)
			{
				val item: Int = MP.cellAndObject.get(cellTest)!!
				if(item == 7755 || item == 7756 || item == 7757 || item == 7758 || item == 7759 || item == 7760 || item == 7761 || item == 7762 || item == 7763 || item == 7764 || item == 7765 || item == 7766 || item == 7767 || item == 7768 || item == 7769 || item == 7770 || item == 7771 || item == 7772 || item == 7773 || item == 7774 || item == 7625 || item == 7626 || item == 7627 || item == 7629)//
				{
					resState(GameMap.getObjResist(MP, cellTest, item))
					if(this.sex == 0)
					{
						this.stateMale()
					}else
					{
						this.stateFemale()
					}
					aumFatige()
				}else
				if(item == 7775 || item == 7776 || item == 7777 || item == 7778 || item == 7779 || item == 7780 || item == 7781 || item == 7782 || item == 7783 || item == 7784 || item == 7785 || item == 7786 || item == 7787 || item == 7788 || item == 7789 || item == 7790 || item == 7791 || item == 7792 || item == 7793 || item == 7794 || item == 7795 || item == 7796 || item == 7797 || item == 7798)
				{// Baffeur
					if(this.state < 0)
						this.aumEndurance(GameMap.getObjResist(MP, cellTest, item))
					if(this.sex == 0)
					{
						this.stateMale()
					}else
					{
						this.stateFemale()
					}
					aumFatige()
				}else
				if(item == 7606 || item == 7607 || item == 7608 || item == 7609 || item == 7610 || item == 7611 || item == 7612 || item == 7613 || item == 7614 || item == 7615 || item == 7616 || item == 7617 || item == 7618 || item == 7619 || item == 7620 || item == 7621 || item == 7683 || item == 7684 || item == 7685 || item == 7686 || item == 7687 || item == 7688 || item == 7689 || item == 7690)
				{// Foudroyeur
					aumFatige()
					this.aumEnergy(GameMap.getObjResist(MP, cellTest, item))
					if(this.sex == 0)
					{
						this.stateMale()
					}else
					{
						this.stateFemale()
					}
				}else
				if(item == 7634 || item == 7635 || item == 7636 || item == 7637 || item == 7691 || item == 7692 || item == 7693 || item == 7694 || item == 7695 || item == 7696 || item == 7697 || item == 7698 || item == 7699 || item == 7700)
				{// Mangeoire
					if(this.state > 0)
						this.aumAmor(GameMap.getObjResist(MP, cellTest, item))
					if(this.sex == 0)
					{
						this.stateMale()
					}else
					{
						this.stateFemale()
					}
					aumFatige()
				}else
				if(item == 7628 || item == 7622 || item == 7623 || item == 7624 || item == 7733 || item == 7734 || item == 7735 || item == 7736 || item == 7737 || item == 7738 || item == 7739 || item == 7740 || item == 7741 || item == 7742 || item == 7743 || item == 7744 || item == 7745 || item == 7746)
				{// Dragofesse
					aumState(GameMap.getObjResist(MP, cellTest, item))
					if(this.sex == 0)
					{
						this.stateMale()
					}else
					{
						this.stateFemale()
					}
					aumFatige()
				}else
				if(item == 7590 || item == 7591 || item == 7592 || item == 7593 || item == 7594 || item == 7595 || item == 7596 || item == 7597 || item == 7598 || item == 7599 || item == 7600 || item == 7601 || item == 7602 || item == 7603 || item == 7604 || item == 7605 || item == 7673 || item == 7674 || item == 7675 || item == 7676 || item == 7677 || item == 7678 || item == 7679 || item == 7682)
				{// Abreuvoir
					if(this.state <= 2000 && this.state >= -2000)
						this.aumMaturity(GameMap.getObjResist(MP, cellTest, item))
					if(this.sex == 0)
					{
						this.stateMale()
					}else
					{
						this.stateFemale()
					}
					aumFatige()
				}
				break
			}
			if(map.getCase(cellTest)!!.isWalkable(false) && MP.door != cellTest && !map.cellSide(cell, cellTest))
			{
				cell = cellTest
				path += dir + World.world.getCryptManager().cellID_To_Code(cell)
			}else
			{
				break
			}
		}
		if(cell == this.cellId)
		{
			this.orientation = World.world.getCryptManager().getIntByHashedValue(dir)
			SocketManager.GAME_SEND_eD_PACKET_TO_MAP(map, this.id.toLong(), this.orientation)
			SocketManager.SEND_GDE_FRAME_OBJECT_EXTERNAL(map, cellTest.toString() + ";4")
			SocketManager.GAME_SEND_eUK_PACKET_TO_MAP(map, this.id.toLong(), action)
			return
		}
		if(random == 5)
			action = 8
		val id: Int = this.id
		action = checkCanKen(MP, this, cellTest, action)
		SocketManager.GAME_SEND_GA_ACTION_TO_MAP(map, "" + 0, 1, this.id.toString() + "", "a" + World.world.getCryptManager().cellID_To_Code(this.cellId) + path)
		this.cellId = cell
		this.orientation = World.world.getCryptManager().getIntByHashedValue(dir)

        val finalCell: Int = cellTest
        val finalAction: Int = action

        if(map.getPlayers().size > 0) {
			var player: Player? = null
			for (target in map.getPlayers())
				player = target
			if (player != null)
				TimerWaiter.addNext({
					SocketManager.SEND_GDE_FRAME_OBJECT_EXTERNAL(map, finalCell.toString() + ";4")
					if (finalAction != 0) SocketManager.GAME_SEND_eUK_PACKET_TO_MAP(map, id.toLong(), finalAction)
				}, 2000, TimeUnit.MILLISECONDS)
        }
    }

	fun addObject(guid: Long, qua: Int, P: Player) {
		if(qua <= 0)
			return
		val playerObj: GameObject? = World.world.getGameObject(guid)
		if(playerObj == null) return
		//Si el jugador no ha el objeto en su mochila ...
		if(P.getItems().get(guid) == null)
		{
			return
		}

		var str: String = ""

		//Si es un objeto equipo ...
		if(playerObj.getPosition() != Constant.ITEM_POS_NO_EQUIPED)return

		var TrunkObj: GameObject? = this.getSimilarObject(playerObj)
		val newQua: Int = playerObj.getQuantity() - qua
		if(TrunkObj == null)//Si no y de objeto del mismo Template
		{
			//Se no queda objeto en la mochila
			if(newQua <= 0)
			{
				//Se quita el objeto de la mochila del jugador
				P.removeItem(playerObj.getGuid())
				//Se pone el objeto de la mochila en el cofre, con la mismo cantidad
				this.objects.put(playerObj.getGuid() ,playerObj)
				str = "O+"+playerObj.getGuid()+"|"+playerObj.getQuantity()+"|"+playerObj.getTemplate().getId()+"|"+playerObj.parseStatsString()
				SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(P, guid)
			}else//Se queda de objetos al jugador
			{
				//se modifica la cantidad de objeto de la mochila
				playerObj.setQuantity(newQua)
				//Se añade el objeto al cofre y al mundo
				TrunkObj = GameObject.getCloneObjet(playerObj, qua)
				World.world.addGameObject(TrunkObj, true)
				this.objects.put(TrunkObj.getGuid() ,TrunkObj)

				//Envía de paquetes
				str = "O+"+TrunkObj.getGuid()+"|"+TrunkObj.getQuantity()+"|"+TrunkObj.getTemplate().getId()+"|"+TrunkObj.parseStatsString()
				SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(P, playerObj)
			}
		}else // Se había un objeto del mismo template
		{
			//Se no queda objeto en la mochila
			if(newQua <= 0)
			{
				//Se quita el objeto de la mochila del jugador
				P.removeItem(playerObj.getGuid())
				//Se quita el objeto del mundo
				World.world.removeGameObject(playerObj.getGuid())
				//Se añade la cantidad a el objeto en el cofre
				TrunkObj.setQuantity(TrunkObj.getQuantity() + playerObj.getQuantity())
				//Se envía el añadido al cofre de el objeto
			  val str: String = "O+"+TrunkObj.getGuid()+"|"+TrunkObj.getQuantity()+"|"+TrunkObj.getTemplate().getId()+"|"+TrunkObj.parseStatsString()
				//Se envía la eliminación de el objeto de la mochila al jugador
				SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(P, guid)
			}else //Si quedaba de objetos
			{
				//Se modifica la cantidad de objeto de la mochila
				playerObj.setQuantity(newQua)
				TrunkObj.setQuantity(TrunkObj.getQuantity() + qua)
				str = "O+"+TrunkObj.getGuid()+"|"+TrunkObj.getQuantity()+"|"+TrunkObj.getTemplate().getId()+"|"+TrunkObj.parseStatsString()
				SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(P, playerObj)
			}
		}

		SocketManager.GAME_SEND_Ew_PACKET(P, this.getActualPods(), this.getMaxPods())
		SocketManager.GAME_SEND_EL_MOUNT_PACKET(P, this)
	}

	fun removeObject(guid: Long, qua: Int, P: Player) {
		if(qua <= 0)
			return
		val TrunkObj: GameObject = World.world.getGameObject(guid)!!
		//Si el jugador no ha el objeto en su cofre
		if(this.objects[guid] == null)
		{
			return
		}

		var playerObj: GameObject? = P.getSimilarItem(TrunkObj)
		var str: String = ""
		val newQua: Int = TrunkObj.getQuantity() - qua

		if(playerObj == null)//Si el jugador no tenía ningún objeto similar
		{
			//Se no queda nada en el cofre
			if(newQua <= 0)
			{
				//Se quita el objeto del cofre
				this.objects.remove(guid)
				//Se añade al jugador
				P.getItems().put(guid, TrunkObj)

				//Se envían los paquetes
				SocketManager.GAME_SEND_OAKO_PACKET(P,TrunkObj)
				SocketManager.GAME_SEND_Ew_PACKET(P, this.getActualPods(), this.getMaxPods())
				str = "O-"+guid
			}else //Se queda de objetos en el cofre
			{
				//Se crea una copy de el objeto en el cofre
				playerObj = GameObject.getCloneObjet(TrunkObj, qua)

				//Se el añade al mundo
				World.world.addGameObject(playerObj, true)
				//Se quita X objeto del cofre
				TrunkObj.setQuantity(newQua)
				//Se añade al jugador
				P.getItems().put(playerObj.getGuid(), playerObj)

				//Se envían los paquetes
				SocketManager.GAME_SEND_OAKO_PACKET(P,playerObj)
				SocketManager.GAME_SEND_Ew_PACKET(P, this.getActualPods(), this.getMaxPods())
				str = "O+"+TrunkObj.getGuid()+"|"+TrunkObj.getQuantity()+"|"+TrunkObj.getTemplate().getId()+"|"+TrunkObj.parseStatsString()
			}
		}else // El jugador tenía ya un objeto similar
		{
			//Se no queda nada en el cofre
			if(newQua <= 0)
			{
				//Se quita el objeto del cofre
				this.objects.remove(TrunkObj.getGuid())
				World.world.removeGameObject(TrunkObj.getGuid())
				//Se Modifica la cantidad de el objeto de la mochila del jugador
				playerObj.setQuantity(playerObj.getQuantity() + TrunkObj.getQuantity())

				//Se envían los paquetes
				SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(P, playerObj)
				SocketManager.GAME_SEND_Ew_PACKET(P, this.getActualPods(), this.getMaxPods())
				str = "O-"+guid
			}else//Se queda de objetos en el cofre
			{
				//Se quita X objeto del cofre
				TrunkObj.setQuantity(newQua)
				//Se añade X objetos al jugadores
				playerObj.setQuantity(playerObj.getQuantity() + qua)

				//Se envían los paquetes
				SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(P,playerObj)
				SocketManager.GAME_SEND_Ew_PACKET(P, this.getActualPods(), this.getMaxPods())
				str = "O+"+TrunkObj.getGuid()+"|"+TrunkObj.getQuantity()+"|"+TrunkObj.getTemplate().getId()+"|"+TrunkObj.parseStatsString()

			}
		}

		SocketManager.GAME_SEND_EsK_PACKET(P, str)
	}

	private fun getSimilarObject(exGameObject: GameObject): GameObject? {
		if (exGameObject.getTemplate().getId() == 8378)
			return null

		for (gameObject in this.objects.values) {
			if (World.world.getConditionManager().stackIfSimilar2(gameObject, exGameObject, true))
				return gameObject
		}
		return null
	}

	private fun convertStatsToString(): String {
		val stats: StringBuilder = StringBuilder()
		for (entry in this.stats.getEffects().entries) {
			if(entry.value <= 0)
				continue
			if(stats.length > 0)
				stats.append(",")
			stats.append(Integer.toHexString(entry.key)).append("#").append(Integer.toHexString(entry.value)).append("#0#0")
		}
		return stats.toString()
	}

	fun parse(): String {
        return this.id.toString() + ":" + this.color + ":" + this.ancestors + ":" + ",," + this.parseCapacitysToString() + ":" + this.name + ":" + this.sex + ":" + this.parseExp() + ":" + this.level + ":" + this.isMontable() + ":" + this.getMaxPods() + ":" + this.savage + ":" + this.endurance + ",10000:" + this.maturity + "," + this.getMaxMaturity() + ":" + this.energy + "," + this.getMaxEnergy() + ":" + this.state + ",-10000,10000:" + this.amour + ",10000:" + (if (this.fecundatedDate == -1L) this.fecundatedDate else ((System.currentTimeMillis() - this.fecundatedDate) / 3600000) + 1) + ":" + this.isFecund() + ":" + this.convertStatsToString() + ":" + this.fatigue + ",240:" + this.reproduction + ",20:"
	}

	fun parseToGM(): String {
		val str: StringBuilder = StringBuilder()
		str.append("GM|+")
		str.append(this.cellId).append(";")
		str.append(this.orientation).append(";0;").append(this.id).append(";").append(this.name).append(";-9;")
		str.append(if (this.color == 92) 7009 else if (this.color == 88) 7005 else 7002)
		str.append("^").append(this.size).append(";")
		if(World.world.getPlayer(this.owner) == null)
			str.append("Sin Maestro")
		else
			str.append(World.world.getPlayer(this.owner)!!.getName())
		str.append(";").append(this.level).append(";").append(this.color)
		return str.toString()
	}

	fun parseToMountObjects(): String {
		val packet: StringBuilder = StringBuilder()
		for (obj in this.objects.values)
			packet.append("O").append(obj.parseItem()).append(";")
		return packet.toString()
	}

	fun parseObjectsToString(): String {
		var str: String = ""
		for (gameObject in this.objects.values)
			str += (if (str.isEmpty()) "" else ";") + gameObject.getGuid()
		return str
	}

	fun parseCapacitysToString(): String {
		var str: String = ""
		for (capacity in this.capacitys)
			str += (if (str.isEmpty()) "" else ",") + capacity
		return if (str.isEmpty()) "0" else str
	}

	private fun parseExp(): String {
		return this.exp.toString() + "," + World.world.getExpLevel(this.level)!!.mount + "," + World.world.getExpLevel(this.level + 1)!!.mount
	}
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

