import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToString } from 'react-dom/server';
import sharp from 'sharp';
import type { PortfolioBundle, SiteConfig } from './src/types/portfolio';
import {
  normalizeCustomSections,
  normalizeExtraPages,
  normalizeProjects,
  normalizeSiteConfig,
  normalizeStore,
  normalizeWritings,
} from './src/utils/dataLoader';
import { renderDocumentHtml } from './src/utils/htmlRender';
import {
  buildPageMeta,
  findCustomSectionBySlug,
  findCustomSectionItemBySlug,
  findProjectBySlug,
  findStoreProductBySlug,
  findWritingBySlug,
} from './src/utils/seo';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function loadDiskBundle(): Promise<PortfolioBundle> {
  const dataDir = path.resolve(__dirname, 'public/data');
  const readJson = async (file: string, fallback: unknown) => {
    try {
      const txt = await fs.readFile(path.join(dataDir, file), 'utf-8');
      return JSON.parse(txt) as unknown;
    } catch {
      return fallback;
    }
  };
  const [rawSite, rawProjects, rawWritings, rawStore, rawPages, rawSections] = await Promise.all([
    readJson('site.json', {}),
    readJson('projects.json', []),
    readJson('writings.json', []),
    readJson('store.json', []),
    readJson('pages.json', { folders: [], pages: [] }),
    readJson('sections.json', { sections: [], items: [] }),
  ]);
  return {
    site: normalizeSiteConfig(rawSite as Partial<SiteConfig>),
    projects: normalizeProjects(rawProjects),
    writings: normalizeWritings(rawWritings),
    store: normalizeStore(rawStore),
    extraPages: normalizeExtraPages(rawPages),
    customSections: normalizeCustomSections(rawSections),
  };
}

