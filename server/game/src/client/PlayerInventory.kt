package client

import `object`.GameObject
import client.other.Stats
import common.SocketManager
import database.Database
import fight.spells.EffectConstant
import game.world.World
import java.util.*
import java.util.regex.Pattern
import kernel.Config
import kernel.Constant
import org.apache.commons.lang3.ArrayUtils

// Trasladado de `Player` en el sprint S05b: extensiones con el cuerpo original (ver `tools/audit/s05b`).

fun Player.parseInventoryShortcutsToDB(): String {
    val sb = StringBuilder()
    for (e in _inventoryShortcuts.entries) {
        if (sb.length > 0) sb.append(",")
        sb.append(e.key).append(":").append(e.value)
    }
    return sb.toString()
}

fun Player.parseInventoryShortcuts(s: String?) {
    _inventoryShortcuts.clear()
    if (s == null || s.isEmpty()) return
    for (pair in java.util.regex.Pattern.compile(",").split(s)) {
        val kv = java.util.regex.Pattern.compile(":").split(pair)
        if (kv.size == 2) {
            try {
                _inventoryShortcuts.put((kv[0]).toInt(), (kv[1]).toLong())
            } catch (ignored: NumberFormatException) {}
        }
    }
}

/**
 * Construye los paquetes OrA a enviar al cliente al login para restaurar la
 * shortcut bar d'items. Format : `OrA<pos>;<templateID>;<compressedEffects>`
 * (cf. InventoryShortcutItem lado cliente).
 * Las entradas cuyo objeto ya no existe en el inventario su silencieusement
 * filtrées (el objeto a puede-ser sido destruye/vendido desde).
 */
fun Player.parseInventoryShortcutsListPacket(): String {
    val sb = StringBuilder()
    var first = true
    for (e in _inventoryShortcuts.entries) {
        // Negative references are native QuickSet slots, never inventario GUIDs.
        if (e.value >= -10 && e.value <= -1) {
            val slot = (-e.value - 1)
            if (World.world.getSetByPersoIDandNB(getId().toInt(), slot.toInt()) == null) continue
            if (!first) sb.append("|")
            sb.append("OrA").append(e.key).append(";").append(e.value).append(";QS")
            first = false
            continue
        }
        val obj = this.getItems().get(e.value)
        if (obj == null) continue
        if (!first) sb.append("|")
        sb.append("OrA").append(e.key)
          .append(";").append(obj.getTemplate().getId())
          .append(";").append(obj.parseStatsString())
        first = false
    }
    return sb.toString()
}

fun Player.getPodUsed(): Int {
    var pod = 0
    for (entry in objects.entries) {
        pod += entry.value.getTemplate().getPod() * entry.value.getQuantity()
    }

    pod += parseStoreItemsListPods()
    return pod
}

fun Player.getMaxPod(): Int {
    var total = Stats(false, null)
    total = Stats.cumulStat(total, this.getStats())
    total = Stats.cumulStat(total, this.getStuffStats())
    total = Stats.cumulStat(total, this.getDonsStats())
    var pods = total.getEffect(EffectConstant.STATS_ADD_PODS)
    pods += total.getEffect(EffectConstant.STATS_ADD_FORC) * 15
    for (SM in _metiers.values) {
        pods += SM.get_lvl() * Config.INSTANCE.RATE_JOB
        if (SM.get_lvl() == 100)
            pods += 1000
    }
    if (pods < 1000)
        pods = 1000
    return pods+5000
}

fun Player.parseObjetsToDB(): String {
    val str = StringBuilder()
    if (objects.isEmpty())
        return ""
    for (entry in objects.entries) {
        val obj = entry.value
        if (obj == null)
            continue
        str.append(obj.getGuid()).append("|")
    }

    return str.toString()
}

fun Player.addObjet(newObj: GameObject, stackIfSimilar: Boolean): Boolean {
    return synchronized(this) {
        if(stackIfSimilar) {
            // No sobria eso.
            if(newObj.getPosition() != -1 && this.getObjetByPos(newObj.getPosition()) != null)
                newObj.setPosition(-1)
            for (entry in objects.entries) {
                val obj = entry.value
                if (World.world.getConditionManager().stackIfSimilar2(obj, newObj, stackIfSimilar)) {
                    obj.setQuantity(obj.getQuantity() + newObj.getQuantity()) //Se añade QUA objeto a la quantitê de el objeto existant
                    if (isOnline)
                        SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, obj)
                    Database.getStatics().objectData.update(obj)
                    return false
                }
            }
        }

        if(newObj.getGuid() == -1.toLong())
            newObj.setId()
        objects.put(newObj.getGuid(), newObj)
        Database.getStatics().playerData.update(this)
        SocketManager.GAME_SEND_OAKO_PACKET(this, newObj)
        return true

    }
}

