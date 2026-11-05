/* Versión 1.8.54 / Author Demonis contributor.
File: GladiaLegacyShop.java. Description: Transactions des échanges historiques de Gladiatroc.
Contexto: Precio de compatibilité Demonis, no el commerce final oficial 1.45. */
package feature.gladiatrool

import feature.gladiatrool.GladiaState.Delivery
import feature.gladiatrool.GladiaState.Run
import java.sql.*
import java.util.*
import `object`.GameObject
import `object`.ObjectTemplate

object GladiaLegacyShop {
    // Procedencia: respuestas natives 9629/9631/9633/9635, Acción 49, baseline 1.8.53-h1.
    // Ningún precio de Pièces/Toniques ni precio final de Valeureuses aquí.
    private val OFFERS = LinkedHashMap<Int, String>()

    init {
        OFFERS[9629] = "12838,1,16001,2"; OFFERS[9631] = "12837,1,16001,4"; OFFERS[9633] = "12836,1,16001,6"; OFFERS[9635] = "11781,1,16001,8"
    }

    private fun require(ok: Boolean, message: String) {
        if (!ok) throw IllegalStateException(message)
    }

    @JvmStatic
    fun reserved(answer: Int): Boolean = OFFERS.containsKey(answer)

    @JvmStatic
    fun offer(answer: Int, nativeArgs: String): IntArray {
        require(OFFERS.containsKey(answer) && OFFERS[answer] == nativeArgs, "Intercambio histórico divergente : reconciliación requerida")
        val a = nativeArgs.javaSplit(",")
        return intArrayOf(Integer.parseInt(a[0]), Integer.parseInt(a[3]))
    }

    @JvmStatic
    fun prepare(id: Long, template: Int, stats: String?): GameObject {
        val t = game.world.World.world.getObjTemplate(template)
        require(id > 0 && t != null && (listOf(16, 17, 82).contains(t.getType()) || listOf(11781, 30402).contains(template) && t.getType() == 18 || GladiaWalletShop.templates().contains(template)), "Objeto histórico ausente o entrega especializada no preparada")
        if (template == 11781) require(game.world.World.world.getPets(template) != null, "Definición nativa El Palador ausente")
        val item = GameObject(id, template, 1, -1, client.other.Stats(false, null), ArrayList(), HashMap(), HashMap(), 0, 0, -1)
        item.parseStringToStats(stats ?: "", false)
        return item
    }

    @JvmStatic
    fun prepareNative(id: Long, template: Int): GameObject {
        val `object` = prepare(id, template, "")
        val t = `object`.getTemplate()
        if (template == 11781) {
            val pet = game.world.World.world.getPets(template)
            `object`.setStats(t.generateNewStatsFromTemplate(pet!!.getJet(), false, 0))
            `object`.getTxtStat().putAll(pet.generateNewtxtStatsForPets())
        } else `object`.setStats(t.generateNewStatsFromTemplate(t.getStrTemplate(), true, 0))
        return `object`
    }

    @JvmStatic
    @Throws(Exception::class)
    fun storage(c: Connection, table: String) {
        var schema = c.catalog
        var name = table
        if (table.startsWith("`")) {
            val split = table.indexOf("`.`")
            schema = table.substring(1, split)
            name = table.substring(split + 3, table.length - 1)
        }
        c.prepareStatement("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME=?").use { q ->
            q.setString(1, schema)
            q.setString(2, name)
            q.executeQuery().use { r ->
                require(r.next() && "InnoDB".equals(r.getString(1), ignoreCase = true), "Intercambio histórico : almacenamiento no transaccional")
            }
        }
    }

    @JvmStatic
    @Throws(Exception::class)
    fun grant(c: Connection, state: GladiaState, tables: GladiaRewards.Tables, account: Int, server: Int, owner: Int, inventory: String?, request: String?, answer: Int, args: String, `object`: Long, stats: String?) {
        val offer = offer(answer, args)
        grantObject(c, state, tables, account, server, owner, inventory, request, offer[0], offer[1], `object`, stats, false)
    }

    @JvmStatic
    @Throws(Exception::class)
    fun grantObject(c: Connection, state: GladiaState, tables: GladiaRewards.Tables, account: Int, server: Int, owner: Int, inventory: String?, request: String?, template: Int, price: Int, `object`: Long, stats: String?, valiant: Boolean) {
        grantObject(c, state, tables, account, server, owner, inventory, request, template, price, `object`, stats, if (valiant) 2 else 1)
    }

