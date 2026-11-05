<?php
/*
 * Traducción al español del panel PHP de upstream (sprint S09).
 *
 *   php panel-i18n.php extract <public> <es.json> [<lang>]
 *                                                  saca los textos visibles en francés a la tabla
 *                                                  (conserva las traducciones que ya tenga); con <lang>
 *                                                  (client/assets-web/lang) usa además como señal las
 *                                                  palabras de lang/fr que no están en lang/es
 *                                                  (conserva las traducciones que ya tenga)
 *   php panel-i18n.php apply   <public> <es.json>   sustituye los textos en <public>, en el sitio;
 *                                                  falla si un texto traducido ya no aparece
 *   php panel-i18n.php pending <es.json>            cuenta las entradas sin traducir
 *
 * Extracción y aplicación comparten el mismo análisis (HTML, PHP y JS): solo se tocan textos de
 * nodos HTML, atributos visibles y cadenas literales de JS y PHP, nunca comentarios,
 * identificadores ni subcadenas de otro texto. La aplicación es de una sola pasada por fichero.
 */

declare(strict_types=1);

const VISIBLE_ATTRS = ['title', 'placeholder', 'aria-label', 'alt', 'label', 'value', 'data-title',
    'data-label', 'data-confirm', 'data-empty', 'data-tip', 'data-tooltip', 'data-placeholder'];
const CODE_TAGS = ['code', 'pre', 'kbd', 'samp'];
const FR_ACCENTS = '/[àâäçéèêëîïôöùûüÿœæÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŒÆ’«»…]/u';
const FR_WORDS = '/(?<![\p{L}\'’])(le|la|les|des|du|de|un|une|et|est|sont|pour|avec|sans|aucun|aucune|sur|dans|pas|ne|vous|votre|vos|cette|ces|ce|au|aux|en|ou|qui|que|quoi|être|fichier|fichiers|compte|comptes|serveur|joueur|joueurs|erreur|sauvegarde|charger|chargement|actif|inactif|oui|non|tous|toutes|tout|par|leur|leurs|nouveau|nouvelle|ouvrir|fermer|enregistrer|supprimer|ajouter|modifier|annuler|valider|rechercher|aucune?|niveau|objet|objets|sort|sorts|quête|quêtes|carte|cartes|monstre|monstres|personnage|personnages|niveaux|bloc|blocs)(?![\p{L}])/iu';

final class Seg
{
    /** @param list<string> $ctx capas de escape, de dentro afuera: text, attr", attr', js', js", js`, php', php", heredoc */
    public function __construct(public int $start, public int $len, public string $text, public array $ctx, public bool $code)
    {
    }
}

final class Scanner
{
    /** @var list<Seg> */
    public array $segs = [];
    private int $n;
    private int $codeDepth = 0;

    public function __construct(private string $s, private string $ext)
    {
        $this->n = strlen($s);
    }

    /** @return list<Seg> */
    public function run(): array
    {
        if ($this->ext === 'js') {
            $this->js(0, $this->n, false);
        } else {
            $this->html(0, $this->n, [], true);
        }
        return $this->segs;
    }

    private function at(int $i, string $lit): bool
    {
        return substr_compare($this->s, $lit, $i, strlen($lit)) === 0;
    }

    private function atCi(int $i, string $lit): bool
    {
        return $i + strlen($lit) <= $this->n && strcasecmp(substr($this->s, $i, strlen($lit)), $lit) === 0;
    }

    private function find(string $lit, int $from, int $end): int
    {
        $p = strpos($this->s, $lit, $from);
        return $p === false || $p > $end ? $end : $p;
    }

    private function findCi(string $lit, int $from, int $end): int
    {
        $p = stripos($this->s, $lit, $from);
        return $p === false || $p > $end ? $end : $p;
    }

    /** Añade un segmento con el texto recortado de [a, b). */
    private function add(int $a, int $b, array $ctx): void
    {
        if ($b <= $a) {
            return;
        }
        $raw = substr($this->s, $a, $b - $a);
        $lt = strlen($raw) - strlen(ltrim($raw));
        $t = trim($raw);
        if ($t === '') {
            return;
        }
        $this->segs[] = new Seg($a + $lt, strlen($t), $t, $ctx, $this->codeDepth > 0);
    }

