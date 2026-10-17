<?php
// Get-AccountDeletionState.ps1 en Linux: STOPPED solo si login, exchange y game están parados.
declare(strict_types=1);
require __DIR__ . '/common.php';
$ports = ops_ports();
$containers = ops_containers();
$running = ops_running($containers['Login']) || ops_running($containers['Game'])
    || ops_port_open($ports['Login']) || ops_port_open($ports['Exchange']) || ops_port_open($ports['Game']);
echo $running ? 'RUNNING' : 'STOPPED', PHP_EOL;
exit($running ? 1 : 0);
