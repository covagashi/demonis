package feature.league.ghost

import feature.league.GhostConfig
import feature.league.RankedContext
import feature.league.ghost.GhostBrain.CellView
import feature.league.ghost.GhostBrain.Kind
import feature.league.ghost.GhostBrain.SpellView
import feature.league.ghost.GhostBrain.Step
import feature.league.ghost.GhostBrain.TargetView
import java.util.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Hechizos de un Yopuka de ejemplo: dos ataques, un buff y una cura (ids reales de Dofus Retro). */
private val SPELLS = listOf(
    SpellView(141, Kind.ATTACK, 4, 1, 1, 9000),
    SpellView(161, Kind.ATTACK, 3, 1, 6, 6000),
    SpellView(142, Kind.ATTACK, 3, 2, 5, 6000),
    SpellView(153, Kind.BUFF, 2, 0, 0, 40),
    SpellView(126, Kind.HEAL, 3, 0, 3, 30),
    SpellView(144, Kind.INVOCATION, 2, 1, 2, 15000),
)

/** Situación fija: el fantasma en la casilla 200 con casillas alcanzables alrededor. */
private val CELLS = listOf(
    CellView(200, 0, 7, true),
    CellView(215, 1, 6, true),
    CellView(230, 2, 5, true),
    CellView(229, 2, 5, true),
    CellView(244, 3, 4, false),
    CellView(186, 1, 8, false),
    CellView(171, 2, 9, false),
    CellView(172, 2, 9, true),
)

/** Lo que decide el fantasma en un turno de la situación fija, como lista de textos comparables. */
private fun decisions(profile: Char, seed: Long, priority: List<Int>, hp: Int): List<String> {
    val random = Random(seed)
    val order = GhostBrain.attackOrder(SPELLS, priority)
    val out = ArrayList<String>()
    out += "plan=" + GhostBrain.plan(profile, hp, hasBuffs = true, hasHeals = true)
    out += "orden=" + order.map { it.id }
    out += "objetivo=" + GhostBrain.pickTarget(listOf(TargetView(7, 300, 4), TargetView(-5, 120, 9), TargetView(8, 120, 2)))?.id
    for (step in listOf(Step.APPROACH_RANGE, Step.APPROACH_CLOSE, Step.KEEP_MAX_RANGE, Step.HIDE, Step.FLEE)) {
        out += "$step=" + GhostBrain.chooseCell(step, CELLS, GhostBrain.attackRange(order, 6), random)
    }
    return out
}

class GhostBrainTest {

    @Test
    fun `clasifica los hechizos como AbstractNeedSpell`() {
        assertEquals(Kind.ATTACK, GhostBrain.kindOf(0))
        assertEquals(Kind.BUFF, GhostBrain.kindOf(1))
        assertEquals(Kind.INVOCATION, GhostBrain.kindOf(2))
        assertEquals(Kind.HEAL, GhostBrain.kindOf(3))
        assertEquals(Kind.TRAP, GhostBrain.kindOf(4))
        assertEquals(Kind.MOVE, GhostBrain.kindOf(5))
        assertEquals(Kind.OTHER, GhostBrain.kindOf(6))
    }

    @Test
    fun `clasifica los hechizos del Yopuka por sus efectos`() {
        val e = GhostBrain::EffectView
        // Presión: daño tierra 5 a 9 (media 7) -> ataque.
        assertEquals(Kind.ATTACK to 7, GhostBrain.classify(listOf(e(97, 7, 0))))
        // Cortar: daño aire y quita PM -> ataque por el daño.
        assertEquals(Kind.ATTACK to 5, GhostBrain.classify(listOf(e(99, 5, 0), e(127, 1, 1))))
        // Amplificación, Compulsión y Guía de valentía: +daños con duración -> buff, nunca ataque.
        assertEquals(Kind.BUFF, GhostBrain.classify(listOf(e(112, 1, 1))).first)
        assertEquals(Kind.BUFF to 10, GhostBrain.classify(listOf(e(112, 2, 5))))
        // Salto: teletransporte -> movimiento.
        assertEquals(Kind.MOVE, GhostBrain.classify(listOf(e(4, 0, 0))).first)
        assertEquals(Kind.HEAL, GhostBrain.classify(listOf(e(108, 20, 0))).first)
        assertEquals(Kind.INVOCATION, GhostBrain.classify(listOf(e(181, 1, 0))).first)
        assertEquals(Kind.OTHER, GhostBrain.classify(listOf(e(127, 1, 1))).first)
        assertEquals(Kind.OTHER, GhostBrain.classify(emptyList()).first)
    }

