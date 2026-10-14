/*
Script/File: http.ts
Description: Sécurité LAN, session, CSRF et réponses JSON de Demonis Admin (port de bootstrap.php) + mapping des erreurs PHP.
*/

import crypto from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { config } from './config.ts';

declare module 'express-session' {
  interface SessionData {
    csrf?: string;
  }
}

/** Équivalent d'InvalidArgumentException : réponse 400. */
export class InvalidArgument extends Error {}

/** Réponse JSON terminale avec statut explicite (équivalent demonis_json(..., status)). */
export class JsonResponse extends Error {
  readonly payload: Record<string, unknown>;
  readonly status: number;

  constructor(payload: Record<string, unknown>, status: number) {
    super(typeof payload.error === 'string' ? payload.error : 'json');
    this.payload = payload;
    this.status = status;
  }
}

export function fail(error: string, status: number): never {
  throw new JsonResponse({ ok: false, error }, status);
}

/** Port de demonis_json() : UTF-8, slashes et unicode non échappés. */
export function sendJson(res: Response, payload: Record<string, unknown>, status = 200): void {
  res.status(status);
  res.set('Content-Type', 'application/json; charset=UTF-8');
  let body: string;
  try {
    body = JSON.stringify(payload);
  } catch {
    res.status(500);
    body = '{"ok":false,"error":"Impossible d’encoder la réponse JSON."}';
  }
  res.send(body);
}

// ---------------------------------------------------------------------------
// Accès réseau local (demonis_client_allowed + .htaccess)
// ---------------------------------------------------------------------------

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n > 255) return null;
    value = value * 256 + n;
  }
  return value;
}

function normalizeIp(ip: string): string {
  if (ip.startsWith('::ffff:')) return ip.slice(7);
  return ip;
}

function inNetwork(ip: string, cidr: string): boolean {
  const [base, bitsText] = cidr.split('/');
  const baseInt = ipv4ToInt(base ?? '');
  const ipInt = ipv4ToInt(ip);
  if (baseInt === null || ipInt === null) return false;
  const bits = bitsText === undefined ? 32 : Number(bitsText);
  if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false;
  if (bits === 0) return true;
  const mask = (0xffffffff << (32 - bits)) >>> 0;
  return (baseInt & mask) >>> 0 === (ipInt & mask) >>> 0;
}

export function clientAllowed(remote: string | undefined): boolean {
  const ip = normalizeIp(remote ?? '');
  if (ip === '127.0.0.1' || ip === '::1') return true;
  return config.allowedNetworks.some((network) => inNetwork(ip, network));
}

export const lanGuard: RequestHandler = (req, res, next) => {
  if (!clientAllowed(req.socket.remoteAddress)) {
    res.status(403).type('text/plain; charset=UTF-8').send('Demonis Admin est réservé au réseau local.');
    return;
  }
  next();
};

// ---------------------------------------------------------------------------
// CSRF (demonis_csrf_token / demonis_require_csrf)
// ---------------------------------------------------------------------------

export function csrfToken(req: Request): string {
  if (!req.session.csrf) {
    req.session.csrf = crypto.randomBytes(32).toString('hex');
  }
  return req.session.csrf;
}

export function requireCsrf(req: Request): void {
  const provided = String(postField(req, 'csrf') ?? '');
  const expected = csrfToken(req);
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    fail('Jeton CSRF invalide.', 403);
  }
}

export function requirePost(req: Request): void {
  if (req.method !== 'POST') fail('Méthode HTTP invalide.', 405);
}

// ---------------------------------------------------------------------------
// Paramètres ($_GET / $_POST)
// ---------------------------------------------------------------------------

function scalar(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0];
  return undefined;
}

export function getField(req: Request, key: string): string | undefined {
  return scalar((req.query as Record<string, unknown>)[key]);
}

export function postField(req: Request, key: string): string | undefined {
  const body = req.body as Record<string, unknown> | undefined;
  return scalar(body?.[key]);
}

/** Chaîne PHP d'un scalaire ($_GET/$_POST ou colonne SQL). */
export function asText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean')
    return String(value);
  return '';
}

/** (int) PHP : tronque, 0 si non numérique. */
export function toInt(value: unknown): number {
  const text = asText(value).trim();
  const m = /^[+-]?\d+/.exec(text);
  if (!m) return 0;
  const n = Number.parseInt(m[0], 10);
  return Number.isFinite(n) ? n : 0;
}

/** (float) PHP sur une chaîne. */
export function toFloat(value: unknown): number {
  const text = asText(value).trim();
  const m = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(text);
  if (!m) return 0;
  const n = Number.parseFloat(m[0]);
  return Number.isFinite(n) ? n : 0;
}

/** filter_var(FILTER_VALIDATE_INT) : null si invalide. */
export function validateInt(value: unknown): number | null {
  const text = asText(value).trim();
  if (!/^[+-]?\d+$/.test(text)) return null;
  const n = Number(text);
  return Number.isSafeInteger(n) ? n : null;
}

export function isDigits(value: string): boolean {
  return /^\d+$/.test(value);
}

/** is_numeric() PHP (forme décimale simple, espace initial toléré). */
export function isNumeric(value: unknown): boolean {
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'string') return false;
  return /^\s*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(value);
}

// ---------------------------------------------------------------------------
// Enveloppe async + gestion d'erreur (try/catch des scripts PHP)
// ---------------------------------------------------------------------------

export type Handler = (req: Request, res: Response) => Promise<void> | void;

export function wrap(handler: Handler): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(handler(req, res)).catch((error: unknown) => {
      next(error);
    });
  };
}

export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (res.headersSent) return;
  if (error instanceof JsonResponse) {
    sendJson(res, error.payload, error.status);
    return;
  }
  if (error instanceof InvalidArgument) {
    sendJson(res, { ok: false, error: error.message }, 400);
    return;
  }
  const message = error instanceof Error ? error.message : String(error);
  sendJson(res, { ok: false, error: message }, 500);
}
