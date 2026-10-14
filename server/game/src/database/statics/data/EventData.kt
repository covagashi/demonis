package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import client.Account
import database.statics.AbstractDAO
import event.EventReward
import event.type.Event
import event.type.EventFindMe
import event.type.EventSmiley

import java.sql.ResultSet
import java.sql.SQLException

/**
 * Creado por Locos el 02/10/2016.
 */
class EventData(dataSource: HikariDataSource) : AbstractDAO<Account>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Account): Boolean {
        return false
    }

    fun load(): Array<Event?> {
        val events = arrayOfNulls<Event>(getNumberOfEvent().toInt())
        val query = "SELECT * FROM `world.event.type`;"

        try {
            getData(query).use { result ->
                if (result != null) {
                    val RS = result.resultSet
                    var i: Byte = 0

                    while (RS.next()) {
                        val event = this.getEventById(RS.getByte("id"), RS)

                        if (event != null) {
                            events[i.toInt()] = event
                            i++
                        }
                    }
                }
            }
        } catch (e: SQLException) {
            super.sendError("EventData load", e)
        }
        return events
    }

    private fun getNumberOfEvent(): Byte {
        var numbers: Byte = 0
        val query = "SELECT COUNT(id) AS numbers FROM `world.event.type`;"

        try {
            getData(query).use { result ->
                if (result != null) {
                    val RS = result.resultSet
                    if (RS.next()) {
                        numbers = RS.getByte("numbers")
                    }
                }
            }
        } catch (e: SQLException) {
            super.sendError("EventData getNumberOfEvent", e)
        }
        return numbers
    }

    private fun loadFindMeRow(): Byte {
        var numbers: Byte = 0
        val query = "SELECT COUNT(id) AS numbers FROM `world.event.findme`;"

        try {
            getData(query).use { result ->
                if (result != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        val row = EventFindMe.FindMeRow(
                            RS.getShort("map"), RS.getShort("cell"),
                            RS.getString("indices").javaSplit("|").toTypedArray()
                        )
                    }
                    numbers = RS.getByte("numbers")
                }
            }
        } catch (e: SQLException) {
            super.sendError("EventData loadFindMeRow", e)
        }
        return numbers
    }

    @Throws(SQLException::class)
    private fun getEventById(id: Byte, result: ResultSet): Event? {
        return when (id.toInt()) {
            1 -> EventSmiley(
                id, result.getByte("maxPlayers"), result.getString("name"), result.getString("description"),
                EventReward.parse(result.getString("firstWinner"))
            )
            else -> null
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

