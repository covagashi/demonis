<?php
declare(strict_types=1);
require __DIR__ . '/common.php';
foreach (['Stop-Game-Demonis.php', 'Start-Game-Demonis.php'] as $step) {
    passthru(escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg(__DIR__ . '/' . $step), $code);
    if ($code !== 0) exit($code);
}
