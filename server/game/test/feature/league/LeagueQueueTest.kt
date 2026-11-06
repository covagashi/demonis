package feature.league

import java.util.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** Starter falso: anota lo que se le pide y contesta [accept]. */
private class FakeStarter(var accept: Boolean = true) : QueueStarter {
    val live = ArrayList<Triple<Int, Int, RankedContext>>()
    val ghosts = ArrayList<Triple<Int, Int, RankedContext>>()

    override fun startLive(attacker: QueueEntry, defender: QueueEntry, context: RankedContext): Boolean {
        live += Triple(attacker.playerId, defender.playerId, context)
        return accept
    }

    override fun startGhost(attacker: QueueEntry, ghost: GhostCandidate, context: RankedContext): Boolean {
        ghosts += Triple(attacker.playerId, ghost.playerId, context)
        return accept
    }
}

private class FakePorts : QueuePorts {
    var starter: FakeStarter? = FakeStarter()
    val ghosts = ArrayList<GhostCandidate>()
    val windows = ArrayList<Int>()
    val gone = HashSet<Int>()
    val blockedPairs = HashSet<Long>()
    val sent = ArrayList<Pair<Int, String>>()
    val warnings = ArrayList<String>()
    val started = ArrayList<RankedContext>()

    fun packets(id: Int) = sent.filter { it.first == id }.map { it.second }

    override fun season() = "2026-11"

    override fun stillQueued(entry: QueueEntry) = entry.playerId !in gone

    override fun liveAllowed(a: QueueEntry, b: QueueEntry) =
        a.ip != b.ip && a.accountId != b.accountId && DailyCounters.pairKey(a.playerId, b.playerId) !in blockedPairs

    override fun ghostCandidates(attacker: QueueEntry, levelWindow: Int, queued: Set<Int>): List<GhostCandidate> {
        windows += levelWindow
        return ghosts.filter { it.playerId !in queued }
    }

    override fun starter(): QueueStarter? = starter

    override fun started(context: RankedContext) {
        started += context
    }

    override fun send(playerId: Int, packet: String) {
        sent += playerId to packet
    }

    override fun warn(message: String) {
        warnings += message
    }
}

class LeagueQueueTest {

    private val ports = FakePorts()
    private val queue = LeagueQueue(ports, { 30 }, Random(42))
    private val t0 = 1_000_000L

    private fun entry(id: Int, level: Int = 50, rating: Int = 1000, ip: String = "10.0.0.$id", at: Long = t0) =
        QueueEntry(id, id * 10, level, ip, rating, at, 7280)

    private fun ghost(id: Int, rating: Int = 1000) =
        GhostCandidate(id, id * 10, rating, GhostSnapshotRef(id, id * 10, 3, 50, 1, "G$id"), GhostConfig('d', listOf(161)))

    @Test
    fun `un jugador solo pide fantasma a los 30 segundos`() {
        ports.ghosts += ghost(9)
        assertTrue(queue.join(entry(1)))
        assertEquals(listOf("YKZ|S|live|0"), ports.packets(1))
        for (s in 0L..28L step 2) queue.tick(t0 + s * 1000)
        assertTrue(ports.starter?.ghosts.orEmpty().isEmpty())
        assertTrue(queue.contains(1))

        queue.tick(t0 + 30_000)
        val (attacker, defender, ctx) = ports.starter?.ghosts.orEmpty().single()
        assertEquals(1, attacker)
        assertEquals(9, defender)
        assertEquals(RankedContext.Mode.GHOST, ctx.mode)
        assertEquals(3, ctx.snapshotVersion)
        assertEquals("2026-11", ctx.season)
        assertEquals(listOf(ctx), ports.started)
        assertFalse(queue.contains(1))
        assertEquals(listOf("YKZ|S|live|0", "YKZ|S|ghost|30", "YKZ|S|idle|0"), ports.packets(1))
        assertEquals(listOf(10), ports.windows)
    }

    @Test
    fun `dos compatibles a la vez pelean en vivo`() {
        ports.ghosts += ghost(9)
        queue.join(entry(1, level = 60, rating = 1100))
        queue.join(entry(2, level = 52, rating = 1000, at = t0 + 1000))
        queue.tick(t0 + 2000)
        val (a, d, ctx) = ports.starter?.live.orEmpty().single()
        assertEquals(1 to 2, a to d)
        assertEquals(RankedContext.Mode.LIVE, ctx.mode)
        assertEquals(0, ctx.snapshotVersion)
        assertTrue(ports.starter?.ghosts.orEmpty().isEmpty())
        assertEquals(setOf<Int>(), queue.queued())
        assertEquals("YKZ|S|idle|0", ports.packets(2).last())
    }

