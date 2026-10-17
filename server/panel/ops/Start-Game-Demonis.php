<?php
// Start-Game-Demonis.ps1 en Linux: arranca el contenedor del game y espera a su puerto.
declare(strict_types=1);
require __DIR__ . '/common.php';
$ports = ops_ports();
if (!ops_port_open($ports['Login']) || !ops_port_open($ports['Exchange'])) ops_fail('Login et Exchange doivent être démarrés avant Game.');
if (ops_port_open($ports['Game'])) { ops_say('Game est déjà démarré.'); exit(0); }
ops_start(ops_containers()['Game']);
ops_say('Conteneur Game démarré, chargement du monde...');
if (!ops_wait_port($ports['Game'], true, (int) ops_env('DEMONIS_GAME_START_TIMEOUT', '600'))) ops_fail('Le Game n\'a pas ouvert le port ' . $ports['Game'] . '.');
ops_say('Game prêt sur le port ' . $ports['Game'] . '.');
