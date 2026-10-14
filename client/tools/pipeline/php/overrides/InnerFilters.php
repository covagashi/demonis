<?php

/*
 * Sustituye dos clases de arakne/swf 0.5.3 (LGPL-3.0, Vincent Quatrevieux) para que el
 * resplandor interior (GlowFilter.innerGlow) y la sombra interior (DropShadowFilter.innerShadow)
 * se pinten en lugar de abortar el carácter con RuntimeException. El resto del código es el
 * original de arakne (método `outer`). Se carga desde `../swf-extract.php` antes de que el
 * autoloader de composer pida estas clases, así que las del paquete no llegan a cargarse.
 *
 * Sprint 07, revisión T8: sin esto `o6605`, las 9 `Flag_xx` de loader.swf y
 * `emblems/customset/5` y `8` salían vacíos.
 */

declare(strict_types=1);

namespace Arakne\Swf\Extractor\Drawer\Svg\Filter;

use Arakne\Swf\Parser\Structure\Record\Color;
use Arakne\Swf\Parser\Structure\Record\Filter\DropShadowFilter;
use Arakne\Swf\Parser\Structure\Record\Filter\GlowFilter;

use function abs;
use function ceil;
use function cos;
use function sin;

final class SvgInnerFilter
{
    /**
     * Sombra o resplandor interior: el color se pinta en el complemento del alfa de la forma,
     * desplazado y difuminado, y se recorta con el alfa de la forma.
     */
    public static function inner(SvgFilterBuilder $builder, Color $color, float $distance, float $angle, float $strength, float $blurX, float $blurY, int $passes, bool $knockout, string $in): string
    {
        $dx = $distance * cos($angle);
        $dy = $distance * sin($angle);

        // región explícita alrededor de la forma: el complemento del alfa tiene que valer 1 justo
        // fuera del borde para que el difuminado oscurezca el borde, y resvg 2.6.2 aborta con un
        // filtro `userSpaceOnUse` sin región (ver `stripRegionlessFilters`)
        $builder->addOffset(ceil($blurX * $passes) + abs($dx) + 1, ceil($blurY * $passes) + abs($dy) + 1);

        // complemento del alfa, pintado con el color de la sombra
        [$inverse, $resultId] = $builder->addResultFilter('feColorMatrix', $in);
        $inverse->addAttribute('type', 'matrix');
        $inverse->addAttribute('color-interpolation-filters', 'sRGB');
        $inverse->addAttribute(
            'values',
            '0 0 0 0 ' . ($color->red / 255) . ' ' .
            '0 0 0 0 ' . ($color->green / 255) . ' ' .
            '0 0 0 0 ' . ($color->blue / 255) . ' ' .
            '0 0 0 -1 1'
        );

        if ($dx != 0 || $dy != 0) {
            [$feOffset, $resultId] = $builder->addResultFilter('feOffset', $resultId);
            $feOffset->addAttribute('dx', (string) $dx);
            $feOffset->addAttribute('dy', (string) $dy);
        }

        $resultId = SvgBlurFilter::blur($builder, $blurX, $blurY, $passes, $resultId);

        // opacidad y fuerza después del difuminado, como en Flash
        [$alpha, $resultId] = $builder->addResultFilter('feColorMatrix', $resultId);
        $alpha->addAttribute('type', 'matrix');
        $alpha->addAttribute('color-interpolation-filters', 'sRGB');
        $alpha->addAttribute('values', '1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 ' . ($color->opacity() * $strength) . ' 0');

        // solo dentro de la forma
        [$clip, $resultId] = $builder->addResultFilter('feComposite', $resultId);
        $clip->addAttribute('in2', $in);
        $clip->addAttribute('operator', 'in');

        if ($knockout) {
            return $resultId;
        }

        [$feMerge, $mergeResult] = $builder->addResultFilter('feMerge');
        $feMerge->addChild('feMergeNode')->addAttribute('in', $in);
        $feMerge->addChild('feMergeNode')->addAttribute('in', $resultId);

        return $mergeResult;
    }
}

final class SvgGlowFilter
{
    public static function apply(SvgFilterBuilder $builder, GlowFilter $filter, string $in): string
    {
        if ($filter->innerGlow) {
            return SvgInnerFilter::inner(
                $builder,
                $filter->glowColor,
                0,
                0,
                $filter->strength,
                $filter->blurX,
                $filter->blurY,
                $filter->passes,
                $filter->knockout,
                $in,
            );
        }

        return self::outer(
            $builder,
            $filter->glowColor,
            $filter->blurX,
            $filter->blurY,
            $filter->passes,
            $filter->knockout,
            $in
        );
    }

    public static function outer(SvgFilterBuilder $builder, Color $color, float $blurX, float $blurY, int $passes, bool $knockout, string $in): string
    {
        return SvgDropShadowFilter::outer(
            $builder,
            $color,
            0, // distance
            0, // angle
            1.0, // strength
            $blurX,
            $blurY,
            $passes,
            $knockout,
            $in,
        );
    }
}

final class SvgDropShadowFilter
{
    public static function apply(SvgFilterBuilder $builder, DropShadowFilter $filter, string $in): string
    {
        if ($filter->innerShadow) {
            return SvgInnerFilter::inner(
                $builder,
                $filter->dropShadowColor,
                $filter->distance,
                $filter->angle,
                $filter->strength,
                $filter->blurX,
                $filter->blurY,
                $filter->passes,
                $filter->knockout,
                $in,
            );
        }

        return self::outer(
            $builder,
            $filter->dropShadowColor,
            $filter->distance,
            $filter->angle,
            $filter->strength,
            $filter->blurX,
            $filter->blurY,
            $filter->passes,
            $filter->knockout,
            $in,
        );
    }

    /** Copia literal de arakne/swf 0.5.3. */
    public static function outer(SvgFilterBuilder $builder, Color $color, float $distance, float $angle, float $strength, float $blurX, float $blurY, int $passes, bool $knockout, string $in): string
    {
        $dx = $distance * cos($angle);
        $dy = $distance * sin($angle);

        $resultId = $in;

        if ($dx != 0 || $dy != 0) {
            [$feOffset, $resultId] = $builder->addResultFilter('feOffset', $in);
            $feOffset->addAttribute('dx', (string) $dx);
            $feOffset->addAttribute('dy', (string) $dy);
        }

        // Create the shadow color
        [$shadowColor, $resultId] = $builder->addResultFilter('feColorMatrix', $resultId);

        $shadowColor->addAttribute('type', 'matrix');
        $shadowColor->addAttribute(
            'values',
            '0 0 0 0 ' . ($color->red / 255) . ' ' .
            '0 0 0 0 ' . ($color->green / 255) . ' ' .
            '0 0 0 0 ' . ($color->blue / 255) . ' ' .
            '0 0 0 ' . ($color->opacity() * $strength) . ' 0'
        );

        // Apply a blur on the shadow color
        $resultId = SvgBlurFilter::blur($builder, $blurX, $blurY, $passes, $resultId);

        if ($knockout) {
            return $resultId;
        }

        // Merge the shadow with the original shape
        [$feMerge, $mergeResult] = $builder->addResultFilter('feMerge');

        $feMergeNode1 = $feMerge->addChild('feMergeNode');
        $feMergeNode1->addAttribute('in', $resultId);

        $feMergeNode2 = $feMerge->addChild('feMergeNode');
        $feMergeNode2->addAttribute('in', $in);

        return $mergeResult;
    }
}
