/*
Versión: 1.7.0
Author: Demonis contributor
Script/File: PortalModernRuntimeCatalog.java
Descripción: Ejecuta los 132 hechizos Portal y aplica los contratos Zobal y Steamer verificados en 1.7.0.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import feature.dualclass.ClassOwnership
import area.map.GameCase
import client.Player
import common.PathFinding
import common.SocketManager
import entity.monster.Monster
import feature.modernclass.ModernClassRegistry
import feature.modernclass.ModernClassEffectRegistry
import feature.modernclass.ModernClassVisualRegistry
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import fight.spells.EffectConstant
import fight.spells.LaunchedSpell
import game.world.World

import java.util.ArrayList
import java.util.HashSet
import java.util.regex.Pattern
import client.getGrade
import client.getSortStatBySortIfHas
import client.modifStatByInvocator
import client.getTotalStats
import fight.onFighterDie
import fight.getGTL

object PortalModernRuntimeCatalog {
    private const val SHELL_TEMPLATE_ID = 440
    private const val BUSINESS_GRIMACE = "ZOBAL_GRIMACE_PORTAL_R133"
    private const val BUSINESS_OUGINAK_SUMMON = "OUGINAK_LANCE_ROQUET_PORTAL_R133"
    private const val BUSINESS_FORGELANCE_SPEAR = "FORGELANCE_SPEAR_PORTAL_R133"

    private val RANGE = Pattern.compile("^(\\d+) à (\\d+) (dommages|vol|soins) (Terre|Eau|Feu|Air)$")
    private val FIXED = Pattern.compile("^(\\d+) (dommages|vol) (Terre|Eau|Feu|Air)$")
    private val BEST = Pattern.compile("^(\\d+) à (\\d+) (dommages|vol|soins) du meilleur élément$")
    private val WORST = Pattern.compile("^(\\d+) à (\\d+) dommages du pire élément$")
    private val MOVEMENT = Pattern.compile("^(Attire|Repousse|Avance|Recule) de (\\d+) case$")
    private val STATE = Pattern.compile("^État (\\d+)$")
    private val SHIELD = Pattern.compile("^Bouclier : (\\d+)% du niveau$")
    private val MAX_HP_HEAL = Pattern.compile("^Soin : (\\d+)% des PV max$")
    private val DAMAGE_HEAL = Pattern.compile("^Soin : (\\d+)% des dommages occasionnés$")
    private val PREY_HEAL = Pattern.compile("^Soin sur l'attaquant : (\\d+)% des dommages$")
    private val STAT = Pattern.compile("^(-?\\d+) (PA|PM|Portée|Dommage|Puissance|Force|Intelligence|Chance|Agilité|Fuite|Tacle|Résistance Poussée)$")
    private val STEAL_STAT = Pattern.compile("^Vole (\\d+) (PM|Portée|Force|Intelligence|Chance|Agilité)$")
    private val PERCENT = Pattern.compile("^(-?\\d+)% (Dommages finaux|Dommages mêlée|Résistance mêlée|Résistance|Critique|Érosion|Vitalité)$")
    private val FINAL_HEAL = Pattern.compile("^(-?\\d+)% Soins finaux$")
    private val HP_PERCENT = Pattern.compile("^-(\\d+)% PV$")
    private val ELEMENT_RES = Pattern.compile("^(-?\\d+)% Résistance (Neutre|Terre|Feu|Eau|Air)$")
    private val INCOMING = Pattern.compile("^Dommages subis x(\\d+)%$")
    private val RAGE = Pattern.compile("^([+-])\\s*(\\d+) Rage$")
    private val EVOLUTION = Pattern.compile("^([+-])\\s*(\\d+) Évolution$")
    private val REFUND = Pattern.compile("^Rembourse (\\d+) PA$")
    private val SPELL_COOLDOWN_REDUCTION = Pattern.compile("^Lance-roquet : -(\\d+) tour\\(s\\) de relance$")
    private val BASE_DAMAGE = Pattern.compile("^.+ : \\+(\\d+) dégâts de base$")
    private val DURATION_REDUCTION = Pattern.compile("^Durée des effets : -(\\d+)$")
    private val PORTAL_CAST_BONUS = Pattern.compile("^Portail : \\+(\\d+) lancer\\(s\\) par tour$")
    private val ERRANCE_RANGE_BONUS = Pattern.compile("^Errance : \\+(\\d+) Portée maximale$")
    private val ACTIVE_PORTAL_PROJECTION_BONUS = ThreadLocal<Int>()

    /**
     * Normaliza una línea de efectos en español a la forma canónica francesa usada por
     * los parsers y comparaciones internas. Las líneas ya en francés pasan intactas.
     */
    @JvmStatic
    fun canonicalLine(line: String?): String {
        var r = line ?: return ""
        if (r.isEmpty()) return r
        r = r.replace("Curación sobre el atacante", "Soin sur l'attaquant")
        r = r.replace("Teletransporta a la casilla elegida", "Téléporte sur la case ciblée")
        r = r.replace("Quita los efectos del hechizo", "Enlève les effets du sort")
        r = r.replace("Coloca una runa", "Pose une rune")
        r = r.replace("Coloca un portal", "Pose un portail")
        r = r.replace("Marea Baja :", "Marée Basse :")
        r = r.replace("Marea Alta :", "Marée Haute :")
        r = r.replace("Especial :", "Spécial :")
        r = r.replace("Invoca la Lanza Inmortal", "Invoque la Lance Immortelle")
        r = r.replace("Recupera la Lanza Inmortal", "Rappelle la Lance Immortelle")
        r = r.replace("Retira la Forma Bestial", "Retire la Forme Bestiale")
        r = r.replace("Invoca :", "Invoque :")
        r = r.replace("Evoluciones ", "Évolutions ")
        r = r.replace("Escudo :", "Bouclier :")
        r = r.replace("Curación :", "Soin :")
        r = r.replace("Lanza-cohete :", "Lance-roquet :")
        r = r.replace("Errancia :", "Errance :")
        r = r.replace("Portal :", "Portail :")
        r = r.replace("Duración de los efectos", "Durée des effets")
        r = r.replace("daños del mejor elemento", "dommages du meilleur élément")
        r = r.replace("robo del mejor elemento", "vol du meilleur élément")
        r = r.replace("curas del mejor elemento", "soins du meilleur élément")
        r = r.replace("daños del peor elemento", "dommages du pire élément")
        r = r.replace("Resistencia a Empujones", "Résistance Poussée")
        r = r.replace("Resistencia cuerpo a cuerpo", "Résistance mêlée")
        r = r.replace("Daños cuerpo a cuerpo", "Dommages mêlée")
        r = r.replace("Daños finales", "Dommages finaux")
        r = r.replace("Daños recibidos", "Dommages subis")
        r = r.replace("Curas finales", "Soins finaux")
        r = r.replace("daños base", "dégâts de base")
        r = r.replace("de los daños infligidos", "des dommages occasionnés")
        r = r.replace("de los daños", "des dommages")
        r = r.replace("de los PV máx", "des PV max")
        r = r.replace("del nivel", "du niveau")
        r = r.replace("lanzamiento(s) por turno", "lancer(s) par tour")
        r = r.replace("turno(s) de recarga", "tour(s) de relance")
        r = r.replace("Alcance máximo", "Portée maximale")
        r = r.replace("Devuelve", "Rembourse")
        r = r.replace("Estado ", "État ")
        r = r.replace(Regex("\\bTierra\\b"), "Terre").replace(Regex("\\bAgua\\b"), "Eau")
            .replace(Regex("\\bFuego\\b"), "Feu").replace(Regex("\\bAire\\b"), "Air")
            .replace(Regex("\\bNeutral\\b"), "Neutre")
        r = r.replace(Regex("\\bdaños\\b"), "dommages").replace(Regex("\\brobo\\b"), "vol")
            .replace(Regex("\\bcuras\\b"), "soins")
        r = r.replace(Regex("\\bAtrae\\b"), "Attire").replace(Regex("\\bEmpuja\\b"), "Repousse")
            .replace(Regex("\\bAvanza\\b"), "Avance").replace(Regex("\\bRetrocede\\b"), "Recule")
        r = r.replace(Regex("\\bcasillas?\\b"), "case")
        r = r.replace(Regex("\\bResistencia\\b"), "Résistance").replace(Regex("\\bCrítico\\b"), "Critique")
            .replace(Regex("\\bErosión\\b"), "Érosion").replace(Regex("\\bVitalidad\\b"), "Vitalité")
        r = r.replace(Regex("\\bAlcance\\b"), "Portée").replace(Regex("\\bDaño\\b"), "Dommage")
            .replace(Regex("\\bPotencia\\b"), "Puissance").replace(Regex("\\bFuerza\\b"), "Force")
            .replace(Regex("\\bInteligencia\\b"), "Intelligence").replace(Regex("\\bSuerte\\b"), "Chance")
            .replace(Regex("\\bAgilidad\\b"), "Agilité").replace(Regex("\\bHuida\\b"), "Fuite")
            .replace(Regex("\\bPlacaje\\b"), "Tacle")
        r = r.replace(Regex("\\bRoba\\b"), "Vole").replace(Regex("\\bIra\\b"), "Rage")
            .replace(Regex("\\bEvolución\\b"), "Évolution")
        r = r.replace(Regex("(\\d) a (\\d)"), "$1 à $2")
        r = r.replace(Regex("^(Attire|Repousse|Avance|Recule) (\\d+) case"), "$1 de $2 case")
        return r
    }

    @JvmStatic
    fun isPortalAlias(spellId: Int): Boolean {
        return PortalRuntimeData.isPortalAlias(spellId)
    }

    @JvmStatic
    fun isSupportedSpell(spellId: Int): Boolean {
        return isPortalAlias(spellId)
    }

    @JvmStatic
    fun canCast(caster: Fighter?, spellId: Int, cell: GameCase?): Boolean {
        if (caster == null || caster.getPlayer() == null || cell == null || !isPortalAlias(spellId)) return false
        val spellClass = PortalRuntimeData.classId(spellId)
        if (!ClassOwnership.matches(caster, spellClass)) return false
        if (spellClass == ModernClassRegistry.ZOBAL) return ZobalPortalSupport.canTarget(caster, spellId, cell)
        if (spellClass == ModernClassRegistry.STEAMER) return SteamerPortalSupport.canTarget(caster, spellId, cell)
        val target = cell.getFirstFighter()
        if (spellClass == ModernClassRegistry.ZOBAL) {
            if (!ZobalPortalSupport.matchesStates(caster, spellId)) return false
            if (isZobalMaskSpell(spellId)) {
                return caster.getCell() != null && cell.getId() == caster.getCell()!!.getId()
            }
            val requiredMask = requiredZobalMask(spellId)
            if (requiredMask == -1 && !ZobalMaskManager.INSTANCE.hasAnyMask(caster,
                    ModernClassEffectRegistry.STATE_ZOBAL_INTREPIDE,
                    ModernClassEffectRegistry.STATE_ZOBAL_PLEUTRE)) return false
            if (requiredMask > 0 && !caster.haveState(requiredMask)) return false
            if ((spellId == 22001 || spellId == 22021)
                    && (target == null || target.isDead() || target.getTeam() == caster.getTeam())) return false
            if (spellId == 22011 && (caster.getCell() == null || cell.getId() != caster.getCell()!!.getId())) return false
        }
        if (spellClass == ModernClassRegistry.STEAMER) {
            if (isSteamerSummonSpell(spellId)) {
                return cell.getFighters().isEmpty() && cell.isWalkable(true)
            }
            if (spellId == 23018) {
                return SteamerTurretManager.INSTANCE.isOwnedTurret(caster, target)
            }
            if (spellId == SteamerRuntimeCatalog.COMPAS) {
                return target != null && !target.isDead() && target.getTeam() == caster.getTeam()
            }
        }
        if (spellClass == ModernClassRegistry.OUGINAK
                && caster.haveState(DofusDbFallbackCatalog.OUGINAK_BESTIAL_STATE)) {
            val first = PortalRuntimeData.rank(spellId, 1)
            if (first != null && isDefensiveOuginakSpell(first)) return false
            if (first != null && hasOffensiveEffect(first) && caster.getCell() != null
                    && PathFinding.getDistanceBetween(caster.getFight()!!.getMap(), caster.getCell()!!.getId(), cell.getId()) > 2) return false
        }
        return true
    }

    @JvmStatic
    fun isZobalMaskSpell(spellId: Int): Boolean {
        return spellId == 22009 || spellId == 22015 || spellId == 22019
    }

    @JvmStatic
    fun zobalMaskState(spellId: Int): Int {
        if (spellId == 22009) return ModernClassEffectRegistry.STATE_ZOBAL_INTREPIDE
        if (spellId == 22015) return ModernClassEffectRegistry.STATE_ZOBAL_PLEUTRE
        if (spellId == 22019) return ModernClassEffectRegistry.STATE_ZOBAL_PSYCHOPATHE
        return 0
    }

    @JvmStatic
    fun requiredZobalMask(spellId: Int): Int {
        if (spellId == 22001) return -1 // Intrépide o Pleutre.
        if (spellId == 22011) return ModernClassEffectRegistry.STATE_ZOBAL_INTREPIDE
        if (spellId == 22021) return ModernClassEffectRegistry.STATE_ZOBAL_PSYCHOPATHE
        return 0
    }

    @JvmStatic
    fun isSteamerSummonSpell(spellId: Int): Boolean {
        return spellId == 23025 || spellId == 23022 || spellId == 23041
    }

    @JvmStatic
    fun apply(fight: Fight?, caster: Fighter?, cell: GameCase?, spellId: Int, grade: Int, critical: Boolean) {
        val data = PortalRuntimeData.rank(spellId, grade)
        if (fight == null || caster == null || cell == null || data == null) return
        if (caster.getPlayer() != null && !ClassOwnership.matches(caster, data.classId)) return
        if (ZobalPortalSupport.apply(fight, caster, cell, data, critical)) return
        if (SteamerPortalSupport.apply(fight, caster, cell, data, critical)) return
        if (SteamerPortalOffense.apply(fight, caster, cell, data, critical)) return
        if (SteamerPortalSpecials.apply(fight, caster, cell, data, critical)) return

        val effectiveCell = resolvePortalProjectedCell(fight, caster, cell, data)!!
        val target = effectiveCell.getFirstFighter()
        val effects = data.effects(critical)
        val newHupperState = if (data.classId == ModernClassRegistry.HUPPERMAGE) firstElementState(effects) else 0
        val previousHupperState = existingElementState(target, newHupperState)
        val portalBonus = portalProjectionBonus(fight, caster, cell, effectiveCell)
        ACTIVE_PORTAL_PROJECTION_BONUS.set(portalBonus)

        try {
            applyClassMechanicBeforeLines(fight, caster, target, effectiveCell, data, effects)

            var conditionalSection = ""
            var shieldOrdinal = 0
            val appliedMaskLines = if (isZobalMaskSpell(data.alias)) HashSet<String>() else null
            for (raw in effects) {
                val line = canonicalLine(raw?.trim())
                if (line.isEmpty()) continue
                if (appliedMaskLines != null && !appliedMaskLines.add(line)) continue
                if ("Marée Basse :" == line || "Marée Haute :" == line) {
                    conditionalSection = line
                    continue
                }
                if (conditionalSection.isNotEmpty()) {
                    val high = PortalMechanicStateManager.INSTANCE.isSteamerHighTide(fight, caster)
                    if (("Marée Haute :" == conditionalSection && !high)
                            || ("Marée Basse :" == conditionalSection && high)) {
                        continue
                    }
                }
                if (line.startsWith("Bouclier :")) shieldOrdinal++
                applyLine(fight, caster, target, effectiveCell, data, line, critical, shieldOrdinal)
            }
            applyClassMechanicAfterLines(fight, caster, target, effectiveCell, data, effects, previousHupperState, newHupperState)
        } finally {
            ACTIVE_PORTAL_PROJECTION_BONUS.remove()
        }
    }

    private fun applyClassMechanicBeforeLines(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                                              data: PortalRuntimeData.RankData, effects: List<String>) {
        val maskState = zobalMaskState(data.alias)
        if (maskState > 0) {
            ZobalMaskManager.INSTANCE.setPortalMask(fight, caster, data.alias, maskState)
        }
        if (data.alias == 23027) {
            // Marée es el adaptation técnica que báscula el estado usado por los bajo-secciones Marée Baja / Marée Alta.
            PortalMechanicStateManager.INSTANCE.toggleSteamerTide(fight, caster)
        }
        if (data.alias == 24031 || data.alias == 24038 || data.alias == 24035) {
            PortalMechanicStateManager.INSTANCE.registerPortal(fight, caster, cell.getId())
        }
        if (data.classId == ModernClassRegistry.HUPPERMAGE && contains(effects, "Pose une rune")) {
            val elementState = firstElementState(effects)
            PortalMechanicStateManager.INSTANCE.registerRune(fight, caster, cell.getId(), elementState)
        }
        if (data.alias == 25033 || data.alias == 25038) {
            // Runification y Sobrecarga Runique consomment el red de runas después résolution de sus efectos.
            if (PortalMechanicStateManager.INSTANCE.runes(fight, caster).isNotEmpty()) {
                PortalMechanicStateManager.INSTANCE.clearRunes(fight, caster)
            }
        }
        if (data.alias == 26037 && target != null) {
            val percent = DofusDbFallbackCatalog.preyHealPercent(data.grade)
            PortalMechanicStateManager.INSTANCE.setPrey(fight, caster, target, percent)
        }
        if (data.alias == 24014) {
            val percent = extractDamageHealPercent(effects)
            PortalMechanicStateManager.INSTANCE.setHealOnDamagePercent(fight, caster, percent, 1)
        }
    }

    @JvmStatic
    fun applyLine(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase?,
                  data: PortalRuntimeData.RankData, rawLine: String, critical: Boolean, shieldOrdinal: Int) {
        val line = canonicalLine(rawLine)
        if (line.startsWith("Spécial :")) {
            applySteamerSpecial(fight, caster, target, data, line.substring("Spécial :".length).trim())
            return
        }

        var matcher = DURATION_REDUCTION.matcher(line)
        if (matcher.matches()) {
            applyDurationReduction(fight, caster, target, cell, data, parse(matcher.group(1)))
            return
        }
        matcher = PORTAL_CAST_BONUS.matcher(line)
        if (matcher.matches()) {
            PortalMechanicStateManager.INSTANCE.setPortalCastBonus(fight, caster, 1)
            return
        }
        matcher = ERRANCE_RANGE_BONUS.matcher(line)
        if (matcher.matches()) {
            PortalMechanicStateManager.INSTANCE.setErranceRangeBonus(fight, caster, parse(matcher.group(1)), 1)
            return
        }
        if (BASE_DAMAGE.matcher(line).matches() || "Croissant de Mani" == line || "Disque de Sigel" == line
                || line.startsWith("Évolutions ") || "Enlève les effets du sort" == line) return
        if (isDisplayOnlyHeading(line)) return

        matcher = RANGE.matcher(line)
        if (matcher.matches()) {
            applyNumericElemental(fight, caster, target, cell, data, matcher.group(3), matcher.group(4),
                    parse(matcher.group(1)), parse(matcher.group(2)), critical)
            return
        }
        matcher = FIXED.matcher(line)
        if (matcher.matches()) {
            applyNumericElemental(fight, caster, target, cell, data, matcher.group(2), matcher.group(3),
                    parse(matcher.group(1)), parse(matcher.group(1)), critical)
            return
        }
        matcher = BEST.matcher(line)
        if (matcher.matches()) {
            val effectId = bestElementEffect(caster, "vol" == matcher.group(3))
            val recipient = resolveNumericTarget(caster, target, matcher.group(3))
            direct(fight, caster, recipient, cell, data, effectId, parse(matcher.group(1)), parse(matcher.group(2)), critical)
            return
        }
        matcher = WORST.matcher(line)
        if (matcher.matches()) {
            val recipient = enemyTarget(caster, target)
            direct(fight, caster, recipient, cell, data, worstElementEffect(caster), parse(matcher.group(1)), parse(matcher.group(2)), critical)
            return
        }
        matcher = MOVEMENT.matcher(line)
        if (matcher.matches()) {
            if (data.alias == 22041) {
                if ("Attire" == matcher.group(1) && !caster.haveState(98)) return
                if ("Repousse" == matcher.group(1) && !caster.haveState(99)) return
            }
            applyMovement(fight, caster, target, cell, data, matcher.group(1), parse(matcher.group(2)))
            return
        }
        if ("Téléporte sur la case ciblée" == line) {
            teleport(fight, caster, cell)
            return
        }
        matcher = STATE.matcher(line)
        if (matcher.matches()) {
            val recipient = target ?: caster
            val stateId = parse(matcher.group(1))
            if (isZobalMaskSpell(data.alias) && stateId == zobalMaskState(data.alias)) return
            val duration = if (data.alias == 26037 && stateId == DofusDbFallbackCatalog.OUGINAK_PREY_STATE) -1 else 1
            applyState(fight, caster, recipient, data.alias, stateId, duration)
            return
        }
        matcher = SHIELD.matcher(line)
        if (matcher.matches()) {
            var recipient = allyTarget(caster, target)
            if (recipient == null) recipient = caster
            // Cuando Portal provee dos valores sin máscara de objetivo estructurado, la primera corresponde a sí y la segundo a otros.
            if ((recipient === caster && shieldOrdinal > 1) || (recipient !== caster && shieldOrdinal == 1 && hasMultipleShieldLines(data))) return
            recipient.addDemonisShieldLevelPercent(parse(matcher.group(1)), 1, caster, data.alias)
            return
        }
        matcher = MAX_HP_HEAL.matcher(line)
        if (matcher.matches()) {
            var recipient = allyTarget(caster, target)
            if (recipient == null) recipient = caster
            healPercentMaxHp(fight, caster, recipient, data, parse(matcher.group(1)))
            return
        }
        matcher = DAMAGE_HEAL.matcher(line)
        if (matcher.matches()) {
            PortalMechanicStateManager.INSTANCE.setHealOnDamagePercent(fight, caster, parse(matcher.group(1)), 1)
            return
        }
        matcher = PREY_HEAL.matcher(line)
        if (matcher.matches()) {
            if (target != null) PortalMechanicStateManager.INSTANCE.setPrey(fight, caster, target,
                    if (data.alias == 26037) DofusDbFallbackCatalog.preyHealPercent(data.grade) else parse(matcher.group(1)))
            return
        }
        matcher = REFUND.matcher(line)
        if (matcher.matches()) {
            direct(fight, caster, caster, caster.getCell(), data, EffectConstant.STATS_ADD_PA2, parse(matcher.group(1)), parse(matcher.group(1)), false)
            return
        }
        matcher = SPELL_COOLDOWN_REDUCTION.matcher(line)
        if (matcher.matches()) {
            // Portal nombra explícitamente Lanza-roquet y la réduction de relanza : ninguna duración ni valor suplementario no es déduite.
            LaunchedSpell.reduceCooldown(caster, 26026, parse(matcher.group(1)), 0)
            return
        }
        matcher = RAGE.matcher(line)
        if (matcher.matches()) {
            val delta = parse(matcher.group(2)) * (if ("-" == matcher.group(1)) -1 else 1)
            if (delta > 0 && (data.alias == 26034 || data.alias == 26002)) return
            addOuginakRage(fight, caster, delta)
            return
        }
        matcher = EVOLUTION.matcher(line)
        if (matcher.matches()) {
            if (target != null && SteamerTurretManager.INSTANCE.isOwnedTurret(caster, target)) {
                if ("+" == matcher.group(1)) SteamerTurretManager.INSTANCE.evolve(fight, target, parse(matcher.group(2)))
                else for (i in 0 until parse(matcher.group(2))) SteamerTurretManager.INSTANCE.downgrade(fight, target)
            }
            return
        }
        matcher = STEAL_STAT.matcher(line)
        if (matcher.matches()) {
            applyStealStat(fight, caster, target, cell, data, matcher.group(2), parse(matcher.group(1)))
            return
        }
        matcher = STAT.matcher(line)
        if (matcher.matches()) {
            if (data.alias == 22041 && "PM" == matcher.group(2) && parse(matcher.group(1)) > 0 && !caster.haveState(100)) return
            applyStat(fight, caster, target, cell, data, matcher.group(2), parse(matcher.group(1)))
            return
        }
        matcher = HP_PERCENT.matcher(line)
        if (matcher.matches()) {
            val percent = Math.max(0, Math.min(99, parse(matcher.group(1))))
            val current = Math.max(1, caster.getPdv())
            val removed = Math.min(current - 1, Math.max(0, Math.floor(current * (percent / 100.0)).toInt()))
            if (removed > 0) {
                caster.removePdv(caster, removed)
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 100, caster.getId().toString() + "", caster.getId().toString() + ",-" + removed)
            }
            return
        }
        matcher = PERCENT.matcher(line)
        if (matcher.matches()) {
            applyPercent(fight, caster, target, data, parse(matcher.group(1)), matcher.group(2))
            return
        }
        matcher = FINAL_HEAL.matcher(line)
        if (matcher.matches()) {
            val duration = if (data.alias == 24031) 3 else 1
            PortalMechanicStateManager.INSTANCE.setFinalHealPercent(fight, caster, parse(matcher.group(1)), duration)
            return
        }
        matcher = ELEMENT_RES.matcher(line)
        if (matcher.matches()) {
            applyElementResistance(fight, caster, target, cell, data, parse(matcher.group(1)), matcher.group(2))
            return
        }
        matcher = INCOMING.matcher(line)
        if (matcher.matches()) {
            PortalMechanicStateManager.INSTANCE.setIncomingMultiplier(fight, caster, parse(matcher.group(1)), 1)
            return
        }
        if ("Invoque : Masque Grimaçant" == line) {
            spawnGrimace(fight, caster, cell)
            return
        }
        if ("Invoque : Harponneuse" == line) {
            if (cell!!.getFighters().isEmpty()) SteamerTurretManager.INSTANCE.spawn(fight, caster, cell,
                    SteamerTurretManager.BUSINESS_OFFENSIVE_COURANT, "Harponneuse", SteamerTurretManager.GFX_HARPONNEUSE, data.grade)
            return
        }
        if ("Invoque : Combinaison Élémentaire" == line) {
            if (cell!!.getFighters().isEmpty()) SteamerTurretManager.INSTANCE.spawn(fight, caster, cell,
                    SteamerTurretManager.BUSINESS_DEFENSIVE, "Gardienne", SteamerTurretManager.GFX_GARDIENNE, data.grade)
            return
        }
        if ("Invoque : Rune Eau" == line) {
            if (cell!!.getFighters().isEmpty()) SteamerTurretManager.INSTANCE.spawn(fight, caster, cell,
                    SteamerTurretManager.BUSINESS_TACTICAL, "Tactirelle", SteamerTurretManager.GFX_TACTIRELLE, data.grade)
            return
        }
        if ("Invoque : Écrasement du Ronronchon" == line) {
            spawnShell(fight, caster, cell, "Écrasement du Ronronchon", ModernClassVisualRegistry.OUGINAK_ROQUET,
                    BUSINESS_OUGINAK_SUMMON, false)
            return
        }
        if ("Invoque la Lance Immortelle" == line) {
            summonSpear(fight, caster, cell)
            return
        }
        if ("Rappelle la Lance Immortelle" == line) {
            recallSpear(fight, caster)
            return
        }
        if ("Retire la Forme Bestiale" == line) {
            ModernStateProtocol.remove(fight, caster, caster, data.alias, DofusDbFallbackCatalog.OUGINAK_BESTIAL_STATE)
            ModernStateProtocol.remove(fight, caster, caster, data.alias, DofusDbFallbackCatalog.UNTACKLEABLE_STATE)
            ModernStateProtocol.remove(fight, caster, caster, data.alias, DofusDbFallbackCatalog.WEAKENED_STATE)
            PortalMechanicStateManager.INSTANCE.clearRage(fight, caster)
        }
    }

    private fun applyNumericElemental(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase?,
                                      data: PortalRuntimeData.RankData, kind: String, element: String,
                                      min: Int, max: Int, critical: Boolean) {
        var min2 = min
        var max2 = max
        val recipient = resolveNumericTarget(caster, target, kind) ?: return
        val effectId: Int
        if ("soins" == kind) effectId = 108
        else effectId = elementalEffect(element, "vol" == kind)
        if ("soins" != kind) {
            val baseBonus = currentCastBaseDamageBonus(fight, caster, target, cell, data)
            min2 += baseBonus
            max2 += baseBonus
        }
        direct(fight, caster, recipient, cell, data, effectId, min2, max2, critical)
    }

    private fun resolveNumericTarget(caster: Fighter, target: Fighter?, kind: String): Fighter? {
        if ("soins" == kind) return allyTarget(caster, target)
        return enemyTarget(caster, target)
    }

    private fun applyMovement(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase?,
                              data: PortalRuntimeData.RankData, verb: String, distance: Int) {
        if (distance <= 0) return
        if ("Avance" == verb) {
            moveToward(fight, caster, if (target == null) cell else target.getCell(), distance)
            return
        }
        if ("Recule" == verb) {
            moveAway(fight, caster, if (target == null) cell else target.getCell(), distance)
            return
        }
        if (target == null || target === caster) return
        val effectId = if ("Repousse" == verb) 5 else 6
        direct(fight, caster, target, cell, data, effectId, distance, distance, false)
    }

    private fun applyStat(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase?,
                          data: PortalRuntimeData.RankData, stat: String, value: Int) {
        var recipient = if (value < 0) enemyTarget(caster, target) else allyTarget(caster, target)
        if (recipient == null) recipient = if (value < 0) null else caster
        if (recipient == null) return
        if ("Fuite" == stat) {
            recipient.addZobalModifier(ModernClassEffectRegistry.ZOBAL_FLEE, value,
                    if (isZobalMaskSpell(data.alias)) -1 else 1, caster, data.alias)
            return
        }
        if ("Tacle" == stat) {
            recipient.addZobalModifier(ModernClassEffectRegistry.ZOBAL_TACKLE, value,
                    if (isZobalMaskSpell(data.alias)) -1 else 1, caster, data.alias)
            return
        }
        if ("Résistance Poussée" == stat) {
            PortalMechanicStateManager.INSTANCE.setPushResistance(fight, recipient, value, 1)
            return
        }
        val effectId = statEffect(stat, value >= 0)
        if (effectId <= 0) return
        val amount = Math.abs(value)
        if (isZobalMaskSpell(data.alias)) {
            directTimed(fight, caster, recipient, cell, data.alias, data.grade, effectId, amount, amount, -1, false)
        } else {
            direct(fight, caster, recipient, cell, data, effectId, amount, amount, false)
        }
    }

    private fun applyStealStat(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase?,
                               data: PortalRuntimeData.RankData, stat: String, value: Int) {
        val enemy = enemyTarget(caster, target) ?: return
        val remove = statEffect(stat, false)
        val add = statEffect(stat, true)
        if (remove > 0) direct(fight, caster, enemy, cell, data, remove, value, value, false)
        if (add > 0) direct(fight, caster, caster, caster.getCell(), data, add, value, value, false)
    }

    private fun applyPercent(fight: Fight, caster: Fighter, target: Fighter?, data: PortalRuntimeData.RankData,
                             value: Int, kind: String) {
        if ("Dommages finaux" == kind) {
            val recipient = if (value < 0) enemyTarget(caster, target) else caster
            if (recipient != null) PortalMechanicStateManager.INSTANCE.setOutgoingFinalPercent(fight, recipient, value, if (data.alias == 24031) 3 else 1)
        } else if ("Dommages mêlée" == kind) {
            PortalMechanicStateManager.INSTANCE.setMeleeDamagePercent(fight, caster, value,
                    if (isZobalMaskSpell(data.alias)) -1 else 1)
        } else if ("Résistance mêlée" == kind) {
            PortalMechanicStateManager.INSTANCE.setMeleeResistancePercent(fight, caster, Math.abs(value), 1)
        } else if ("Érosion" == kind) {
            val recipient = enemyTarget(caster, target)
            if (recipient != null) direct(fight, caster, recipient, recipient.getCell(), data, EffectConstant.STATS_ADD_ERO, Math.abs(value), Math.abs(value), false)
        } else if ("Critique" == kind) {
            val recipient = enemyTarget(caster, target)
            if (recipient != null) direct(fight, caster, recipient, recipient.getCell(), data,
                    if (value < 0) EffectConstant.STATS_REM_CC else EffectConstant.STATS_ADD_CC, Math.abs(value), Math.abs(value), false)
        } else if ("Résistance" == kind) {
            var recipient = allyTarget(caster, target)
            if (recipient == null) recipient = caster
            for (effectId in intArrayOf(EffectConstant.STATS_ADD_RP_NEU, EffectConstant.STATS_ADD_RP_TER,
                    EffectConstant.STATS_ADD_RP_FEU, EffectConstant.STATS_ADD_RP_EAU, EffectConstant.STATS_ADD_RP_AIR)) {
                direct(fight, caster, recipient, recipient.getCell(), data, effectId, Math.abs(value), Math.abs(value), false)
            }
        } else if ("Vitalité" == kind && value > 0) {
            var recipient = allyTarget(caster, target)
            if (recipient == null) recipient = caster
            direct(fight, caster, recipient, recipient.getCell(), data, EffectConstant.STATS_ADD_VITA, value, value, false)
        }
    }

    private fun applyElementResistance(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase?,
                                       data: PortalRuntimeData.RankData, value: Int, element: String) {
        var recipient = if (value < 0) enemyTarget(caster, target) else allyTarget(caster, target)
        if (recipient == null) recipient = if (value < 0) null else caster
        if (recipient == null) return
        val effectId = resistanceEffect(element, value >= 0)
        if (effectId > 0) direct(fight, caster, recipient, cell, data, effectId, Math.abs(value), Math.abs(value), false)
    }

    @JvmStatic
    fun applyState(fight: Fight?, caster: Fighter, target: Fighter?, spellId: Int, state: Int, turns: Int) {
        applyState(fight, caster, target, spellId, state, turns, false)
    }

    @JvmStatic
    fun applyState(fight: Fight?, caster: Fighter, target: Fighter?, spellId: Int, state: Int, turns: Int, dispellable: Boolean) {
        if (target == null) return
        target.setState(state, turns, caster.getId())
        target.addBuff(950, state, turns, state, -1, -1, dispellable, spellId, caster, true)
        ModernStateProtocol.send(fight!!, caster, target, spellId, state, true)
    }

    private fun healPercentMaxHp(fight: Fight, caster: Fighter, target: Fighter?, data: PortalRuntimeData.RankData, percent: Int) {
        if (target == null || percent <= 0) return
        val heal = Math.max(1, Math.round(target.getPdvMax() * (percent / 100.0)).toInt())
        direct(fight, caster, target, target.getCell(), data, 108, heal, heal, false)
    }

    private fun direct(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase?,
                       data: PortalRuntimeData.RankData, effectId: Int, min: Int, max: Int, critical: Boolean) {
        directTimed(fight, caster, target, cell, data.alias, data.grade, effectId, min, max,
                Effect.demonisModernRuntimeDuration(effectId, 1), critical)
    }

    @JvmStatic
    fun directTimed(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase?, spellId: Int, grade: Int,
                    effectId: Int, min: Int, max: Int, duration: Int, critical: Boolean) {
        if (target == null || target.isDead()) return
        var safeMin = Math.max(0, min)
        var safeMax = Math.max(safeMin, max)
        val portalBonus = ACTIVE_PORTAL_PROJECTION_BONUS.get()
        if (portalBonus != null && portalBonus > 0 && isDamageOrHealEffect(effectId)) {
            safeMin = Math.round(safeMin * (1.0 + portalBonus / 100.0)).toInt()
            safeMax = Math.round(safeMax * (1.0 + portalBonus / 100.0)).toInt()
        }
        if (effectId == 108) {
            safeMin = PortalMechanicStateManager.INSTANCE.adjustHealing(caster, safeMin)
            safeMax = PortalMechanicStateManager.INSTANCE.adjustHealing(caster, safeMax)
        }
        Effect.applyDemonisDirectEffect(fight, caster, target, cell ?: target.getCell(),
                spellId, Math.max(1, grade), effectId, safeMin, safeMax, -1, duration, critical)
    }

    private fun isDamageOrHealEffect(effectId: Int): Boolean {
        return effectId == 108 || effectId in 91..99
    }

    private fun elementalEffect(element: String, steal: Boolean): Int {
        if ("Terre" == element) return if (steal) 92 else 97
        if ("Eau" == element) return if (steal) 91 else 96
        if ("Feu" == element) return if (steal) 94 else 99
        if ("Air" == element) return if (steal) 93 else 98
        return 97
    }

    private fun bestElementEffect(caster: Fighter, steal: Boolean): Int {
        val stats = caster.getTotalStats()
        var best = stats.getEffect(EffectConstant.STATS_ADD_FORC)
        var element = "Terre"
        val chance = stats.getEffect(EffectConstant.STATS_ADD_CHAN)
        if (chance > best) {
            best = chance
            element = "Eau"
        }
        val intel = stats.getEffect(EffectConstant.STATS_ADD_INTE)
        if (intel > best) {
            best = intel
            element = "Feu"
        }
        val agi = stats.getEffect(EffectConstant.STATS_ADD_AGIL)
        if (agi > best) element = "Air"
        return elementalEffect(element, steal)
    }

    private fun worstElementEffect(caster: Fighter): Int {
        val stats = caster.getTotalStats()
        var worst = stats.getEffect(EffectConstant.STATS_ADD_FORC)
        var element = "Terre"
        val chance = stats.getEffect(EffectConstant.STATS_ADD_CHAN)
        if (chance < worst) {
            worst = chance
            element = "Eau"
        }
        val intel = stats.getEffect(EffectConstant.STATS_ADD_INTE)
        if (intel < worst) {
            worst = intel
            element = "Feu"
        }
        val agi = stats.getEffect(EffectConstant.STATS_ADD_AGIL)
        if (agi < worst) element = "Air"
        return elementalEffect(element, false)
    }

    private fun statEffect(stat: String, add: Boolean): Int {
        if ("PA" == stat) return if (add) EffectConstant.STATS_ADD_PA else EffectConstant.STATS_REM_PA
        if ("PM" == stat) return if (add) EffectConstant.STATS_ADD_PM else EffectConstant.STATS_REM_PM
        if ("Portée" == stat) return if (add) EffectConstant.STATS_ADD_PO else EffectConstant.STATS_REM_PO
        if ("Dommage" == stat) return if (add) EffectConstant.STATS_ADD_DOMA else EffectConstant.STATS_REM_DOMA
        if ("Puissance" == stat) return if (add) EffectConstant.STATS_ADD_PERDOM else EffectConstant.STATS_REM_PERDOM
        if ("Force" == stat) return if (add) EffectConstant.STATS_ADD_FORC else EffectConstant.STATS_REM_FORC
        if ("Intelligence" == stat) return if (add) EffectConstant.STATS_ADD_INTE else EffectConstant.STATS_REM_INTE
        if ("Chance" == stat) return if (add) EffectConstant.STATS_ADD_CHAN else EffectConstant.STATS_REM_CHAN
        if ("Agilité" == stat) return if (add) EffectConstant.STATS_ADD_AGIL else EffectConstant.STATS_REM_AGIL
        return -1
    }

    private fun resistanceEffect(element: String, add: Boolean): Int {
        if ("Neutre" == element) return if (add) EffectConstant.STATS_ADD_RP_NEU else EffectConstant.STATS_REM_RP_NEU
        if ("Terre" == element) return if (add) EffectConstant.STATS_ADD_RP_TER else EffectConstant.STATS_REM_RP_TER
        if ("Feu" == element) return if (add) EffectConstant.STATS_ADD_RP_FEU else EffectConstant.STATS_REM_RP_FEU
        if ("Eau" == element) return if (add) EffectConstant.STATS_ADD_RP_EAU else EffectConstant.STATS_REM_RP_EAU
        if ("Air" == element) return if (add) EffectConstant.STATS_ADD_RP_AIR else EffectConstant.STATS_REM_RP_AIR
        return -1
    }

    /**
     * Aplica los consecuencias Portal disparadas por la muerte de una invocación moderno.
     * La fiche Grimace fixe explícitamente sa relance à deux tours ; cette règle est appliquée uniquement à la disparition de la Grimace possédée.
     */
    @JvmStatic
    fun onFighterDeath(fight: Fight?, target: Fighter?) {
        if (fight == null || target == null) return
        PortalMechanicStateManager.INSTANCE.onFighterDeath(fight, target)
        ForgelanceSpearManager.INSTANCE.refresh(fight)
        if (!target.hasDemonisBusinessType(BUSINESS_GRIMACE)) return
        val owner = target.getInvocator()
        if (owner != null && !owner.isDead()) {
            LaunchedSpell.forceCooldown(owner, 22041, 2)
        }
    }

    private fun applyClassMechanicAfterLines(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                                             data: PortalRuntimeData.RankData, effects: List<String>,
                                             previousHupperState: Int, newHupperState: Int) {
        if ((data.alias == 26032 || data.alias == 26012) && target != null
                && PortalMechanicStateManager.INSTANCE.isPrey(fight, target)) {
            PortalMechanicStateManager.INSTANCE.incrementSpellBaseDamage(fight, caster, data.alias,
                    DofusDbFallbackCatalog.baseDamageBonus(data.alias, data.grade), 4, 3)
        }
        if (data.alias == 27021) {
            PortalMechanicStateManager.INSTANCE.incrementSpellBaseDamage(fight, caster, data.alias,
                    DofusDbFallbackCatalog.baseDamageBonus(data.alias, data.grade), 4, 3)
        }
        if (data.alias == 26034 && target != null && target.getTeam() == caster.getTeam()) {
            PortalMechanicStateManager.INSTANCE.markPelage(fight, caster, target)
        }
        if (data.alias == 26002 && target != null && target.getTeam() == caster.getTeam()) {
            PortalMechanicStateManager.INSTANCE.markAboiement(fight, caster, target)
        }
        if (data.alias == 27006) {
            PortalMechanicStateManager.INSTANCE.scheduleEclipse(fight, caster, cell.getId(), data.grade)
        }
        if (data.classId == ModernClassRegistry.HUPPERMAGE && data.alias != 25037
                && target != null && previousHupperState > 0 && newHupperState > 0
                && previousHupperState != newHupperState) {
            applyHupperCombination(fight, caster, target, data, previousHupperState, newHupperState)
        }
    }

    private fun currentCastBaseDamageBonus(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase?,
                                           data: PortalRuntimeData.RankData): Int {
        if (data.alias == 26032 || data.alias == 26012 || data.alias == 27021) {
            return PortalMechanicStateManager.INSTANCE.spellBaseDamageBonus(fight, caster, data.alias)
        }
        if (data.alias == 23033) {
            var evolved = 0
            for (fighter in fightersInRadius(fight, cell, 2)) {
                if (SteamerTurretManager.INSTANCE.isOwnedTurret(caster, fighter)
                        && SteamerTurretManager.INSTANCE.evolution(fight, fighter) > 1) evolved++
            }
            return evolved * DofusDbFallbackCatalog.baseDamageBonus(data.alias, data.grade)
        }
        if (data.alias == 27028) {
            var enemies = 0
            for (fighter in fightersInRadius(fight, cell, 3)) {
                if (fighter != null && !fighter.isDead() && fighter.getTeam() != caster.getTeam()) enemies++
            }
            return Math.min(4, enemies) * DofusDbFallbackCatalog.baseDamageBonus(data.alias, data.grade)
        }
        return 0
    }

    private fun applySteamerSpecial(fight: Fight, caster: Fighter, target: Fighter?,
                                    data: PortalRuntimeData.RankData, special: String) {
        if (target == null || target.isDead()) return
        if ("Armada" == special) {
            for (turret in fight.getFighters(3)) {
                if (!SteamerTurretManager.INSTANCE.isOwnedTurret(caster, turret) || !SteamerTurretManager.INSTANCE.isOffensive(turret)) continue
                val evolution = SteamerTurretManager.INSTANCE.evolution(fight, turret)
                val values = arrayOf(intArrayOf(20, 23), intArrayOf(27, 30), intArrayOf(34, 39))
                val index = Math.max(0, Math.min(2, evolution - 1))
                target.reduceDispellableEffectDurations(1)
                directTimed(fight, caster, target, target.getCell(), data.alias, data.grade,
                        bestElementEffect(caster, false), values[index][0], values[index][1], 0, false)
            }
            return
        }
        if ("Intervention" == special) {
            for (turret in fight.getFighters(3)) {
                if (!SteamerTurretManager.INSTANCE.isOwnedTurret(caster, turret) || !SteamerTurretManager.INSTANCE.isDefensive(turret)) continue
                val evolution = SteamerTurretManager.INSTANCE.evolution(fight, turret)
                val heals = intArrayOf(8, 10, 12)
                val percent = heals[Math.max(0, Math.min(2, evolution - 1))]
                healPercentMaxHp(fight, caster, target, data, percent)
                directTimed(fight, caster, target, target.getCell(), data.alias, data.grade,
                        EffectConstant.STATS_ADD_PM, 2, 2, 2, false)
            }
            return
        }
        if ("Écoutille" == special) {
            for (turret in fight.getFighters(3)) {
                if (!SteamerTurretManager.INSTANCE.isOwnedTurret(caster, turret) || !SteamerTurretManager.INSTANCE.isTactical(turret)) continue
                swapFighters(fight, turret, target)
                return
            }
            return
        }
        if ("Excavation" == special) {
            // La Foreuse no existe en el perímetro 22 hechizos Portal : la tourelle offensive disponible lleva este bajo-hechizo DofusDB.
            for (turret in fight.getFighters(3)) {
                if (!SteamerTurretManager.INSTANCE.isOwnedTurret(caster, turret) || !SteamerTurretManager.INSTANCE.isOffensive(turret)) continue
                val evolution = SteamerTurretManager.INSTANCE.evolution(fight, turret)
                val values = arrayOf(intArrayOf(30, 34), intArrayOf(34, 39))
                val index = if (evolution <= 1) 0 else 1
                directTimed(fight, caster, target, target.getCell(), data.alias, data.grade,
                        EffectConstant.EFFECTID_EROSION, 20, 20, 1, false)
                directTimed(fight, caster, target, target.getCell(), data.alias, data.grade,
                        bestElementEffect(caster, false), values[index][0], values[index][1], 0, false)
            }
            return
        }
        if ("Décompression" == special) {
            // El Bathyscaphe no existe en el perímetro 22 hechizos Portal : la tourelle défensive disponible lleva este bajo-hechizo DofusDB.
            for (turret in fight.getFighters(3)) {
                if (!SteamerTurretManager.INSTANCE.isOwnedTurret(caster, turret) || !SteamerTurretManager.INSTANCE.isDefensive(turret)) continue
                directTimed(fight, caster, target, target.getCell(), data.alias, data.grade,
                        EffectConstant.STATS_ADD_PA, 2, 2, 2, false)
                target.addDemonisShieldLevelPercent(150, 2, caster, data.alias)
            }
            return
        }
        if ("Mortier" == special) {
            // El Chalutier no existe en el perímetro 22 hechizos Portal : la tourelle táctica disponible lleva este bajo-hechizo DofusDB.
            for (turret in fight.getFighters(3)) {
                if (!SteamerTurretManager.INSTANCE.isOwnedTurret(caster, turret) || !SteamerTurretManager.INSTANCE.isTactical(turret)) continue
                val evolution = SteamerTurretManager.INSTANCE.evolution(fight, turret)
                val values = arrayOf(intArrayOf(19, 23), intArrayOf(24, 28))
                val index = if (evolution <= 1) 0 else 1
                directTimed(fight, caster, target, target.getCell(), data.alias, data.grade,
                        bestElementEffect(caster, true), values[index][0], values[index][1], 0, false)
                directTimed(fight, caster, target, target.getCell(), data.alias, data.grade,
                        EffectConstant.STATS_REM_PM, 2, 2, 1, false)
            }
            return
        }
    }

    private fun applyDurationReduction(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase?,
                                       data: PortalRuntimeData.RankData, amount: Int) {
        if (amount <= 0) return
        if (data.alias == 25037) {
            val enemy = enemyTarget(caster, target)
            if (enemy != null) enemy.reduceDispellableEffectDurations(amount)
            return
        }
        if (data.alias == 27036) {
            for (fighter in fightersInRadius(fight, cell, 2)) {
                if (fighter != null && !fighter.isDead() && fighter.getTeam() != caster.getTeam()) {
                    fighter.reduceDispellableEffectDurations(amount)
                }
            }
        }
    }

    private fun applyHupperCombination(fight: Fight, caster: Fighter, target: Fighter,
                                       data: PortalRuntimeData.RankData, firstState: Int, secondState: Int) {
        val combo = DofusDbFallbackCatalog.hupperCombination(firstState, secondState) ?: return
        directTimed(fight, caster, caster, caster.getCell(), data.alias, data.grade,
                EffectConstant.STATS_ADD_PERDOM, 50, 50, 2, false)
        when (combo.targetEffect) {
            DofusDbFallbackCatalog.HupperCombination.FLEE ->
                target.addZobalModifier(ModernClassEffectRegistry.ZOBAL_FLEE, combo.targetValue, 1, caster, data.alias)
            DofusDbFallbackCatalog.HupperCombination.AP ->
                directTimed(fight, caster, target, target.getCell(), data.alias, data.grade,
                        EffectConstant.STATS_REM_PA, Math.abs(combo.targetValue), Math.abs(combo.targetValue), 1, false)
            DofusDbFallbackCatalog.HupperCombination.MP ->
                directTimed(fight, caster, target, target.getCell(), data.alias, data.grade,
                        EffectConstant.STATS_REM_PM, Math.abs(combo.targetValue), Math.abs(combo.targetValue), 1, false)
            DofusDbFallbackCatalog.HupperCombination.RANGE -> {
                directTimed(fight, caster, target, target.getCell(), data.alias, data.grade,
                        EffectConstant.STATS_REM_PO, Math.abs(combo.targetValue), Math.abs(combo.targetValue), 1, false)
                directTimed(fight, caster, caster, caster.getCell(), data.alias, data.grade,
                        EffectConstant.STATS_ADD_PO, Math.abs(combo.targetValue), Math.abs(combo.targetValue), 1, false)
            }
            DofusDbFallbackCatalog.HupperCombination.OUTGOING_FINAL ->
                PortalMechanicStateManager.INSTANCE.setOutgoingFinalPercent(fight, target, combo.targetValue, 1)
            DofusDbFallbackCatalog.HupperCombination.INCOMING_MULTIPLIER ->
                PortalMechanicStateManager.INSTANCE.setIncomingMultiplier(fight, target, combo.targetValue, 1)
            else -> {
            }
        }
        ModernStateProtocol.remove(fight, caster, target, data.alias, firstState)
        ModernStateProtocol.remove(fight, caster, target, data.alias, secondState)
    }

    @JvmStatic
    fun addOuginakRage(fight: Fight?, caster: Fighter?, delta: Int) {
        OuginakRuntimeCatalog.addRage(fight, caster, delta)
    }

    @JvmStatic
    fun onTurnStart(fight: Fight?, caster: Fighter?) {
        if (fight == null || caster == null || caster.isDead()) return
        ForgelanceSpearManager.INSTANCE.refresh(fight)
        val pending = PortalMechanicStateManager.INSTANCE.consumeDueEclipse(fight, caster)
        if (pending != null) ForgelancePortalRuntime.resolveEclipse(fight, caster, pending)
    }

    private fun resolveEclipse(fight: Fight, caster: Fighter, pending: PortalMechanicStateManager.PendingEclipse) {
        val center = fight.getMap().getCase(pending.cellId) ?: return
        val parent = PortalRuntimeData.rank(27006, pending.grade) ?: return
        if (caster.getCell() != null && caster.getCell()!!.getId() == center.getId()) {
            for (fighter in fightersInRadius(fight, center, 3)) {
                if (fighter == null || fighter.isDead()) continue
                if (fighter.getTeam() == caster.getTeam()) fighter.addDemonisShieldLevelPercent(400, 1, caster, 27006)
                else applyState(fight, caster, fighter, 27006, DofusDbFallbackCatalog.FORGELANCE_GRAVITY_STATE, 1)
            }
            recallSpear(fight, caster)
            LaunchedSpell.reduceCooldown(caster, 27006, 1, 0)
        } else {
            for (fighter in fightersInRadius(fight, center, 3)) {
                if (fighter != null && !fighter.isDead() && fighter.getTeam() != caster.getTeam()) {
                    directTimed(fight, caster, fighter, fighter.getCell(), 27006, pending.grade,
                            bestElementEffect(caster, false), DofusDbFallbackCatalog.eclipseDamageMin(pending.grade),
                            DofusDbFallbackCatalog.eclipseDamageMax(pending.grade), 0, false)
                }
            }
            if (center.getFighters().isEmpty()) summonSpear(fight, caster, center)
        }
    }

    private fun resolvePortalProjectedCell(fight: Fight?, caster: Fighter?, selected: GameCase?,
                                           data: PortalRuntimeData.RankData?): GameCase? {
        if (fight == null || caster == null || selected == null || data == null || data.classId != ModernClassRegistry.ELIOTROPE) return selected
        if (data.alias == 24031 || data.alias == 24038 || data.alias == 24035) return selected
        val exitId = PortalMechanicStateManager.INSTANCE.portalExitCell(fight, caster, selected.getId())
        if (exitId < 0) return selected
        val exit = fight.getMap().getCase(exitId)
        return exit ?: selected
    }

    private fun portalProjectionBonus(fight: Fight?, caster: Fighter?, selected: GameCase?, effective: GameCase?): Int {
        if (fight == null || caster == null || selected == null || effective == null || selected.getId() == effective.getId()) return 0
        val distance = PathFinding.getDistanceBetween(fight.getMap(), selected.getId(), effective.getId())
        return Math.max(0, distance * 2)
    }

    private fun existingElementState(target: Fighter?, except: Int): Int {
        if (target == null) return 0
        for (state in intArrayOf(DofusDbFallbackCatalog.HUPPER_FIRE_STATE, DofusDbFallbackCatalog.HUPPER_WATER_STATE,
                DofusDbFallbackCatalog.HUPPER_EARTH_STATE, DofusDbFallbackCatalog.HUPPER_AIR_STATE)) {
            if (state != except && target.haveState(state)) return state
        }
        return 0
    }

    @JvmStatic
    fun fightersInRadius(fight: Fight?, center: GameCase?, radius: Int): MutableList<Fighter> {
        val values = ArrayList<Fighter>()
        if (fight == null || center == null) return values
        for (fighter in fight.getFighters(3)) {
            if (fighter == null || fighter.getCell() == null) continue
            if (PathFinding.getDistanceBetween(fight.getMap(), center.getId(), fighter.getCell()!!.getId()) <= radius) values.add(fighter)
        }
        return values
    }

    @JvmStatic
    fun swapFighters(fight: Fight?, first: Fighter?, second: Fighter?) {
        if (fight == null || first == null || second == null || first.getCell() == null || second.getCell() == null || first === second) return
        if (ModernMovementPolicy.immovable(first) || ModernMovementPolicy.immovable(second)) return
        val a = first.getCell()
        val b = second.getCell()
        a!!.removeFighter(first)
        b!!.removeFighter(second)
        first.setCell(b)
        second.setCell(a)
        b.addFighter(first)
        a.addFighter(second)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 4, first.getId().toString() + "", first.getId().toString() + "," + b.getId())
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 4, second.getId().toString() + "", second.getId().toString() + "," + a.getId())
    }

    private fun enemyTarget(caster: Fighter, target: Fighter?): Fighter? {
        return if (target != null && !target.isDead() && target.getTeam() != caster.getTeam()) target else null
    }

    private fun allyTarget(caster: Fighter, target: Fighter?): Fighter? {
        if (target == null) return caster
        return if (!target.isDead() && target.getTeam() == caster.getTeam()) target else null
    }

    @JvmStatic
    fun moveToward(fight: Fight?, mover: Fighter?, destination: GameCase?, distance: Int) {
        if (fight == null || mover == null || mover.getCell() == null || destination == null || distance <= 0) return
        val available = Math.min(distance, PathFinding.getDistanceBetween(fight.getMap(), mover.getCell()!!.getId(), destination.getId()))
        val cellId = PathFinding.newCaseAfterPush(fight, mover.getCell()!!, destination, Math.max(0, available - 1))
        if (cellId > 0) teleport(fight, mover, fight.getMap().getCase(cellId))
    }

    private fun moveAway(fight: Fight, mover: Fighter, origin: GameCase?, distance: Int) {
        if (mover.getCell() == null || origin == null || distance <= 0) return
        Effect.applyDemonisDirectEffect(fight, mover, mover, origin, 0, 1, 5, distance, distance, -1, 0, false)
    }

    @JvmStatic
    fun teleport(fight: Fight?, fighter: Fighter?, destination: GameCase?): Boolean {
        if (ModernMovementPolicy.immovable(fighter)) return false
        if (fight == null || fighter == null || destination == null || !destination.isWalkable(true)
                || (!destination.getFighters().isEmpty() && destination.getFirstFighter() !== fighter)) return false
        if (fighter.getCell() == null || fighter.getCell()!!.getId() == destination.getId()) return false
        fighter.getCell()!!.removeFighter(fighter)
        fighter.setCell(destination)
        destination.addFighter(fighter)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 4, fighter.getId().toString() + "", fighter.getId().toString() + "," + destination.getId())
        return true
    }

    @JvmStatic
    fun spawnShell(fight: Fight?, owner: Fighter?, cell: GameCase?, name: String, gfxId: Int,
                   businessType: String, controllable: Boolean): Fighter? {
        val learned = if (owner == null || owner.getPlayer() == null) null
        else owner.getPlayer()!!.getSortStatBySortIfHas(26026)
        return spawnShell(fight, owner, cell, name, gfxId, businessType, controllable,
                learned?.level ?: 1)
    }

    @JvmStatic
    fun spawnShell(fight: Fight?, owner: Fighter?, cell: GameCase?, name: String, gfxId: Int,
                   businessType: String, controllable: Boolean, summonRank: Int): Fighter? {
        if (fight == null || owner == null || owner.getPlayer() == null || cell == null || !cell.getFighters().isEmpty()) return null
        val template = World.world.getMonstre(SHELL_TEMPLATE_ID)
        if (template == null) throw IllegalStateException("Template de coque Demonis 440 absent.")
        val sourceGrade = template.getGrade(1)
        if (sourceGrade == null) throw IllegalStateException("Aucun rang pour la coque Demonis 440.")
        val roquet = controllable && OuginakRuntimeCatalog.BUSINESS_ROQUET == businessType
        val grade = if (roquet) OuginakSummonData.create(template, owner, summonRank)
        else sourceGrade.getCopyWithIndependentSpells()
        grade.setInFightID(fight.getNextLowerFighterGuid())
        if (!roquet) grade.modifStatByInvocator(owner)
        grade.spells.clear()
        if (roquet) RoquetSpellGrade.prepare(grade, summonRank)
        val summon: Fighter?
        if (controllable) {
            summon = if (roquet) ModernInvocationControl.createSourceDefined(fight, owner, grade, name, gfxId, businessType)
            else ModernInvocationControl.create(fight, owner, grade, name, gfxId, businessType)
            if (roquet) RoquetSpellGrade.actionBudget(summon, summonRank)
        } else {
            val proxy = Player(fight.getSigIDFighter(), grade, owner)
            proxy.setName(name)
            proxy.setFight(fight)
            summon = Fighter(fight, proxy)
            summon.setControllable(false)
            summon.setTeam(owner.getTeam())
            summon.setInvocator(owner)
            summon.setDemonisBusinessType(businessType)
            summon.setVisualGfxId(gfxId)
        }
        summon.setCell(cell)
        cell.addFighter(summon)
        summon.fullPdv()
        if (controllable) {
            val ownerIndex = fight.getOrderPlaying().indexOf(owner)
            if (ownerIndex >= 0) fight.getOrderPlaying().add(ownerIndex + 1, summon)
        }
        fight.addFighterInTeam(summon, owner.getTeam())
        owner.nbrInvoc++
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 181, owner.getId().toString() + "", summon.getGmPacket('+', true).substring(3))
        if (controllable) {
            // Same lanzador sequencer: crea the sprite before rebuilding the timeline.
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 999, owner.getId().toString() + "", fight.getGTL())
        }
        return summon
    }

    private fun spawnGrimace(fight: Fight, caster: Fighter, cell: GameCase?) {
        val existing = findOwnedBusiness(fight, caster, BUSINESS_GRIMACE)
        if (existing != null && !existing.isDead()) {
            teleport(fight, existing, cell)
            return
        }
        spawnShell(fight, caster, cell, "Masque Grimaçant", ModernClassVisualRegistry.ZOBAL_GRIMACING_MASK,
                BUSINESS_GRIMACE, true)
    }

    private fun summonSpear(fight: Fight, caster: Fighter, requested: GameCase?) {
        val existing = findOwnedBusiness(fight, caster, BUSINESS_FORGELANCE_SPEAR)
        if (existing != null && !existing.isDead()) return
        var cell = requested
        if (cell == null || !cell.getFighters().isEmpty()) cell = nearestFreeCell(fight, caster.getCell())
        if (cell != null) spawnShell(fight, caster, cell, "Lance Immortelle", ModernClassVisualRegistry.FORGELANCE_SPEAR_DEMONIS,
                BUSINESS_FORGELANCE_SPEAR, false)
    }

    private fun recallSpear(fight: Fight, caster: Fighter) {
        val spear = findOwnedBusiness(fight, caster, BUSINESS_FORGELANCE_SPEAR)
        if (spear == null || spear.isDead()) return
        spear.setPdv(0)
        fight.onFighterDie(spear, caster)
    }

    @JvmStatic
    fun findOwnedBusiness(fight: Fight?, owner: Fighter?, businessType: String): Fighter? {
        if (fight == null || owner == null) return null
        for (fighter in fight.getFighters(3)) {
            if (fighter == null || fighter.isDead() || fighter.getInvocator() == null) continue
            if (fighter.getInvocator()!!.getId() == owner.getId() && businessType == fighter.getDemonisBusinessType()) return fighter
        }
        return null
    }

    @JvmStatic
    fun nearestFreeCell(fight: Fight?, origin: GameCase?): GameCase? {
        if (fight == null || origin == null) return null
        for (radius in 1..2) {
            for (candidate in fight.getMap().getCases()) {
                if (candidate == null || !candidate.isWalkable(true) || !candidate.getFighters().isEmpty()) continue
                if (PathFinding.getDistanceBetween(fight.getMap(), origin.getId(), candidate.getId()) == radius) return candidate
            }
        }
        return null
    }

    private fun firstElementState(effects: List<String>): Int {
        for (line in effects) {
            val matcher = STATE.matcher(canonicalLine(line))
            if (!matcher.matches()) continue
            val state = parse(matcher.group(1))
            if (state == 290 || state == 291 || state == 292 || state == 293) return state
        }
        return 0
    }

    private fun extractDamageHealPercent(effects: List<String>): Int {
        for (line in effects) {
            val matcher = DAMAGE_HEAL.matcher(canonicalLine(line))
            if (matcher.matches()) return parse(matcher.group(1))
        }
        return 0
    }

    private fun hasMultipleShieldLines(data: PortalRuntimeData.RankData): Boolean {
        var count = 0
        for (line in data.normalEffects) if (canonicalLine(line).startsWith("Bouclier :")) count++
        return count > 1
    }

    private fun contains(values: List<String>, exact: String): Boolean {
        for (value in values) if (exact == canonicalLine(value)) return true
        return false
    }

    /**
     * Clase una línea Portal para los self-tests sin ejecutar de combate.
     * Una referencia oficio no détaillée por los seis páginas physiques queda explícitamente signalée al lugar de ser interprétée arbitrairement.
     */
    @JvmStatic
    fun classifyPortalLine(line: String?): String {
        var line2 = line
        if (line2 == null || line2.trim().isEmpty()) return "EMPTY"
        line2 = canonicalLine(line2.trim())
        if ("Marée Basse :" == line2 || "Marée Haute :" == line2) return "CONDITIONAL_HEADING"
        if (RANGE.matcher(line2).matches() || FIXED.matcher(line2).matches() || BEST.matcher(line2).matches()
                || WORST.matcher(line2).matches()) return "NUMERIC"
        if (MOVEMENT.matcher(line2).matches() || "Téléporte sur la case ciblée" == line2) return "MOVEMENT"
        if (STATE.matcher(line2).matches()) return "STATE"
        if (SHIELD.matcher(line2).matches()) return "SHIELD"
        if (MAX_HP_HEAL.matcher(line2).matches() || DAMAGE_HEAL.matcher(line2).matches()
                || PREY_HEAL.matcher(line2).matches()) return "HEAL"
        if (REFUND.matcher(line2).matches()) return "AP_REFUND"
        if (SPELL_COOLDOWN_REDUCTION.matcher(line2).matches()) return "COOLDOWN"
        if (RAGE.matcher(line2).matches()) return "RAGE"
        if (EVOLUTION.matcher(line2).matches()) return "EVOLUTION"
        if (STEAL_STAT.matcher(line2).matches() || STAT.matcher(line2).matches()) return "STAT"
        if (HP_PERCENT.matcher(line2).matches()) return "HP_PERCENT"
        if (FINAL_HEAL.matcher(line2).matches()) return "DOFUSDB_FALLBACK"
        if (PERCENT.matcher(line2).matches() || ELEMENT_RES.matcher(line2).matches() || INCOMING.matcher(line2).matches())
            return "PERCENT_OR_RESISTANCE"
        if ("Invoque : Masque Grimaçant" == line2 || "Invoque : Harponneuse" == line2
                || "Invoque : Combinaison Élémentaire" == line2 || "Invoque : Rune Eau" == line2
                || "Invoque : Écrasement du Ronronchon" == line2 || "Invoque la Lance Immortelle" == line2
                || "Rappelle la Lance Immortelle" == line2) return "SUMMON_OR_SPEAR"
        if ("Retire la Forme Bestiale" == line2) return "CLASS_STATE"
        if ("Pose une rune" == line2 || line2.startsWith("Pose un portail")) return "CLASS_MECHANIC"
        if (line2.startsWith("Spécial :") || line2.startsWith("Évolutions ") || line2.endsWith("dégâts de base")
                || line2.startsWith("Portail :") || line2.startsWith("Errance :") || line2.startsWith("Grimace :")
                || "Enlève les effets du sort" == line2 || "Croissant de Mani" == line2
                || "Disque de Sigel" == line2) return "DOFUSDB_FALLBACK"
        if (line2.startsWith("Durée des effets :")) return "LOGICAL_OR_DOFUSDB_FALLBACK"
        if (isDisplayOnlyHeading(line2)) return "CLASS_MECHANIC"
        return "UNCLASSIFIED"
    }

    private fun isDisplayOnlyHeading(line: String): Boolean {
        return line.startsWith("Spécial :") || line.startsWith("Évolutions ")
                || line.endsWith("dégâts de base") || line.startsWith("Durée des effets :")
                || line.startsWith("Portail :") || line.startsWith("Errance :")
                || line.startsWith("Grimace :")
                || "Pose une rune" == line || line.startsWith("Pose un portail")
                || "Enlève les effets du sort" == line || "Croissant de Mani" == line
                || "Disque de Sigel" == line
    }

    private fun hasOffensiveEffect(data: PortalRuntimeData.RankData?): Boolean {
        if (data == null) return false
        for (line in data.normalEffects) {
            val canon = canonicalLine(line)
            if (RANGE.matcher(canon).matches() || FIXED.matcher(canon).matches() || BEST.matcher(canon).matches()
                    || WORST.matcher(canon).matches()) return true
        }
        return false
    }

    private fun isDefensiveOuginakSpell(data: PortalRuntimeData.RankData?): Boolean {
        if (data == null) return false
        if (hasOffensiveEffect(data)) return false
        return data.alias == 26034 || data.alias == 26002
    }

    private fun parse(value: String): Int {
        return Integer.parseInt(value.trim())
    }
}