    /** HTML entre [i, end). $top: fichero de nivel superior (PHP y <script> activos). */
    private function html(int $i, int $end, array $outer, bool $top): int
    {
        if (!$top) {
            // Trozo de cadena que empieza a mitad de etiqueta (plantilla partida por ${...}).
            $gt = strpos($this->s, '>', $i);
            $lt = strpos($this->s, '<', $i);
            $tail = $gt !== false && $gt < $end && ($lt === false || $lt > $gt);
            $prefixEnd = $tail ? $gt : ($lt === false || $lt >= $end ? $end : -1);
            if ($prefixEnd > $i) {
                $prefix = substr($this->s, $i, $prefixEnd - $i);
                if (preg_match_all('/([a-zA-Z][a-zA-Z0-9_:\-]*)\s*=\s*(["\'])(.*?)\2/s', $prefix, $ms, PREG_SET_ORDER | PREG_OFFSET_CAPTURE)) {
                    foreach ($ms as $m) {
                        if (in_array(strtolower($m[1][0]), VISIBLE_ATTRS, true)) {
                            $this->add($i + $m[3][1], $i + $m[3][1] + strlen($m[3][0]), array_merge(['attr' . $m[2][0]], $outer));
                        }
                    }
                }
                if ($tail) {
                    $i = $gt + 1;
                }
            }
        }
        $textStart = $i;
        while ($i < $end) {
            $c = $this->s[$i];
            if ($top && $c === '<' && $this->at($i, '<?')) {
                $this->add($textStart, $i, array_merge(['text'], $outer));
                $i = $this->php($i + ($this->at($i, '<?php') ? 5 : ($this->at($i, '<?=') ? 3 : 2)));
                $textStart = $i;
                continue;
            }
            if ($c === '<' && $this->at($i, '<!--')) {
                $this->add($textStart, $i, array_merge(['text'], $outer));
                $i = min($end, $this->find('-->', $i + 4, $end) + 3);
                $textStart = $i;
                continue;
            }
            if ($c === '<' && $i + 1 < $end && preg_match('/[a-zA-Z\/!]/', $this->s[$i + 1])) {
                $this->add($textStart, $i, array_merge(['text'], $outer));
                $i = $this->tag($i, $end, $outer, $top);
                $textStart = $i;
                continue;
            }
            if ($c === '>') {
                // Cola de una etiqueta partida (cadena de JS cortada por ${...}).
                $textStart = $i + 1;
            }
            $i++;
        }
        $this->add($textStart, $end, array_merge(['text'], $outer));
        return $end;
    }

    private function tag(int $i, int $end, array $outer, bool $top): int
    {
        $i++;
        $closing = false;
        if ($i < $end && $this->s[$i] === '/') {
            $closing = true;
            $i++;
        }
        if ($i < $end && $this->s[$i] === '!') {
            return min($end, $this->find('>', $i, $end) + 1);
        }
        $ns = $i;
        while ($i < $end && preg_match('/[a-zA-Z0-9\-]/', $this->s[$i])) {
            $i++;
        }
        $name = strtolower(substr($this->s, $ns, $i - $ns));
        while ($i < $end && $this->s[$i] !== '>') {
            if ($top && $this->at($i, '<?')) {
                $i = $this->php($i + 2);
                continue;
            }
            if (preg_match('/[a-zA-Z_:@\-]/', $this->s[$i])) {
                $as = $i;
                while ($i < $end && preg_match('/[a-zA-Z0-9_:@\-.]/', $this->s[$i])) {
                    $i++;
                }
                $attr = strtolower(substr($this->s, $as, $i - $as));
                while ($i < $end && ctype_space($this->s[$i])) {
                    $i++;
                }
                if ($i < $end && $this->s[$i] === '=') {
                    $i++;
                    while ($i < $end && ctype_space($this->s[$i])) {
                        $i++;
                    }
                    if ($i < $end && ($this->s[$i] === '"' || $this->s[$i] === "'")) {
                        $q = $this->s[$i];
                        $vs = $i + 1;
                        $ve = $this->find($q, $vs, $end);
                        if (in_array($attr, VISIBLE_ATTRS, true) && !str_contains(substr($this->s, $vs, $ve - $vs), '<?')) {
                            $this->add($vs, $ve, array_merge(['attr' . $q], $outer));
                        } elseif ($top && str_contains(substr($this->s, $vs, $ve - $vs), '<?')) {
                            // Valor con PHP dentro: se recorre el PHP y se saltan los trozos literales.
                            $k = $vs;
                            while ($k < $ve) {
                                if ($this->at($k, '<?')) {
                                    $k = $this->php($k + 2);
                                    $ve = $this->find($q, $k, $end);
                                } else {
                                    $k++;
                                }
                            }
                        }
                        $i = min($end, $ve + 1);
                    }
                }
                continue;
            }
            $i++;
        }
        $i = min($end, $i + 1);
        if ($closing) {
            if (in_array($name, CODE_TAGS, true) && $this->codeDepth > 0) {
                $this->codeDepth--;
            }
            return $i;
        }
        if (in_array($name, CODE_TAGS, true)) {
            $this->codeDepth++;
        }
        if ($name === 'script' && $top) {
            $close = $this->findCi('</script', $i, $end);
            $this->js($i, $close, false);
            return $close;
        }
        if ($name === 'style') {
            return $top ? $this->findCi('</style', $i, $end) : $this->findCi('</style', $i, $end);
        }
        return $i;
    }

