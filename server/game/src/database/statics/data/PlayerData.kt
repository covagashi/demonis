package database.statics.data

import client.Account
import client.Player
import com.zaxxer.hikari.HikariDataSource
import command.administration.Group
import database.Database
import database.statics.AbstractDAO
import feature.achievements.AchievementRuntime
import feature.dualclass.DualClassManager
import feature.frigost.quests.QuestPersistenceFence
import feature.modernclass.ModernClassRegistry
import fight.spells.EffectConstant
import game.world.World
import kernel.Config
import kernel.Main

import java.sql.ResultSet
import java.sql.SQLException
import java.util.HashMap
import client.getStoreItemsIDSplitByChar
import client.parseStoreItemstoBD
import client.parseJobData
import client.parseZaaps
import client.parseSpellToDB
import client.VerifAndChangeItemPlace
import client.getItemsIDSplitByChar
import client.parseInventoryShortcuts
import client.parseInventoryShortcutsToDB
import client.parseObjetsToDB
import client.parseStatsParcho
import client.parseEmoteToDB

class PlayerData(dataSource: HikariDataSource) : AbstractDAO<Player>(dataSource) {

    fun getNextId(): Int {
        val query = "SELECT id FROM players ORDER BY id DESC LIMIT 1"
        try {
            getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    if (!RS.first()) {
                        return 1
                    } else {
                        return RS.getInt("id") + 1
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData getNextId", e)
        }
        return 0
    }

    fun load() {
        val query = "SELECT * FROM players"
        try {
            getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        if (RS.getInt("server") != Config.INSTANCE.SERVER_ID)
                            continue

                        val stats = HashMap<Int, Int>()
                        stats[EffectConstant.STATS_ADD_VITA] = RS.getInt("vitalite")
                        stats[EffectConstant.STATS_ADD_FORC] = RS.getInt("force")
                        stats[EffectConstant.STATS_ADD_SAGE] = RS.getInt("sagesse")
                        stats[EffectConstant.STATS_ADD_INTE] = RS.getInt("intelligence")
                        stats[EffectConstant.STATS_ADD_CHAN] = RS.getInt("chance")
                        stats[EffectConstant.STATS_ADD_AGIL] = RS.getInt("agilite")

                        val perso = Player(
                            RS.getInt("id"), RS.getString("name"), RS.getInt("groupe"), RS.getInt("sexe"),
                            RS.getInt("class"), RS.getInt("color1"), RS.getInt("color2"), RS.getInt("color3"),
                            RS.getLong("kamas"), RS.getInt("spellboost"), RS.getInt("capital"), RS.getInt("energy"),
                            RS.getInt("level"), RS.getLong("xp"), RS.getInt("size"), RS.getInt("gfx"), RS.getByte("alignement"),
                            RS.getInt("account"), stats, RS.getByte("seeFriend"), RS.getByte("seeAlign"), RS.getByte("seeSeller"),
                            RS.getString("canaux"), RS.getShort("map"), RS.getInt("cell"), RS.getString("objets"),
                            RS.getString("storeObjets"), RS.getInt("pdvper"), RS.getString("spells"), RS.getString("savepos"),
                            RS.getString("jobs"), RS.getInt("mountxpgive"), RS.getInt("mount"), RS.getInt("honor"),
                            RS.getInt("deshonor"), RS.getInt("alvl"), RS.getString("zaaps"), RS.getByte("title"),
                            RS.getInt("wife"), RS.getString("morphMode"), RS.getString("allTitle"), RS.getString("emotes"),
                            RS.getLong("prison"), false, RS.getString("parcho"), RS.getLong("timeDeblo"), RS.getBoolean("noall"),
                            RS.getString("deadInformation"), RS.getByte("needRestat"), RS.getLong("totalKills"), RS.getInt("isParcho")
                        )

                        readPrestige(perso, RS)
                        perso.setSecondaryClass(readSecondaryClass(RS))
                        DualClassManager.INSTANCE.ensureSpells(perso, false)

                        try {
                            perso.parseInventoryShortcuts(RS.getString("inventory_shortcuts"))
                        } catch (ignored: SQLException) {
                        }
                        World.world.addPlayer(perso)
                        if (perso.isShowSeller())
                            World.world.addSeller(perso)

                        if (RS.getInt("vitalite") > 2091 || RS.getInt("force") > 465 || RS.getInt("sagesse") > 432 ||
                            RS.getInt("intelligence") > 465 || RS.getInt("chance") > 465 || RS.getInt("agilite") > 465
                        ) {
                            //perso.banAccount();
                            //World.sendWebhookMessage(Config.INSTANCE.getDISCORD_CHANNEL_FAILLE(), "A BANEAR : Sospecha de Intento de exploit estadístico, superiores a las tiradas máximas", perso);
                        }
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData load", e)
            Main.INSTANCE.stop("unknown")
        }
    }

    fun load(obj: Int): Player? {
        val query = "SELECT * FROM players WHERE id = '" + obj + "'"
        try {
            getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        if (RS.getInt("server") != Config.INSTANCE.SERVER_ID)
                            continue

                        val stats = HashMap<Int, Int>()
                        stats[EffectConstant.STATS_ADD_VITA] = RS.getInt("vitalite")
                        stats[EffectConstant.STATS_ADD_FORC] = RS.getInt("force")
                        stats[EffectConstant.STATS_ADD_SAGE] = RS.getInt("sagesse")
                        stats[EffectConstant.STATS_ADD_INTE] = RS.getInt("intelligence")
                        stats[EffectConstant.STATS_ADD_CHAN] = RS.getInt("chance")
                        stats[EffectConstant.STATS_ADD_AGIL] = RS.getInt("agilite")

                        val oldPlayer = World.world.getPlayer(obj)
                        val player = Player(
                            RS.getInt("id"), RS.getString("name"), RS.getInt("groupe"), RS.getInt("sexe"),
                            RS.getInt("class"), RS.getInt("color1"), RS.getInt("color2"), RS.getInt("color3"),
                            RS.getLong("kamas"), RS.getInt("spellboost"), RS.getInt("capital"), RS.getInt("energy"),
                            RS.getInt("level"), RS.getLong("xp"), RS.getInt("size"), RS.getInt("gfx"), RS.getByte("alignement"),
                            RS.getInt("account"), stats, RS.getByte("seeFriend"), RS.getByte("seeAlign"), RS.getByte("seeSeller"),
                            RS.getString("canaux"), RS.getShort("map"), RS.getInt("cell"), RS.getString("objets"),
                            RS.getString("storeObjets"), RS.getInt("pdvper"), RS.getString("spells"), RS.getString("savepos"),
                            RS.getString("jobs"), RS.getInt("mountxpgive"), RS.getInt("mount"), RS.getInt("honor"),
                            RS.getInt("deshonor"), RS.getInt("alvl"), RS.getString("zaaps"), RS.getByte("title"),
                            RS.getInt("wife"), RS.getString("morphMode"), RS.getString("allTitle"), RS.getString("emotes"),
                            RS.getLong("prison"), false, RS.getString("parcho"), RS.getLong("timeDeblo"), RS.getBoolean("noall"),
                            RS.getString("deadInformation"), RS.getByte("needRestat"), RS.getLong("totalKills"), RS.getInt("isParcho")
                        )

                        readPrestige(player, RS)
                        player.setSecondaryClass(readSecondaryClass(RS))
                        DualClassManager.INSTANCE.ensureSpells(player, false)

                        if (oldPlayer != null)
                            player.setNeededEndFight(oldPlayer.needEndFight(), oldPlayer.hasMobGroup())

                        player.VerifAndChangeItemPlace()
                        // Inventario shortcuts (1.43.7) — columna opcional, se protege de
                        // anciennes DB sin esta columna.
                        try {
                            player.parseInventoryShortcuts(RS.getString("inventory_shortcuts"))
                        } catch (ignored: SQLException) {
                        }
                        World.world.addPlayer(player)
                        val guild = Database.getDynamics().guildMemberData.isPersoInGuild(RS.getInt("id"))

                        if (guild >= 0)
                            player.setGuildMember(World.world.getGuild(guild).getMember(RS.getInt("id")))

                        return player // Return here como we found the jugador
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData load id", e)
            Main.INSTANCE.stop("unknown")
        }
        return null
    }

    fun loadByAccountId(id: Int) {
        val account = World.world.getAccount(id)
        if (account != null) {
            account.players.values.stream()
                .filter { p -> p != null }
                .forEach { p -> World.world.verifyClone(p) }
        }

        val query = "SELECT * FROM players WHERE account = '" + id + "'"
        try {
            getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        if (RS.getInt("server") != Config.INSTANCE.SERVER_ID)
                            continue

                        val p = World.world.getPlayer(RS.getInt("id"))
                        if (p != null && p.fight != null) {
                            continue
                        }

                        val stats = HashMap<Int, Int>()
                        stats[EffectConstant.STATS_ADD_VITA] = RS.getInt("vitalite")
                        stats[EffectConstant.STATS_ADD_FORC] = RS.getInt("force")
                        stats[EffectConstant.STATS_ADD_SAGE] = RS.getInt("sagesse")
                        stats[EffectConstant.STATS_ADD_INTE] = RS.getInt("intelligence")
                        stats[EffectConstant.STATS_ADD_CHAN] = RS.getInt("chance")
                        stats[EffectConstant.STATS_ADD_AGIL] = RS.getInt("agilite")

                        val player = Player(
                            RS.getInt("id"), RS.getString("name"), RS.getInt("groupe"), RS.getInt("sexe"),
                            RS.getInt("class"), RS.getInt("color1"), RS.getInt("color2"), RS.getInt("color3"),
                            RS.getLong("kamas"), RS.getInt("spellboost"), RS.getInt("capital"), RS.getInt("energy"),
                            RS.getInt("level"), RS.getLong("xp"), RS.getInt("size"), RS.getInt("gfx"), RS.getByte("alignement"),
                            RS.getInt("account"), stats, RS.getByte("seeFriend"), RS.getByte("seeAlign"), RS.getByte("seeSeller"),
                            RS.getString("canaux"), RS.getShort("map"), RS.getInt("cell"), RS.getString("objets"),
                            RS.getString("storeObjets"), RS.getInt("pdvper"), RS.getString("spells"), RS.getString("savepos"),
                            RS.getString("jobs"), RS.getInt("mountxpgive"), RS.getInt("mount"), RS.getInt("honor"),
                            RS.getInt("deshonor"), RS.getInt("alvl"), RS.getString("zaaps"), RS.getByte("title"),
                            RS.getInt("wife"), RS.getString("morphMode"), RS.getString("allTitle"), RS.getString("emotes"),
                            RS.getLong("prison"), false, RS.getString("parcho"), RS.getLong("timeDeblo"), RS.getBoolean("noall"),
                            RS.getString("deadInformation"), RS.getByte("needRestat"), RS.getLong("totalKills"), RS.getInt("isParcho")
                        )

                        readPrestige(player, RS)
                        player.setSecondaryClass(readSecondaryClass(RS))
                        DualClassManager.INSTANCE.ensureSpells(player, false)

                        if (p != null)
                            player.setNeededEndFight(p.needEndFight(), p.hasMobGroup())

                        player.VerifAndChangeItemPlace()
                        try {
                            player.parseInventoryShortcuts(RS.getString("inventory_shortcuts"))
                        } catch (ignored: SQLException) {
                        }
                        World.world.addPlayer(player)
                        val guild = Database.getDynamics().guildMemberData.isPersoInGuild(RS.getInt("id"))
                        if (guild >= 0)
                            player.setGuildMember(World.world.getGuild(guild).getMember(RS.getInt("id")))
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData loadByAccountId", e)
            Main.INSTANCE.stop("unknown")
        }
    }

    private fun readSecondaryClass(resultSet: ResultSet): Int {
        try {
            val value = resultSet.getInt("secondary_class")
            return if (ModernClassRegistry.isPlayableClass(value)) value else 0
        } catch (ignored: SQLException) {
            return 0
        }
    }

    @Throws(SQLException::class)
    private fun readPrestige(player: Player, row: ResultSet) {
        // Missing migration must fail closed; never silently reset a persisted progression.
        player.restorePrestige(row.getInt("prestige"), row.getLong("prestige_xp"), row.getLong("prestige_accounted_xp"))
    }

    fun loadTitles(guid: Int): String? {
        val query = "SELECT * FROM players WHERE id = '" + guid + "';"
        try {
            getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    if (RS.next()) {
                        return RS.getString("allTitle")
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData loadTitles", e)
        }
        return ""
    }

    fun add(perso: Player): Boolean {
        val query = "INSERT INTO players(`id`, `name`, `sexe`, `class`, `color1`, `color2`, `color3`, `kamas`, `spellboost`, `capital`, `energy`, `level`, `xp`, `size`, `gfx`, `account`, `cell`, `map`, `spells`, `objets`, `storeObjets`, `morphMode`, `server`) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'','','0',?)"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, perso.id)
                    p.setString(2, perso.name)
                    p.setInt(3, perso.sexe)
                    p.setInt(4, perso.classe)
                    p.setInt(5, perso.color1)
                    p.setInt(6, perso.color2)
                    p.setInt(7, perso.color3)
                    p.setLong(8, perso.kamas)
                    p.setInt(9, perso.get_spellPts())
                    p.setInt(10, perso.get_capital())
                    p.setInt(11, perso.energy)
                    p.setInt(12, perso.level)
                    p.setLong(13, perso.exp)
                    p.setInt(14, perso.get_size())
                    p.setInt(15, perso.gfxId)
                    p.setInt(16, perso.accID)
                    p.setInt(17, perso.curCell!!.id)
                    p.setInt(18, perso.curMap!!.id.toInt())
                    p.setString(19, perso.parseSpellToDB())
                    p.setInt(20, Config.INSTANCE.SERVER_ID)
                    executeUpdate(p)
                    return true
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData add", e)
        }
        return false
    }

