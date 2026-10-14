/*
Script/File: server.ts
Description: Point d'entrée Demonis Admin — sécurité LAN, session, pages HTML, assets statiques et montage des API.
Context: Linux / Node 24+ / réseau local
*/

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express, { static as serveStatic } from 'express';
import session from 'express-session';
import { config } from './config.ts';
import { csrfToken, errorHandler, lanGuard } from './http.ts';
import serverRouter from './routes/server.ts';
import accountsRouter from './routes/accounts.ts';
import settingsRouter from './routes/settings.ts';
import lootRouter from './routes/loot.ts';
import bestiaryRouter from './routes/bestiary.ts';
import dualclassRouter from './routes/dualclass.ts';
import itemIconRouter from './routes/item-icon.ts';

export function createApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', false);

  app.use(lanGuard);
  app.use(
    session({
      name: 'DEMONIS_ADMIN',
      secret: crypto.randomBytes(32).toString('hex'),
      resave: false,
      saveUninitialized: false,
      cookie: { httpOnly: true, sameSite: 'lax' },
    }),
  );
  app.use(express.urlencoded({ extended: false, limit: '256kb' }));

  // Pages (ex *.php) : le jeton CSRF est injecté dans <body data-csrf>.
  const pages: Record<string, string> = {
    '/': 'index.html',
    '/index': 'index.html',
    '/accounts': 'accounts.html',
    '/settings': 'settings.html',
    '/dualclass': 'dualclass.html',
    '/bestiary': 'bestiary.html',
  };
  for (const [route, file] of Object.entries(pages)) {
    const template = fs.readFileSync(path.join(config.viewsDir, file), 'utf8');
    app.get(route, (req, res) => {
      const token = csrfToken(req).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
      res.type('html').send(template.replace(/\{\{CSRF\}\}/g, token));
    });
  }

  // API (ex api*.php)
  app.use('/api/server', serverRouter);
  app.use('/api/accounts', accountsRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/loot', lootRouter);
  app.use('/api/bestiary', bestiaryRouter);
  app.use('/api/dualclass', dualclassRouter);
  app.use('/api/item-icon', itemIconRouter);

  // assets/, docs/, portal/, changelog/ (Options -Indexes : pas de listing)
  app.use(serveStatic(config.publicDir, { index: ['index.html'], redirect: true, dotfiles: 'ignore' }));

  app.use((_req, res) => {
    res.status(404).type('text/plain; charset=UTF-8').send('Introuvable.');
  });
  app.use(errorHandler);
  return app;
}

function ensureDirectories(): void {
  for (const dir of [config.logsDir, config.runtimeDir, config.backupsDir, config.configBackupsDir]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

const isMain =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  ensureDirectories();
  const app = createApp();
  app.listen(config.httpPort, config.httpHost, () => {
    console.log(
      `Demonis Admin : http://${config.httpHost}:${config.httpPort}/ (racine projet ${config.projectRoot})`,
    );
  });
}
