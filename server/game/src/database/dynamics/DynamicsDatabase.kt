package database.dynamics

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import com.zaxxer.hikari.HikariConfig
import com.zaxxer.hikari.HikariDataSource
import org.slf4j.LoggerFactory
import database.Database
import database.dynamics.data.*
import kernel.Config
import kernel.Main

class DynamicsDatabase {
    //connection
    var dataSource: HikariDataSource? = null
        private set

    //data
    var areaData: AreaData? = null
        private set
    var gangsterData: GangsterData? = null
        private set
    var bankData: BankData? = null
        private set
    var trunkData: TrunkData? = null
        private set
    var guildMemberData: GuildMemberData? = null
        private set
    var hdvObjectData: HdvObjectData? = null
        private set
    var houseData: HouseData? = null
        private set
    var mountParkData: MountParkData? = null
        private set
    var collectorData: CollectorData? = null
        private set
    var prismData: PrismData? = null
        private set
    var subAreaData: SubAreaData? = null
        private set
    var animationData: AnimationData? = null
        private set
    var challengeData: ChallengeData? = null
        private set
    var craftData: CraftData? = null
        private set
    var dungeonData: DungeonData? = null
        private set
    var dropData: DropData? = null
        private set
    var endFightActionData: EndFightActionData? = null
        private set
    var experienceData: ExperienceData? = null
        private set
    var extraMonsterData: ExtraMonsterData? = null
        private set
    var fullMorphData: FullMorphData? = null
        private set
    var giftData: GiftData? = null
        private set
    var hdvData: HdvData? = null
        private set
    var interactiveDoorData: InteractiveDoorData? = null
        private set
    var interactiveObjectData: InteractiveObjectData? = null
        private set
    var objectTemplateData: ObjectTemplateData? = null
        private set
    var objectSetData: ObjectSetData? = null
        private set
    var jobData: JobData? = null
        private set
    var mapData: MapData? = null
        private set
    var monsterData: MonsterData? = null
        private set
    var npcQuestionData: NpcQuestionData? = null
        private set
    var npcAnswerData: NpcAnswerData? = null
        private set
    var npcTemplateData: NpcTemplateData? = null
        private set
    var npcData: NpcData? = null
        private set
    var objectActionData: ObjectActionData? = null
        private set
    var petTemplateData: PetTemplateData? = null
        private set
    var questData: QuestData? = null
        private set
    var questStepData: QuestStepData? = null
        private set
    var questObjectiveData: QuestObjectiveData? = null
        private set
    var runeData: RuneData? = null
        private set
    var scriptedCellData: ScriptedCellData? = null
        private set
    var spellData: SpellData? = null
        private set
    var spellGradeData: SpellGradeData? = null
        private set
    var spellEffectData: SpellEffectData? = null
        private set
    var triggerSpellEffectData: TriggerSpellEffectData? = null
        private set
    var tutorialData: TutorialData? = null
        private set
    var zaapData: ZaapData? = null
        private set
    var zaapiData: ZaapiData? = null
        private set
    var heroicMobsGroups: HeroicMobsGroups? = null
        private set

