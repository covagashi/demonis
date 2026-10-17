<?php
// Save-Demonis.ps1 en Linux: save.request en el canal del game (120 s, como Invoke-DemonisGameSave).
declare(strict_types=1);
require __DIR__ . '/common.php';
if (!ops_port_open(ops_ports()['Game'])) ops_fail('Game est arrêté : aucune sauvegarde du monde à demander.');
ops_say(ops_marker(ops_game_dir() . '/management-control', 'save', 120));
