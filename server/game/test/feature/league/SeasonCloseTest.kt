package feature.league

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class SeasonCloseTest {

    private val store = MemoryLeagueStore()
    private val world = FakeWorld()
    private val ledger = MemoryLedger(mutableMapOf())
    private val audit = ArrayList<String>()
    private val clock = MutableClock.madrid(2026, 11, 20)
    private val service = LeagueService(store, LeagueCalendar(clock), { LeagueSettings(enabled = true) }, ledger, world) { audit += it }

    private fun row(id: Int, rating: Int, wins: Int, losses: Int, season: String = "2026-11", accountExists: Boolean = true) {
        val account = 100 + id
        store.savePlayer(LeaguePlayer(id, account, rating, wins + losses, wins, losses, season))
        world.add(id, account, isOnline = false)
        if (accountExists) ledger.accounts[account] = 0
    }

    /** Ocho personajes: empates por victorias y por id, uno con 4 combates, uno de otra temporada y uno sin cuenta. */
    private fun simulated() {
        store.openSeason("2026-11", clock.instant())
        row(1, 1750, 10, 2)
        row(2, 1500, 8, 3)
        row(3, 1500, 9, 2)
        row(4, 1500, 8, 3)
        row(5, 900, 2, 3)
        row(6, 1300, 2, 2)
        row(7, 1600, 15, 5, season = "2026-10")
        row(8, 1100, 5, 0, accountExists = false)
        row(9, 997, 3, 3)
        service.load()
    }

    @Test
    fun `clasificacion con desempates, recompensas y reinicio parcial`() {
        simulated()
        clock.instant = MutableClock.madrid(2026, 12, 1, 0, 5).instant
        assertTrue(service.checkSeason())

        val history = store.historyRows.values.sortedBy { it.position }
        assertEquals(listOf(1, 3, 2, 4, 8, 9, 5), history.map { it.playerId })
        assertEquals(listOf(1, 2, 3, 4, 5, 6, 7), history.map { it.position })
        assertEquals(
            listOf(Division.LEGEND, Division.PLATINUM, Division.PLATINUM, Division.PLATINUM, Division.SILVER, Division.BRONZE, Division.BRONZE).map { it.id },
            history.map { it.division },
        )
        // 300 + 150, 150 + 100, 150 + 50, 150, sin cuenta (0), 25, 25.
        assertEquals(listOf(450, 250, 200, 150, 0, 25, 25), history.map { it.points })
        assertEquals(450, ledger.balance(101))
        assertEquals(250, ledger.balance(103))
        assertEquals(200, ledger.balance(102))
        assertEquals(150, ledger.balance(104))
        assertEquals(25, ledger.balance(105))
        assertEquals(0, ledger.balance(106))
        assertEquals(0, ledger.balance(107))
        assertFalse(ledger.exists(108))
        assertTrue(audit.any { it.contains("recompensa saltada de 8") })

        // Reinicio: 1000 + trunc((viejo - 1000) / 2) para todas las filas, contadores a 0.
        val after = store.playersById
        assertEquals(1375, after.getValue(1).rating)
        assertEquals(1250, after.getValue(2).rating)
        assertEquals(950, after.getValue(5).rating)
        assertEquals(1150, after.getValue(6).rating)
        assertEquals(1300, after.getValue(7).rating)
        assertEquals(999, after.getValue(9).rating)
        assertTrue(after.values.all { it.fights == 0 && it.wins == 0 && it.losses == 0 && it.season == "2026-12" })

        assertTrue(store.isClosed("2026-11"))
        assertEquals("2026-12", store.activeSeason())
        assertEquals("2026-12", service.season)
        assertEquals(1001, SeasonClose.resetRating(1003))
        assertEquals(1000, SeasonClose.resetRating(1001))
        assertEquals(999, SeasonClose.resetRating(997))
    }

    @Test
    fun `cerrar dos veces no reparte dos veces`() {
        simulated()
        clock.instant = MutableClock.madrid(2026, 12, 1, 0, 5).instant
        assertTrue(service.checkSeason())
        val balances = HashMap(ledger.accounts)
        val ratings = store.playersById.mapValues { it.value.rating }

        assertFalse(service.checkSeason())
        service.closeSeason("2026-11", "2026-12")
        // Recarga tras un reinicio del game: tampoco.
        service.load()
        assertFalse(service.checkSeason())

        assertEquals(balances, ledger.accounts)
        assertEquals(ratings, store.playersById.mapValues { it.value.rating })
        assertEquals(7, store.historyRows.size)
    }

    @Test
    fun `una caida a mitad del cierre no duplica puntos ni reinicios`() {
        simulated()
        // El histórico y los puntos ya se dieron, pero el game se cayó antes de reiniciar y marcar.
        val standings = SeasonClose.standings(store.players(), "2026-11")
        store.insertHistory(standings)
        for (e in standings) if (ledger.exists(e.accountId)) ledger.add(e.accountId, e.points)
        val balances = HashMap(ledger.accounts)

        clock.instant = MutableClock.madrid(2026, 12, 1, 0, 5).instant
        assertTrue(service.checkSeason())
        assertEquals(balances, ledger.accounts)
        assertEquals(1375, store.playersById.getValue(1).rating)
        assertTrue(store.isClosed("2026-11"))
    }

    @Test
    fun `cerrar a mano adelanta la temporada y la comprobacion no la vuelve a cerrar`() {
        simulated()
        assertEquals("2026-12", service.forceClose())
        assertEquals(450, ledger.balance(101))
        assertFalse(service.checkSeason())
        assertEquals("2026-12", service.season)
        // En diciembre sigue abierta; en enero se cierra la de diciembre.
        clock.instant = MutableClock.madrid(2027, 1, 1, 0, 1).instant
        assertTrue(service.checkSeason())
        assertEquals("2027-01", service.season)
        assertEquals(450, ledger.balance(101))
    }

    @Test
    fun `primer arranque abre la temporada del mes`() {
        service.load()
        assertEquals("2026-11", service.season)
        assertEquals("2026-11", store.activeSeason())
        assertFalse(service.checkSeason())
    }
}
