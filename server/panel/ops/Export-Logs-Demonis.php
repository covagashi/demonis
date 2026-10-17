<?php
// Sin equivalente en upstream (allí Start-*.ps1 redirige la consola de java a 04-Management/Logs).
// En Docker la consola es el log del contenedor: lo vuelca en Logs/{Login,Game}-{Console,Error}-docker.log
// para que la pestaña de journaux del panel lo lea igual. Lo llama api.php (parche) antes de leer.
declare(strict_types=1);
require __DIR__ . '/common.php';

/** Log de un contenedor sin TTY: tramas de 8 bytes (canal, 0, 0, 0, longitud big endian). */
function ops_container_log(string $container, string $stream): string
{
    [$code, $body] = ops_docker('GET', '/containers/' . rawurlencode($container) . '/logs?' . $stream . '=1&tail=3000&timestamps=0');
    if ($code !== 200) return '';
    $out = '';
    $offset = 0;
    $length = strlen($body);
    while ($offset + 8 <= $length) {
        $size = unpack('N', substr($body, $offset + 4, 4))[1];
        $out .= substr($body, $offset + 8, $size);
        $offset += 8 + $size;
    }
    return $out;
}

$dir = ops_management_dir() . '/Logs';
@mkdir($dir, 0775, true);
$containers = ops_containers();
foreach (['Login' => $containers['Login'], 'Game' => $containers['Game']] as $name => $container) {
    file_put_contents("$dir/$name-Console-docker.log", ops_container_log($container, 'stdout'));
    file_put_contents("$dir/$name-Error-docker.log", ops_container_log($container, 'stderr'));
}
