<?php
// Backup-Demonis.ps1 en Linux: guardado del mundo si el game está arriba, mariadb-dump de las bases
// login, game y web (claves database.* de 02-game/config.properties), carpeta achievements del game,
// backup-metadata.json, zip en 04-Management/Backups y retención de 30 días.
declare(strict_types=1);
require __DIR__ . '/common.php';

$ports = ops_ports();
$backups = ops_management_dir() . '/Backups';
$runtime = ops_management_dir() . '/Runtime';
@mkdir($backups, 0775, true);
@mkdir($runtime, 0775, true);
ops_say('=== Demonis 1.43.7 · Copia de seguridad de MariaDB ===');
if (!ops_port_open($ports['MariaDB'])) ops_fail("MariaDB no escucha en el puerto {$ports['MariaDB']}.");
if (ops_port_open($ports['Game'])) {
    ops_say('Guardando el mundo antes de exportar el SQL...');
    ops_say(ops_marker(ops_game_dir() . '/management-control', 'save', 120));
} else {
    ops_say('Game detenido: exportación SQL sin guardado en caliente previo.');
}

$props = ops_properties(ops_game_dir() . '/config.properties');
$stamp = date('Ymd-His');
$work = "$backups/.work-$stamp";
$archive = "$backups/Demonis-Backup-$stamp.zip";
mkdir($work, 0775, true);
$names = [];
try {
    foreach (['login' => 'login', 'game' => 'game', 'web' => 'site'] as $label => $prefix) {
        $db = [];
        foreach (['host', 'port', 'user', 'pass', 'name'] as $key) {
            $value = $props["database.$prefix.$key"] ?? null;
            if ($value === null) throw new RuntimeException("Configuración de MariaDB incompleta para $prefix: $key.");
            $db[$key] = $value;
        }
        $sql = "$work/{$db['name']}.sql";
        $command = ['mariadb-dump', '--host=' . $db['host'], '--port=' . $db['port'], '--user=' . $db['user'],
            '--single-transaction', '--quick', '--triggers', '--hex-blob', '--result-file=' . $sql, $db['name']];
        $env = ['MYSQL_PWD' => $db['pass'], 'PATH' => getenv('PATH') ?: '/usr/bin:/bin'];
        $process = proc_open($command, [0 => ['file', '/dev/null', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, null, $env);
        if (!is_resource($process)) throw new RuntimeException('No se puede lanzar mariadb-dump');
        stream_get_contents($pipes[1]);
        $err = stream_get_contents($pipes[2]);
        if (proc_close($process) !== 0 || !is_file($sql) || filesize($sql) === 0) throw new RuntimeException("mariadb-dump {$db['name']}: " . trim((string) $err));
        ops_say("Export $label : {$db['name']} (" . number_format(filesize($sql) / 1048576, 2) . ' MB)');
        $names[] = $db['name'];
    }
    $achievements = ops_game_dir() . '/achievements';
    if (is_dir($achievements)) {
        mkdir("$work/achievements");
        foreach (glob("$achievements/*") ?: [] as $file) if (is_file($file)) copy($file, "$work/achievements/" . basename($file));
    }
    file_put_contents("$work/backup-metadata.json", json_encode([
        'version' => '1.43.7',
        'createdAt' => date('Y-m-d H:i:s'),
        'machine' => gethostname(),
        'dumpExecutable' => 'mariadb-dump',
        'databases' => $names,
        'retentionDays' => 30,
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
    $zip = new ZipArchive();
    if ($zip->open($archive, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) throw new RuntimeException("No se puede crear $archive");
    $files = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($work, FilesystemIterator::SKIP_DOTS));
    foreach ($files as $file) if ($file->isFile()) $zip->addFile($file->getPathname(), substr($file->getPathname(), strlen($work) + 1));
    $zip->close();
    if (!is_file($archive) || filesize($archive) === 0) throw new RuntimeException("Archivo de la copia ausente o vacío: $archive");
    file_put_contents("$runtime/backup.last", $archive);
} catch (Throwable $e) {
    ops_fail($e->getMessage());
} finally {
    $files = is_dir($work) ? new RecursiveIteratorIterator(new RecursiveDirectoryIterator($work, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST) : [];
    foreach ($files as $file) $file->isDir() ? @rmdir($file->getPathname()) : @unlink($file->getPathname());
    @rmdir($work);
}
foreach (glob("$backups/Demonis-Backup-*.zip") ?: [] as $old) if (filemtime($old) < time() - 30 * 86400) @unlink($old);
clearstatcache();
ops_say("Copia de seguridad terminada: $archive");
ops_say('Tamaño: ' . number_format(filesize($archive) / 1048576, 2) . ' MB');
ops_say('Retención: 30 días');
