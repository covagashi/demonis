<?php
/*
 * Sustitutos Linux de los scripts PowerShell de 04-Management (sprint S06).
 * Los llama bootstrap.php (parcheado) con `php <Script>.php [args]` en lugar de powershell.exe:
 * misma salida (stdout, stderr y código de salida) que el .ps1 del mismo nombre.
 * Docker se controla por su API en el socket (/var/run/docker.sock); el game, por el canal de
 * ficheros management-control de upstream.
 */
declare(strict_types=1);

const OPS_ROOT = '/demonis';

function ops_env(string $name, string $default): string
{
    $value = getenv($name);
    return ($value === false || $value === '') ? $default : $value;
}

function ops_ports(): array
{
    return [
        'MariaDB' => (int) ops_env('DEMONIS_MARIADB_PORT', '3307'),
        'Login' => (int) ops_env('DEMONIS_LOGIN_PORT', '1135'),
        'Exchange' => (int) ops_env('DEMONIS_EXCHANGE_PORT', '6667'),
        'Game' => (int) ops_env('DEMONIS_GAME_PORT', '15555'),
        'Apache HTTP' => (int) ops_env('DEMONIS_PANEL_PORT', '8088'),
    ];
}

function ops_containers(): array
{
    return [
        'MariaDB' => ops_env('DEMONIS_MARIADB', 'demonis-mariadb'),
        'Login' => ops_env('DEMONIS_LOGIN', 'demonis-login'),
        'Exchange' => ops_env('DEMONIS_LOGIN', 'demonis-login'),
        'Game' => ops_env('DEMONIS_GAME', 'demonis-game'),
        'Apache HTTP' => ops_env('DEMONIS_PANEL', 'demonis-panel'),
    ];
}

function ops_fail(string $message, int $code = 1): never
{
    fwrite(STDERR, $message . PHP_EOL);
    exit($code);
}

function ops_say(string $message): void
{
    echo $message, PHP_EOL;
}

function ops_port_open(int $port): bool
{
    $socket = @fsockopen('127.0.0.1', $port, $errno, $errstr, 0.5);
    if ($socket === false) return false;
    fclose($socket);
    return true;
}

function ops_wait_port(int $port, bool $open, int $seconds): bool
{
    $deadline = time() + $seconds;
    do {
        if (ops_port_open($port) === $open) return true;
        sleep(1);
    } while (time() < $deadline);
    return ops_port_open($port) === $open;
}

/** Llamada a la API de Docker por el socket. Devuelve [código HTTP, cuerpo]. */
function ops_docker(string $method, string $path, int $timeout = 30): array
{
    $curl = curl_init('http://localhost' . $path);
    curl_setopt_array($curl, [
        CURLOPT_UNIX_SOCKET_PATH => ops_env('DOCKER_SOCKET', '/var/run/docker.sock'),
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
    ]);
    if ($method === 'POST') curl_setopt($curl, CURLOPT_POSTFIELDS, '');
    $body = curl_exec($curl);
    $code = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    $error = curl_error($curl);
    curl_close($curl);
    if ($body === false) ops_fail('API de Docker inaccesible : ' . $error);
    return [$code, (string) $body];
}

function ops_inspect(string $container): ?array
{
    [$code, $body] = ops_docker('GET', '/containers/' . rawurlencode($container) . '/json');
    if ($code !== 200) return null;
    $data = json_decode($body, true);
    return is_array($data) ? $data : null;
}

function ops_running(string $container): bool
{
    return (bool) (ops_inspect($container)['State']['Running'] ?? false);
}

function ops_start(string $container): void
{
    [$code, $body] = ops_docker('POST', '/containers/' . rawurlencode($container) . '/start');
    if ($code !== 204 && $code !== 304) ops_fail("Impossible de démarrer $container ($code) : $body");
}

/** Parada ordenada: SIGTERM, el game guarda y cierra; Docker no lo relanza (lo marca parado). */
function ops_stop(string $container, int $graceSeconds = 600): void
{
    [$code, $body] = ops_docker('POST', '/containers/' . rawurlencode($container) . '/stop?t=' . $graceSeconds, $graceSeconds + 60);
    if ($code !== 204 && $code !== 304) ops_fail("Impossible d'arrêter $container ($code) : $body");
}

function ops_game_dir(): string { return OPS_ROOT . '/02-game'; }
function ops_login_dir(): string { return OPS_ROOT . '/01-login'; }
function ops_management_dir(): string { return OPS_ROOT . '/04-Management'; }

/**
 * Protocolo de marcadores de upstream (Demonis-Common.ps1 / ManagementControl):
 * escribe <name>.request y espera <name>.done o <name>.error.
 */
function ops_marker(string $controlDir, string $name, int $seconds): string
{
    if (!is_dir($controlDir)) ops_fail("Canal de contrôle absent : $controlDir");
    foreach (['done', 'error'] as $suffix) @unlink("$controlDir/$name.$suffix");
    $request = "$controlDir/$name.request";
    $tmp = "$request.tmp";
    if (file_put_contents($tmp, date('c')) === false || !rename($tmp, $request)) ops_fail("Impossible d'écrire $request");
    $deadline = time() + $seconds;
    while (time() < $deadline) {
        clearstatcache();
        if (is_file("$controlDir/$name.done")) {
            $content = trim((string) file_get_contents("$controlDir/$name.done"));
            @unlink("$controlDir/$name.done");
            return $content;
        }
        if (is_file("$controlDir/$name.error")) {
            $content = trim((string) file_get_contents("$controlDir/$name.error"));
            @unlink("$controlDir/$name.error");
            ops_fail("Le Game a refusé $name : $content");
        }
        usleep(250000);
    }
    @unlink($request);
    ops_fail("Le Game n'a pas répondu à $name en $seconds s.");
}

/** Lee un config.properties (claves con `=` o con espacio, como el del login). */
function ops_properties(string $path): array
{
    $out = [];
    if (!is_file($path)) return $out;
    foreach (file($path, FILE_IGNORE_NEW_LINES) ?: [] as $line) {
        $line = trim($line);
        if ($line === '' || $line[0] === '#' || $line[0] === '!') continue;
        if (preg_match('/^([^=\s]+)\s*(?:=|\s)\s*(.*)$/', $line, $m)) $out[$m[1]] = trim($m[2]);
    }
    return $out;
}

function ops_has_flag(string $flag): bool
{
    global $argv;
    foreach (array_slice($argv, 1) as $arg) if (strcasecmp($arg, $flag) === 0) return true;
    return false;
}