fun Player.addObjet(newObj: GameObject) {
    return synchronized(this) {
        objects.put(newObj.getGuid(), newObj)
        Database.getStatics().playerData.updateInventory(this)
        SocketManager.GAME_SEND_OAKO_PACKET(this, newObj)

    }
}

fun Player.addObject(newObj: GameObject, display: Boolean) {
    return synchronized(this) {
        this.objects.put(newObj.getGuid(), newObj)
        if(display) {
            SocketManager.GAME_SEND_OAKO_PACKET(this, newObj)
        }

    }
}

fun Player.parseItemToASK(): String {

    val str = StringBuilder()
    if (objects.isEmpty())
        return ""
    for (obj in objects.values) {
        str.append(obj.parseItem())
    }
    return str.toString()
}

fun Player.parseItemEquippedToASK(): String {
    val equipedObject = this.getEquippedObjects()
    val str = StringBuilder()
    if (equipedObject.isEmpty())
        return ""
    for (obj in equipedObject) {
        str.append(obj.parseItem())
    }
    return str.toString()
}

fun Player.getItemsIDSplitByChar(splitter: String): String {
    val str = StringBuilder()
    if (objects.isEmpty())
        return ""
    for (entry in objects.keys) {
        if (str.length != 0)
            str.append(splitter)
        str.append(entry)
    }

    return str.toString()
}

fun Player.sellItem(guid: Long, qua: Int) {
        var qua = qua
    if(feature.frigost.quests.QuestPersonalItems.personal(this.getItems().get(guid)))return
    if (qua <= 0)
        return

    if (objects.get(guid)!!.getQuantity() < qua)//Si él a menos de objeto que este que se quiere Del
        qua = objects.get(guid)!!.getQuantity()
    val prix = qua * (objects.get(guid)!!.getTemplate().getPrice() / 10) //Cálculo del precio de venta (precio de compra/10)
    val newQua = objects.get(guid)!!.getQuantity() - qua
    if (newQua <= 0)//No debería ser <0, se ya no hay objeto después la venta
    {
        objects.remove(guid)
        World.world.removeGameObject(guid)
        Database.getStatics().objectData.delete(guid)
        SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, guid)
    } else
    //Se queda de objetos después la venta
    {
        objects.get(guid)!!.setQuantity(newQua)
        SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, objects.get(guid)!!)
    }
    kamas = kamas + prix
    SocketManager.GAME_SEND_STATS_PACKET(this)
    SocketManager.GAME_SEND_Ow_PACKET(this)
    SocketManager.GAME_SEND_ESK_PACKEt(this)
}

fun Player.removeItem(guid: Long) {
    return synchronized(this) {
        objects.remove(guid)

    }
}

fun Player.removeItem(guid: Long, nombre: Int, send: Boolean, deleteFromWorld: Boolean) {
    return synchronized(this) {
                var nombre = nombre
        val obj = objects.get(guid)
        if(obj == null) return
        if (nombre > obj.getQuantity())
            nombre = obj.getQuantity()
        if (obj.getQuantity() >= nombre) {
            val newQua = obj.getQuantity() - nombre
            if (newQua > 0) {
                obj.setQuantity(newQua)
                if (send && isOnline)
                    SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, obj)
            } else {
                //se elimina de el inventario y del Mundo
                objects.remove(obj.getGuid())
                if (deleteFromWorld)
                    World.world.removeGameObject(obj.getGuid())
                //Se envía el paquete si conectado
                if (send && isOnline)
                    SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, obj.getGuid())
            }
        }

        SocketManager.GAME_SEND_Ow_PACKET(this)

    }
}

fun Player.deleteItem(guid: Long) {
    return synchronized(this) {
        objects.remove(guid)
        World.world.removeGameObject(guid)

    }
}

fun Player.getObjetByPos(pos: Int): GameObject? {
    if (pos == Constant.ITEM_POS_NO_EQUIPED)
        return null
    for (gameObject in this.objects.values) {
        if (gameObject.getPosition() == pos && pos == Constant.ITEM_POS_FAMILIER) {
            if (gameObject.getTxtStat().isEmpty()) return null
            else if (World.world.getPetsEntry(gameObject.getGuid()) == null) return null
        }
        if (gameObject.getPosition() == pos) return gameObject
    }

    return null
}

