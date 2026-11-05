<?php
declare(strict_types=1);
require __DIR__ . '/common.php';
$answer = ops_marker(ops_game_dir() . '/management-control', 'hdv-status', 15);
if (!preg_match('/COUNT=(\d+)/', $answer, $m)) ops_fail('Respuesta del mercadillo no válida: ' . $answer);
echo $m[1], PHP_EOL;
