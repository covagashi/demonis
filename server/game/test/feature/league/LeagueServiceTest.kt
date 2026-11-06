package feature.league

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class LeagueServiceTest {

    private val store = MemoryLeagueStore()
    private val world = FakeWorld()
    private val ledger = MemoryLedger(mutableMapOf())
    private val audit = ArrayList<String>()
    private val clock = MutableClock.madrid(2026, 11, 20, 18)
    private var settings = LeagueSettings(enabled = true)
    private val service = LeagueService(store, LeagueCalendar(clock), { settings }, ledger, world) { audit += it }

    init {
        world.add(1, 10, name = "Ana")
        world.add(2, 20, name = "Bea")
        world.add(3, 30, name = "Cid", isOnline = false)
        world.add(4, 40, name = "Dan")
        service.load()
    }

    private var seed = 0L

    private fun fight(
        attacker: Int,
        defender: Int,
        winner: Int?,
        mode: RankedContext.Mode = RankedContext.Mode.GHOST,
        attackerSpells: Int = 3,
        defenderSpells: Int = 3,
    ): FightOutcome? {
        val ctx = RankedContext(service.season, mode, attacker, defender, ++seed, if (mode == RankedContext.Mode.GHOST) 2 else 0)
        service.begin(ctx)
        return service.onFightEnd(RankedFightResult(ctx, winner, 60_000, attackerSpells, defenderSpells))
    }

    @Test
    fun `contra fantasma puntuan los dos lados aunque el duenio este desconectado`() {
        val out = fight(1, 3, winner = 1)
        assertEquals(20, out?.attackerChange)
        assertEquals(-20, out?.defenderChange)
        assertEquals(1020, service.row(1)?.rating)
        assertEquals(980, service.row(3)?.rating)
        assertEquals(1, service.row(3)?.losses)
        val f = store.fights.single()
        assertEquals(RankedContext.Mode.GHOST, f.mode)
        assertEquals(10, f.attackerAccount)
        assertEquals(30, f.defenderAccount)
        assertEquals(2, f.snapshotVersion)
        assertFalse(f.defenderSeen)
        assertEquals(clock.instant().minusSeconds(60), f.startedAt)
        assertEquals(listOf("YKZ|E|ghost|1|+20|1020|0", "YKZ|R|2026-11|1020|0|1|0|1|20|1"), world.packets(1))
        assertTrue(world.packets(3).isEmpty())
        assertTrue(audit.any { it.startsWith("combate 1 ghost 2026-11") })
    }

    @Test
    fun `el duenio conectado recibe la defensa al momento y queda vista`() {
        fight(1, 2, winner = 2)
        assertEquals(listOf("YKZ|D|Ana|1|50|1|+20|1020|0", "YKZ|R|2026-11|1020|0|1|0|0|20|1"), world.packets(2))
        assertTrue(store.fights.single().defenderSeen)
    }

    @Test
    fun `sin ganador no cuenta y libera el limite`() {
        assertNull(fight(1, 2, winner = null))
        assertNull(fight(1, 2, winner = 99))
        assertTrue(store.fights.isEmpty())
        assertNull(service.row(1))
        assertEquals(0, service.attacksToday(1))
        assertEquals(2, audit.count { it.contains("sin ganador") })
    }

    @Test
    fun `al entrar llegan R, C y L con las defensas no vistas y el mensaje`() {
        fight(1, 3, winner = 1)
        fight(4, 3, winner = 3)
        val (packets, message) = service.joinPackets(3)
        assertEquals("YKZ|R|2026-11|1001|0|1|1|0|20|2", packets[0])
        assertEquals("YKZ|C|a|", packets[1])
        val since = clock.instant().minusSeconds(60).epochSecond
        assertEquals("YKZ|L|$since;Dan;1;50;1;+21~$since;Ana;1;50;0;-20", packets[2])
        assertEquals("Tu fantasma ha defendido 2 veces mientras no estabas: 1 victorias, 1 derrotas (Elo +1).", message)
        // Ya vistas: la segunda vez la lista va vacía y sin mensaje.
        val (again, none) = service.joinPackets(3)
        assertEquals("YKZ|L|", again[2])
        assertNull(none)
    }

    @Test
    fun `limites de ataques, defensas y pareja por dia`() {
        settings = settings.copy(attacksPerDay = 4)
        // Defensas: 5 al día por fantasma.
        for (i in 1..5) world.add(100 + i, 1000 + i)
        for (i in 1..5) fight(100 + i, 3, winner = 3)
        assertFalse(service.canDefend(3))
        assertEquals(5, service.defensesToday(3))
        assertEquals(0, service.attacksToday(3))

        // Pareja: 3 al día, en vivo o contra fantasma, en cualquier sentido.
        fight(1, 2, winner = 1)
        fight(2, 1, winner = 1, mode = RankedContext.Mode.LIVE)
        assertTrue(service.pairOk(1, 2))
        fight(1, 2, winner = 2)
        assertFalse(service.pairOk(2, 1))

        // Ataques: en vivo cuentan los dos lados.
        assertEquals(3, service.attacksToday(1))
        assertEquals(1, service.attacksToday(2))
        fight(1, 4, winner = 1)
        assertFalse(service.canAttack(1))

        // Un combate en marcha ya cuenta.
        val ctx = RankedContext(service.season, RankedContext.Mode.GHOST, 2, 4, 77, 1)
        service.begin(ctx)
        assertEquals(2, service.attacksToday(2))
        assertEquals(2, service.defensesToday(4))

        // Al día siguiente (en Madrid) se reinicia.
        clock.instant = MutableClock.madrid(2026, 11, 21, 0, 1).instant
        assertTrue(service.canAttack(1))
        assertTrue(service.canDefend(3))
        assertTrue(service.pairOk(1, 2))
    }

    @Test
    fun `sospechas en vivo por pareja desigual y perdedor sin hechizos`() {
        for (i in 1..4) fight(1, 2, winner = 1, mode = RankedContext.Mode.LIVE)
        assertTrue(audit.none { it.startsWith("sospecha") })
        val fifth = fight(2, 1, winner = 1, mode = RankedContext.Mode.LIVE)
        assertEquals(listOf("pareja 0-5"), fifth?.suspicions)
        val noSpells = fight(4, 1, winner = 1, mode = RankedContext.Mode.LIVE, attackerSpells = 0)
        assertEquals(listOf("perdedor sin hechizos"), noSpells?.suspicions)
        // Contra fantasma no se mira.
        assertEquals(emptyList(), fight(4, 3, winner = 3, attackerSpells = 0)?.suspicions)
        assertEquals(2, audit.count { it.startsWith("sospecha") })
        val report = service.suspicionReport()
        assertTrue(report.any { it.startsWith("Ana contra Bea: 5-0") })
        assertTrue(report.any { it.contains("Dan perdió contra Ana sin lanzar hechizos") })
    }

    @Test
    fun `clasificacion, perfil, configuracion y alas`() {
        fight(1, 2, winner = 1)
        fight(4, 2, winner = 4)
        service.setRating(4, 1720)
        assertEquals("YKZ|T|g||0|3|1;4;Dan;1;50;1720;5;1;0~2;1;Ana;1;50;1020;0;1;0~3;2;Bea;1;50;961;0;0;2", service.rankingPacket('g', "", 0))
        assertEquals("YKZ|T|d|5|0|1|1;4;Dan;1;50;1720;5;1;0", service.rankingPacket('d', "5", 0))
        assertEquals("YKZ|T|c|7|0|0|", service.rankingPacket('c', "7", 0))
        assertEquals("YKZ|X|notfound", service.rankingPacket('g', "", 1))
        assertEquals("YKZ|X|notfound", service.rankingPacket('x', "", 0))
        assertEquals("YKZ|X|notfound", service.rankingPacket('d', "9", 0))
        assertEquals(1, service.position(4))
        assertEquals(0, service.position(3))

        store.insertHistory(listOf(HistoryEntry("2026-10", 4, 40, 2, 1650, 4, 20, 5, 300), HistoryEntry("2026-09", 4, 40, 9, 1200, 1, 6, 6, 50)))
        assertEquals("YKZ|P|4|Dan|1|50|1720|5|1|0|2026-10;4;2~2026-09;1;9", service.profilePacket(4))
        assertEquals("YKZ|P|3|Cid|1|50|1000|0|0|0|", service.profilePacket(3))
        assertEquals("YKZ|X|notfound", service.profilePacket(999))

        world.spells[1] = setOf(161, 162, 163, 164)
        assertEquals(GhostConfig('r', listOf(161, 163)), service.configure(1, 'r', listOf(161, 999, 163, 161)))
        assertEquals("YKZ|C|r|161,163", service.configPacket(1))
        assertEquals(GhostConfig('d', listOf(161, 162, 163)), service.configure(1, 'd', listOf(161, 162, 163, 164)))
        assertEquals(GhostConfig('d', listOf(161, 162, 163)), service.configure(1, 'z', emptyList()))

        assertEquals(10, service.wingGrade(4))
        assertEquals(1, service.wingGrade(2))
        assertEquals(1, service.wingGrade(3))
        assertEquals(1720 to 5, service.opponentInfo(4))
        assertEquals(1000 to 0, service.opponentInfo(3))
    }

    @Test
    fun `fantasmas elegibles con la distancia de Elo minima`() {
        fun row(id: Int, account: Int, rating: Int, level: Int = 50) {
            world.add(id, account, level = level, isOnline = false)
            store.savePlayer(LeaguePlayer(id, account, rating, season = service.season))
        }
        row(11, 110, 1100)
        row(12, 120, 1100)
        row(13, 130, 1050)
        row(14, 10, 1000) // Misma cuenta que el atacante.
        row(15, 150, 1000, level = 70) // Fuera de la ventana de nivel.
        row(16, 160, 1000) // Sin instantánea.
        row(17, 170, 1000) // En la cola.
        service.load()
        val attacker = QueueEntry(1, 10, 50, "1.1.1.1", 1000, 0, 7280)
        val snapshots = mapOf(11 to 1, 12 to 1, 13 to 1, 14 to 1, 15 to 1, 17 to 1)
        fun snap(id: Int) = snapshots[id]?.let { GhostSnapshotRef(id, 0, it, world.infos.getValue(id).level, 1, "P$id") }

        assertEquals(listOf(13), service.ghostCandidates(attacker, 10, setOf(17), ::snap).map { it.playerId })
        // Si el de 1050 ya defendió 5 veces hoy, empatan los dos de 1100.
        for (i in 1..5) {
            world.add(200 + i, 2000 + i)
            fight(200 + i, 13, winner = 13)
        }
        assertEquals(listOf(11, 12), service.ghostCandidates(attacker, 10, setOf(17), ::snap).map { it.playerId }.sorted())
        // Con la ventana de nivel más ancha entra el de nivel 70, que está más cerca de Elo.
        assertEquals(listOf(15), service.ghostCandidates(attacker, 20, setOf(17), ::snap).map { it.playerId })
    }
}