//TODO: Elimina se te función.
fun Player.getObjetByPos2(pos: Int): GameObject? {
    if (pos == Constant.ITEM_POS_NO_EQUIPED)
        return null
    for (entry in objects.entries) {
        val obj = entry.value
        if (obj.getPosition() == pos)
            return obj
    }
    return null
}

fun Player.getObjetByPos3(pos: Int, test: MutableList<GameObject>): GameObject? {
    if (pos == Constant.ITEM_POS_NO_EQUIPED)
        return null
    for (entry in test) {
        if (entry.getPosition() == pos)
            return entry
    }
    return null
}

fun Player.addKamas(l: Long) {
    return synchronized(this) {
        // Si retirada de plata
        if(l < 0 ){
            // Si el jugador no tenía el plata que él a intentar hacerse quitar : USE FAILLE BAN
            if( ( kamas + l) < 0 ) {
                val stackTrace = Thread.currentThread().getStackTrace()
                var str = ""
                var i = 0
                for (caller in stackTrace) {
                        i++
                        str += "["+ i +"] :" + "De " + caller.getMethodName() + "/" + caller.getClassName() + " && "
                        if(i > 4)
                            break
                }
                World.sendWebhookMessage(Config.INSTANCE.DISCORD_CHANNEL_FAILLE!!,"BAN : Intento de retirada de "+l+" kamas cuando solo tenía "+this.getKamas() +" : Trace" + str, this)
                this.banAccount()
                kamas = 0
            }
            else{
                kamas += l
            }
        }
        // Si añadido de plata
        else{
            kamas += l
        }

    }
}

fun Player.getSimilarItem(exGameObject: GameObject): GameObject? {
    if (exGameObject.getTemplate().getId() == 8378)
        return null
    for (gameObject in this.objects.values) {
        if (gameObject.getGuid() == exGameObject.getGuid()) {
            continue
        }
        if (World.world.getConditionManager().stackIfSimilar2(gameObject, exGameObject, true))
            return gameObject
    }

    return null
}

fun Player.getSimilarInventoryItem(exGameObject: GameObject, vararg excludedGuids: Long): GameObject? {
    if (exGameObject == null || exGameObject.getTemplate().getId() == 8378) {
        return null
    }

    for (gameObject in this.objects.values) {
        if (gameObject == null || gameObject.getPosition() != Constant.ITEM_POS_NO_EQUIPED) {
            continue
        }

        var excluded = gameObject.getGuid() == exGameObject.getGuid()
        if (!excluded && excludedGuids != null) {
            for (excludedGuid in excludedGuids) {
                if (gameObject.getGuid() == excludedGuid) {
                    excluded = true
                    break
                }
            }
        }

        if (!excluded && World.world.getConditionManager().stackIfSimilar2(gameObject, exGameObject, true)) {
            return gameObject
        }
    }

    return null
}

fun Player.unequipedObjet(o: GameObject) {
    o.setPosition(Constant.ITEM_POS_NO_EQUIPED)
    val oTpl = o.getTemplate()
    val idSetExObj = oTpl.getPanoId()
    if ((idSetExObj >= 81 && idSetExObj <= 92) || (idSetExObj >= 201 && idSetExObj <= 212) ) {
        val stats = java.util.regex.Pattern.compile(",").split(oTpl.getStrTemplate())
        for (stat in stats) {
            val `val` = java.util.regex.Pattern.compile("#").split(stat)
            val modifi =(`val`[0].toInt(16)).toString()+ ";" + `val`[1].toInt(16) + ";0"
            SocketManager.SEND_SB_SPELL_BOOST(this, modifi)
            this.removeObjectClassSpell(`val`[1].toInt(16))
        }
    }
    SocketManager.GAME_SEND_OBJET_MOVE_PACKET(this, o)
    if (oTpl.getPanoId() > 0)
        SocketManager.GAME_SEND_OS_PACKET(this, oTpl.getPanoId())
}

