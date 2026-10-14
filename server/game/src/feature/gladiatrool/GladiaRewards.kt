/* Versión: 1.8.54 / Author: Demonis contributor
File: GladiaRewards.java. Description: Remise atomique du certificat et du Karnage natifs.
Ejecutar como: En GladiaStore.Mutation, bajo clôture de persistance del personaje.
Contexto: Ningún allocateur, constructeur Mount con efectos de borde o publicación RAM aquí. */
package feature.gladiatrool

import feature.gladiatrool.GladiaState.Delivery
import java.sql.*
import java.util.*
import entity.mount.Generation
import kernel.Constant
import entity.mount.Mount
import `object`.GameObject

object GladiaRewards {
    @JvmStatic
    fun prepareCertificate(id: Long, stats: String?, puit: Int, rarity: Int, mimibiote: Int): GameObject {
        return prepareCertificate(id, 12827, stats, puit, rarity, mimibiote)
    }

    @JvmStatic
    fun prepareCertificate(id: Long, template: Int, stats: String?, puit: Int, rarity: Int, mimibiote: Int): GameObject {
        require(id > 0 && (template == 12827 || template == 30403) && game.world.World.world.getObjTemplate(template) != null, "Certificat natif absent")
        // Le constructeur String de GameObject appelle parseStringToStats(...,
        // true), así que un ACTUALIZACIÓN SQL. El constructeur a mapas no escribe nada.
        val result = GameObject(id, template, 1, -1, client.other.Stats(false, null), ArrayList(), HashMap(), HashMap(), puit, rarity, mimibiote)
        result.parseStringToStats(stats ?: "", false)
        return result
    }

    @JvmStatic
    fun prepareMount(id: Int, owner: Int): Mount {
        return prepareMount(id, owner, 91)
    }

    @JvmStatic
    fun prepareMount(id: Int, owner: Int, color: Int): Mount {
        require(id < 0 && id != Int.MIN_VALUE && owner > 0 && (color == 91 || color == 92), "Identidad de montura inválida")
        val generation = Constant.getGeneration(color)
        return Mount(id, color, 0, 10000, 10000, 5, 4000L, "SansNom", 0, Generation.getEnergy(generation), -1, Generation.getMaturity(generation), 0, "", "?,?,?,?,?,?,?,?,?,?,?,?,?,?,?", "", 100, -1, (-1).toShort(), owner, 1, -1L, 0, 0)
    }

    class Assets(val mount: Mount, val certificate: GameObject)

    @JvmStatic
    @Throws(Exception::class)
    fun committed(c: Connection, t: Tables, d: Delivery?, account: Int, server: Int, owner: Int): Assets {
        require(d != null && d.delivered && d.owner == owner && (d.template == 12827 || d.template == 30403) && d.quantity == 1 && d.`object` > 0 && d.mount < 0, "Traza de entrega incoherente")
        val color = if (d!!.template == 12827) 91 else 92
        require(if (d.template == 12827) "karnage" == d.key else "bouftea" == d.key && "BOUFTEA" == d.type, "Recibo de montura incoherente")
        c.prepareStatement("SELECT objets FROM " + t.players + " WHERE id=? AND account=? AND server=?").use { q ->
            q.setInt(1, owner)
            q.setInt(2, account)
            q.setInt(3, server)
            q.executeQuery().use { r ->
                require(r.next(), "Propietario de la entrega ausente")
                val ids = HashSet<Long>()
                refs(ids, r.getString(1), false, "\\|")
                require(ids.contains(d.`object`), "Certificado ausente del inventario confirmado")
            }
        }
        var mount: Mount
        c.prepareStatement("SELECT * FROM " + t.mounts + " WHERE id=? AND color=" + color + " AND owner=?").use { q ->
            q.setInt(1, d.mount)
            q.setInt(2, owner)
            q.executeQuery().use { r ->
                require(r.next(), "Montura confirmada ausente")
                mount = Mount(r.getInt("id"), color, r.getInt("sex"), r.getInt("amour"), r.getInt("endurance"), r.getInt("level"), r.getLong("xp"), r.getString("name"), r.getInt("fatigue"), r.getInt("energy"), r.getInt("reproductions"), r.getInt("maturity"), r.getInt("serenity"), r.getString("objects"), r.getString("ancestors"), r.getString("capacitys"), r.getInt("size"), r.getInt("cell"), r.getShort("map"), owner, r.getInt("orientation"), r.getLong("fecundatedDate"), r.getInt("couple"), r.getInt("savage"))
            }
        }
        c.prepareStatement("SELECT * FROM " + t.objects + " WHERE id=? AND template=" + d.template + " AND quantity=1 AND position=-1").use { q ->
            q.setLong(1, d.`object`)
            q.executeQuery().use { r ->
                require(r.next(), "Certificado confirmado ausente")
                val stats = r.getString("stats")
                certificate(stats, d.mount)
                return Assets(mount, prepareCertificate(d.`object`, d.template, stats, r.getInt("puit"), r.getInt("rarity"), r.getInt("mimibiote")))
            }
        }
    }

