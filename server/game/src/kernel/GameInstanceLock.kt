package kernel

import java.io.IOException
import java.nio.channels.FileChannel
import java.nio.channels.FileLock
import java.nio.channels.OverlappingFileLockException
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardOpenOption

/**
 * Upstream 1.14.8 (GameInstanceLock.java:12): impide dos game a la vez sobre la misma
 * instalación. El cerrojo dura hasta que sale la JVM, incluido el apagado y el guardado final.
 */
object GameInstanceLock {
    private var channel: FileChannel? = null
    private var lock: FileLock? = null

    @JvmStatic
    @Synchronized
    @Throws(IOException::class)
    fun acquire(file: Path = Path.of("management-control", "game-instance.lock")): Boolean {
        if (lock?.isValid == true) return false
        file.parent?.let { Files.createDirectories(it) }
        val opened = FileChannel.open(file, StandardOpenOption.CREATE, StandardOpenOption.WRITE)
        val acquired = try {
            opened.tryLock(0, 1, false)
        } catch (ignoredOccupied: OverlappingFileLockException) {
            // Otro canal de esta misma JVM ya tiene el cerrojo: cuenta como ocupado.
            null
        }
        if (acquired == null) {
            opened.close()
            return false
        }
        channel = opened
        lock = acquired
        return true
    }

    /** Solo para los tests: suelta el cerrojo de este proceso. */
    @Synchronized
    fun release() {
        lock?.release()
        channel?.close()
        lock = null
        channel = null
    }
}
