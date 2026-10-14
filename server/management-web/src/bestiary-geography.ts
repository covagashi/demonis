/*
Script/File: bestiary-geography.ts
Description: Géographie du Bestiaire (zones/régions par monstre) — port de bestiary-geography.php.
*/

import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.ts';

export interface GeoArea {
  id: number;
  name: string;
  [key: string]: unknown;
}

export interface GeoLocation {
  areas: number[];
  zones: number[];
}

export interface Geography {
  areas?: GeoArea[];
  zones?: unknown[];
  monsters?: Record<string, Partial<GeoLocation>>;
  [key: string]: unknown;
}

let cached: Geography | null = null;

/** Les noms legacy d'area_data contiennent déjà des caractères perdus ; réparation par ID uniquement. */
const LABELS: Record<number, [string, string]> = {
  1: ["L'?le des Wabbits", "L'île des Wabbits"],
  2: ["L'?le de Moon", "L'île de Moon"],
  4: ['Tain?la', 'Tainéla'],
  6: ['For?t des Abraknydes', 'Forêt des Abraknydes'],
  11: ['Br?kmar', 'Brâkmar'],
  32: ['La biblioth?que du Ma?tre Corbac', 'La bibliothèque du Maître Corbac'],
  33: ['Donjon des Canid', 'Donjon des Canidés'],
  46: ["Ile d'Otoma", "Île d'Otomaï"],
};

export function geography(): Geography {
  if (cached !== null) return cached;
  const file = path.join(config.dataDir, 'bestiary-geography.json');
  let geo: Geography = {};
  if (fs.existsSync(file) && fs.statSync(file).isFile()) {
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) geo = parsed as Geography;
    } catch {
      geo = {};
    }
  }
  if (Array.isArray(geo.areas)) {
    for (const area of geo.areas) {
      const label = LABELS[Math.trunc(Number(area.id))];
      if (label !== undefined && area.name === label[0]) area.name = label[1];
    }
  }
  cached = geo;
  return geo;
}

export function matchGeography(id: number, region: string, zone: string): boolean {
  const loc = geography().monsters?.[String(id)] ?? {};
  const areas = Array.isArray(loc.areas) ? loc.areas : [];
  const zones = Array.isArray(loc.zones) ? loc.zones : [];
  if (region === '-1') return zones.length === 0;
  return (
    (region === '' || areas.includes(Number.parseInt(region, 10))) &&
    (zone === '' || zones.includes(Number.parseInt(zone, 10)))
  );
}
