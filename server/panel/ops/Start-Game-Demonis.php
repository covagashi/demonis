<?php
// Start-Game-Demonis.ps1 en Linux: arranca el contenedor del game y espera a su puerto.
declare(strict_types=1);
require __DIR__ . '/common.php';
$ports = ops_ports();
if (!ops_port_open($ports['Login']) || !ops_port_open($ports['Exchange'])) ops_fail('Login y Exchange deben estar iniciados antes que Game.');
if (ops_port_open($ports['Game'])) { ops_say('Game ya está iniciado.'); exit(0); }
ops_start(ops_containers()['Game']);
ops_say('Contenedor de Game iniciado, cargando el mundo...');
if (!ops_wait_port($ports['Game'], true, (int) ops_env('DEMONIS_GAME_START_TIMEOUT', '600'))) ops_fail('Game no ha abierto el puerto ' . $ports['Game'] . '.');
ops_say('Game listo en el puerto ' . $ports['Game'] . '.');
