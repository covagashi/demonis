package kernel;

import java.io.BufferedWriter;
import java.io.File;
import java.io.FileWriter;
import java.io.IOException;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Calendar;
import org.slf4j.LoggerFactory

private val LOG = LoggerFactory.getLogger("kernel.Logging")

//import org.apache.slf4j.BasicConfigurator.configure();
class Logging {
    private val logs = ArrayList<Log>()

    fun initialize() {
        if (!File("Logs").exists()) File("Logs/").mkdir()
    }

    fun stop() {
        logs.stream().filter { log -> log.buffer != null }.forEach { log ->
            try {
                log.buffer.close()
            } catch (e: IOException) {
                LOG.error("Error en stop", e)
            }
        }
        this.logs.clear()
    }

    fun write(name: String, arg0: String) {
        if (!USE_LOG) return

        for (log in logs) {
            if (log.name == name) {
                try {
                    log.write(arg0)
                } catch (e: IOException) {
                    LOG.error("Error en write", e)
                }
                return
            }
        }

        // Get the current fecha
        val currentDate = LocalDate.now()
        // Define the desired fecha formato
        val formatter = DateTimeFormatter.ofPattern("yyyy-MM-dd")
        // Formato the current fecha using the formatter
        val date = currentDate.format(formatter)

        try {
            this.logs.add(Log(name, date))
            this.write(name, arg0)
        } catch (e: IOException) {
            LOG.error("Error en write", e)
        }
    }

    class Log
    @Throws(IOException::class)
    constructor(val name: String, date: String) {
        val buffer: BufferedWriter

        init {
            if (!File("Logs/" + this.name).exists())
                File("Logs/" + this.name).mkdirs()

            this.buffer = BufferedWriter(FileWriter("Logs/" + this.name
                    + "/" + date + ".log", true))
            this.write("Starting logger..")
        }

        @Throws(IOException::class)
        fun write(arg0: String) {
            val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
            val min = Calendar.getInstance().get(Calendar.MINUTE)
            val sec = Calendar.getInstance().get(Calendar.SECOND)

            val date = "[" + (if (hour < 10) "0" else "") + hour + " : " + (if (min < 10) "0" else "") + min + " : " +
                    (if (sec < 10) "0" else "") + sec + "] : "

            this.buffer.write(date + arg0)
            this.buffer.newLine()
            this.buffer.flush()
        }
    }

    companion object {
        private val singleton = Logging()

        @JvmField
        var USE_LOG = true

        @JvmStatic
        fun getInstance(): Logging {
            return singleton
        }
    }
}