    private fun initializeData() {
        this.areaData = AreaData(dataSource!!)
        this.gangsterData = GangsterData(this.dataSource!!)
        this.bankData = BankData(this.dataSource!!)
        this.trunkData = TrunkData(this.dataSource!!)
        this.guildMemberData = GuildMemberData(this.dataSource!!)
        this.hdvObjectData = HdvObjectData(this.dataSource!!)
        this.houseData = HouseData(this.dataSource!!)
        this.mountParkData = MountParkData(this.dataSource!!)
        this.collectorData = CollectorData(this.dataSource!!)
        this.prismData = PrismData(this.dataSource!!)
        this.subAreaData = SubAreaData(this.dataSource!!)
        this.animationData = AnimationData(this.dataSource!!)
        this.areaData = AreaData(this.dataSource!!)
        this.challengeData = ChallengeData(this.dataSource!!)
        this.trunkData = TrunkData(this.dataSource!!)
        this.craftData = CraftData(this.dataSource!!)
        this.dungeonData = DungeonData(this.dataSource!!)
        this.dropData = DropData(this.dataSource!!)
        this.endFightActionData = EndFightActionData(this.dataSource!!)
        this.experienceData = ExperienceData(this.dataSource!!)
        this.extraMonsterData = ExtraMonsterData(this.dataSource!!)
        this.fullMorphData = FullMorphData(this.dataSource!!)
        this.giftData = GiftData(this.dataSource!!)
        this.hdvData = HdvData(this.dataSource!!)
        this.houseData = HouseData(this.dataSource!!)
        this.interactiveDoorData = InteractiveDoorData(this.dataSource!!)
        this.interactiveObjectData = InteractiveObjectData(this.dataSource!!)
        this.objectTemplateData = ObjectTemplateData(this.dataSource!!)
        this.objectSetData = ObjectSetData(this.dataSource!!)
        this.jobData = JobData(this.dataSource!!)
        this.mapData = MapData(this.dataSource!!)
        this.monsterData = MonsterData(this.dataSource!!)
        this.mountParkData = MountParkData(this.dataSource!!)
        this.npcQuestionData = NpcQuestionData(this.dataSource!!)
        this.npcAnswerData = NpcAnswerData(this.dataSource!!)
        this.npcTemplateData = NpcTemplateData(this.dataSource!!)
        this.npcData = NpcData(this.dataSource!!)
        this.objectActionData = ObjectActionData(this.dataSource!!)
        this.petTemplateData = PetTemplateData(this.dataSource!!)
        this.questData = QuestData(this.dataSource!!)
        this.questStepData = QuestStepData(this.dataSource!!)
        this.questObjectiveData = QuestObjectiveData(this.dataSource!!)
        this.runeData = RuneData(this.dataSource!!)
        this.scriptedCellData = ScriptedCellData(this.dataSource!!)
        this.subAreaData = SubAreaData(this.dataSource!!)
        this.spellData = SpellData(this.dataSource!!)
        this.spellGradeData = SpellGradeData(this.dataSource!!)
        this.spellEffectData = SpellEffectData(this.dataSource!!)
        this.triggerSpellEffectData = TriggerSpellEffectData(this.dataSource!!)
        this.tutorialData = TutorialData(this.dataSource!!)
        this.zaapData = ZaapData(this.dataSource!!)
        this.zaapiData = ZaapiData(this.dataSource!!)
        this.heroicMobsGroups = HeroicMobsGroups(this.dataSource!!)
    }

    fun initializeConnection(): Boolean {
        try {
            logger.setLevel(Level.ERROR)
            logger.trace("Reading database config")

            val config = HikariConfig()
            config.dataSourceClassName = "org.mariadb.jdbc.MySQLDataSource"
            config.addDataSourceProperty("serverName", Config.INSTANCE.hostDB)
            config.addDataSourceProperty("port", Config.INSTANCE.portDB)
            config.addDataSourceProperty("databaseName", Config.INSTANCE.nameDB)
            config.addDataSourceProperty("user", Config.INSTANCE.userDB)
            config.addDataSourceProperty("password", Config.INSTANCE.passDB)
            config.isAutoCommit = true // AutoCommit, es guay
            config.maximumPoolSize = 10 // Ajustez en función de vuestros besoins
            config.minimumIdle = 2
            this.dataSource = HikariDataSource(config)

            if (!Database.tryConnection(this.dataSource!!)) {
                logger.error("Verifica tu usuario, contraseña y conexión a la base de datos")
                Main.INSTANCE.stop("intento de conexión a la base de datos fallido")
                return false
            }

            logger.info("Conexión a la base de datos establecida")
            this.initializeData()
            logger.info("Datos de base de datos cargados")
        } catch (e: Exception) {
            e.printStackTrace()
            return false
        }
        return true
    }

    fun getObjectTemplateDataById(): ObjectTemplateData? {
        return objectTemplateData
    }

    companion object {
        private var logger: Logger = LoggerFactory.getLogger(DynamicsDatabase::class.java) as Logger
    }
}
