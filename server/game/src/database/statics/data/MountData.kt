package database.statics.data

import client.Player
import com.zaxxer.hikari.HikariDataSource
import database.Database
import database.statics.AbstractDAO
import entity.mount.Mount
import game.world.World
import `object`.GameObject

import java.sql.SQLException
import client.parseObjetsToDB

class MountData(dataSource: HikariDataSource) : AbstractDAO<Mount>(dataSource) {

    override fun load(obj: Any?) {
        try {
            getData("SELECT * from `world.entity.mounts` WHERE `id` = " + (obj as Int) + ";").use { result ->
                val RS = result!!.resultSet
                while (RS.next()) {
                    World.world.addMount(
                        Mount(
                            RS.getInt("id"), RS.getInt("color"), RS.getInt("sex"), RS.getInt("amour"),
                            RS.getInt("endurance"), RS.getInt("level"), RS.getLong("xp"),
                            RS.getString("name"), RS.getInt("fatigue"), RS.getInt("energy"),
                            RS.getInt("reproductions"), RS.getInt("maturity"), RS.getInt("serenity"), RS.getString("objects"),
                            RS.getString("ancestors"), RS.getString("capacitys"), RS.getInt("size"), RS.getInt("cell"),
                            RS.getShort("map"), RS.getInt("owner"), RS.getInt("orientation"),
                            RS.getLong("fecundatedDate"), RS.getInt("couple"), RS.getInt("savage")
                        )
                    )
                }
            }
        } catch (e: SQLException) {
            super.sendError("MountData load", e)
        }
    }

