package util.lang.type

import kernel.Config
import util.lang.AbstractLang

/**
 * Creado por Locos el 09/12/2015.
 */
object Spanish : AbstractLang() {

    @JvmField
    val singleton: Spanish = this

    @JvmStatic
    fun getInstance(): Spanish {
        return singleton
    }

    override fun initialize() {
        var index = 0
        this.sentences.add(index, "Tu canal global está desactivado."); index++ //0
        this.sentences.add(index, "Algunos carácteres usados en tu sentencia están deshabilitados."); index++ //1
        this.sentences.add(index, "Debes esperar #1 segundo(s)."); index++ //2
        this.sentences.add(index, "Se ha activado el canal general."); index++ //3
        this.sentences.add(index, "Se ha desactivado el canal general."); index++ //4
        this.sentences.add(index, "Lista del staff conectado :"); index++ //5
        this.sentences.add(index, "No hay ningún miembro del staff conectado."); index++ //6
        this.sentences.add(index, "No estás atascado..."); index++ //7
        this.sentences.add(index, "<b>" + Config.INSTANCE.SERVER_NAME + "</b>\nOnline desde : #1j #2h #3m #4s."); index++ //8
        this.sentences.add(index, "\nJugadores online : #1"); index++ //9
        this.sentences.add(index, "\nJugadores únicos conectados : #1"); index++ //10
        this.sentences.add(index, "\nMayoría en línea : #1"); index++ //11
        //12
        this.sentences.add(index, "Comandos disponibles :\n"
                + "<b>.infos</b> - Obtiene información del servidor.\n"
                + "<b>.deblo</b> - Teletransporta a otra celda cuando estás bloqueado.\n"
                + "<b>.staff</b> - Ve los miembros del staff conectados.\n"
                + "<b>.all</b> - Envía un mensaje a todos.\n"
                + "<b>.noall</b> - Deja de recibir mensajes .all.\n" +
                "<b>.maitre</b> - Activa el maestro en tu grupo (debes estar en grupo con personajes de la misma IP).\n" +
                (if (Config.INSTANCE.TEAM_MATCH) "<b>.kolizeum</b> - Te inscribe/da de baja de la lista de espera del Koliseo.\n" else "") +
                (if (Config.INSTANCE.DEATH_MATCH) "<b>.deathmatch</b> - Te inscribe/da de baja de la lista de espera de DeathMatch.\n" else "") +
                "<b>.groupe</b> - Agrupa todos los personajes con la misma IP."); index++
        //13
        this.sentences.add(index, "Puedes votar desde ya, <b><a href='" + Config.INSTANCE.url + "'>haz clic aquí</a></b> !"); index++
        //14
        this.sentences.add(index, "Ya no puedes combatir hasta nueva orden."); index++
        //15
        this.sentences.add(index, "Ahora puedes combatir."); index++
        //16
        this.sentences.add(index, "Para ver todos los comandos, escribe :\n"
                + "<b>.commande</b> - Ve todos los comandos básicos.\n"
                + "<b>.commandemulti</b> - Ve todos los comandos multijugador.\n"
                + "<b>.commandevip</b> - Ve todos los comandos VIP.\n"
                + "<b>.commandebuy</b> - Ve todos los comandos de pago."); index++
        //17
        this.sentences.add(index, "<b>***COMANDOS BÁSICOS***</b> disponibles :\n"
                + "<b>.infos</b> - Obtiene información del servidor.\n"
                + "<b>.deblo</b> - Desbloquea tu personaje en una celda transitable.\n"
                + "<b>.fightdeblo</b> - Desbloquea el combate (pasa turno del luchador activo).\n"
                + "<b>.astrub</b> - Teletransporta a Astrub.\n"
                + "<b>.incarnam</b> - Teletransporta a Incarnam.\n"
                + "<b>.controlinvo</b> - Controla/quita el control de tus invocaciones.\n"
                + "<b>.mapXP</b> - Teletransporta al mapa de XP (lleno de Kanigroos).\n"
                + "<b>.staff</b> - Ve los miembros del staff conectados.\n"
                + "<b>.save</b> - Fuerza el guardado de tu inventario.\n"
                + "<b>.all</b> - Envía un mensaje a todo el servidor.\n"
                + "<b>.noall</b> - Bloquea/desbloquea los mensajes .all.\n"
                + "<b>.banque</b> - Abre el banco (cuesta kamas si no eres VIP).\n"
                + "<b>.noitems</b> - Bloquea/desbloquea el saqueo de objetos (excepto Dofus).\n"
                + "<b>.noblackitems</b> - Bloquea/desbloquea el saqueo de objetos aleatorios.\n"
                + "<b>.boutique</b> - Abre la tienda (precio en PB).\n"
                + "<b>.points</b> - Ve los PB actuales de la cuenta.\n"); index++
        //18
        this.sentences.add(index, "<b>***COMANDOS MULTIJUGADOR***</b> disponibles :\n"
                + "<b>.multi</b> - Te permite agrupar/definir maestro/teletransportar/OneWindows todas tus cuentas.\n"
                + "<b>.groupe</b> - Agrupa todos tus personajes con la misma IP.\n"
                + "<b>.tp</b> - Teletransporta todos tus personajes con la misma IP.\n"
                + "<b>.maitre</b> - Tus cuentas secundarias te seguirán (combate,mapa,listo).\n"
                + "<b>.onewindows</b> - Te permite jugar cada cuenta en la misma ventana en combate.\n"
                + "<b>.ipdrop</b> - Tu maestro recibirá todo el drop de tus cuentas secundarias.\n"
                + "<b>.getmaster</b> - Muestra tu maestro.\n"
                + "<b>.getslave</b> - Muestra tus cuentas secundarias vinculadas.\n"
                + "<b>.resetmaitre</b> - Libera las cuentas secundarias vinculadas.\n"
                + "<b>.pass</b> - Pasa turno automático.\n"
                + "<b>.slavepass</b> - Pasa turno automático de todas tus cuentas secundarias."); index++
        //19
        this.sentences.add(index, "<b>***COMANDOS VIP***</b> disponibles :\n"
                + "<b>.banque</b> - Abre tu banco (sin coste en kamas).\n"
                + "<b>.refreshMobs</b> - Refresca los grupos de monstruos del mapa.\n"
                + "<b>.zaap</b> - Abre el menú zaap."); index++
        // + "<b>.zaap</b> - permite abrir la banco."
        //20
        this.sentences.add(index, "<b>***COMANDOS DE PAGO***</b> disponibles :\n"
                + "<b>.parcho</b> - (100PB) Añade 101 a todas las características.\n"
                + "<b>.spellboost</b> - (50PB) Añade 15 puntos de hechizo.\n"
                + "<b>.vip</b> - (400PB) Activa VIP.\n")
        this.sentences.add(index, "Ahora puedes votar, pulsando <b><a href='" + Config.INSTANCE.url + "'>aquí</a></b>.");index++
        this.sentences.add(index, "No puedes luchar hasta nueva orden."); index++
        this.sentences.add(index, "El reinicio ha sido detenido. Ahora puedes luchar.")
    }
}
