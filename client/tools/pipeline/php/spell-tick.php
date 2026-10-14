<?php

/*
 * Sprint 09 T2: variante de tick.php para los efectos de hechizo. Idéntica salvo por "h": la
 * lista de rutas de instancias borradas con removeMovieClip, que el frame de su padre sigue
 * colocando y que no se dibujan.
 *
 * Uso: php spell-tick.php <swf> <jobs.json>
 *   jobs.json = {"jobs": [{"name": "shoot" | null, "id": <id de carácter, opcional>,
 *                          "ticks": [{"s": {"<ruta>": <frame>}, "h": ["<ruta>"]}]}]}
 *   name null = línea de tiempo raíz del SWF. Las rutas son las de tick.php.
 * Salida (stdout): como tick.php.
 */

declare(strict_types=1);

use Arakne\Swf\Error\Errors;
use Arakne\Swf\Extractor\DrawableInterface;
use Arakne\Swf\Extractor\Drawer\DrawerInterface;
use Arakne\Swf\Extractor\Drawer\Svg\SvgCanvas;
use Arakne\Swf\Extractor\Modifier\CharacterModifierInterface;
use Arakne\Swf\Extractor\Sprite\SpriteDefinition;
use Arakne\Swf\Extractor\SwfExtractor;
use Arakne\Swf\Extractor\Timeline\Timeline;
use Arakne\Swf\Parser\Structure\Record\ColorTransform;
use Arakne\Swf\Parser\Structure\Record\Rectangle;
use Arakne\Swf\SwfFile;

require __DIR__ . '/vendor/autoload.php';
// resplandor y sombra interiores (sprint 07 T8): arakne 0.5.3 los rechaza
require __DIR__ . '/overrides/InnerFilters.php';

/**
 * Una línea de tiempo congelada en un frame, con sus sublíneas congeladas en el frame que
 * indica `$states` para su ruta.
 */
final class Frozen implements DrawableInterface
{
    /** arakne no implementa algunos filtros (p. ej. inner glow): se reintenta el tick sin filtros */
    public static bool $stripFilters = false;

    /**
     * @param array<string, int> $states
     * @param array<string, true> $hidden
     */
    public function __construct(
        private readonly Timeline $timeline,
        private readonly array $states,
        private readonly string $path,
        private readonly array $hidden = [],
    ) {}

    public function bounds(): Rectangle
    {
        return $this->timeline->bounds;
    }

    public function framesCount(bool $recursive = false): int
    {
        return 1;
    }

    public function transformColors(ColorTransform $colorTransform): static
    {
        return new self($this->timeline->transformColors($colorTransform), $this->states, $this->path, $this->hidden);
    }

    public function modify(CharacterModifierInterface $modifier, int $maxDepth = -1): static
    {
        return $this;
    }

    public function draw(DrawerInterface $drawer, int $frame = 0): DrawerInterface
    {
        $frames = $this->timeline->frames;
        $f = $this->states[$this->path] ?? 0;
        $current = $frames[min($f, count($frames) - 1)];

        $drawer->area($current->bounds);

        $activeClips = [];

        foreach ($current->objects as $object) {
            $child = $object->object;

            if ($child instanceof SpriteDefinition) {
                $p = $this->path === '' ? (string) $object->depth : $this->path . '.' . $object->depth;

                if (isset($this->hidden[$p])) {
                    continue;
                }

                $object = $object->with(object: new self($child->timeline(), $this->states, $p, $this->hidden));
            }

            if ($object->clipDepth !== null) {
                $id = $drawer->startClip($object->object, $object->matrix, 0);
                $activeClips[$id] = $object->clipDepth;

                continue;
            }

            foreach ($activeClips as $id => $depth) {
                if ($depth < $object->depth) {
                    $drawer->endClip($id);
                    unset($activeClips[$id]);
                }
            }

            $drawer->include(
                $object->transformedObject(),
                $object->matrix,
                0,
                self::$stripFilters ? [] : $object->filters,
                $object->blendMode,
                $object->name,
            );
        }

        return $drawer;
    }
}

if ($argc < 3) {
    fwrite(STDERR, "uso: php tick.php <swf> <jobs.json>\n");
    exit(2);
}

$swf = new SwfFile($argv[1], errors: Errors::NONE);
$extractor = new SwfExtractor($swf);
$spec = json_decode((string) file_get_contents($argv[2]), true, 512, JSON_THROW_ON_ERROR);

foreach ($spec['jobs'] as $j => $job) {
    try {
        if ($job['name'] === null) {
            $timeline = $extractor->timeline(false);
        } else {
            // por id de carácter si se da (arakne no encuentra por nombre algunos exports)
            $def = isset($job['id']) ? $extractor->character((int) $job['id']) : $extractor->byName($job['name']);
            $timeline = $def instanceof SpriteDefinition ? $def->timeline() : null;
        }
    } catch (Throwable $e) {
        $timeline = null;
        fwrite(STDERR, "job $j: " . $e->getMessage() . "\n");
    }

    foreach ($job['ticks'] as $t => $tick) {
        if ($timeline === null) {
            echo "E $j $t sin línea de tiempo\n";
            continue;
        }

        try {
            $states = [];
            foreach ($tick['s'] as $path => $frame) {
                $states[(string) $path] = (int) $frame;
            }

            $hidden = [];
            foreach (($tick['h'] ?? []) as $path) {
                $hidden[(string) $path] = true;
            }

            $frozen = new Frozen($timeline, $states, '', $hidden);

            try {
                Frozen::$stripFilters = false;
                $canvas = new SvgCanvas($timeline->bounds, true);
                $frozen->draw($canvas);
                $svg = $canvas->render();
            } catch (Throwable $e) {
                if (stripos($e->getMessage(), 'filter') === false) {
                    throw $e;
                }

                // aviso: el frame sale sin los filtros que arakne no sabe dibujar
                echo "W $j $t " . str_replace("\n", ' ', $e->getMessage()) . "\n";
                Frozen::$stripFilters = true;
                $canvas = new SvgCanvas($timeline->bounds, true);
                $frozen->draw($canvas);
                $svg = $canvas->render();
            } finally {
                Frozen::$stripFilters = false;
            }

            echo "T $j $t " . strlen($svg) . "\n" . $svg . "\n";
        } catch (Throwable $e) {
            echo "E $j $t " . str_replace("\n", ' ', $e->getMessage()) . "\n";
        }
    }

    $extractor->releaseIfOutOfMemory();
}
