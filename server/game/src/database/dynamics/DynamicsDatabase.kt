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

private val log = LoggerFactory.getLogger("database.dynamics.DynamicsDatabase")

class DynamicsDatabase {
    //connection
    lateinit var dataSource: HikariDataSource
        private set

    //data
    lateinit var areaData: AreaData
        private set
    lateinit var gangsterData: GangsterData
        private set
    lateinit var bankData: BankData
        private set
    lateinit var trunkData: TrunkData
        private set
    lateinit var guildMemberData: GuildMemberData
        private set
    lateinit var hdvObjectData: HdvObjectData
        private set
    lateinit var houseData: HouseData
        private set
    lateinit var mountParkData: MountParkData
        private set
    lateinit var collectorData: CollectorData
        private set
    lateinit var prismData: PrismData
        private set
    lateinit var subAreaData: SubAreaData
        private set
    lateinit var animationData: AnimationData
        private set
    lateinit var challengeData: ChallengeData
        private set
    lateinit var craftData: CraftData
        private set
    lateinit var dungeonData: DungeonData
        private set
    lateinit var dropData: DropData
        private set
    lateinit var endFightActionData: EndFightActionData
        private set
    lateinit var experienceData: ExperienceData
        private set
    lateinit var extraMonsterData: ExtraMonsterData
        private set
    lateinit var fullMorphData: FullMorphData
        private set
    lateinit var giftData: GiftData
        private set
    lateinit var hdvData: HdvData
        private set
    lateinit var interactiveDoorData: InteractiveDoorData
        private set
    lateinit var interactiveObjectData: InteractiveObjectData
        private set
    lateinit var objectTemplateData: ObjectTemplateData
        private set
    lateinit var objectSetData: ObjectSetData
        private set
    lateinit var jobData: JobData
        private set
    lateinit var mapData: MapData
        private set
    lateinit var monsterData: MonsterData
        private set
    lateinit var npcQuestionData: NpcQuestionData
        private set
    lateinit var npcAnswerData: NpcAnswerData
        private set
    lateinit var npcTemplateData: NpcTemplateData
        private set
    lateinit var npcData: NpcData
        private set
    lateinit var objectActionData: ObjectActionData
        private set
    lateinit var petTemplateData: PetTemplateData
        private set
    lateinit var questData: QuestData
        private set
    lateinit var questStepData: QuestStepData
        private set
    lateinit var questObjectiveData: QuestObjectiveData
        private set
    lateinit var runeData: RuneData
        private set
    lateinit var scriptedCellData: ScriptedCellData
        private set
    lateinit var spellData: SpellData
        private set
    lateinit var spellGradeData: SpellGradeData
        private set
    lateinit var spellEffectData: SpellEffectData
        private set
    lateinit var triggerSpellEffectData: TriggerSpellEffectData
        private set
    lateinit var tutorialData: TutorialData
        private set
    lateinit var zaapData: ZaapData
        private set
    lateinit var zaapiData: ZaapiData
        private set
    lateinit var heroicMobsGroups: HeroicMobsGroups
        private set

    private fun initializeData() {
        this.areaData = AreaData(dataSource)
        this.gangsterData = GangsterData(this.dataSource)
        this.bankData = BankData(this.dataSource)
        this.trunkData = TrunkData(this.dataSource)
        this.guildMemberData = GuildMemberData(this.dataSource)
        this.hdvObjectData = HdvObjectData(this.dataSource)
        this.houseData = HouseData(this.dataSource)
        this.mountParkData = MountParkData(this.dataSource)
        this.collectorData = CollectorData(this.dataSource)
        this.prismData = PrismData(this.dataSource)
        this.subAreaData = SubAreaData(this.dataSource)
        this.animationData = AnimationData(this.dataSource)
        this.areaData = AreaData(this.dataSource)
        this.challengeData = ChallengeData(this.dataSource)
        this.trunkData = TrunkData(this.dataSource)
        this.craftData = CraftData(this.dataSource)
        this.dungeonData = DungeonData(this.dataSource)
        this.dropData = DropData(this.dataSource)
        this.endFightActionData = EndFightActionData(this.dataSource)
        this.experienceData = ExperienceData(this.dataSource)
        this.extraMonsterData = ExtraMonsterData(this.dataSource)
        this.fullMorphData = FullMorphData(this.dataSource)
        this.giftData = GiftData(this.dataSource)
        this.hdvData = HdvData(this.dataSource)
        this.houseData = HouseData(this.dataSource)
        this.interactiveDoorData = InteractiveDoorData(this.dataSource)
        this.interactiveObjectData = InteractiveObjectData(this.dataSource)
        this.objectTemplateData = ObjectTemplateData(this.dataSource)
        this.objectSetData = ObjectSetData(this.dataSource)
        this.jobData = JobData(this.dataSource)
        this.mapData = MapData(this.dataSource)
        this.monsterData = MonsterData(this.dataSource)
        this.mountParkData = MountParkData(this.dataSource)
        this.npcQuestionData = NpcQuestionData(this.dataSource)
        this.npcAnswerData = NpcAnswerData(this.dataSource)
        this.npcTemplateData = NpcTemplateData(this.dataSource)
        this.npcData = NpcData(this.dataSource)
        this.objectActionData = ObjectActionData(this.dataSource)
        this.petTemplateData = PetTemplateData(this.dataSource)
        this.questData = QuestData(this.dataSource)
        this.questStepData = QuestStepData(this.dataSource)
        this.questObjectiveData = QuestObjectiveData(this.dataSource)
        this.runeData = RuneData(this.dataSource)
        this.scriptedCellData = ScriptedCellData(this.dataSource)
        this.subAreaData = SubAreaData(this.dataSource)
        this.spellData = SpellData(this.dataSource)
        this.spellGradeData = SpellGradeData(this.dataSource)
        this.spellEffectData = SpellEffectData(this.dataSource)
        this.triggerSpellEffectData = TriggerSpellEffectData(this.dataSource)
        this.tutorialData = TutorialData(this.dataSource)
        this.zaapData = ZaapData(this.dataSource)
        this.zaapiData = ZaapiData(this.dataSource)
        this.heroicMobsGroups = HeroicMobsGroups(this.dataSource)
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

            if (!Database.tryConnection(this.dataSource)) {
                logger.error("Verifica tu usuario, contraseña y conexión a la base de datos")
                Main.INSTANCE.stop("intento de conexión a la base de datos fallido")
                return false
            }

            logger.info("Conexión a la base de datos establecida")
            this.initializeData()
            logger.info("Datos de base de datos cargados")
        } catch (e: Exception) {
            log.error("Error en initializeConnection", e)
            return false
        }
        return true
    }

    fun getObjectTemplateDataById(): ObjectTemplateData? {
        return objectTemplateData
    }

    companion object {
        private val logger: Logger = LoggerFactory.getLogger(DynamicsDatabase::class.java) as Logger
    }
}