    /** PHP desde i hasta ?> (devuelve la posición tras ?>). */
    private function php(int $i): int
    {
        $n = $this->n;
        while ($i < $n) {
            $c = $this->s[$i];
            if ($c === '?' && $this->at($i, '?>')) {
                return $i + 2;
            }
            if (($c === '#' && !$this->at($i, '#[')) || $this->at($i, '//')) {
                while ($i < $n && $this->s[$i] !== "\n" && !$this->at($i, '?>')) {
                    $i++;
                }
                continue;
            }
            if ($this->at($i, '/*')) {
                $i = min($n, $this->find('*/', $i + 2, $n) + 2);
                continue;
            }
            if ($c === "'" || $c === '"') {
                $j = $this->endQuote($i + 1, $c, $n);
                $this->str($i + 1, $j, 'php' . $c);
                $i = $j + 1;
                continue;
            }
            if ($this->at($i, '<<<') && preg_match('/\G<<<[ \t]*([\'"]?)([A-Za-z_]\w*)\1\r?\n/', $this->s, $m, 0, $i)) {
                $bs = $i + strlen($m[0]);
                if (!preg_match('/\r?\n[ \t]*' . $m[2] . '\b/', $this->s, $mm, PREG_OFFSET_CAPTURE, $bs)) {
                    return $n;
                }
                $be = $mm[0][1];
                $this->str($bs, $be, 'heredoc');
                $i = $be + strlen($mm[0][0]);
                continue;
            }
            $i++;
        }
        return $n;
    }

    private function endQuote(int $i, string $q, int $end): int
    {
        while ($i < $end) {
            $c = $this->s[$i];
            if ($c === '\\') {
                $i += 2;
                continue;
            }
            if ($c === $q) {
                return $i;
            }
            $i++;
        }
        return $end;
    }

    /** Contenido de una cadena literal [a, b). */
    private function str(int $a, int $b, string $ctx): void
    {
        $body = substr($this->s, $a, $b - $a);
        if (preg_match('/<[a-zA-Z\/!]/', $body)) {
            $this->html($a, $b, [$ctx], false);
        } else {
            $this->add($a, $b, [$ctx]);
        }
    }

