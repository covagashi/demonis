package command;


import client.Player;
import game.scheduler.entity.WorldSave;
import game.world.World;
import jakarta.xml.bind.DatatypeConverter;
import util.lang.Lang;

import javax.net.ssl.KeyManager;
import javax.net.ssl.KeyManagerFactory;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLServerSocketFactory;
import javax.swing.*;
import java.io.*;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.security.*;
import java.security.cert.CertificateException;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.security.interfaces.RSAPrivateKey;
import java.security.spec.InvalidKeySpecException;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.ArrayList;
import java.util.Locale;
import org.slf4j.LoggerFactory
import fight.cast

private val log = LoggerFactory.getLogger("command.AzuriomCommands")

class AzuriomCommands(port: Int) : Runnable {

    private var listen_socket: ServerSocket? = null

    init {
        try {
            // El puente Azuriom es límite a la machine local.
            // Él no debe ser accesible desde el LAN o Internet.
            listen_socket = PEMImporter
                    .createSSLFactory(File(CERTIFICATE_PATH), KEYSTORE_PASSWORD)
                    .createServerSocket(port, 50, InetAddress.getByName("127.0.0.1"))
        } catch (e: Exception) {
            log.error("{}", e.message)
            //System.exit(-1);
        }
    }

    override fun run() {
        while (true) {
            try {
                (Thread(ClientSocket(listen_socket!!.accept()))).start()
            } catch (e: Exception) {
                log.error("Error en run", e)
            }
        }
    }

    fun start() {
        (Thread(this)).start()
    }

    /**
     * https://stackoverflow.com/a/48173910
     */
    private class PEMImporter {

        companion object {

            @JvmStatic
            fun createSSLFactory(certificatePem: File, password: String): SSLServerSocketFactory {
                val context = SSLContext.getInstance("TLS")
                val keystore = createKeyStore(certificatePem, password)
                val kmf = KeyManagerFactory.getInstance("SunX509")
                kmf.init(keystore, password.toCharArray())
                val km = kmf.keyManagers
                context.init(km, null, null)
                return context.serverSocketFactory
            }

            @JvmStatic
            fun createKeyStore(certificatePem: File, password: String): KeyStore {
                val cert = createCertificates(certificatePem)
                val keystore = KeyStore.getInstance("JKS")
                keystore.load(null as KeyStore.LoadStoreParameter?)
                val key = createPrivateKey(certificatePem)
                keystore.setKeyEntry(certificatePem.name, key, password.toCharArray(), cert)
                keystore.setCertificateEntry("server", cert[0])
                return keystore
            }

            private fun createPrivateKey(privateKeyPem: File): PrivateKey {
                val r = BufferedReader(FileReader(privateKeyPem))
                var s: String? = r.readLine()
                while (!s!!.contains("BEGIN PRIVATE KEY")) {
                    s = r.readLine()
                    if (s == null) {
                        r.close()
                        throw IllegalArgumentException("No PRIVATE KEY found")
                    }
                }

                val b = StringBuilder()
                s = ""
                while (s != null) {
                    if (s.contains("END PRIVATE KEY")) {
                        break
                    }
                    b.append(s)
                    s = r.readLine()
                }
                r.close()
                val hexString = b.toString()
                val bytes = DatatypeConverter.parseBase64Binary(hexString)
                return generatePrivateKeyFromDER(bytes)
            }

            private fun createCertificates(certificatePem: File): Array<X509Certificate> {
                val result: MutableList<X509Certificate> = ArrayList()
                val r = BufferedReader(FileReader(certificatePem))

                var s: String? = r.readLine()
                while (!s!!.contains("BEGIN CERTIFICATE")) {
                    s = r.readLine()
                    if (s == null) {
                        r.close()
                        throw IllegalArgumentException("No CERTIFICATE found")
                    }
                }

                var b = StringBuilder()
                while (s != null) {
                    if (s.contains("END CERTIFICATE")) {
                        val hexString = b.toString()
                        val bytes = DatatypeConverter.parseBase64Binary(hexString)
                        val cert = generateCertificateFromDER(bytes)
                        result.add(cert)
                        b = StringBuilder()
                    } else {
                        if (!s.startsWith("----")) {
                            b.append(s)
                        }
                    }
                    s = r.readLine()
                }
                r.close()

                return result.toTypedArray()
            }

            private fun generatePrivateKeyFromDER(keyBytes: ByteArray): RSAPrivateKey {
                val spec = PKCS8EncodedKeySpec(keyBytes)
                val factory = KeyFactory.getInstance("RSA")
                return factory.generatePrivate(spec) as RSAPrivateKey
            }

            private fun generateCertificateFromDER(certBytes: ByteArray): X509Certificate {
                val factory = CertificateFactory.getInstance("X.509")
                return factory.generateCertificate(ByteArrayInputStream(certBytes)) as X509Certificate
            }
        }
    }

    private inner class ClientSocket(private val socket: Socket) : Runnable {
        @JvmField
        var timerStart = false
        @JvmField
        var timer: Timer? = null

        override fun run() {
            try {
                val `in` = BufferedReader(InputStreamReader(this.socket.getInputStream()))
                while (true) {
                    val command = `in`.readLine() ?: break
                    this.parseCommand(command.javaSplit(" ").toTypedArray())
                }
            } catch (e: Exception) {
                //System.out.println("Aquí -" +  e.getMessage() );
            }
        }

        private fun parseCommand(command: Array<String>) {
            when (command[0].lowercase(Locale.getDefault())) {
                "hello" -> {
                    for (player in World.world.getOnlinePlayers()) {
                        player.sendServerMessage(Lang.get(player, 13))
                    }
                }

                "give" -> {
                    //Command is : give playerId itemId quantity
                    //giveCommand(Integer.valueOf(command[1]), Integer.valueOf(command[2]), Integer.valueOf(command[3]));
                }

                "save" -> {
                    //Command is : give playerId itemId quantity
                    save(command[1].toInt())
                }

                "reboot" -> {
                    //Command is : give playerId itemId quantity
                    reboot(command[1].toInt(), command[2].toInt())
                    //giveCommand(Integer.valueOf(command[1]), Integer.valueOf(command[2]), Integer.valueOf(command[3]));
                }

                else -> {
                }
            }
        }

        fun reboot(launch: Int, min: Int) {
            World.world.reboot(launch, min)
        }

        private fun save(playerID: Int) {
            val player = World.world.getPlayer(playerID)
            WorldSave.cast(1)
            val mess = "¡Guardado lanzado!"
            player!!.sendMessage(mess)
        }
    }

    companion object {
        protected const val KEYSTORE_PASSWORD = "SUPERCOMPLICATEDPASSWORD148936257412356"
        protected const val CERTIFICATE_PATH = "server.pem"
        //protected final static String CERTIFICATE_PATH = "C:\\wamp64\\www\\server.pem";
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