    @Test
    fun `gana la pareja con menos diferencia de Elo y la misma IP no se empareja`() {
        queue.join(entry(1, rating = 1000))
        queue.join(entry(2, rating = 1150))
        queue.join(entry(3, rating = 1040))
        queue.join(entry(4, rating = 1010, ip = "10.0.0.1"))
        queue.tick(t0 + 2000)
        // 1 y 4 tienen la misma IP; la mejor pareja válida es 4 contra 3 (30), luego 1 contra 2 (150).
        val pairs = ports.starter?.live.orEmpty().map { setOf(it.first, it.second) }
        assertEquals(listOf(setOf(3, 4), setOf(1, 2)), pairs)
    }

    @Test
    fun `nivel y Elo fuera de ventana esperan y la ventana de Elo crece`() {
        queue.join(entry(1, level = 100, rating = 1000))
        queue.join(entry(2, level = 120, rating = 1000))
        queue.join(entry(3, level = 100, rating = 1350))
        queue.tick(t0 + 2000)
        assertTrue(ports.starter?.live.orEmpty().isEmpty())
        // A los 15 s la ventana de Elo es 200 + 150 = 350: ya cabe 1 contra 3.
        queue.tick(t0 + 15_000)
        assertEquals(listOf(1 to 3), ports.starter?.live.orEmpty().map { it.first to it.second })
    }

    @Test
    fun `limite de pareja, ventana de fantasma creciente y salida a los 5 minutos`() {
        ports.blockedPairs += DailyCounters.pairKey(1, 2)
        queue.join(entry(1))
        queue.join(entry(2))
        for (s in 0L..300L step 2) queue.tick(t0 + s * 1000)
        assertTrue(ports.starter?.live.orEmpty().isEmpty())
        assertEquals(10, ports.windows.first())
        assertEquals(50, ports.windows.last())
        assertTrue(20 in ports.windows && 30 in ports.windows)
        assertFalse(queue.contains(1))
        assertTrue("YKZ|X|none" in ports.packets(1))
        assertEquals("YKZ|S|idle|0", ports.packets(1).last())
    }

    @Test
    fun `salir, desconectarse o cambiar de mapa saca de la cola`() {
        queue.join(entry(1))
        assertFalse(queue.join(entry(1)))
        assertEquals("YKZ|S|live|5", queue.statusPacket(1, t0 + 5_000))
        assertTrue(queue.leave(1))
        assertFalse(queue.leave(1))
        assertEquals("YKZ|S|idle|0", queue.statusPacket(1, t0))
        queue.join(entry(2))
        ports.gone += 2
        queue.tick(t0 + 2000)
        assertFalse(queue.contains(2))
        assertEquals("YKZ|S|idle|0", ports.packets(2).last())
    }

    @Test
    fun `sin starter no arranca, avisa en el log y deja al jugador en la cola`() {
        ports.starter = null
        ports.ghosts += ghost(9)
        queue.join(entry(1))
        queue.join(entry(2))
        queue.tick(t0 + 2000)
        queue.tick(t0 + 40_000)
        assertTrue(queue.contains(1) && queue.contains(2))
        assertEquals(1, ports.warnings.size)
        assertTrue(ports.started.isEmpty())
    }

    @Test
    fun `el fantasma empatado se elige con la semilla del combate`() {
        ports.ghosts += listOf(ghost(7), ghost(8), ghost(9))
        val picks = HashSet<Int>()
        for (i in 1..30) {
            val e = entry(100 + i, at = t0)
            queue.join(e)
            queue.tick(t0 + 30_000)
        }
        val chosen = ports.starter?.ghosts.orEmpty()
        assertEquals(30, chosen.size)
        for ((_, ghostId, ctx) in chosen) {
            assertEquals(listOf(7, 8, 9)[Random(ctx.seed).nextInt(3)], ghostId)
            picks += ghostId
        }
        assertTrue(picks.size > 1)
    }

    @Test
    fun `si el combate no arranca sale de la cola sin contar`() {
        ports.starter = FakeStarter(accept = false)
        queue.join(entry(1))
        queue.join(entry(2))
        queue.tick(t0 + 2000)
        assertFalse(queue.contains(1))
        assertTrue(ports.started.isEmpty())
        assertEquals(1, ports.warnings.size)
    }
}