    override fun update(mount: Mount): Boolean {
        val query = "UPDATE `world.entity.mounts` SET `name` = ?, `xp` = ?, `level` = ?, `endurance` = ?, `amour` = ?, `maturity` = ?, `serenity` = ?, `reproductions` = ?, " +
                "`fatigue` = ?, `energy` = ?, `ancestors` = ?, `objects` = ?, `owner` = ?, `capacitys` = ?, `size` = ?, `cell` = ?, `map` = ?, " +
                "`orientation` = ?, `fecundatedDate` = ?, `couple` = ? WHERE `id` = ?;"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setString(1, mount.name)
                    p.setLong(2, mount.exp)
                    p.setInt(3, mount.level)
                    p.setInt(4, mount.endurance)
                    p.setInt(5, mount.amour)
                    p.setInt(6, mount.maturity)
                    p.setInt(7, mount.state)
                    p.setInt(8, mount.reproduction)
                    p.setInt(9, mount.fatigue)
                    p.setInt(10, mount.energy)
                    p.setString(11, mount.ancestors)
                    p.setString(12, mount.parseObjectsToString())
                    p.setInt(13, mount.owner)
                    p.setString(14, mount.parseCapacitysToString())
                    p.setInt(15, mount.size)
                    p.setInt(16, mount.cellId)
                    p.setInt(17, mount.mapId.toInt())
                    p.setInt(18, mount.orientation)
                    p.setLong(19, mount.fecundatedDate)
                    p.setInt(20, mount.couple)
                    p.setInt(21, mount.id)
                    executeUpdate(p)
                    return true
                }
            }
        } catch (e: SQLException) {
            super.sendError("MountData update", e)
        }
        return false
    }

    /**
     * Extrait el STATS_DD_ID de un certificado sérialisé sin modificar el objeto.
     */
    private fun extractCertificateMountId(stats: String?): Int {
        if (stats == null || stats.isEmpty()) {
            return 0
        }
        for (entry in stats.javaSplit(",")) {
            val parts = entry.javaSplit("#")
            if (parts.size < 2 || !"3e3".equals(parts[0], ignoreCase = true) || parts[1].isEmpty()) {
                continue
            }
            try {
                val raw = java.lang.Long.parseLong(parts[1], 16)
                val signed = raw.toInt()
                if (signed == 0) {
                    return 0
                }

                // Les certificats natifs stockent l'opposé de l'ID réel ; les IDs de Mount Demonis sont négatifs.
                return if (signed > 0) -signed else signed
            } catch (ignored: NumberFormatException) {
                return 0
            }
        }
        return 0
    }

    /**
     * Finalise atomiquement, en la base estático, el transfert de un certificado hacia el étable.
     * El llamando  debe quitar el objeto del mundo que después del logro de esta transacción.
     */
    fun transferCertificateToStableSafe(mount: Mount?, player: Player?, certificate: GameObject?): Boolean {
        if (mount == null || player == null || certificate == null || certificate.template == null) {
            return false
        }

        val lockMount = "SELECT `id` FROM `world.entity.mounts` WHERE `id` = ? FOR UPDATE"
        val lockObject = "SELECT `template`,`quantity`,`stats` FROM `world.entity.objects` WHERE `id` = ? FOR UPDATE"
        val lockPlayer = "SELECT `id` FROM `players` WHERE `id` = ? FOR UPDATE"
        val updateMount = "UPDATE `world.entity.mounts` SET `owner` = ? WHERE `id` = ?"
        val updateInventory = "UPDATE `players` SET `objets` = ? WHERE `id` = ? LIMIT 1"
        val deleteCertificate = "DELETE FROM `world.entity.objects` WHERE `id` = ?"

        try {
            dataSource.connection.use { conn ->
                val oldAutoCommit = conn.autoCommit
                conn.autoCommit = false
                try {
                    conn.prepareStatement(lockMount).use { p ->
                        p.setInt(1, mount.id)
                        p.executeQuery().use { rs ->
                            if (!rs.next()) throw SQLException("Montura ausente durante la transacción.")
                        }
                    }
                    conn.prepareStatement(lockObject).use { p ->
                        p.setLong(1, certificate.guid)
                        p.executeQuery().use { rs ->
                            if (!rs.next()) throw SQLException("Certificado ausente durante la transacción.")
                            if (rs.getInt("template") != certificate.template.id || rs.getInt("quantity") != 1
                                || extractCertificateMountId(rs.getString("stats")) != mount.id
                            ) {
                                throw SQLException("Certificado modificado o vinculado a otra Mount durante la transacción.")
                            }
                        }
                    }
                    conn.prepareStatement(lockPlayer).use { p ->
                        p.setInt(1, player.id)
                        p.executeQuery().use { rs ->
                            if (!rs.next()) throw SQLException("Jugador ausente durante la transacción.")
                        }
                    }
                    conn.prepareStatement(updateMount).use { p ->
                        p.setInt(1, player.id)
                        p.setInt(2, mount.id)
                        if (p.executeUpdate() != 1) throw SQLException("La Mount no se actualizó exactamente una vez.")
                    }
                    conn.prepareStatement(updateInventory).use { p ->
                        p.setString(1, player.parseObjetsToDB())
                        p.setInt(2, player.id)
                        if (p.executeUpdate() != 1) throw SQLException("El inventario del jugador no se actualizó exactamente una vez.")
                    }
                    conn.prepareStatement(deleteCertificate).use { p ->
                        p.setLong(1, certificate.guid)
                        if (p.executeUpdate() != 1) throw SQLException("El certificado no ha sido eliminado exactamente una vez.")
                    }
                    conn.commit()
                    conn.autoCommit = oldAutoCommit
                    return true
                } catch (e: Exception) {
                    try {
                        conn.rollback()
                    } catch (rollbackError: SQLException) {
                        super.sendError("MountData transferCertificateToStableSafe rollback", rollbackError)
                    }
                    try {
                        conn.autoCommit = oldAutoCommit
                    } catch (ignored: SQLException) {
                    }
                    if (e is SQLException) super.sendError("MountData transferCertificateToStableSafe", e)
                    else super.sendError("MountData transferCertificateToStableSafe", SQLException(e))
                    return false
                }
            }
        } catch (e: SQLException) {
            super.sendError("MountData transferCertificateToStableSafe connection", e)
            return false
        }
    }

    fun delete(id: Int) {
        val query = "DELETE FROM `world.entity.mounts` WHERE `id` = ?;"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, id)
                    executeUpdate(p)
                }
            }
        } catch (e: SQLException) {
            super.sendError("MountData delete", e)
        }
    }

    fun delete(player: Player) {
        this.delete(player.mount!!.id)
        World.world.delDragoByID(player.mount!!.id.toLong())
        player.setMountGiveXp(0)
        player.mount = null
        Database.getStatics().playerData.update(player)
    }

    fun add(mount: Mount) {
        val query = "INSERT INTO `world.entity.mounts`(`id`, `color`, `sex`, `name`, `xp`, `level`, `endurance`, `amour`, `maturity`, `serenity`, `reproductions`, `fatigue`, `energy`, " +
                "`objects`, `ancestors`, `capacitys`, `size`, `map`, `cell`, `owner`, `orientation`, `fecundatedDate`, `couple`, `savage`) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, mount.id)
                    p.setInt(2, mount.color)
                    p.setInt(3, mount.sex)
                    p.setString(4, mount.name)
                    p.setLong(5, mount.exp)
                    p.setInt(6, mount.level)
                    p.setInt(7, mount.endurance)
                    p.setInt(8, mount.amour)
                    p.setInt(9, mount.maturity)
                    p.setInt(10, mount.state)
                    p.setInt(11, mount.reproduction)
                    p.setInt(12, mount.fatigue)
                    p.setInt(13, mount.energy)
                    p.setString(14, mount.parseObjectsToString())
                    p.setString(15, mount.ancestors)
                    p.setString(16, mount.parseCapacitysToString())
                    p.setInt(17, mount.size)
                    p.setInt(18, mount.mapId.toInt())
                    p.setInt(19, mount.cellId)
                    p.setInt(20, mount.owner)
                    p.setInt(21, mount.orientation)
                    p.setLong(22, mount.fecundatedDate)
                    p.setInt(23, mount.couple)
                    p.setInt(24, mount.savage)
                    executeUpdate(p)
                }
            }
        } catch (e: SQLException) {
            super.sendError("MountData add", e)
        }
    }

    fun getNextId(): Int {
        return Database.getStatics().worldEntityData.getNextMountId()
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

