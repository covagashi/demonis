package feature.modernclass.combat
import area.map.GameCase
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import common.SocketManager
import java.util.*

/** Corrected direct hechizos. Bomb ownership, chains, walls and robots stay in their gestor. */
object RoublardPortalRuntime {
    @JvmStatic
    fun handles(alias: Int): Boolean {
        return listOf(21011,21013,21015,21017,21019,21021,21027,21031,21035,21039).contains(alias)
    }

    @JvmStatic
    fun apply(f: Fight, c: Fighter, center: GameCase, alias: Int, rank: Int, crit: Boolean) {
        val origin = EliotropeSpellProjection.origin(c)
        if (alias == 21015 || alias == 21021) {
            areaMovement(f, c, origin, center, alias, rank, crit)
            return
        }
        val entries = RoublardPortalEffectData.rank(alias, rank, crit)
        val targets = LinkedHashMap<RoublardPortalEffectData.Entry, List<Fighter>>()
        val distances = HashMap<Fighter, Int>()
        for (e in entries) {
            val shape = if (alias == 21019) 'T' else e.shape
            val radius = if (alias == 21019) 2 else e.radius
            val snapshot = ModernZones.targets(f, origin, center, shape, radius, e.minimum, false)
            targets[e] = snapshot
            for (t in snapshot) distances[t] = ModernZones.falloffDistance(center, t.getCell()!!, shape)
        }
        for (e in entries) {
            val snapshot = ArrayList(targets[e]!!)
            if (e.id == 5) snapshot.sortWith(Comparator.comparingInt<Fighter> { ModernZones.distance(center, it.getCell()!!) }.reversed())
            for (t in snapshot) {
                if (t.isDead() || (if (alias == 21039) (t === c || RoublardBombManager.INSTANCE.isOwnedBomb(c, t)) else !matches(c, t, e.mask))) continue
                if (e.id in 91..99) {
                    ModernAreaDamage.scope(c, t, alias, distances[t]!!, e.decrease, e.cap).use { ignored ->
                        Effect.applyDemonisDirectEffect(f, c, t, t.getCell(), alias, rank, e.id, e.min, e.max, -1, 0, crit)
                    }
                } else if (e.id == 5 || e.id == 6) {
                    movement(f, c, t, if (t.getCell() === center) origin else center, alias, rank, e.id, e.min, false, crit)
                } else if (e.id == 776) {
                    marker(t, c, alias, 776, e.min, e.duration, e.dispellable)
                } else if (e.id == 1079) {
                    marker(t, c, alias, 101, e.min, e.duration, e.dispellable)
                    if (t.canPlay()) t.setCurPa(f, -e.min)
                } else throw IllegalStateException("Unsupported direct Roublard effect " + e.id)
            }
        }
        if (alias == 21035) RoublardBombManager.INSTANCE.addComboAroundOncePerTurn(f, c, center, 1, "mousquet")
        if (alias == 21039) RoublardBombManager.INSTANCE.teleportOwnedBombsSymmetric(f, c, center, 2)
    }

    private fun matches(c: Fighter, t: Fighter, mask: String): Boolean {
        if (mask == "A") return t.getTeam() != c.getTeam()
        if (mask == "a") return t.getTeam() == c.getTeam()
        return t !== c
    }

    private fun areaMovement(f: Fight, c: Fighter, origin: GameCase, center: GameCase, alias: Int, rank: Int, crit: Boolean) {
        val radius = if (alias == 21015) 3 else 6
        val targets = ArrayList(ModernZones.targets(f, origin, center, 'X', radius, 1, false))
        targets.sortWith(if (alias == 21015) Comparator.comparingInt<Fighter> { ModernZones.distance(center, it.getCell()!!) }.reversed() else Comparator.comparingInt<Fighter> { ModernZones.distance(center, it.getCell()!!) })
        for (t in targets) {
            if (t === c || t.isDead()) continue
            val owned = RoublardBombManager.INSTANCE.isOwnedBomb(c, t)
            val distance = ModernZones.distance(center, t.getCell()!!)
            val amount = if (owned) (if (alias == 21015) RoublardRuntimeCatalog.botteBombPushDistance(distance) else 6) else 1
            if (owned && alias == 21015) t.addDemonisShieldLevelPercent(175, 2 + (if (c.canPlay()) 1 else 0), c, alias)
            val before = t.getCell()
            movement(f, c, t, center, alias, rank, if (alias == 21015) 5 else 6, amount, alias == 21015, crit)
            if (owned && alias == 21021 && t.getCell() !== before) RoublardBombManager.INSTANCE.addComboAtOncePerTurn(f, c, t.getCell()!!, 1, "aimantation")
        }
    }

    private fun movement(f: Fight, c: Fighter, t: Fighter, origin: GameCase?, alias: Int, rank: Int, id: Int, n: Int, noDamage: Boolean, crit: Boolean) {
        // Espingole's central target moves along the quantized cast orientación.
        // Native Retro push only accepts un aligned fuente, unlike OrientationTo
        // in the modern reference. Preserve exacto diagonal movement below.
        var origin = origin
        if (alias == 21013 && origin != null) {
            val dx = t.getCell()!!.getModernCoordX() - origin.getModernCoordX()
            val dy = t.getCell()!!.getModernCoordY() - origin.getModernCoordY()
            if (dx != 0 && dy != 0 && Math.abs(dx) != Math.abs(dy)) {
                var x = t.getCell()!!.getModernCoordX()
                var y = t.getCell()!!.getModernCoordY()
                if (Math.abs(dx) >= Math.abs(dy)) x -= Integer.signum(dx) else y -= Integer.signum(dy)
                for (cell in f.getMap().getCases()) if (cell.getModernCoordX() == x && cell.getModernCoordY() == y) {
                    origin = cell
                    break
                }
            }
        }
        if (!ModernDiagonalMovement.apply(f, c, t, origin!!, n, id == 5, noDamage, alias)) {
            if (noDamage && id == 5) Effect.applyDemonisNoDamagePush(f, c, t, origin, alias, rank, n)
            else Effect.applyDemonisDirectEffect(f, c, t, origin, alias, rank, id, n, n, -1, 0, crit)
        }
        RoublardBombManager.INSTANCE.onFighterMoved(f, t)
    }

    @JvmStatic
    fun marker(t: Fighter, c: Fighter, spell: Int, id: Int, n: Int, duration: Int, disp: Boolean): Effect {
        for (old in ArrayList(t.getFightBuff())) if (old.getSpell() == spell && old.effectID == id && old.caster === c) t.removeModernBuff(old)
        val effect = Effect(id, n, duration, 0, -1, -1, c, spell, disp)
        t.getFightBuff().add(effect)
        SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(t.getFight()!!, 7, id, t.getId(), n.toString(), "", "", "", duration, spell, c.getId())
        return effect
    }
}