    @JvmStatic
    @Throws(Exception::class)
    fun grantObject(c: Connection, state: GladiaState, tables: GladiaRewards.Tables, account: Int, server: Int, owner: Int, inventory: String?, request: String?, template: Int, price: Int, `object`: Long, stats: String?, currency: Int) {
        val valiant = currency == 2
        val wallet = currency == 3
        require(currency >= 1 && currency <= 3, "Moneda de tienda inválida")
        require(!c.autoCommit && account > 0 && server > 0 && owner > 0 && `object` > 0, "Devolución histórica fuera de transacción o identidad inválida")
        require(request != null && request.matches(((if (valiant) "final-" else if (wallet) "wallet-" else "legacy-") + "[A-Za-z0-9_-]{8,65}").toRegex()) && !state.deliveries.containsKey(request), "Petición de entrega inválida")
        require(price > 0 && (!valiant || template >= 30400 && template <= 30402 && state.karnageUnlocked), "Recompensa final o desbloqueo inválido")
        prepare(`object`, template, stats)
        require(!wallet || GladiaWalletShop.templates().contains(template), "Objeto no autorizado contra Gladiatons")
        require((if (valiant) state.valiantMedals else if (wallet) state.gladiatons else state.oldMedals) >= price, "Saldo compartido insuficiente")
        for (run in state.runs.values) require(!run.active() && !run.restorePending, "Intercambio imposible durante una partida o restauración de la cuenta")
        storage(c, tables.players)
        storage(c, tables.objects)
        if (template == 30402 || template == 11781) {
            storage(c, tables.pets)
            if (template == 30402) require(stats!!.isEmpty(), "Mascota cosmética con bonus rechazada")
        }
        require(inventory != null && inventory.length < 1000000, "Inventario ausente o demasiado largo")
        val refs = HashSet<Long>()
        for (token in inventory!!.javaSplit("|")) if (!token.isEmpty()) {
            require(token.matches("[1-9][0-9]*".toRegex()) && refs.add(java.lang.Long.parseLong(token)), "Inventaire non canonique")
        }
        require(!refs.contains(`object`), "Objeto de entrega ya referenciado")
        c.prepareStatement("SELECT objets FROM " + tables.players + " WHERE id=? AND account=? AND server=? FOR UPDATE").use { p ->
            p.setInt(1, owner)
            p.setInt(2, account)
            p.setInt(3, server)
            p.executeQuery().use { r ->
                require(r.next() && inventory == r.getString(1), "Inventario o propietario no coinciden")
            }
        }
        c.prepareStatement("INSERT INTO " + tables.objects + "(id,template,quantity,position,stats,puit,rarity,mimibiote) VALUES(?,?,1,-1,?,0,0,-1)").use { p ->
            p.setLong(1, `object`)
            p.setInt(2, template)
            p.setString(3, stats)
            require(p.executeUpdate() == 1, "Objeto no creado exactamente una vez")
        }
        if (template == 30402 || template == 11781) c.prepareStatement("INSERT INTO " + tables.pets + "(id,template,lastEatDate,quantityEat,pdv,corpulence,isEPO) VALUES(?,?,?,0,10,0,0)").use { p ->
            p.setLong(1, `object`)
            p.setInt(2, template)
            p.setLong(3, System.currentTimeMillis())
            require(p.executeUpdate() == 1, "Mascota nativa no creada exactamente una vez")
        }
        val after = inventory + (if (inventory.isEmpty() || inventory.endsWith("|")) "" else "|") + `object` + "|"
        c.prepareStatement("UPDATE " + tables.players + " SET objets=? WHERE id=? AND account=? AND server=? AND objets=?").use { p ->
            p.setString(1, after)
            p.setInt(2, owner)
            p.setInt(3, account)
            p.setInt(4, server)
            p.setString(5, inventory)
            require(p.executeUpdate() == 1, "Inventario sin confirmar")
        }
        if (valiant) state.valiantMedals -= price else if (wallet) state.gladiatons -= price else state.oldMedals -= price
        val d = Delivery()
        d.key = request; d.type = if (valiant) "VALIANT_SHOP" else if (wallet) "GLADIATON_SHOP" else "OLD_SHOP"; d.template = template; d.quantity = 1; d.owner = owner; d.`object` = `object`; d.delivered = true
        state.deliveries[request!!] = d
    }

    @JvmStatic
    @Throws(Exception::class)
    fun committed(c: Connection, tables: GladiaRewards.Tables, d: Delivery?, account: Int, server: Int, owner: Int): GameObject {
        require(d != null && d.delivered && setOf("OLD_SHOP", "VALIANT_SHOP", "GLADIATON_SHOP").contains(d.type) && d.mount == 0 && d.quantity == 1 && d.owner == owner, "Recibo de entrega incoherente")
        require("GLADIATON_SHOP" != d!!.type || GladiaWalletShop.templates().contains(d.template), "Objeto Gladiaton desconocido")
        require("VALIANT_SHOP" != d.type || d.template >= 30400 && d.template <= 30402, "Objeto final desconocido")
        c.prepareStatement("SELECT objets FROM " + tables.players + " WHERE id=? AND account=? AND server=?").use { p ->
            p.setInt(1, owner)
            p.setInt(2, account)
            p.setInt(3, server)
            p.executeQuery().use { r ->
                require(r.next() && Arrays.asList(*r.getString(1).javaSplit("|").toTypedArray()).contains(java.lang.Long.toString(d.`object`)), "Objeto ausente del inventario confirmado")
            }
        }
        c.prepareStatement("SELECT stats FROM " + tables.objects + " WHERE id=? AND template=? AND quantity=1 AND position=-1").use { p ->
            p.setLong(1, d.`object`)
            p.setInt(2, d.template)
            p.executeQuery().use { r ->
                require(r.next(), "Objeto confirmado ausente")
                return prepare(d.`object`, d.template, r.getString(1))
            }
        }
    }

    @JvmStatic
    @Throws(Exception::class)
    fun committedPet(c: Connection, tables: GladiaRewards.Tables, d: Delivery?): entity.pet.PetEntry {
        require(d != null && d.delivered && ("VALIANT_SHOP" == d.type && d.template == 30402 || "OLD_SHOP" == d.type && d.template == 11781), "Recibo de mascota inválido")
        c.prepareStatement("SELECT lastEatDate,quantityEat,pdv,corpulence,isEPO FROM " + tables.pets + " WHERE id=? AND template=?").use { p ->
            p.setLong(1, d!!.`object`)
            p.setInt(2, d.template)
            p.executeQuery().use { r ->
                require(r.next(), "Mascota nativa confirmada ausente")
                return entity.pet.PetEntry(d.`object`, d.template, r.getLong(1), r.getInt(2), r.getInt(3), r.getInt(4), r.getInt(5) == 1)
            }
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