    @Test
    fun `los buffs dejan PA para atacar`() {
        // Ataque más barato: 3 PA (142 y 161).
        assertTrue(GhostBrain.canAffordBuff(6, 2, SPELLS))
        assertTrue(GhostBrain.canAffordBuff(6, 3, SPELLS))
        assertTrue(!GhostBrain.canAffordBuff(6, 4, SPELLS))
        assertTrue(!GhostBrain.canAffordBuff(4, 2, SPELLS))
        // Sin ataques, el buff solo necesita sus propios PA.
        assertTrue(GhostBrain.canAffordBuff(2, 2, SPELLS.filter { it.kind != Kind.ATTACK }))
    }

    @Test
    fun `el alcance de acercarse ignora los de alrededor del lanzador`() {
        val around = SpellView(145, Kind.ATTACK, 5, 0, 0, 20000)
        assertEquals(1..1, GhostBrain.attackRange(GhostBrain.attackOrder(SPELLS + around, emptyList()), 6))
    }

    @Test
    fun `planes de los tres perfiles`() {
        assertEquals(listOf(Step.BUFF, Step.APPROACH_RANGE, Step.ATTACK, Step.APPROACH_CLOSE, Step.ATTACK), GhostBrain.plan('a', 100, true, true))
        assertEquals(listOf(Step.APPROACH_RANGE, Step.ATTACK, Step.APPROACH_CLOSE, Step.ATTACK), GhostBrain.plan('a', 100, false, true))
        assertEquals(listOf(Step.ATTACK, Step.HIDE), GhostBrain.plan('d', 80, true, true))
        assertEquals(listOf(Step.HEAL, Step.BUFF, Step.ATTACK, Step.HIDE), GhostBrain.plan('d', 49, true, true))
        assertEquals(listOf(Step.KEEP_MAX_RANGE, Step.ATTACK, Step.FLEE), GhostBrain.plan('r', 10, true, true))
    }

    @Test
    fun `los prioritarios van primero y despues el mas dañino`() {
        assertEquals(listOf(141, 142, 161), GhostBrain.attackOrder(SPELLS, emptyList()).map { it.id })
        // Prioritarios en su orden, aunque uno sea un buff; un id que no tiene se ignora.
        assertEquals(listOf(161, 153, 141, 142), GhostBrain.attackOrder(SPELLS, listOf(161, 9999, 153)).map { it.id })
        assertEquals(listOf(153), GhostBrain.supportOrder(SPELLS, Kind.BUFF).map { it.id })
        assertEquals(listOf(126), GhostBrain.supportOrder(SPELLS, Kind.HEAL).map { it.id })
    }

    @Test
    fun `alcance del primer ataque que se puede pagar`() {
        val order = GhostBrain.attackOrder(SPELLS, emptyList())
        assertEquals(1..1, GhostBrain.attackRange(order, 6))
        assertEquals(2..5, GhostBrain.attackRange(order, 3))
        assertNull(GhostBrain.attackRange(order, 2))
    }

    @Test
    fun `elige al rival con menos vida y desempata por cercania`() {
        assertEquals(8, GhostBrain.pickTarget(listOf(TargetView(7, 300, 4), TargetView(-5, 120, 9), TargetView(8, 120, 2)))?.id)
        assertNull(GhostBrain.pickTarget(emptyList()))
    }

    @Test
    fun `casillas segun el paso`() {
        val r = Random(1)
        // A distancia de 5 o menos con línea de visión, con los menos pasos: 230 o 229 (empate a 2).
        assertTrue(GhostBrain.chooseCell(Step.APPROACH_RANGE, CELLS, 1..5, r) in setOf(229, 230))
        assertEquals(244, GhostBrain.chooseCell(Step.APPROACH_CLOSE, CELLS, null, r))
        // Al máximo alcance (6) con visión: 215.
        assertEquals(215, GhostBrain.chooseCell(Step.KEEP_MAX_RANGE, CELLS, 1..6, r))
        // Sin visión y lo más lejos: 171.
        assertEquals(171, GhostBrain.chooseCell(Step.HIDE, CELLS, null, r))
        // Huir: lo más lejos (171 y 172 a 9, empate a 2 pasos).
        assertTrue(GhostBrain.chooseCell(Step.FLEE, CELLS, null, r) in setOf(171, 172))
        // Si lo mejor es quedarse, no se mueve.
        assertNull(GhostBrain.chooseCell(Step.KEEP_MAX_RANGE, CELLS, 7..7, r))
        assertNull(GhostBrain.chooseCell(Step.FLEE, listOf(CellView(200, 0, 3, true)), null, r))
    }

