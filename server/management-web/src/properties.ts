/*
Script/File: properties.ts
Description: Lecture des fichiers config.properties Login/Game (port de demonis_read_properties, accounts_read_properties, Get-DemonisProperty).
*/

import fs from 'node:fs';

export class RuntimeError extends Error {}

/**
 * Port fidèle de demonis_read_properties() : la valeur brute est conservée
 * (sans trim), les lignes commençant par #, ! ou ; sont ignorées.
 */
export function readProperties(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    throw new RuntimeError('Configuration absente : ' + filePath);
  }

  const result: Record<string, string> = {};
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r\n|\n|\r/);

  for (const line of lines) {
    if (/^\s*[#!;]/.test(line)) continue;
    const m = /^\s*([^=:#\s][^=:#]*?)\s*[=:]\s*(.*)$/.exec(line);
    if (!m) continue;
    result[m[1]!.trim()] = m[2]!;
  }

  return result;
}

/**
 * Port de accounts_read_properties()/dualclass_read_properties() : variante
 * qui trim la valeur et n'ignore que # et !.
 */
export function readPropertiesTrimmed(
  filePath: string,
  missingMessage = 'Configuration Game introuvable.',
): Record<string, string> {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    throw new RuntimeError(missingMessage);
  }

  const result: Record<string, string> = {};
  for (const raw of fs.readFileSync(filePath, 'utf8').split(/\r\n|\n|\r/)) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#') || line.startsWith('!')) continue;

    let separator = line.indexOf('=');
    if (separator === -1) separator = line.indexOf(':');
    if (separator === -1) continue;

    result[line.slice(0, separator).trim()] = line.slice(separator + 1).trim();
  }
  return result;
}

/** Port de Get-DemonisProperty (préfixe insensible à la casse, null si absent). */
export function getProperty(filePath: string, key: string): string | null {
  if (!fs.existsSync(filePath)) return null;
  for (const raw of fs.readFileSync(filePath, 'utf8').split(/\r\n|\n|\r/)) {
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    if (trimmed.toLowerCase().startsWith(key.toLowerCase())) {
      let rest = trimmed.slice(key.length).trim();
      if (rest.startsWith('=')) rest = rest.slice(1).trim();
      return rest;
    }
  }
  return null;
}

export function isTrue(value: string | undefined, fallback = 'false'): boolean {
  return (value ?? fallback).trim().toLowerCase() === 'true';
}