    /** JS entre [i, end). $brace: para en la llave que cierra un ${...} (devuelve su posición). */
    private function js(int $i, int $end, bool $brace): int
    {
        $depth = 0;
        $prev = '';
        while ($i < $end) {
            $c = $this->s[$i];
            if (ctype_space($c)) {
                $i++;
                continue;
            }
            if ($this->at($i, '//')) {
                $i = $this->find("\n", $i, $end);
                continue;
            }
            if ($this->at($i, '/*')) {
                $i = min($end, $this->find('*/', $i + 2, $end) + 2);
                continue;
            }
            if ($c === "'" || $c === '"') {
                $j = $this->endQuote($i + 1, $c, $end);
                $this->str($i + 1, $j, 'js' . $c);
                $i = $j + 1;
                $prev = 'a';
                continue;
            }
            if ($c === '`') {
                $i = $this->template($i + 1, $end);
                $prev = 'a';
                continue;
            }
            if ($c === '/' && ($prev === '' || str_contains('(,=:[!&|?{};+-*%<>~^', $prev) || $prev === 'k')) {
                $i = $this->regex($i + 1, $end);
                $prev = 'a';
                continue;
            }
            if ($brace) {
                if ($c === '{') {
                    $depth++;
                } elseif ($c === '}') {
                    if ($depth === 0) {
                        return $i;
                    }
                    $depth--;
                }
            }
            if (preg_match('/[A-Za-z_$]/', $c)) {
                $ws = $i;
                while ($i < $end && preg_match('/[A-Za-z0-9_$]/', $this->s[$i])) {
                    $i++;
                }
                $word = substr($this->s, $ws, $i - $ws);
                $prev = in_array($word, ['return', 'typeof', 'case', 'in', 'of', 'yield', 'await', 'void', 'delete'], true) ? 'k' : 'a';
                continue;
            }
            $prev = ($c === ')' || $c === ']' || preg_match('/[0-9]/', $c)) ? 'a' : $c;
            $i++;
        }
        return $end;
    }

    private function regex(int $i, int $end): int
    {
        $class = false;
        while ($i < $end && $this->s[$i] !== "\n") {
            $c = $this->s[$i];
            if ($c === '\\') {
                $i += 2;
                continue;
            }
            if ($c === '[') {
                $class = true;
            } elseif ($c === ']') {
                $class = false;
            } elseif ($c === '/' && !$class) {
                $i++;
                while ($i < $end && ctype_alpha($this->s[$i])) {
                    $i++;
                }
                return $i;
            }
            $i++;
        }
        return $i;
    }

    /** Plantilla de JS desde el carácter tras la comilla invertida; devuelve la posición tras la de cierre. */
    private function template(int $i, int $end): int
    {
        $pieces = [];
        $exprs = [];
        $ps = $i;
        while ($i < $end) {
            $c = $this->s[$i];
            if ($c === '\\') {
                $i += 2;
                continue;
            }
            if ($c === '`') {
                break;
            }
            if ($c === '$' && $this->at($i, '${')) {
                $pieces[] = [$ps, $i];
                $es = $i + 2;
                $i = $this->jsDry($es, $end);
                $exprs[] = [$es, $i];
                $i++;
                $ps = $i;
                continue;
            }
            $i++;
        }
        $pieces[] = [$ps, min($i, $end)];
        $whole = substr($this->s, $pieces[0][0], $pieces[count($pieces) - 1][1] - $pieces[0][0]);
        $markup = false;
        foreach ($pieces as [$a, $b]) {
            if (preg_match('/<[a-zA-Z\/!]/', substr($this->s, $a, $b - $a))) {
                $markup = true;
            }
        }
        $quotedExpr = false;
        foreach ($exprs as [$a, $b]) {
            if (preg_match('/[\'"`]/', substr($this->s, $a, $b - $a))) {
                $quotedExpr = true;
            }
        }
        if (!$markup && !$quotedExpr) {
            $this->add($pieces[0][0], $pieces[count($pieces) - 1][1], ['js`']);
        } else {
            foreach ($pieces as [$a, $b]) {
                if ($markup) {
                    $this->html($a, $b, ['js`'], false);
                } else {
                    $this->add($a, $b, ['js`']);
                }
            }
            foreach ($exprs as [$a, $b]) {
                $this->js($a, $b, false);
            }
        }
        unset($whole);
        return min($end, $i + 1);
    }

    /** Busca el final de un ${...} sin registrar segmentos (se recorre después si hace falta). */
    private function jsDry(int $i, int $end): int
    {
        $saved = $this->segs;
        $r = $this->js($i, $end, true);
        $this->segs = $saved;
        return $r;
    }
}