fun Player.verifEquiped() {
    if (this.getMorphMode())
        return

    val arme = this.getObjetByPos(Constant.ITEM_POS_ARME)
    val bouclier = this.getObjetByPos(Constant.ITEM_POS_BOUCLIER)
    if (arme != null) {
        if (arme.getTemplate().isTwoHanded() && bouclier != null && !(ArrayUtils.contains(Constant.SHIELD_HANDLING_EXCEPTIONS ,bouclier.getTemplate().getId()) ) ) {
            this.unequipedObjet(arme)
            SocketManager.GAME_SEND_Im_PACKET(this, "119|44")
        }
        else if (!arme.getTemplate().getConditions().equals("", ignoreCase = true) && !common.ConditionParser.validConditions(this, arme.getTemplate().getConditions())) {
            this.unequipedObjet(arme)
            SocketManager.GAME_SEND_Im_PACKET(this, "119|44")
        }
    }
    if (bouclier != null) {
        if (!bouclier.getTemplate().getConditions().equals("", ignoreCase = true) && !common.ConditionParser.validConditions(this, bouclier.getTemplate().getConditions())) {
            this.unequipedObjet(bouclier)
            SocketManager.GAME_SEND_Im_PACKET(this, "119|44")
        }
    }
}

fun Player.hasEquipedExcept(id: Int, excludedGuid: Long): Boolean {
    for (entry in objects.entries) {
        val `object` = entry.value
        if (`object`.getGuid() != excludedGuid && `object`.getTemplate().getId() == id && `object`.getPosition() != Constant.ITEM_POS_NO_EQUIPED)
            return true
    }

    return false
}

fun Player.getPosItem(id: Int): Int {
    for (entry in objects.entries)
        if (entry.value.getTemplate().getId() == id && entry.value.getPosition() != Constant.ITEM_POS_NO_EQUIPED)
            return entry.value.getPosition()
    return Constant.ITEM_POS_NO_EQUIPED
}

fun Player.getNumbEquipedItemOfPanoplie(panID: Int): Int {
    var nb = 0
    for (i in objects.entries) {
        //Se ignora los objetos no équipés
        if (i.value.getPosition() == Constant.ITEM_POS_NO_EQUIPED)
            continue
        //Se toma que los objetos de la pano pedida, luego se aumenta el número si hace falta
        if (i.value.getTemplate().getPanoId() == panID)
            nb++
    }
    return nb
}

fun Player.removeByTemplateID(tID: Int, count: Int) {
    return synchronized(this) {
        //Copia de la lista para evitar los modif concurrentes
        val list: ArrayList<GameObject> = ArrayList()
        list.addAll(objects.values)
        val remove: ArrayList<GameObject> = ArrayList()
        var tempCount = count
        //se verifica para cada objeto
        for (obj in list) {
            //Si malos TemplateID, se pasada
            if (obj.getTemplate().getId() != tID)
                continue
            if (obj.getQuantity() >= count) {
                val newQua = obj.getQuantity() - count
                if (newQua > 0) {
                    obj.setQuantity(newQua)
                    if (isOnline)
                        SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, obj)
                } else {
                    //se elimina de el inventario y del Mundo
                    objects.remove(obj.getGuid())
                    World.world.removeGameObject(obj.getGuid())
                    //Se envía el paquete si conectado
                    if (isOnline)
                        SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, obj.getGuid())
                }
                return
            } else
            //Si no bastante de objeto
            {
                if (obj.getQuantity() >= tempCount) {
                    val newQua = obj.getQuantity() - tempCount
                    if (newQua > 0) {
                        obj.setQuantity(newQua)
                        if (isOnline)
                            SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, obj)
                    } else
                        remove.add(obj)
                    for (o in remove) {
                        //se elimina de el inventario y del Mundo

                        objects.remove(o.getGuid())
                        World.world.removeGameObject(o.getGuid())
                        //Se envía el paquete si conectado
                        if (isOnline)
                            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, o.getGuid())
                    }
                } else {
                    // se reduce el compteur
                    tempCount -= obj.getQuantity()
                    remove.add(obj)
                }
            }
        }

    }
}