    @Test
    fun `acercarse rodea los muros por el camino andando`() {
        // 230 está más cerca en línea recta pero detrás de un muro; por 186 se llega antes andando.
        val cells = listOf(CellView(200, 0, 8, false, 14), CellView(230, 2, 5, false, 15), CellView(186, 3, 7, false, 9))
        assertEquals(186, GhostBrain.chooseCell(Step.APPROACH_RANGE, cells, 1..2, Random(3)))
        assertEquals(186, GhostBrain.chooseCell(Step.APPROACH_CLOSE, cells, null, Random(3)))
    }

    @Test
    fun `misma situacion y misma semilla dan las mismas decisiones`() {
        for (profile in GhostConfig.PROFILES) {
            for (seed in listOf(0L, 7L, 123_456_789L)) {
                assertEquals(decisions(profile, seed, listOf(142), 40), decisions(profile, seed, listOf(142), 40))
            }
        }
        // Los empates sí dependen de la semilla: con semillas distintas sale alguna vez otra casilla.
        val seen = (0L until 32L).map { decisions('a', it, emptyList(), 100) }.toSet()
        assertTrue(seen.size > 1)
    }

    @Test
    fun `el clon tiene id propio y estadisticas que suman lo de la instantanea`() {
        assertEquals(-1_000_042, GhostClone.cloneId(42))
        assertTrue(GhostClone.isGhostId(GhostClone.cloneId(1)))
        assertEquals(42, GhostClone.ownerId(GhostClone.cloneId(42)))
        val total = mapOf(111 to 8, 128 to 4, 118 to 180, 125 to 260)
        val stuff = mapOf(111 to 1, 118 to 60, 125 to 60, 174 to 10)
        val prestige = mapOf(118 to 5, 125 to 0)
        val base = GhostClone.baseFor(total, stuff, prestige)
        assertEquals(mapOf(111 to 7, 118 to 115, 125 to 200, 128 to 4, 174 to -10), base)
        for (k in total.keys + stuff.keys) {
            assertEquals(total[k] ?: 0, (base[k] ?: 0) + (stuff[k] ?: 0) + (prestige[k] ?: 0))
        }
    }

    @Test
    fun `instantanea mas semilla montan el mismo clon y deciden lo mismo`() {
        // La parte del clon que no necesita el mundo cargado: id, base y orden de hechizos.
        val s = snapshot()
        val again = GhostSnapshotCodec.decode(GhostSnapshotCodec.encode(s))
        assertEquals(GhostClone.baseFor(s.totalStats, emptyMap(), emptyMap()), GhostClone.baseFor(again.totalStats, emptyMap(), emptyMap()))
        assertEquals(s.spells.map { it.id }.sorted(), again.spells.map { it.id })
        val config = GhostConfig('r', listOf(161))
        val a = decisions(config.profile, 99L, config.prioritySpells, 100)
        val b = decisions(config.profile, 99L, config.prioritySpells, 100)
        assertEquals(a, b)
        assertEquals("orden=[161, 141, 142]", a[1])
    }

    @Test
    fun `paquete del rival y ganador del combate`() {
        assertEquals("YKZ|M|ghost|42|Bruma|9|57|1180|1", GhostFights.matchPacket(RankedContext.Mode.GHOST, 42, "Bruma", 9, 57, 1180, 1))
        assertEquals(1, GhostFights.winnerTeam(team0Dead = true, team1Dead = false, team0Left = false, team1Left = false))
        assertEquals(0, GhostFights.winnerTeam(team0Dead = false, team1Dead = true, team0Left = false, team1Left = false))
        assertEquals(1, GhostFights.winnerTeam(team0Dead = true, team1Dead = true, team0Left = false, team1Left = false))
        assertEquals(0, GhostFights.winnerTeam(team0Dead = false, team1Dead = false, team0Left = false, team1Left = true))
        assertNull(GhostFights.winnerTeam(team0Dead = false, team1Dead = false, team0Left = false, team1Left = false))
    }
}