function looks_french(string $t, Seg $seg): bool
{
    if (strlen($t) < 2 || !preg_match('/\p{L}{2}/u', $t)) {
        return false;
    }
    $html = in_array($seg->ctx[0], ['text', 'attr"', "attr'"], true);
    $signal = preg_match(FR_ACCENTS, $t) || preg_match(FR_WORDS, $t);
    if (!$signal && ($html || str_contains($t, ' ')) && preg_match_all('/\p{L}{3,}/u', mb_strtolower($t), $words)) {
        // Palabra solo francesa; en cadenas de código, solo frases (un identificador no lleva espacios).
        $signal = array_intersect_key(array_flip($words[0]), $GLOBALS['FR_VOCAB'] ?? []) !== [];
    }
    if ($seg->code) {
        return (bool) $signal;
    }
    if (preg_match('/^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|SHOW|REPLACE|DROP)\b/i', $t)
        || preg_match('/\b(FROM|WHERE|JOIN)\b/', $t)) {
        return false;
    }
    if ($html) {
        // Texto visible: todo lo que tenga palabras, salvo tokens técnicos sueltos.
        return $signal || preg_match('/\p{L}{2,}[\s\p{P}]+\p{L}{2,}/u', $t) && !preg_match('/^[\w.\-\/:#@]+$/', $t)
            || preg_match('/^\p{Lu}\p{Ll}{2,}[.:!?]?$/u', $t) || preg_match('/^\p{Lu}{4,}$/u', $t);
    }
    if (preg_match('/^[a-z0-9_\-.:\/#\[\]=*>+~ ]+$/', $t) && !$signal) {
        return false; // selectores, clases, claves
    }
    if (!str_contains($t, ' ') && preg_match('/[_\/\\\\#=(){};]/', $t)) {
        return false;
    }
    return $signal || preg_match('/^\p{Lu}\p{Ll}+(\s+\p{L}+)+/u', $t) || preg_match('/^\p{Lu}\p{Ll}{2,}[.:!?…]?$/u', $t);
}

/** @return list<string> */
function panel_files(string $root): array
{
    $out = [];
    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS));
    foreach ($it as $f) {
        $rel = substr($f->getPathname(), strlen($root) + 1);
        if (str_starts_with($rel, 'assets/videos/')) {
            continue;
        }
        if (preg_match('/\.(php|js|html)$/', $rel)) {
            $out[] = $rel;
        }
    }
    sort($out);
    return $out;
}

/** @return list<Seg> */
function scan_file(string $src, string $rel): array
{
    return (new Scanner($src, pathinfo($rel, PATHINFO_EXTENSION)))->run();
}

function escape_for(string $es, array $ctx): string
{
    foreach ($ctx as $layer) {
        switch ($layer) {
            case 'attr"':
                $es = str_replace('"', '&quot;', $es);
                break;
            case "attr'":
                $es = str_replace("'", '&#39;', $es);
                break;
            case "js'":
            case "php'":
                $es = preg_replace("/(?<!\\\\)'/", "\\'", $es);
                break;
            case 'js"':
            case 'php"':
                $es = preg_replace('/(?<!\\\\)"/', '\\"', $es);
                break;
            case 'js`':
                $es = preg_replace('/(?<!\\\\)`/', '\\`', $es);
                break;
        }
    }
    return $es;
}

function load_doc(string $path): array
{
    return is_file($path) ? json_decode((string) file_get_contents($path), true, 512, JSON_THROW_ON_ERROR) : [];
}

function load_table(string $path): array
{
    return load_doc($path)['entries'] ?? [];
}