fun Player.checkDoubleStuff() {
    return synchronized(this) {
        var usingBug = false
        var posCoiffe = 0
        var posCape = 0
        var posFami = 0
        var posAnn1 = 0
        var posAnn2 = 0
        var posCeinture = 0
        var posBottes = 0
        var posAmulette = 0
        var posBouclier = 0
        var posDofusOne = 0
        var posDofusTwo = 0
        var posDofusThree = 0
        var posDofusFour = 0
        var posDofusFive = 0
        var posDofusSix = 0
        var posArme = 0
        for (obj in this.objects.values) {
            if (obj.getPosition() == Constant.ITEM_POS_NO_EQUIPED)
                continue
            if (obj.getPosition() == Constant.ITEM_POS_COIFFE) {
                posCoiffe++
                if (posCoiffe > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_CAPE) {
                posCape++
                if (posCape > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_FAMILIER) {
                posFami++
                if (posFami > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_ANNEAU1) {
                posAnn1++
                if (posAnn1 > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_ANNEAU2) {
                posAnn2++
                if (posAnn2 > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_CEINTURE) {
                posCeinture++
                if (posCeinture > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_BOTTES) {
                posBottes++
                if (posBottes > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_AMULETTE) {
                posAmulette++
                if (posAmulette > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_BOUCLIER) {
                posBouclier++
                if (posBouclier > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_DOFUS1) {
                posDofusOne++
                if (posDofusOne > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_DOFUS2) {
                posDofusTwo++
                if (posDofusTwo > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_DOFUS3) {
                posDofusThree++
                if (posDofusThree > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_DOFUS4) {
                posDofusFour++
                if (posDofusFour > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_DOFUS5) {
                posDofusFive++
                if (posDofusFive > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_DOFUS6) {
                posDofusSix++
                if (posDofusSix > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_ARME) {
                posArme++
                if (posArme > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }
        }

        if (usingBug) {
            World.sendWebhookMessage(Config.INSTANCE.DISCORD_CHANNEL_FAILLE!!,"BAN : Usa un exploit crítico. Doble equipo en la misma casilla. ¡Verificar y banear inmediatamente!", this )
            this.banAccount()
        }

        this.verifEquiped()
        if (this.isOnMount() && this.getObjetByPos(Constant.ITEM_POS_FAMILIER) != null)
            this.unequipedObjet(this.getObjetByPos(Constant.ITEM_POS_FAMILIER)!!)

    }
}

fun Player.hasItemTemplate(i: Int, q: Int): Boolean {
    for (obj in objects.values) {
        /*if (obj.getPosition() != Constant.ITEM_POS_NO_EQUIPED)
            continue;*/
        if (obj.getTemplate().getId() != i)
            continue
        if (obj.getQuantity() >= q)
            return true
    }
    return false
}

fun Player.hasItemType(type: Int): Boolean {
    for (obj in objects.values) {
        if (obj.getPosition() != Constant.ITEM_POS_NO_EQUIPED)
            continue
        if (obj.getTemplate().getType() == type)
            return true
    }

    return false
}

fun Player.getItemTemplate(i: Int, q: Int): GameObject? {
    for (obj in objects.values) {
        if (obj.getPosition() != Constant.ITEM_POS_NO_EQUIPED)
            continue
        if (obj.getTemplate().getId() != i)
            continue
        if (obj.getQuantity() >= q)
            return obj
    }
    return null
}

fun Player.getItemTemplate(i: Int): GameObject? {

    for (obj in objects.values) {
        if (obj.getTemplate().getId() != i)
            continue
        return obj
    }

    return null
}

fun Player.getNbItemTemplate(i: Int): Int {
    for (obj in objects.values) {
        if (obj.getTemplate().getId() != i)
            continue
        return obj.getQuantity()
    }
    return -1
}

//FIN CLONAGE
fun Player.VerifAndChangeItemPlace() {
    var isFirstAM = true
    var isFirstAN = true
    var isFirstANb = true
    var isFirstAR = true
    var isFirstBO = true
    var isFirstBOb = true
    var isFirstCA = true
    var isFirstCE = true
    var isFirstCO = true
    var isFirstDa = true
    var isFirstDb = true
    var isFirstDc = true
    var isFirstDd = true
    var isFirstDe = true
    var isFirstDf = true
    var isFirstFA = true
    for (obj in objects.values) {
        if (obj.getPosition() == Constant.ITEM_POS_NO_EQUIPED)
            continue
        if (obj.getPosition() == Constant.ITEM_POS_AMULETTE) {
            if (isFirstAM) {
                isFirstAM = false
            } else {
                obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            }
        } else if (obj.getPosition() == Constant.ITEM_POS_ANNEAU1) {
            if (isFirstAN) {
                isFirstAN = false
            } else {
                obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            }
        } else if (obj.getPosition() == Constant.ITEM_POS_ANNEAU2) {
            if (isFirstANb) {
                isFirstANb = false
            } else {
                obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            }
        } else if (obj.getPosition() == Constant.ITEM_POS_ARME) {
            if (isFirstAR) {
                isFirstAR = false
            } else {
                obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            }
        } else if (obj.getPosition() == Constant.ITEM_POS_BOTTES) {
            if (isFirstBO) {
                isFirstBO = false
            } else {
                obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            }
        } else if (obj.getPosition() == Constant.ITEM_POS_BOUCLIER) {
            if (isFirstBOb) {
                isFirstBOb = false
            } else {
                obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            }
        } else if (obj.getPosition() == Constant.ITEM_POS_CAPE) {
            if (isFirstCA) {
                isFirstCA = false
            } else {
                obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            }
        } else if (obj.getPosition() == Constant.ITEM_POS_CEINTURE) {
            if (isFirstCE) {
                isFirstCE = false
            } else {
                obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            }
        } else if (obj.getPosition() == Constant.ITEM_POS_COIFFE) {
            if (isFirstCO) {
                isFirstCO = false
            } else {
                obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            }
        } else if (obj.getPosition() == Constant.ITEM_POS_DOFUS1) {
            if (isFirstDa) {
                isFirstDa = false
            } else {
                obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            }
        } else if (obj.getPosition() == Constant.ITEM_POS_DOFUS2) {
            if (isFirstDb) {
                isFirstDb = false
            } else {
                obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            }
        } else if (obj.getPosition() == Constant.ITEM_POS_DOFUS3) {
            if (isFirstDc) {
                isFirstDc = false
            } else {
                obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            }
        } else if (obj.getPosition() == Constant.ITEM_POS_DOFUS4) {
            if (isFirstDd) {
                isFirstDd = false
            } else {
                obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            }
        } else if (obj.getPosition() == Constant.ITEM_POS_DOFUS5) {
            if (isFirstDe) {
                isFirstDe = false
            } else {
                obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            }
        } else if (obj.getPosition() == Constant.ITEM_POS_DOFUS6) {
            if (isFirstDf) {
                isFirstDf = false
            } else {
                obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            }
        } else if (obj.getPosition() == Constant.ITEM_POS_FAMILIER) {
            if (isFirstFA) {
                isFirstFA = false
            } else {
                obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            }
        }
    }
}

fun Player.getEquippedObjects(): MutableList<GameObject> {
    val objects: MutableList<GameObject> = ArrayList()
    this.objects.values.stream().filter { `object` -> `object`.getPosition() != -1 && `object`.getPosition() < 75 }.forEach(objects::add)
    return objects
}

fun Player.getFragmentObject(): MutableList<GameObject> {
    val objects: MutableList<GameObject> = ArrayList()
    this.objects.values.stream().filter { `object` -> `object`.getTemplate().getId() == 8378 }.forEach(objects::add)
    return objects
}

fun Player.getParcheminMetierObject(): MutableList<GameObject> {
    val objects: MutableList<GameObject> = ArrayList()
    this.objects.values.stream().filter { `object` -> Constant.getParcheminMetierID().contains(`object`.getTemplate().getId()) }.forEach(objects::add)
    return objects
}

fun Player.SetsPacket(): String? {
    var packetToSend = "Os"
    val playerid = this.getId()
    val sets = World.world.getSetsByPlayer(playerid)
    //int i =0
    if(sets != null) {
        for (set in sets) {
            //if(i!=0){
            //  packetToSend += "*"
            //}
            packetToSend +=(set.nb).toString()+ "|" + set.name + "|" + set.icon + "|" + set.objects + "*"
            //i++
        }
    }
    else{
        return null
    }
    return packetToSend
}

fun Player.addObjetSimiler(objet: GameObject, hasSimiler: Boolean, oldID: Int): Boolean {
    val objModelo = objet.getTemplate()
    if (objModelo.getType() == 85 || objModelo.getType() == 18)
        return false
    if (hasSimiler) {
        for (entry in objects.entries) {
            val obj = entry.value
            if (obj.getPosition() == -1 && obj.getGuid() != oldID.toLong() && obj.getTemplate().getId() == objModelo.getId() && obj.getStats().isSameStats(objet.getStats()) && World.world.getConditionManager().stackIfSimilar2(obj, objet, hasSimiler)) {
                obj.setQuantity(obj.getQuantity() + objet.getQuantity())
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, obj)
                return true
            }
        }
    }
    return false
}

fun Player.getCAC(): GameObject {
    val CAC: GameObject? = null
    for (Obj in this.getEquippedObjects()) {
        if(Obj.getPosition() == 1)
            return Obj
    }
    return CAC!!
}