function getLegacyRedirectTarget(reqPath: string, bundle?: PortfolioBundle): string | null {
  const clean = reqPath.replace(/\/+$/, '') || '/';
  if (/^\/portfolio(\/|$)/i.test(clean)) {
    return clean.replace(/^\/portfolio/i, '') || '/';
  }
  if (/^\/en(\/|$)/i.test(clean)) {
    const rest = clean.slice(3) || '/';
    return rest === '/' ? '/' : `${rest.replace(/\/+$/, '')}/`;
  }

  const isBn = clean === '/bn' || clean.startsWith('/bn/');
  const stripped = isBn ? clean.slice(3) || '/' : clean;
  const prefix = isBn ? '/bn' : '';

  if (stripped === '/projects') {
    return `${prefix}/apps/`;
  }

  const appMatch = stripped.match(/^\/(apps|projects)\/([^/]+)$/);
  if (appMatch) {
    const rawKey = decodeURIComponent(appMatch[2]);
    if (bundle) {
      const project = findProjectBySlug(bundle.projects, rawKey);
      if (project) {
        const canonicalSlug = project.slug || project.id;
        if (appMatch[1] === 'projects' || rawKey !== canonicalSlug) {
          return `${prefix}/apps/${canonicalSlug}/`;
        }
        return null;
      }
    }
    if (appMatch[1] === 'projects') {
      return `${prefix}/apps/${rawKey}/`;
    }
  }

  const writingMatch = stripped.match(/^\/writings\/([^/]+)$/);
  if (writingMatch) {
    const rawKey = decodeURIComponent(writingMatch[1]);
    if (bundle) {
      const piece = findWritingBySlug(bundle.writings, rawKey);
      if (piece && piece.status === 'published') {
        const canonicalSlug = piece.slug || piece.id;
        if (rawKey !== canonicalSlug) {
          return `${prefix}/writings/${canonicalSlug}/`;
        }
        return null;
      }
    }
    if (rawKey === 'writing-mxlely5e') {
      return `${prefix}/writings/the-light-on-nurul-haques-veranda/`;
    }
  }

  const storeMatch = stripped.match(/^\/store\/([^/]+)$/);
  if (storeMatch && bundle) {
    const rawKey = decodeURIComponent(storeMatch[1]);
    const product = findStoreProductBySlug(bundle.store, rawKey);
    if (product && product.status !== 'hidden') {
      const canonicalSlug = product.slug || product.id;
      if (rawKey !== canonicalSlug) {
        return `${prefix}/store/${canonicalSlug}/`;
      }
    }
  }

  const customMatch = stripped.match(/^\/([^/]+)\/([^/]+)$/);
  if (customMatch && bundle) {
    const secSlug = decodeURIComponent(customMatch[1]);
    const rawKey = decodeURIComponent(customMatch[2]);
    const sec = findCustomSectionBySlug(bundle.customSections.sections, secSlug);
    if (sec) {
      const secItems = bundle.customSections.items.filter(
        (it) => it.sectionId === sec.id && it.status === 'published'
      );
      const item = findCustomSectionItemBySlug(secItems, rawKey);
      if (item) {
        const canonicalSlug = item.slug || item.id;
        if (rawKey !== canonicalSlug) {
          return `${prefix}/${sec.slug}/${canonicalSlug}/`;
        }
      }
    }
  }

  return null;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.use(async (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (/\.[a-z0-9]+$/i.test(req.path) || /^\/(assets|data|og|p|admin)(\/|$)/i.test(req.path)) {
      return next();
    }
    const isTwoSegmentRoute = /^\/(bn\/)?[^/]+\/[^/]+\/?$/i.test(req.path);
    const mayBeRoute =
      /^\/(portfolio|en)(\/|$)/i.test(req.path) ||
      /^\/(bn\/)?(apps|projects|writings|store)(\/|$)/i.test(req.path) ||
      isTwoSegmentRoute;
    if (!mayBeRoute) return next();

    const needsBundle =
      /^\/(bn\/)?(apps|projects|writings|store)\/[^/]+/i.test(req.path) || isTwoSegmentRoute;
    const bundle = needsBundle ? await loadDiskBundle() : undefined;
    const redirectTarget = getLegacyRedirectTarget(req.path, bundle);
    if (redirectTarget) {
      const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
      return res.redirect(301, `${redirectTarget}${qs}`);
    }
    next();
  });

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use(async (req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      try {
        const templatePath = path.resolve(__dirname, 'index.html');
        const rawHtml = await fs.readFile(templatePath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);

        const mod = (await vite.ssrLoadModule('/src/PortfolioShell.tsx')) as {
          parseRouteFromLocation: typeof import('./src/PortfolioShell').parseRouteFromLocation;
          resolveRouteWithCustomSections: typeof import('./src/PortfolioShell').resolveRouteWithCustomSections;
          PortfolioShell: typeof import('./src/PortfolioShell').PortfolioShell;
        };

        const parsed = mod.parseRouteFromLocation(req.path);
        if (
          parsed.route.view === 'admin' ||
          parsed.route.view === 'admin-ga' ||
          parsed.route.view === 'extra'
        ) {
          if (req.method === 'HEAD') {
            return res.status(200).set({ 'Content-Type': 'text/html' }).end();
          }
          return res.status(200).set({ 'Content-Type': 'text/html' }).end(transformed);
        }

        const bundle = await loadDiskBundle();
        const resolved = mod.resolveRouteWithCustomSections(
          parsed.route,
          parsed.canonicalPath,
          bundle.customSections.sections
        );
        const effectiveRoute = resolved.route;
        const effectiveCanonical = resolved.canonicalPath;
        const origin = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
        const meta = buildPageMeta(effectiveRoute, effectiveCanonical, parsed.lang, bundle, origin);
        if (meta.ogImage.startsWith(`${origin}/`)) {
          const relImg = decodeURIComponent(
            meta.ogImage.slice(origin.length + 1).split('?')[0].split('#')[0]
          );
          const publicDir = path.resolve(__dirname, 'public');
          const imgPath = path.resolve(publicDir, relImg);
          if (imgPath.startsWith(publicDir + path.sep)) {
            try {
              const info = await sharp(imgPath).metadata();
              if (info.width && info.height) {
                meta.ogImageWidth = info.width;
                meta.ogImageHeight = info.height;
              }
              if (info.format === 'jpeg') meta.ogImageType = 'image/jpeg';
              else if (info.format === 'webp') meta.ogImageType = 'image/webp';
              else if (info.format === 'png') meta.ogImageType = 'image/png';
            } catch {
              // fallback to inferred defaults
            }
          }
        }
        const bodyHtml = renderToString(
          React.createElement(mod.PortfolioShell, {
            bundle,
            lang: parsed.lang,
            route: effectiveRoute,
            canonicalPath: effectiveCanonical,
          })
        );
        const finalHtml = renderDocumentHtml({
          templateHtml: transformed,
          lang: parsed.lang,
          siteName: bundle.site.name,
          meta,
          bodyHtml,
          bundle,
        });

        const status = effectiveRoute.view === 'not-found' ? 404 : 200;
        if (req.method === 'HEAD') {
          return res.status(status).set({ 'Content-Type': 'text/html' }).end();
        }
        res.status(status).set({ 'Content-Type': 'text/html' }).end(finalHtml);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      if (req.method === 'HEAD') {
        return res.status(404).set({ 'Content-Type': 'text/html' }).end();
      }
      res.status(404).sendFile(path.join(distDir, '404.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
