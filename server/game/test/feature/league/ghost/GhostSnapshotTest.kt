package feature.league.ghost

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Filas en memoria con la misma semántica que la tabla (PK jugador + versión). */
class MemoryRows(private val protectedSet: Set<Int> = emptySet()) : GhostSnapshotRows {
    val rows = LinkedHashMap<Pair<Int, Int>, GhostSnapshotRow>()
    var reads = 0

    override fun latest(playerId: Int): GhostSnapshotRow? {
        reads++
        return rows.values.filter { it.playerId == playerId }.maxByOrNull { it.version }
    }

    override fun find(playerId: Int, version: Int) = rows[playerId to version]

    override fun insert(row: GhostSnapshotRow): Boolean {
        if ((row.playerId to row.version) in rows) return false
        rows[row.playerId to row.version] = row
        return true
    }

    override fun versions(playerId: Int) = rows.values.filter { it.playerId == playerId }.map { it.version }

    override fun protectedVersions(playerId: Int) = protectedSet

    override fun delete(playerId: Int, versions: Collection<Int>) {
        versions.forEach { rows.remove(playerId to it) }
    }
}

fun snapshot(level: Int = 57, force: Int = 120, spells: List<GhostSpell> = listOf(GhostSpell(161, 5, 'b'), GhostSpell(141, 4, 'a'))) = GhostSnapshot(
    playerId = 42,
    name = "Bruma",
    level = level,
    classId = 9,
    sex = 1,
    gfx = 91,
    size = 100,
    colors = listOf(0xff0000, -1, 0x00aa00),
    align = 1,
    grade = 3,
    showWings = true,
    baseStats = mapOf(111 to 6, 128 to 3, 118 to force, 125 to 200),
    totalStats = mapOf(111 to 8, 128 to 4, 118 to force + 60, 125 to 260, 117 to 2),
    maxHp = 600,
    initiative = 512,
    items = listOf(GhostItem(2428, 6, "76#14#0#0#0d0+20,7d#a#0#0#0d0+10"), GhostItem(44, 1, "64#1#5#0#1d5+0", 2)),
    spells = spells,
)

class GhostSnapshotTest {

    @Test
    fun `la instantanea va y vuelve por el JSON sin perder nada`() {
        val s = snapshot()
        val back = GhostSnapshotCodec.decode(GhostSnapshotCodec.encode(s))
        // El códec ordena objetos y hechizos: se compara contra la forma ordenada.
        assertEquals(s.copy(items = s.items.sortedBy { it.position }, spells = s.spells.sortedBy { it.id }), back)
        assertEquals(GhostSnapshotCodec.encode(s), GhostSnapshotCodec.encode(back))
    }

    @Test
    fun `el JSON no depende del orden de entrada`() {
        val a = snapshot()
        val b = a.copy(items = a.items.reversed(), spells = a.spells.reversed(), baseStats = a.baseStats.entries.reversed().associate { it.key to it.value })
        assertEquals(GhostSnapshotCodec.encode(a), GhostSnapshotCodec.encode(b))
        assertEquals(64, GhostSnapshotCodec.hash(GhostSnapshotCodec.encode(a)).length)
    }

    @Test
    fun `mismo contenido da el mismo hash y no crea version nueva`() {
        val rows = MemoryRows()
        val service = GhostSnapshotService(rows)
        val first = service.save(snapshot(), accountId = 7)
        val again = service.save(snapshot(), accountId = 7)
        assertEquals(1, first.version)
        assertEquals(1, again.version)
        assertEquals(1, rows.rows.size)
        // La segunda vez no lee la base: usa el hash recordado.
        assertEquals(1, rows.reads)
        val changed = service.save(snapshot(force = 121), accountId = 7)
        assertEquals(2, changed.version)
        assertNotEquals(rows.rows.getValue(42 to 1).hash, rows.rows.getValue(42 to 2).hash)
        assertEquals("Bruma", changed.name)
        assertEquals(57, changed.level)
        assertEquals(9, changed.classId)
    }

    @Test
    fun `un servicio nuevo sigue la numeracion de la base`() {
        val rows = MemoryRows()
        GhostSnapshotService(rows).save(snapshot(), 7)
        GhostSnapshotService(rows).save(snapshot(level = 58), 7)
        val third = GhostSnapshotService(rows).save(snapshot(level = 58), 7)
        assertEquals(2, third.version)
        assertEquals(listOf(1, 2), rows.versions(42).sorted())
    }

    @Test
    fun `regla de poda conserva las cinco ultimas y las protegidas`() {
        assertEquals(listOf(1, 2), GhostPrune.toDelete(listOf(1, 2, 3, 4, 5, 6, 7)))
        assertEquals(listOf(1), GhostPrune.toDelete(listOf(7, 6, 5, 4, 3, 2, 1), protected = setOf(2)))
        assertEquals(emptyList(), GhostPrune.toDelete(listOf(1, 2, 3)))
        assertEquals(emptyList(), GhostPrune.toDelete(emptyList()))
    }

    @Test
    fun `al guardar se poda a cinco versiones`() {
        val rows = MemoryRows()
        val service = GhostSnapshotService(rows)
        for (lvl in 20..27) service.save(snapshot(level = lvl), 7)
        assertEquals(listOf(4, 5, 6, 7, 8), rows.versions(42).sorted())
        assertNull(service.load(42, 3))
        assertEquals(27, service.load(42, 8)?.level)
        assertEquals(8, service.latest(42)?.version)
    }

    @Test
    fun `la poda respeta las versiones citadas por la liga`() {
        val rows = MemoryRows(protectedSet = setOf(2))
        val service = GhostSnapshotService(rows)
        for (lvl in 20..27) service.save(snapshot(level = lvl), 7)
        assertEquals(listOf(2, 4, 5, 6, 7, 8), rows.versions(42).sorted())
    }

    @Test
    fun `iniciativa con la vida llena`() {
        // (600 - 55) / 4 = 136, más equipo 10 y 100 + 50 + 0 + 30 de características.
        assertEquals(326, GhostInitiative.atFullLife(600, false, 10, 100, 50, 0, 30))
        assertEquals(258, GhostInitiative.atFullLife(600, true, 10, 100, 50, 0, 30))
        assertEquals(1, GhostInitiative.atFullLife(55, false, 0, 0, 0, 0, 0))
        assertTrue(GhostInitiative.atFullLife(100, false, -500, 0, 0, 0, 0) >= 0)
    }
}
