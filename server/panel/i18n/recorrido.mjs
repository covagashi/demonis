// Recorrido del panel en español (sprint S09, T4).
//
//   node server/panel/i18n/recorrido.mjs [http://127.0.0.1:8088] [--acciones]
//
// Recorre todas las páginas enlazadas desde index.php (mismo origen, sin api-*), busca texto
// francés en lo visible (texto, title, placeholder, aria-label) y anota los errores de JS. Con
// --acciones pulsa además Guardar, Copia SQL, Detener Game e Iniciar Game, y abre Cuentas.
// Sale con 1 si hay texto francés fuera de las excepciones, errores de JS o una acción falla.
// Con RECORRIDO_TODO=1 lista todas las líneas. Playwright se toma del cliente (client/apps/web).
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, '../../../client/apps/web/package.json'));
const { chromium } = require('@playwright/test');

const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:8088').replace(/\/$/, '');
const withActions = args.includes('--acciones');

// Detector de francés: palabras que no existen en español y letras que el español no usa.
const FRENCH_WORDS = /(?<![\p{L}'’])(les|des|du|une|et|est|sont|pour|avec|sans|aucun|aucune|dans|pas|vous|votre|vos|cette|ces|être|déjà|fichier|fichiers|joueur|joueurs|erreur|sauvegarde|chargement|oui|où|après|très|leurs?|lorsque|ainsi|aussi|depuis|toujours|jamais|chaque|selon|encore|peut|doit|sera|seront|été|avant|ici|enregistrer|supprimer|ajouter|modifier|annuler|fermer|ouvrir|rechercher|démarrer|arrêter|redémarrer|actualiser|quête|quêtes|sorts?|donjons?|succès|métiers?)(?![\p{L}])/giu;
const FRENCH_LETTERS = /[èêëçùûîïôœ]|(?<![\p{L}])à(?![\p{L}])/u;
// Excepciones: nombres propios del juego sin nombre oficial en el lang es (PNJ, jefes de Osavora,
// hechizos 2.x), ejemplos de código y mensajes que devuelve el Java del game (sprint 46 T4).
const EXCEPTIONS = [
  /Mélanie|Hélène|Gisèle|Crâ|Écaflip|Sacrieur|Pandawa|Rhinocéros|Bworkette|Kwakwa|Boufcoul|Craqueleur/u,
  /Michèle Seyroth|Isidor Fèvre|Agnès Péha|Mansobèse|Jozébo|Gélijestad|Givrefoux|Rébro|Kimo/u,
  /Déchireuse|Vénérable Endormi|Supervizœuf|Poinçon|Javeline de Myr|Diogène|Grimebène|Fumigène|Fantômat|Fricochère|Sanglacier|Smilomouth|Mamansot|Arête/u,
  /Gévaudan Eau|Rave désenvoûtement|Sortilège de La Bestia/u,
  /VOTRE_DOSSIER_WAMP[^\s"]*/u,
  /« Il faut être maître d'un groupe »|\.succès|\.fouiller|Sauvegarde terminée\./u,
  /^<item .*$/u,
];
// Contenido que viene de la base de datos o de Runtime/ (datos del juego en francés, sprint 46).
const DATA_SELECTORS = {
  '/bestiary.php': '#region option:not(:first-child), #zone option:not(:first-child), #lootSource option:not(:first-child), .monster-summary strong, datalist option',
};

const findings = [];
const jsErrors = [];
const failures = [];

function frenchIn(text) {
  const hits = [];
  for (const raw of text.split('\n')) {
    let line = raw.trim();
    if (!line) continue;
    for (const re of EXCEPTIONS) line = line.replace(new RegExp(re.source, 'gu'), '');
    const words = [...line.matchAll(FRENCH_WORDS)].map((m) => m[0].toLowerCase());
    const letters = FRENCH_LETTERS.test(line);
    if (words.length >= 2 || (letters && words.length >= 1) || (letters && /[èêçœ]/u.test(line))) {
      hits.push({ line: raw.trim().slice(0, 160), words: [...new Set(words)] });
    }
  }
  return hits;
}

async function visibleText(page, rel) {
  return page.evaluate((dataSelector) => {
    if (dataSelector) for (const el of document.querySelectorAll(dataSelector)) el.remove();
    const parts = [document.title, document.body ? document.body.innerText : ''];
    for (const el of document.querySelectorAll('[title],[placeholder],[aria-label]')) {
      for (const a of ['title', 'placeholder', 'aria-label']) {
        const v = el.getAttribute(a);
        if (v) parts.push(v);
      }
    }
    return parts.join('\n');
  }, DATA_SELECTORS[rel] ?? null);
}

const browser = await chromium.launch();
const context = await browser.newContext({ locale: 'es-ES' });
const page = await context.newPage();
let current = '';
page.on('pageerror', (e) => jsErrors.push(`${current}: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) jsErrors.push(`${current}: ${m.text()}`);
});
page.on('dialog', (d) => d.accept());

const queue = ['/index.php'];
const seen = new Set(queue);
while (queue.length > 0) {
  const rel = queue.shift();
  current = rel;
  const res = await page.goto(base + rel, { waitUntil: 'networkidle', timeout: 60000 }).catch((e) => e);
  // Excepciones de upstream: el Studio no funciona en Linux (página de mantenimiento con 503) y
  // /demonis/ es el CMS de la instalación Windows, que no existe aquí.
  const expected = (rel === '/studio.php' && res?.status?.() === 503) || rel === '/demonis/';
  if (res instanceof Error || !res || (res.status() >= 400 && !expected)) {
    failures.push(`${rel}: no abre (${res instanceof Error ? res.message.split('\n')[0] : res?.status()})`);
    continue;
  }
  if (rel === '/demonis/') continue;
  await page.waitForTimeout(800);
  for (const hit of frenchIn(await visibleText(page, rel))) findings.push({ page: rel, ...hit });
  const links = await page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.href));
  for (const href of links) {
    const u = new URL(href);
    if (u.origin !== new URL(base).origin || !/\.(php|html)$|\/$/.test(u.pathname)) continue;
    if (/\/api[-.]|studio-export|accounts-delete/.test(u.pathname)) continue;
    const key = u.pathname;
    if (!seen.has(key)) {
      seen.add(key);
      queue.push(key);
    }
  }
}

if (withActions) {
  current = 'acciones';
  await page.goto(base + '/index.php', { waitUntil: 'networkidle' });
  const act = async (id, label, timeout) => {
    await page.waitForSelector(`#${id}:not([disabled])`, { timeout: 120000 }).catch(() => {});
    if (await page.locator(`#${id}`).isDisabled()) {
      failures.push(`${label}: el botón sigue desactivado`);
      return;
    }
    const original = await page.locator(`#${id}`).innerText();
    await page.evaluate(() => { const m = document.querySelector('#message'); m.hidden = true; m.textContent = ''; });
    await page.click(`#${id}`);
    const shown = await page.waitForFunction(() => { const m = document.querySelector('#message'); return !m.hidden && m.textContent; }, null, { timeout })
      .then(() => true, () => false);
    if (!shown) {
      failures.push(`${label}: sin respuesta en ${timeout / 1000} s`);
      return;
    }
    // La acción termina (y admite otra) cuando el botón recupera su texto tras refrescar el estado.
    await page.waitForFunction(([sel, text]) => document.querySelector(sel).textContent.trim() === text, [`#${id}`, original.trim()], { timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const msg = await page.locator('#message').innerText();
    const error = await page.locator('#message').evaluate((m) => m.classList.contains('error'));
    console.log(`${error ? 'FALLA' : 'ok'}  ${label}: ${msg.replace(/\s+/g, ' ').slice(0, 140)}`);
    if (error) failures.push(`${label}: ${msg}`);
    for (const hit of frenchIn(msg)) findings.push({ page: `acción ${label}`, ...hit });
  };
  await act('saveButton', 'Guardar', 180000);
  await act('backupButton', 'Copia SQL', 300000);
  await act('stopGameButton', 'Detener Game', 180000);
  await act('startGameButton', 'Iniciar Game', 700000);
  current = '/accounts.php';
  await page.goto(base + '/accounts.php', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const accountsError = await page.evaluate(() => [...document.querySelectorAll('.error,.message.error,[role=alert]')]
    .map((e) => e.textContent.trim()).filter(Boolean).join(' | '));
  console.log(`${accountsError ? 'FALLA' : 'ok'}  Cuentas${accountsError ? ': ' + accountsError : ''}`);
  if (accountsError) failures.push(`Cuentas: ${accountsError}`);
}

await browser.close();

console.log(`\n${seen.size} páginas recorridas`);
const byPage = new Map();
for (const f of findings) byPage.set(f.page, [...(byPage.get(f.page) ?? []), f]);
for (const [p, hits] of byPage) {
  console.log(`\n${p} (${hits.length})`);
  for (const h of (process.env.RECORRIDO_TODO ? hits : hits.slice(0, 15))) console.log(`  - ${h.line}${h.words.length ? `  [${h.words.join(', ')}]` : ''}`);
  if (!process.env.RECORRIDO_TODO && hits.length > 15) console.log(`  ... y ${hits.length - 15} más`);
}
if (jsErrors.length) console.log(`\nErrores de JS (${jsErrors.length}):\n  ${[...new Set(jsErrors)].join('\n  ')}`);
if (failures.length) console.log(`\nFallos (${failures.length}):\n  ${failures.join('\n  ')}`);
console.log(`\nTexto francés: ${findings.length} líneas · errores de JS: ${jsErrors.length} · fallos: ${failures.length}`);
process.exit(findings.length || jsErrors.length || failures.length ? 1 : 0);