    class Tables private constructor(@JvmField val players: String, @JvmField val objects: String, @JvmField val mounts: String, @JvmField val banks: String, @JvmField val chests: String, @JvmField val offers: String, @JvmField val pets: String) {
        companion object {
            @JvmStatic
            fun production(login: String?, game: String?): Tables {
                require(login != null && game != null && login.matches("[A-Za-z0-9_]+".toRegex()) && game.matches("[A-Za-z0-9_]+".toRegex()), "Esquemas de recompensa inválidos")
                val l = "`$login`."
                val g = "`$game`."
                return Tables(l + "`players`", l + "`world.entity.objects`", l + "`world.entity.mounts`", g + "`banks`", g + "`coffres`", g + "`hdvs_items`", l + "`world.entity.pets`")
            }

            @JvmStatic
            fun fixture(prefix: String?): Tables {
                require(prefix != null && prefix.matches("demonis_test_gladia1854_[0-9]+".toRegex()), "Prefijo de fixture inválido")
                return Tables(prefix + "_players", prefix + "_objects", prefix + "_mounts", prefix + "_banks", prefix + "_chests", prefix + "_offers", prefix + "_pets")
            }
        }
    }

    private fun require(ok: Boolean, message: String) {
        if (!ok) throw IllegalStateException(message)
    }

    @JvmStatic
    @Throws(SQLException::class)
    fun validateStorage(c: Connection, t: Tables) {
        for (table in arrayOf(t.players, t.objects, t.mounts, t.banks, t.chests, t.offers)) {
            var schema = c.catalog
            var name = table
            if (table.startsWith("`")) {
                val split = table.indexOf("`.`")
                schema = table.substring(1, split)
                name = table.substring(split + 3, table.length - 1)
            }
            c.prepareStatement("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME=?").use { p ->
                p.setString(1, schema)
                p.setString(2, name)
                p.executeQuery().use { r ->
                    require(r.next() && "InnoDB".equals(r.getString(1), ignoreCase = true), "Entrega Karnage desactivada : almacenamiento no transaccional " + table)
                }
            }
        }
    }

    private fun refs(ids: MutableSet<Long>, raw: String?, suffix: Boolean, separator: String) {
        require(raw != null && raw.length <= 1000000, "Almacenamiento nativo ausente o demasiado largo")
        val seen = HashSet<Long>()
        for (part in raw!!.javaSplit(separator.toRegex())) {
            if (part.isEmpty()) continue
            val id = if (suffix) part.javaSplit(":")[0] else part
            require(id.matches("[1-9][0-9]*".toRegex()), "Identidad nativa no reconocida")
            val value = java.lang.Long.parseLong(id)
            require(seen.add(value), "Identidad nativa duplicada : reconciliación necesaria")
            ids.add(value)
        }
        require(ids.size <= 10000, "Inventario compartido demasiado largo : reconciliación manual")
    }

