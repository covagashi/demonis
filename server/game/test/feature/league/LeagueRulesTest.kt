package feature.league

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class EloTest {

    @Test
    fun `iguales con K 40 y con K 24`() {
        assertEquals(20, Elo.change(1000, 1000, won = true, fightsInSeason = 0))
        assertEquals(-20, Elo.change(1000, 1000, won = false, fightsInSeason = 9))
        assertEquals(12, Elo.change(1000, 1000, won = true, fightsInSeason = 10))
        assertEquals(-12, Elo.change(1000, 1000, won = false, fightsInSeason = 25))
    }

    @Test
    fun `casos con diferencia de puntos`() {
        // E(1200 contra 1000) = 0,7597: ganar da 40 * 0,2403 = 9,61 y perder, 40 * -0,7597 = -30,39.
        assertEquals(10, Elo.change(1200, 1000, won = true, fightsInSeason = 0))
        assertEquals(-30, Elo.change(1200, 1000, won = false, fightsInSeason = 0))
        // E(1000 contra 1400) = 0,0909: 24 * 0,9091 = 21,82 y 24 * -0,0909 = -2,18.
        assertEquals(22, Elo.change(1000, 1400, won = true, fightsInSeason = 12))
        assertEquals(-2, Elo.change(1000, 1400, won = false, fightsInSeason = 12))
        // E(1400 contra 1000) = 0,9091: 24 * 0,0909 = 2,18.
        assertEquals(2, Elo.change(1400, 1000, won = true, fightsInSeason = 12))
        assertEquals(0.5, Elo.expected(1500, 1500))
    }

    @Test
    fun `cada lado usa su K y el cambio no es simetrico`() {
        val attacker = Elo.change(1000, 1000, won = true, fightsInSeason = 3)
        val defender = Elo.change(1000, 1000, won = false, fightsInSeason = 15)
        assertEquals(20, attacker)
        assertEquals(-12, defender)
    }

    @Test
    fun `redondeo de mitades hacia fuera del cero`() {
        assertEquals(3, Elo.roundHalfAway(2.5))
        assertEquals(-3, Elo.roundHalfAway(-2.5))
        assertEquals(2, Elo.roundHalfAway(2.49))
        assertEquals(0, Elo.roundHalfAway(-0.4))
        assertEquals(-1, Elo.roundHalfAway(-0.5))
    }

    @Test
    fun `la puntuacion no baja de cero`() {
        assertEquals(0, Elo.apply(10, Elo.change(10, 10, won = false, fightsInSeason = 0)))
        assertEquals(0, Elo.apply(0, -5))
        assertEquals(1020, Elo.apply(1000, 20))
    }
}

class DivisionTest {

    @Test
    fun `limites de las seis divisiones y grado de alas`() {
        val cases = mapOf(
            0 to Division.BRONZE, 1099 to Division.BRONZE, 1100 to Division.SILVER, 1249 to Division.SILVER,
            1250 to Division.GOLD, 1399 to Division.GOLD, 1400 to Division.PLATINUM, 1549 to Division.PLATINUM,
            1550 to Division.DIAMOND, 1699 to Division.DIAMOND, 1700 to Division.LEGEND, 3000 to Division.LEGEND,
        )
        for ((rating, division) in cases) assertEquals(division, Division.of(rating), "elo $rating")
        assertEquals(listOf(1, 3, 5, 7, 9, 10), Division.entries.map { it.wingGrade })
        assertEquals(listOf(0, 1, 2, 3, 4, 5), Division.entries.map { it.id })
    }

    @Test
    fun `sin combates en la temporada es Bronce aunque tenga puntos`() {
        val p = LeaguePlayer(1, 1, rating = 1600, fights = 8, season = "2026-10")
        assertEquals(Division.BRONZE, p.divisionIn("2026-11"))
        assertEquals(Division.DIAMOND, p.divisionIn("2026-10"))
        assertEquals(0, p.fightsIn("2026-11"))
    }
}

class CalendarTest {

    @Test
    fun `temporada y dia en Madrid`() {
        // 30-nov a las 23:30 en UTC ya es 1-dic en Madrid.
        val clock = MutableClock(java.time.Instant.parse("2026-11-30T23:30:00Z"))
        val calendar = LeagueCalendar(clock)
        assertEquals("2026-12", calendar.seasonId())
        assertEquals(java.time.LocalDate.of(2026, 12, 1), calendar.today())
        assertEquals(java.time.Instant.parse("2026-11-30T23:00:00Z"), calendar.dayStart())
        clock.instant = java.time.Instant.parse("2026-11-30T22:59:00Z")
        assertEquals("2026-11", calendar.seasonId())
        assertEquals("2027-01", LeagueCalendar.nextSeason("2026-12"))
        assertTrue(LeagueCalendar.isSeasonId("2026-11"))
        assertFalse(LeagueCalendar.isSeasonId("nov"))
    }
}

class MatchingTest {

    @Test
    fun `ventanas de nivel y de Elo`() {
        assertEquals(10, Matching.levelWindow(20))
        assertEquals(15, Matching.levelWindow(100))
        assertEquals(30, Matching.levelWindow(200))
        assertTrue(Matching.levelsOk(100, 115))
        assertFalse(Matching.levelsOk(100, 116))
        assertTrue(Matching.eloOk(1000, 1200, 0))
        assertFalse(Matching.eloOk(1000, 1201, 0))
        assertTrue(Matching.eloOk(1000, 1300, 10))
        // Fantasma: base hasta los 59 s, +10 cada 30 s más, como mucho 50.
        assertEquals(10, Matching.ghostLevelWindow(50, 30, 30))
        assertEquals(10, Matching.ghostLevelWindow(50, 59, 30))
        assertEquals(20, Matching.ghostLevelWindow(50, 60, 30))
        assertEquals(50, Matching.ghostLevelWindow(50, 290, 30))
        assertEquals(30, Matching.ghostLevelWindow(200, 30, 30))
        assertEquals(50, Matching.ghostLevelWindow(200, 299, 30))
    }

    @Test
    fun `contadores del dia y sospechas`() {
        val c = DailyCounters()
        c.add(RankedContext.Mode.LIVE, 1, 2)
        c.add(RankedContext.Mode.GHOST, 1, 3)
        c.add(RankedContext.Mode.GHOST, 3, 2)
        assertEquals(2, c.attacks(1))
        assertEquals(1, c.attacks(2))
        assertEquals(1, c.attacks(3))
        assertEquals(1, c.defenses(3))
        assertEquals(1, c.defenses(2))
        assertEquals(1, c.pair(2, 1))
        c.add(RankedContext.Mode.LIVE, 1, 2, -1)
        assertEquals(0, c.pair(1, 2))

        assertEquals(emptyList(), Suspicion.reasons(4, 0, 3))
        assertEquals(listOf("pareja 9-1"), Suspicion.reasons(9, 1, 3))
        assertEquals(emptyList(), Suspicion.reasons(8, 2, 3))
        assertEquals(listOf("pareja 0-5", "perdedor sin hechizos"), Suspicion.reasons(0, 5, 0))
    }
}
