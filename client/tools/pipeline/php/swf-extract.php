<?php

/*
 * Punto de entrada de arakne/swf para el pipeline: igual que `vendor/bin/swf-extract`, pero
 * carga antes `overrides/InnerFilters.php` (resplandor y sombra interiores; ver ese fichero).
 */

declare(strict_types=1);

require __DIR__ . '/vendor/autoload.php';
require __DIR__ . '/overrides/InnerFilters.php';

exit((new \Arakne\Swf\Console\ExtractCommand())->execute());
