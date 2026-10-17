<?php
// Start-Demonis.ps1 en Linux: Login (y Exchange) y luego Game. MariaDB tiene que estar arriba.
declare(strict_types=1);
require __DIR__ . '/common.php';
$ports = ops_ports();
$containers = ops_containers();
if (!ops_port_open($ports['MariaDB'])) ops_fail('MariaDB doit être démarré avant Demonis.');
if (!ops_port_open($ports['Login']) || !ops_port_open($ports['Exchange'])) {
    ops_start($containers['Login']);
    if (!ops_wait_port($ports['Login'], true, 300) || !ops_wait_port($ports['Exchange'], true, 60)) ops_fail('Login/Exchange ne répondent pas.');
    ops_say('Login et Exchange prêts.');
} else {
    ops_say('Login et Exchange déjà démarrés.');
}
passthru(escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg(__DIR__ . '/Start-Game-Demonis.php'), $code);
exit($code);
