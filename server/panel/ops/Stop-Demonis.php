<?php
// Stop-Demonis.ps1 en Linux: Game y luego Login/Exchange. MariaDB no se toca, como el servicio WAMP.
declare(strict_types=1);
require __DIR__ . '/common.php';
passthru(escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg(__DIR__ . '/Stop-Game-Demonis.php'), $code);
if ($code !== 0) exit($code);
$ports = ops_ports();
$login = ops_containers()['Login'];
if (ops_running($login)) {
    ops_stop($login, 120);
    if (!ops_wait_port($ports['Login'], false, 30)) ops_fail('El puerto de Login sigue abierto tras la parada.');
}
ops_say('Login y Exchange detenidos.');
