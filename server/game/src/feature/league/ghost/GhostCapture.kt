package feature.league.ghost

import client.Player
import client.getEquippedObjects
import client.getWingGrade
import client.getStuffStats
import client.getTotalStatsWithoutFightBuffs
import fight.spells.EffectConstant
import kernel.Constant
import java.util.TreeMap

/** Monta la [GhostSnapshot] desde el personaje vivo. */
object GhostCapture {

    /** Por debajo de este nivel no hay fantasma (la liga pide nivel 20, `docs/pvp-fantasma.md`). */
    const val MIN_LEVEL = 20

    /**
     * `null` si el personaje no está en un estado que represente su equipo normal: en combate, en
     * Gladiatrool, transformado, o si es un clon o una invocación.
     */
    fun capture(p: Player): GhostSnapshot? {
        if (p.level < MIN_LEVEL || p._isClone || p.isInvocControlable || p.isMultiman()) return null
        if (p.fight != null || p.gladiaRun != null || p.useStats || p._morphMode) return null
        val stats = p.stats ?: return null
        val total = p.getTotalStatsWithoutFightBuffs()
        val items = p.getEquippedObjects()
            .filter { it.getPosition() != Constant.ITEM_POS_NO_EQUIPED }
            .map { GhostItem(it.getTemplate().getId(), it.getPosition(), it.parseToSave().orEmpty(), it.getRarity()) }
        val spells = p._sorts.entries.map { (id, grade) -> GhostSpell(id, grade.level, p._sortsPlaces[id] ?: '_') }
        val stuffInit = p.getStuffStats().getEffect(EffectConstant.STATS_ADD_INIT)
        return GhostSnapshot(
            playerId = p.id,
            name = p.getName(),
            level = p.level,
            classId = p.classe,
            sex = p.sexe,
            gfx = p.gfxId,
            size = p._size,
            colors = listOf(p.color1, p.color2, p.color3),
            align = p._align.toInt(),
            grade = p.getWingGrade(),
            showWings = p._showWings,
            baseStats = TreeMap(stats.getMap()),
            totalStats = TreeMap(total.getMap()),
            maxHp = p.maxPdv,
            initiative = GhostInitiative.atFullLife(
                p.maxPdv,
                p.classe == Constant.CLASS_SACRIEUR,
                stuffInit,
                total.getEffect(EffectConstant.STATS_ADD_FORC),
                total.getEffect(EffectConstant.STATS_ADD_INTE),
                total.getEffect(EffectConstant.STATS_ADD_CHAN),
                total.getEffect(EffectConstant.STATS_ADD_AGIL),
            ),
            items = items,
            spells = spells,
        )
    }
}