    @Throws(SQLException::class)
    private fun noExistingMount(c: Connection, t: Tables, account: Int, server: Int, owner: Int, expected: String, `object`: Long, color: Int, template: Int) {
        val ids = LinkedHashSet<Long>()
        var found = false
        c.prepareStatement("SELECT id,objets,storeObjets FROM " + t.players + " WHERE account=? AND server=? ORDER BY id FOR UPDATE").use { p ->
            p.setInt(1, account)
            p.setInt(2, server)
            p.executeQuery().use { r ->
                while (r.next()) {
                    if (r.getInt(1) == owner) {
                        found = true
                        require(expected == r.getString(2), "Inventaire de remise divergent")
                    }
                    refs(ids, r.getString(2), false, "\\|")
                    refs(ids, r.getString(3), true, "\\|")
                }
            }
        }
        require(found, "Personaje fuera de cuenta/servidor")
        require(!ids.contains(`object`), "Identificador de certificado ya referenciado")
        c.prepareStatement("SELECT m.id,m.color,m.objects FROM " + t.mounts + " m JOIN " + t.players + " p ON p.id=m.owner WHERE p.account=? AND p.server=? ORDER BY m.id FOR UPDATE").use { p ->
            p.setInt(1, account)
            p.setInt(2, server)
            p.executeQuery().use { r ->
                while (r.next()) {
                    require(r.getInt(2) != color, "Montura exclusiva histórica presente : conservar y reconciliar el registro")
                    refs(ids, r.getString(3), false, ";")
                }
            }
        }
        c.prepareStatement("SELECT items FROM " + t.banks + " WHERE id=? FOR UPDATE").use { p ->
            p.setInt(1, account)
            p.executeQuery().use { r ->
                if (r.next()) refs(ids, r.getString(1), false, "\\|")
            }
        }
        c.prepareStatement("SELECT c.object FROM " + t.chests + " c JOIN " + t.players + " p ON p.id=c.owner_id WHERE p.account=? AND p.server=? ORDER BY c.id FOR UPDATE").use { p ->
            p.setInt(1, account)
            p.setInt(2, server)
            p.executeQuery().use { r ->
                while (r.next()) refs(ids, r.getString(1), true, "\\|")
            }
        }
        c.prepareStatement("SELECT itemID FROM " + t.offers + " WHERE ownerGuid=? ORDER BY id FOR UPDATE").use { p ->
            p.setInt(1, account)
            p.executeQuery().use { r ->
                while (r.next()) {
                    require(r.getLong(1) > 0, "Identificador de oferta inválido")
                    ids.add(r.getLong(1))
                }
            }
        }
        require(ids.size <= 10000 && !ids.contains(`object`), "Identidad de certificado ya almacenada o control demasiado largo")
        // Lectura por lots acotados, todas los identités natives quedan inchangées.
        val all = ArrayList(ids)
        var first = 0
        while (first < all.size) {
            val batch = all.subList(first, Math.min(first + 200, all.size))
            c.prepareStatement("SELECT id,template,quantity FROM " + t.objects + " WHERE id IN (" + java.lang.String.join(",", Collections.nCopies(batch.size, "?")) + ") FOR UPDATE").use { p ->
                for (i in batch.indices) p.setLong(i + 1, batch[i])
                var count = 0
                p.executeQuery().use { r ->
                    while (r.next()) {
                        count++
                        require(r.getInt(3) > 0, "Haber nativo en cuarentena o cantidad inválida")
                        require(r.getInt(2) != template, "Certificado exclusivo histórico presente : conservar y reconciliar el registro")
                    }
                }
                require(count == batch.size, "Referencia nativa huérfana : reconciliación necesaria")
            }
            first += 200
        }
    }

    private fun certificate(stats: String?, mount: Int) {
        require(stats != null && !stats.isEmpty() && stats.length <= 4096, "Certificado nativo no preparado")
        var links = 0
        for (entry in stats!!.javaSplit(",")) {
            val parts = entry.javaSplit("#")
            if (parts.size > 1 && parts[0].equals("3e3", ignoreCase = true)) {
                links++
                require(java.lang.Long.parseLong(parts[1], 16) == -mount.toLong(), "Certificado vinculado a otra montura")
            }
        }
        require(links == 1, "Certificado sin vínculo nativo único")
    }

    @JvmStatic
    @Throws(Exception::class)
    fun grantKarnage(c: Connection, s: GladiaState, engine: GladiaEngine, t: Tables, account: Int, server: Int, owner: Int, inventory: String, `object`: Long, mount: Int, stats: String) {
        grantMount(c, s, engine, t, account, server, owner, inventory, `object`, mount, stats, 91, 12827, 80)
    }

