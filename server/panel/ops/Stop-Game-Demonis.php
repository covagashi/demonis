<?php
// Stop-Game-Demonis.ps1 en Linux. docker stop: SIGTERM, el game guarda el mundo y cierra (gancho de
// apagado), y el contenedor queda parado (con restart: unless-stopped no se relanza). El protocolo
// stop.request de upstream no sirve entre contenedores: su token lleva el PID visto por quien para.
declare(strict_types=1);
require __DIR__ . '/common.php';
$port = ops_ports()['Game'];
$container = ops_containers()['Game'];
if (!ops_running($container) && !ops_port_open($port)) { ops_say('Game ya está detenido.'); exit(0); }
ops_stop($container, (int) ops_env('DEMONIS_STOP_GRACE', '600'));
if (!ops_wait_port($port, false, 30)) ops_fail('El puerto de Game sigue abierto tras la parada.');
ops_say('Game detenido correctamente (mundo guardado al parar).');