function save_table(string $path, array $entries): void
{
    $doc = [
        '_info' => 'Tabla del sprint S09: texto francés del panel (clave) a texto español. La genera '
            . '«php panel-i18n.php extract» y la aplica el Dockerfile. «es» igual a la clave: se deja tal cual. '
            . '«code»: sustituciones exactas de código (plurales hechos con «s») que se aplican antes.',
        'code' => load_doc($path)['code'] ?? [],
        'entries' => $entries,
    ];
    file_put_contents($path, json_encode($doc, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n");
}

function load_vocabulary(string $lang): array
{
    $count = static function (string $dir): array {
        $c = [];
        foreach (glob("$dir/*.json") as $f) {
            preg_match_all('/\p{L}{3,}/u', mb_strtolower((string) file_get_contents($f)), $m);
            foreach ($m[0] as $w) {
                $c[$w] = ($c[$w] ?? 0) + 1;
            }
        }
        return $c;
    };
    $es = $count("$lang/es");
    return array_filter($count("$lang/fr"), static fn(int $n, string $w): bool => $n >= 5 && !isset($es[$w]), ARRAY_FILTER_USE_BOTH);
}

function cmd_extract(string $root, string $table, ?string $lang): void
{
    if ($lang !== null) {
        $GLOBALS['FR_VOCAB'] = load_vocabulary($lang);
    }
    $old = load_table($table);
    $entries = [];
    foreach (panel_files($root) as $rel) {
        foreach (scan_file(str_replace("\r\n", "\n", (string) file_get_contents("$root/$rel")), $rel) as $seg) {
            if (!looks_french($seg->text, $seg)) {
                continue;
            }
            if (!isset($entries[$seg->text])) {
                $entries[$seg->text] = ['es' => $old[$seg->text]['es'] ?? '', 'files' => []];
            }
            if (!in_array($rel, $entries[$seg->text]['files'], true)) {
                $entries[$seg->text]['files'][] = $rel;
            }
        }
    }
    save_table($table, $entries);
    $done = count(array_filter($entries, static fn(array $e): bool => $e['es'] !== ''));
    fwrite(STDERR, sprintf("%d textos (%d traducidos)\n", count($entries), $done));
}

function cmd_apply(string $root, string $table): void
{
    $doc = load_doc($table);
    $entries = $doc['entries'] ?? [];
    $codeMissing = [];
    foreach ($doc['code'] ?? [] as $fix) {
        $path = "$root/{$fix['file']}";
        $src = str_replace("\r\n", "\n", (string) @file_get_contents($path));
        if (substr_count($src, $fix['from']) !== 1) {
            $codeMissing[] = "{$fix['file']}: {$fix['from']}";
            continue;
        }
        file_put_contents($path, str_replace($fix['from'], $fix['to'], $src));
    }
    $used = [];
    $changed = 0;
    foreach (panel_files($root) as $rel) {
        $path = "$root/$rel";
        $src = str_replace("\r\n", "\n", (string) file_get_contents($path));
        $out = $src;
        $segs = scan_file($src, $rel);
        usort($segs, static fn(Seg $a, Seg $b): int => $b->start <=> $a->start);
        foreach ($segs as $seg) {
            $e = $entries[$seg->text] ?? null;
            if ($e === null || $e['es'] === '' || $e['es'] === $seg->text) {
                continue;
            }
            $used[$seg->text] = true;
            $out = substr_replace($out, escape_for($e['es'], $seg->ctx), $seg->start, $seg->len);
        }
        $out = str_replace(['lang="fr"', "'fr-FR'", '"fr-FR"'], ['lang="es"', "'es-ES'", '"es-ES"'], $out);
        if ($out !== $src) {
            file_put_contents($path, $out);
            $changed++;
        }
    }
    $missing = [];
    foreach ($entries as $fr => $e) {
        if ($e['es'] !== '' && $e['es'] !== $fr && !isset($used[$fr])) {
            $missing[] = $fr;
        }
    }
    fwrite(STDERR, sprintf("%d ficheros traducidos, %d textos aplicados\n", $changed, count($used)));
    foreach ($codeMissing as $c) {
        fwrite(STDERR, "Sustitución de código que ya no aparece una sola vez: $c\n");
    }
    if ($codeMissing !== []) {
        exit(1);
    }
    if ($missing !== []) {
        fwrite(STDERR, "Textos de la tabla que ya no aparecen en el panel (¿upstream cambió?):\n");
        foreach ($missing as $fr) {
            fwrite(STDERR, '  - ' . mb_strimwidth(str_replace("\n", ' ', $fr), 0, 120, '…') . "\n");
        }
        exit(1);
    }
}

function cmd_pending(string $table): void
{
    $entries = load_table($table);
    $pending = array_filter($entries, static fn(array $e): bool => $e['es'] === '');
    echo count($pending) . ' de ' . count($entries) . " sin traducir\n";
}

$cmd = $argv[1] ?? '';
match ($cmd) {
    'extract' => cmd_extract(rtrim($argv[2], '/'), $argv[3], isset($argv[4]) ? rtrim($argv[4], '/') : null),
    'apply' => cmd_apply(rtrim($argv[2], '/'), $argv[3]),
    'pending' => cmd_pending($argv[2]),
    default => (function (): void {
        fwrite(STDERR, "uso: php panel-i18n.php extract|apply <public> <es.json> | pending <es.json>\n");
        exit(2);
    })(),
};
