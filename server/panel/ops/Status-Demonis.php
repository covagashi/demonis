<?php
// Status-Demonis.ps1 -Json en Linux: puertos, contenedores, canal de control y último backup.
declare(strict_types=1);
require __DIR__ . '/common.php';

$containers = ops_containers();
$endpoints = [];
foreach (ops_ports() as $name => $port) {
    $open = ops_port_open($port);
    $info = $open ? ops_inspect($containers[$name]) : null;
    $started = $info['State']['StartedAt'] ?? null;
    $startedTs = $started ? strtotime(preg_replace('/\.\d+Z$/', 'Z', $started)) : false;
    $endpoints[] = [
        'name' => $name,
        'port' => $port,
        'open' => $open,
        'address' => $open ? '0.0.0.0' : null,
        'pid' => $open ? ($info['State']['Pid'] ?? null) : null,
        'process' => $open ? ltrim((string) ($info['Name'] ?? $containers[$name]), '/') : null,
        'executable' => $open ? ($info['Path'] ?? null) : null,
        'startedAt' => $startedTs ? date('Y-m-d H:i:s', $startedTs) : null,
        'uptimeSeconds' => $startedTs ? max(0, time() - $startedTs) : null,
    ];
}

$backups = glob(ops_management_dir() . '/Backups/Demonis-Backup-*.zip') ?: [];
usort($backups, static fn(string $a, string $b): int => filemtime($b) <=> filemtime($a));
$latest = $backups ? [
    'path' => $backups[0],
    'createdAt' => date('Y-m-d H:i:s', (int) filemtime($backups[0])),
    'sizeBytes' => (int) filesize($backups[0]),
] : null;

$ports = ops_ports();
$loginBind = ops_properties(ops_login_dir() . '/config.properties')['system.server.login.ip'] ?? null;
$gameHost = ops_properties(ops_game_dir() . '/config.properties')['server.host'] ?? null;
$publicIp = ops_env('DEMONIS_PUBLIC_IP', '');
$lanIp = ops_env('DEMONIS_LAN_IP', '');
$loginReady = $loginBind !== null && in_array($loginBind, array_filter(['0.0.0.0', $lanIp]), true);
$gameReady = $publicIp !== '' && $gameHost === $publicIp;

echo json_encode([
    'generatedAt' => date('Y-m-d H:i:s'),
    'version' => '1.43.7',
    'managementVersion' => '1.1.0-linux',
    'java' => ['path' => 'docker', 'exists' => true],
    'network' => [
        'publicIP' => $publicIp ?: null,
        'lanIP' => $lanIp ?: null,
        'gateway' => null,
        'loginConfiguredBind' => $loginBind,
        'gameAdvertisedHost' => $gameHost,
        'loginPublicReady' => $loginReady,
        'gamePublicReady' => $gameReady,
        'publicConfigReady' => $loginReady && $gameReady,
        'natRequired' => [
            ($publicIp ?: 'IP publique') . ':' . $ports['Login'] . ' -> ' . ($lanIp ?: 'IP LAN') . ':' . $ports['Login'],
            ($publicIp ?: 'IP publique') . ':' . $ports['Game'] . ' -> ' . ($lanIp ?: 'IP LAN') . ':' . $ports['Game'],
        ],
    ],
    'services' => [
        'mariaDb' => ops_running($containers['MariaDB']) ? 'Running' : 'Stopped',
        'apache' => 'Running',
    ],
    'management' => [
        // El ManagementControl va siempre compilado en el port Kotlin: basta con que exista su canal.
        'loginControlPatched' => is_dir(ops_login_dir() . '/management-control'),
        'gameControlPatched' => is_dir(ops_game_dir() . '/management-control'),
        'loginControlReady' => ops_port_open($ports['Login']) && is_dir(ops_login_dir() . '/management-control'),
        'gameControlReady' => ops_port_open($ports['Game']) && is_dir(ops_game_dir() . '/management-control'),
        'backupDirectory' => ops_management_dir() . '/Backups',
        'backupCount' => count($backups),
        'latestBackup' => $latest,
        'retentionDays' => 30,
    ],
    'endpoints' => $endpoints,
], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), PHP_EOL;