    @JvmStatic
    @Throws(Exception::class)
    fun grantBouftea(c: Connection, s: GladiaState, t: Tables, catalog: GladiaRewardCatalog, account: Int, server: Int, owner: Int, inventory: String, `object`: Long, mount: Int, stats: String) {
        val offer = catalog.offer("bouftea")
        catalog.validateNative()
        grantMount(c, s, null, t, account, server, owner, inventory, `object`, mount, stats, offer.color, offer.template, offer.price)
    }

    @Throws(Exception::class)
    private fun grantMount(c: Connection, s: GladiaState, engine: GladiaEngine?, t: Tables, account: Int, server: Int, owner: Int, inventory: String, `object`: Long, mount: Int, stats: String, color: Int, template: Int, price: Int) {
        require(!c.autoCommit, "Remise hors transaction interdite")
        require(account > 0 && server > 0 && owner > 0 && `object` > 0 && mount < 0 && mount != Int.MIN_VALUE, "Identidades de recompensa inválidas")
        val bouftea = color == 92
        val key = if (bouftea) "bouftea" else "karnage"
        require(if (bouftea) s.karnageUnlocked && !s.boufteaUnlocked && !s.deliveries.containsKey(key) && s.valiantMedals >= price else !s.karnageUnlocked && !s.deliveries.containsKey(key) && s.oldMedals >= price, "Montura ya desbloqueada, recorrido requerido o medallas insuficientes")
        for (r in s.runs.values) require(!r.active() && !r.restorePending, "Entrega imposible durante una partida o restauración de la cuenta")
        certificate(stats, mount)
        validateStorage(c, t)
        noExistingMount(c, t, account, server, owner, inventory, `object`, color, template)
        // Valeurs natives du constructeur Mount(91,owner,false), sans appeler son
        // INSERTA fuera de transacción ni el publier en Mundo antes del commit.
        val generation = Constant.getGeneration(color)
        val energy = Generation.getEnergy(generation)
        val maturity = Generation.getMaturity(generation)
        val columns = "id,color,sex,name,xp,level,endurance,amour,maturity,serenity,reproductions,fatigue,energy,objects,ancestors,capacitys,size,map,cell,owner,orientation,fecundatedDate,couple,savage"
        val values = arrayOf<Any?>(mount, color, 0, "SansNom", 4000L, 5, 10000, 10000, maturity, 0, -1, 0, energy, "", "?,?,?,?,?,?,?,?,?,?,?,?,?,?,?", "", 100, -1, -1, owner, 1, -1L, 0, 0)
        c.prepareStatement("INSERT INTO " + t.mounts + "(" + columns + ") VALUES(" + java.lang.String.join(",", Collections.nCopies(values.size, "?")) + ")").use { p ->
            for (i in values.indices) p.setObject(i + 1, values[i])
            require(p.executeUpdate() == 1, "Montura no creada exactamente una vez")
        }
        c.prepareStatement("INSERT INTO " + t.objects + "(id,template,quantity,position,stats,puit,rarity,mimibiote) VALUES(?,?,1,-1,?,0,0,-1)").use { p ->
            p.setLong(1, `object`)
            p.setInt(2, template)
            p.setString(3, stats)
            require(p.executeUpdate() == 1, "Certificado no creado exactamente una vez")
        }
        val after = inventory + (if (inventory.isEmpty() || inventory.endsWith("|")) "" else "|") + `object` + "|"
        c.prepareStatement("UPDATE " + t.players + " SET objets=? WHERE id=? AND account=? AND server=? AND objets=?").use { p ->
            p.setString(1, after)
            p.setInt(2, owner)
            p.setInt(3, account)
            p.setInt(4, server)
            p.setString(5, inventory)
            require(p.executeUpdate() == 1, "Inventario de recompensa no confirmado")
        }
        val d: Delivery
        if (bouftea) {
            s.valiantMedals -= price
            s.boufteaUnlocked = true
            d = Delivery()
            d.key = key; d.type = "BOUFTEA"; d.template = template; d.quantity = 1
            s.deliveries[key] = d
        } else {
            engine!!.unlockKarnage(s)
            d = s.deliveries[key]!!
        }
        d.owner = owner
        d.`object` = `object`
        d.mount = mount
        d.delivered = true
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

private fun String.javaSplit(regex: Regex): kotlin.collections.List<String> =
    split(regex).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }
