package org.starloco.locos.login.register

import com.fasterxml.jackson.databind.ObjectMapper
import java.io.IOException
import java.net.URI
import java.net.URLEncoder
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.nio.charset.StandardCharsets
import java.time.Duration

/**
 * Cloudflare Turnstile (sprint 43, T2): comprueba el token del formulario contra `siteverify` con la
 * clave secreta ([secret], `REGISTER_TURNSTILE_SECRET`). [endpoint] se cambia solo en los tests.
 */
class TurnstileVerifier(
    private val secret: String,
    private val endpoint: String = ENDPOINT,
    private val client: HttpClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(TIMEOUT_S)).build()
) : CaptchaVerifier {

    override fun verify(token: String?, ip: String): Boolean {
        if (token.isNullOrEmpty() || token.length > MAX_TOKEN) return false
        val form = "secret=${enc(secret)}&response=${enc(token)}&remoteip=${enc(ip)}"
        val request = HttpRequest.newBuilder(URI.create(endpoint))
            .timeout(Duration.ofSeconds(TIMEOUT_S))
            .header("Content-Type", "application/x-www-form-urlencoded")
            .POST(HttpRequest.BodyPublishers.ofString(form))
            .build()
        val response = try {
            client.send(request, HttpResponse.BodyHandlers.ofString())
        } catch (e: InterruptedException) {
            Thread.currentThread().interrupt()
            throw IOException("interrumpido", e)
        }
        if (response.statusCode() != 200) throw IOException("siteverify respondió ${response.statusCode()}")
        return MAPPER.readTree(response.body()).path("success").asBoolean(false)
    }

    private fun enc(s: String) = URLEncoder.encode(s, StandardCharsets.UTF_8)

    companion object {
        const val ENDPOINT = "https://challenges.cloudflare.com/turnstile/v0/siteverify"
        private const val MAX_TOKEN = 2048
        private const val TIMEOUT_S = 5L
        private val MAPPER = ObjectMapper()
    }
}
