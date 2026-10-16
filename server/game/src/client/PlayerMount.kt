package client

import common.Formulas
import common.SocketManager
import feature.modernclass.ModernClassRegistry
import game.action.ExchangeAction
import game.world.World
import java.util.*
import java.util.concurrent.TimeUnit
import kernel.Config
import kernel.Constant
import util.TimerWaiter

// Trasladado de `Player` en el sprint S05b: extensiones con el cuerpo original (ver `tools/audit/s05b`).

/**
 * MountPark *
 */
fun Player.openMountPark() {
    if (this.getDeshonor() >= 5) {
        SocketManager.GAME_SEND_Im_PACKET(this, "183")
        return
    }
    if (this.getGuildMember() != null && this.curMap!!.getMountPark()!!.guild != null) {
        if (this.curMap!!.getMountPark()!!.guild!!.id == this.getGuildMember()?.guild?.id) {
            if (this.getGuildMember()?.canDo(Constant.G_USEENCLOS) != true) {
                SocketManager.GAME_SEND_Im_PACKET(this, "1101")
                return
            }
        }
    }

    val mountPark = this.curMap!!.getMountPark()
    this.setExchangeAction(ExchangeAction(ExchangeAction.IN_MOUNTPARK, mountPark))
    this.away = true
    val packet = StringBuilder()
    if (mountPark!!.etable.size > 0) {
        for (mount in mountPark.etable) {
            if (mount == null || mount.getSize() == 50) continue
            if (!packet.toString().isEmpty()) packet.append(";")
            if (mount.getOwner() == this.getId()) packet.append(mount.parse())
        }
    }

    packet.append("~")
    if (mountPark.getListOfRaising().size > 0) {
        var first1 = false
        for (id in mountPark.getListOfRaising()) {
            val mount = World.world.getMountById(id)
            if (mount == null) continue
            if (mount.getOwner() == this.getId()) {
                if (first1)
                    packet.append(";")
                packet.append(mount.parse())
                first1 = true
                continue
            }
            if (getGuildMember() != null) {
                if (getGuildMember()?.canDo(Constant.G_OTHDINDE) == true && mountPark.owner != -1 && mountPark.guild != null) {
                    if (mountPark.guild!!.id == this.getGuild()!!.id) {
                        if (first1) packet.append(";")
                        packet.append(mount.parse())
                        first1 = true
                    }
                }
            }
        }
    }

    SocketManager.GAME_SEND_ECK_PACKET(this, 16, packet.toString())
    TimerWaiter.addNext({ mountPark.etable.stream().filter { mount -> mount != null && mount.getSize() == 50 && mount.getOwner() == this.getId() }.forEach { mount -> SocketManager.GAME_SEND_Ee_PACKET_WAIT(this, '~', mount.parse()) } }, 500, TimeUnit.MILLISECONDS)
}

fun Player.toogleOnMount() {
    val _mount = this._mount ?: return
    if (_mount == null || this.isMorph() || this.getLevel() < 60)
        return
    if (Config.INSTANCE.subscription) {
        SocketManager.GAME_SEND_Im_PACKET(this, "1115")
        return
    }
    if (ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe()) != this.getGfxId())
        return
    if (this.getInHouse() != null) {
        SocketManager.GAME_SEND_Im_PACKET(this, "1117")
        return
    }
    if (!_onMount && _mount.isMontable() == 0) {
        SocketManager.GAME_SEND_Re_PACKET(this, "Er", null)
        return
    }

    if (!_onMount && _mount.getEnergy() < Formulas.calculEnergieLooseForToogleMount(_mount.getFatigue())) {
        SocketManager.GAME_SEND_Im_PACKET(this, "1113")
        return
    }

    if (!_onMount) {
        val EnergyoLose = _mount.getEnergy()
                - Formulas.calculEnergieLooseForToogleMount(_mount.getFatigue())
        _mount.setEnergy(EnergyoLose)
    }

    _onMount = !_onMount
    val obj = getObjetByPos(Constant.ITEM_POS_FAMILIER)
    if (_onMount && obj != null) {
        obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
        SocketManager.GAME_SEND_OBJET_MOVE_PACKET(this, obj)
    }

    if (_mount.getEnergy() <= 0) {
        _mount.setEnergy(0)
        SocketManager.GAME_SEND_Im_PACKET(this, "1114")
        return
    }
    //Se envían los paquetes
    if (getFight() != null && getFight().getState() == 2) {
        // Posicionamiento snapshots oculto HP, unlike derived PA/PM/statistics.
        // Reconcile after native mount/mascota cambios, before publishing GM/Como.
        refreshStats()
        getFight().getFighterByPerso(this)!!.refreshPlacementLife(this)
        SocketManager.GAME_SEND_ALTER_FIGHTER_MOUNT(getFight(), getFight().getFighterByPerso(this)!!, getId(), getFight().getTeamId(getId()), getFight().getOtherTeamId(getId()))
    } else {
        SocketManager.GAME_SEND_ALTER_GM_PACKET(curMap!!, this)
    }
    SocketManager.GAME_SEND_Re_PACKET(this, "+", _mount)
    SocketManager.GAME_SEND_Rr_PACKET(this,if (_onMount) "+" else "-")
    SocketManager.GAME_SEND_STATS_PACKET(this)
    if(_mount.getColor()==92)SocketManager.GAME_SEND_SPELL_LIST(this)
}

fun Player.parsecolortomount(): String {
    var color1 = this.getColor1()
    var color2 = this.getColor2()
    var color3 = this.getColor3()
    if (this.getObjetByPos(Constant.ITEM_POS_MALEDICTION) != null)
        if (this.getObjetByPos(Constant.ITEM_POS_MALEDICTION)!!.getTemplate().getId() == 10838) {
            color1 = 16342021
            color2 = 16342021
            color3 = 16342021
        }
    return (if (color1 == -1) "" else java.lang.Integer.toHexString(color1)) + "," + (if (color2 == -1) "" else java.lang.Integer.toHexString(color2)) + "," + (if (color3 == -1) "" else java.lang.Integer.toHexString(color3))
}
