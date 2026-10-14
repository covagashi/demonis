package kernel;

import common.SocketManager;

import java.text.SimpleDateFormat;
import java.util.Calendar;

class Reboot {

    fun initialize() {
        check()
    }

    companion object {
        private var remainingHours: Byte = 0
        private var remainingMinutes: Byte = 0
        private var lastMinute: Byte = 0
        private var lastHour: Byte = 0

        @JvmStatic
        fun check(): Boolean {
            val date = Calendar.getInstance().time

            var actualHour = SimpleDateFormat("HH").format(date).toInt()
            if (actualHour > 12) {
                actualHour -= 12
            }

            val actualMinute = SimpleDateFormat("mm").format(date).toInt()
            val total = actualHour * 60 + actualMinute
            var restant = 0.0
            var alreadylaunchonMin = false

            restant = (12 * 60 - (total - 5 * 60)).toDouble()
            val hour = (restant / 60).toInt().toByte()
            val minute = (((restant / 60) - hour) * 60).toInt().toByte()

            remainingHours = hour
            remainingMinutes = minute

            when (actualHour) {
                0, 1, 2, 3, 4 -> remainingHours = (remainingHours - 12).toByte()
            }

            if (remainingMinutes == lastMinute && remainingHours == lastHour) {
                alreadylaunchonMin = true
            }

            if (remainingMinutes.toInt() == 0 && remainingHours > 0) {
                if (!alreadylaunchonMin) {
                    if (remainingHours > 1) {
                        SocketManager.GAME_SEND_Im_PACKET_TO_ALL("115;$remainingHours heures")
                    } else {
                        SocketManager.GAME_SEND_Im_PACKET_TO_ALL("115;$remainingHours heure")
                    }
                    lastMinute = remainingMinutes
                    lastHour = remainingHours
                }
            } else if (remainingHours.toInt() == 0 && remainingMinutes.toInt() == 30) {
                if (!alreadylaunchonMin) {
                    SocketManager.GAME_SEND_Im_PACKET_TO_ALL("115;$remainingMinutes minutes")
                    lastMinute = remainingMinutes
                    lastHour = remainingHours
                }
            } else if (remainingHours.toInt() == 0 && remainingMinutes <= 15) {
                if (!alreadylaunchonMin) {
                    SocketManager.GAME_SEND_Im_PACKET_TO_ALL("115;$remainingMinutes minutes")
                    lastMinute = remainingMinutes
                    lastHour = remainingHours
                }
            } else {
            }

            return (hour.toInt() == 0 && minute.toInt() == 0) || (actualHour == 4 && actualMinute == 59)
        }

        @JvmStatic
        fun toStr(): String {
            var im = "Im115;"
            if (remainingHours.toInt() == 0) {
                im += remainingMinutes.toString() + (if (remainingMinutes > 1) " minutes" else " minute")
            } else {
                im += remainingHours.toString() + (if (remainingHours > 1) " horas y " else " hora y ")
                im += remainingMinutes.toString() + (if (remainingMinutes > 1) " minutes" else " minute")
            }
            return im
        }
    }
}