    /** Unpublished character only; caller serializes character creation and holds the persistence fence.
     * Upstream 1.8.102 (PlayerData.java:288-316). */
    fun addWithRunicStarter(perso: Player?, starter: `object`.GameObject?): feature.runeshield.RuneShieldTransaction.Outcome {
        QuestPersistenceFence.assertExclusive()
        require(perso != null && starter != null && feature.runeshield.RuneShieldSystem.config().enabled
                && feature.runeshield.RuneShieldSystem.config().starterEnabled) { "Starter disabled" }
        feature.runeshield.RuneShieldSystem.validateFeedShield(starter)
        val values: List<String> = listOf(perso.getId().toString(), perso.getName(),
                perso.getSexe().toString(), perso.getClasse().toString(), perso.getColor1().toString(),
                perso.getColor2().toString(), perso.getColor3().toString(), perso.getKamas().toString(),
                perso.get_spellPts().toString(), perso.get_capital().toString(), perso.getEnergy().toString(),
                perso.getLevel().toString(), perso.getExp().toString(), perso.get_size().toString(),
                perso.getGfxId().toString(), perso.getAccID().toString(), perso.getCurCell()?.getId().toString(),
                perso.getCurMap().getId().toString(), perso.parseSpellToDB(), starter.getGuid().toString() + "|", Config.INSTANCE.SERVER_ID.toString())
        val row = feature.runeshield.RuneShieldTransaction.Row(starter.getGuid(),
                starter.getTemplate().getId(), starter.getQuantity(), starter.getPosition(), starter.parseToSave(),
                starter.getRuneShieldState(), starter.getPuit(), starter.getRarity(), starter.getMimibiote())
        val request = feature.runeshield.RuneShieldCreation.Request(java.util.UUID.randomUUID(),
                perso.getId(), perso.getAccID(), Config.INSTANCE.SERVER_ID, perso.getName(), row, values)
        return feature.runeshield.RuneShieldCreation.commit(dataSource, request) { conn ->
            val sql = "INSERT INTO players(id,name,sexe,class,color1,color2,color3,kamas,spellboost,capital,energy,level,xp,size,gfx,account,cell,map,spells,objets,storeObjets,morphMode,server) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'','0',?)"
            conn.prepareStatement(sql).use { p ->
                for (i in values.indices) {
                    if (i == 1 || i == 18 || i == 19) p.setString(i + 1, values[i])
                    else if (i == 7 || i == 12) p.setLong(i + 1, values[i].toLong())
                    else p.setInt(i + 1, values[i].toInt())
                }
                p.executeUpdate()
            }
        }
    }

