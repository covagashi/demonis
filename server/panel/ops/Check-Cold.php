<?php
// Tools/DemonisStudio/Check-Cold.ps1: Studio queda fuera del S06 (depende de Flash y Electron en
// Windows), así que nunca se declara "frío" y Studio no publica.
echo json_encode(['cold' => false, 'blocked' => true, 'uncertain' => true, 'portsOpen' => [], 'reason' => 'Studio non pris en charge sous Linux']), PHP_EOL;