    fun delete(perso: Player): Boolean {
        val query = "DELETE FROM players WHERE id = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, perso.id)
                    executeUpdate(p)

                    if (perso.getItemsIDSplitByChar(",").isNotEmpty()) {
                        for (id in java.util.regex.Pattern.compile(",").split(perso.getItemsIDSplitByChar(","))) {
                            Database.getStatics().objectData.delete(id.toLong())
                        }
                    }
                    if (perso.getStoreItemsIDSplitByChar(",").isNotEmpty()) {
                        for (id in java.util.regex.Pattern.compile(",").split(perso.getStoreItemsIDSplitByChar(","))) {
                            Database.getStatics().objectData.delete(id.toLong())
                        }
                    }
                    if (perso.mount != null) {
                        Database.getStatics().mountData.delete(perso.mount!!.id)
                    }
                    return true
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData delete", e)
        }
        return false
    }

    override fun load(obj: Any?) {}

    override fun update(player: Player): Boolean {
        if (player == null) {
            sendError("PlayerData update", Exception("perso is null"))
            return false
        }

        synchronized(player) {
            if (!AchievementRuntime.allowSave(player) || !QuestPersistenceFence.allowSave(player.id))
                return false

            val query =
                "UPDATE `players` SET `kamas`= ?, `spellboost`= ?, `capital`= ?, `energy`= ?, `level`= ?, `xp`= ?, `size` = ?, `gfx`= ?, `alignement`= ?, `honor`= ?, `deshonor`= ?, `alvl`= ?, `vitalite`= ?, `force`= ?, `sagesse`= ?, `intelligence`= ?, `chance`= ?, `agilite`= ?, `seeFriend`= ?, `seeAlign`= ?, `seeSeller`= ?, `canaux`= ?, `map`= ?, `cell`= ?, `pdvper`= ?, `spells`= ?, `objets`= ?, `storeObjets`= ?, `savepos`= ?, `zaaps`= ?, `jobs`= ?, `mountxpgive`= ?, `mount`= ?, `title`= ?, `wife`= ?, `morphMode`= ?, `allTitle` = ?, `emotes` = ?, `prison` = ?, `parcho` = ?, `timeDeblo` = ?, `noall` = ?, `deadInformation` = ?, `needRestat` = ?, `totalKills` = ?, `isParcho` = ?, `prestige` = ?, `prestige_xp` = ?, `prestige_accounted_xp` = ? WHERE `players`.`id` = ? LIMIT 1"
            try {
                dataSource.connection.use { conn ->
                    conn.prepareStatement(query).use { p ->
                        p.setLong(1, player.kamas)
                        p.setInt(2, player.get_spellPts())
                        p.setInt(3, player.get_capital())
                        p.setInt(4, player.energy)
                        p.setInt(5, player.level)
                        p.setLong(6, player.exp)
                        p.setInt(7, player.get_size())
                        p.setInt(8, player.persistedGfx())
                        p.setInt(9, player.get_align().toInt())
                        p.setInt(10, player.get_honor())
                        p.setInt(11, player.deshonor)
                        p.setInt(12, player.aLvl)
                        p.setInt(13, player.stats!!.getEffect(EffectConstant.STATS_ADD_VITA))
                        p.setInt(14, player.stats!!.getEffect(EffectConstant.STATS_ADD_FORC))
                        p.setInt(15, player.stats!!.getEffect(EffectConstant.STATS_ADD_SAGE))
                        p.setInt(16, player.stats!!.getEffect(EffectConstant.STATS_ADD_INTE))
                        p.setInt(17, player.stats!!.getEffect(EffectConstant.STATS_ADD_CHAN))
                        p.setInt(18, player.stats!!.getEffect(EffectConstant.STATS_ADD_AGIL))
                        p.setInt(19, if (player.is_showFriendConnection()) 1 else 0)
                        p.setInt(20, if (player.is_showWings()) 1 else 0)
                        p.setInt(21, if (player.isShowSeller()) 1 else 0)
                        p.setString(22, player.get_canaux())
                        if (player.curMap != null)
                            p.setInt(23, player.getCurMap().id.toInt())
                        else
                            p.setInt(23, 7411)
                        if (player.curCell != null)
                            p.setInt(24, player.getCurCell()!!.id)
                        else
                            p.setInt(24, 311)
                        p.setInt(25, player.persistedHpPercent())
                        p.setString(26, player.parseSpellToDB())
                        p.setString(27, player.parseObjetsToDB())
                        p.setString(28, player.parseStoreItemstoBD())
                        p.setString(29, player.savePosition)
                        p.setString(30, player.parseZaaps())
                        p.setString(31, player.parseJobData())
                        p.setInt(32, player.mountXpGive)
                        p.setInt(33, if (player.mount != null) player.mount!!.id else -1)
                        p.setByte(34, (player.get_title()))
                        p.setInt(35, player.wife)
                        p.setString(36, player.persistedMorph())
                        p.setString(37, player.allTitle)
                        p.setString(38, player.parseEmoteToDB())
                        p.setLong(39, if (player.isInEnnemyFaction) player.enteredOnEnnemyFaction else 0)
                        p.setString(40, player.parseStatsParcho())
                        p.setLong(41, player.timeTaverne)
                        p.setBoolean(42, player.noall)
                        p.setString(43, player.deathInformation)
                        p.setByte(44, player.needRestat)
                        p.setLong(45, player.totalKills)
                        p.setInt(46, player.isParcho)
                        val prestige = player.prestigeProgress
                        p.setInt(47, prestige.rank)
                        p.setLong(48, prestige.xp)
                        p.setLong(49, prestige.accountedXp)
                        p.setInt(50, player.id)
                        if (p.executeUpdate() != 1) throw SQLException("Guardado de jugador/prestigio no confirmado")
                        if (prestige.rank > 0) AchievementRuntime.snapshot(player)

                        if (player.guildMember != null)
                            Database.getDynamics().guildMemberData.update(player)
                        if (player.mount != null)
                            Database.getStatics().mountData.update(player.mount!!)
                    }
                }
            } catch (e: SQLException) {
                sendError("PlayerData update", e)
                return false
            }

            if (player.questPerso != null && player.questPerso.isNotEmpty())
                player.questPerso.values.stream().filter { QP -> QP != null }
                    .forEach { QP -> Database.getStatics().questPlayerData.update(QP, player) }

            // Instantánea del fantasma (sprint 44): solo si cambió; si falla, el guardado sigue bien.
            feature.league.ghost.GhostFights.onPlayerSaved(player)
            return true
        }
    }

    fun updateSecondaryClass(player: Player?): Boolean {
        if (player == null) {
            return false
        }

        val query = "UPDATE `players` SET `secondary_class` = ? WHERE `id` = ? LIMIT 1"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, player.secondaryClass)
                    p.setInt(2, player.id)
                    executeUpdate(p)
                    return true
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData updateSecondaryClass", e)
            return false
        }
    }

    fun updateInventory(perso: Player?) {
        if (perso == null) return
        synchronized(perso) {
            if (!QuestPersistenceFence.allowSave(perso.id)) return

            val query = "UPDATE `players` SET `objets` = ? WHERE `id`= ?"
            try {
                dataSource.connection.use { conn ->
                    conn.prepareStatement(query).use { p ->
                        p.setString(1, perso.parseObjetsToDB())
                        p.setInt(2, perso.id)
                        executeUpdate(p)
                    }
                }
            } catch (e: SQLException) {
                sendError("PlayerData updateInfos", e)
            }
        }
    }

    /** Persiste uniquement la shortcut bar de objetos (1.43.7).  */
    fun updateInventoryShortcuts(perso: Player) {
        val query = "UPDATE `players` SET `inventory_shortcuts` = ? WHERE `id` = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setString(1, perso.parseInventoryShortcutsToDB())
                    p.setInt(2, perso.id)
                    executeUpdate(p)
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData updateInventoryShortcuts", e)
        }
    }

    fun updateInfos(perso: Player) {
        val query = "UPDATE `players` SET `name` = ?, `sexe`=?, `class`= ?, `spells`= ? WHERE `id`= ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setString(1, perso.name)
                    p.setInt(2, perso.sexe)
                    p.setInt(3, perso.classe)
                    p.setString(4, perso.parseSpellToDB())
                    p.setInt(5, perso.id)
                    executeUpdate(p)
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData updateInfos", e)
        }
    }

    fun UPDATE_PLAYER_COLORS(player: Player) {
        val query = "UPDATE `players` SET `color1` = ?, `color2` = ?, `color3` = ? WHERE `id` = ?;"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, player.color1)
                    p.setInt(2, player.color2)
                    p.setInt(3, player.color3)
                    p.setInt(4, player.id)
                    executeUpdate(p)
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData UPDATE_PLAYER_COLORS", e)
        }
    }

    fun updateGroupe(group: Int, name: String) {
        val query = "UPDATE `players` SET `groupe` = ? WHERE `name` = ?;"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, group)
                    p.setString(2, name)
                    executeUpdate(p)
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData updateGroupe", e)
        }
    }

    fun updateGroupe(perso: Player) {
        val query = "UPDATE `players` SET `groupe` = ? WHERE `id`= ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    val id = if (perso.groupe != null) perso.groupe!!.id else -1
                    p.setInt(1, id)
                    p.setInt(2, perso.id)
                    executeUpdate(p)
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData updateGroupe", e)
        }
    }

    fun updateTimeTaverne(player: Player) {
        val query = "UPDATE players SET `timeDeblo` = ? WHERE `id` = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setLong(1, player.timeTaverne)
                    p.setInt(2, player.id)
                    executeUpdate(p)
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData updateTimeDeblo", e)
        }
    }

    fun updateTitles(guid: Int, title: String) {
        val query = "UPDATE players SET `allTitle` = ? WHERE `id` = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setString(1, title)
                    p.setInt(2, guid)
                    executeUpdate(p)
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData updateTitles", e)
        }
    }

    fun updateLogged(guid: Int, logged: Int) {
        val query = "UPDATE players SET `logged` = ? WHERE `id` = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, logged)
                    p.setInt(2, guid)
                    executeUpdate(p)
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData updateLogged", e)
        }
    }

    fun updateAllLogged(guid: Int, logged: Int) {
        val query = "UPDATE `players` SET `logged` = ? WHERE `account` = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, logged)
                    p.setInt(2, guid)
                    executeUpdate(p)
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData updateAllLogged", e)
        }
    }

    fun exist(name: String): Boolean {
        val query = "SELECT COUNT(*) AS exist FROM players WHERE name LIKE '" + name + "';"
        try {
            getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    if (RS.next() && RS.getInt("exist") > 0) {
                        return true
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData exist", e)
        }
        return false
    }

    fun reloadGroup(p: Player) {
        val query = "SELECT groupe FROM players WHERE id = '" + p.id + "'"
        try {
            getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    if (RS.next()) {
                        val group = RS.getInt("groupe")
                        val g = Group.getGroupeById(group)
                        p.setGroupe(g, false)
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData reloadGroup", e)
        }
    }

    fun canRevive(player: Player): Byte {
        val query = "SELECT id, revive FROM players WHERE `id` = '" + player.id + "';"
        try {
            getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    if (RS.next()) {
                        return RS.getByte("revive")
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData canRevive", e)
        }
        return 0
    }

    fun setRevive(player: Player) {
        val query = "UPDATE players SET `revive` = 0 WHERE `id` = '" + player.id + "';"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    executeUpdate(p)
                }
            }
        } catch (e: SQLException) {
            sendError("PlayerData setRevive", e)
        }
    }
}
