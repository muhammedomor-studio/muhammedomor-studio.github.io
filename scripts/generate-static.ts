import fs from 'node:fs/promises';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import sharp from 'sharp';
import siteConfigJson from '../site.config.json';
import { RoutePath } from '../src/components/Navbar';
import { PortfolioShell } from '../src/PortfolioShell';
import { Lang, PortfolioBundle, SiteConfig } from '../src/types/portfolio';
import {
  normalizeCustomSections,
  normalizeExtraPages,
  normalizeProjects,
  normalizeSiteConfig,
  normalizeStore,
  normalizeWritings,
} from '../src/utils/dataLoader';
import { buildRedirectHtml, escapeHtml, renderDocumentHtml } from '../src/utils/htmlRender';
import { localizedHref } from '../src/utils/paths';
import { buildPageMeta } from '../src/utils/seo';

const ROOT_DIR = process.cwd();
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

function resolveSiteBaseUrl(): string {
  const envUrl = process.env.VITE_SITE_URL?.trim();
  const base = envUrl || siteConfigJson.baseUrl || 'https://muhammedomor-studio.github.io';
  return base.replace(/\/+$/, '');
}

async function readJsonFile(relPath: string, fallback: unknown): Promise<unknown> {
  try {
    const content = await fs.readFile(path.join(PUBLIC_DIR, relPath), 'utf-8');
    return JSON.parse(content) as unknown;
  } catch {
    return fallback;
  }
}

async function loadBundleFromDisk(): Promise<PortfolioBundle> {
  const [rawSite, rawProjects, rawWritings, rawStore, rawPages, rawSections] = await Promise.all([
    readJsonFile('data/site.json', {}),
    readJsonFile('data/projects.json', []),
    readJsonFile('data/writings.json', []),
    readJsonFile('data/store.json', []),
    readJsonFile('data/pages.json', { folders: [], pages: [] }),
    readJsonFile('data/sections.json', { sections: [], items: [] }),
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

function outputFilePathForRoute(routeUrlPath: string): string {
  const clean = routeUrlPath.replace(/^\/+|\/+$/g, '');
  if (!clean) return path.join(DIST_DIR, 'index.html');
  return path.join(DIST_DIR, clean, 'index.html');
}

async function writeFileEnsuringDir(filePath: string, content: string): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content, 'utf-8');
}

interface StaticRouteEntry {
  route: RoutePath;
  canonicalPath: string;
  lang: Lang;
  priority: string;
  changefreq: string;
}

function buildRouteMatrix(bundle: PortfolioBundle): StaticRouteEntry[] {
  const entries: StaticRouteEntry[] = [];
  const langs: Lang[] = ['en', 'bn'];

  const addBoth = (
    route: RoutePath,
    canonicalPath: string,
    priority: string,
    changefreq: string
  ) => {
    for (const lang of langs) {
      entries.push({ route, canonicalPath, lang, priority, changefreq });
    }
  };

  addBoth({ view: 'home' }, '/', '1.0', 'weekly');

  if (bundle.site.sections.projectsEnabled) {
    addBoth({ view: 'projects' }, '/apps/', '0.9', 'weekly');
    for (const app of bundle.projects) {
      const slug = app.slug || app.id;
      addBoth({ view: 'projects', id: slug }, `/apps/${slug}/`, '0.8', 'monthly');
    }
  }

  if (bundle.site.sections.writingsEnabled) {
    addBoth({ view: 'writings' }, '/writings/', '0.9', 'weekly');
    for (const piece of bundle.writings.filter((w) => w.status === 'published')) {
      const slug = piece.slug || piece.id;
      addBoth({ view: 'writings', id: slug }, `/writings/${slug}/`, '0.8', 'monthly');
    }
  }

  if (bundle.site.sections.storeEnabled) {
    addBoth({ view: 'store' }, '/store/', '0.7', 'weekly');
    for (const item of bundle.store.filter((s) => s.status !== 'hidden')) {
      const slug = item.slug || item.id;
      addBoth({ view: 'store', id: slug }, `/store/${slug}/`, '0.6', 'monthly');
    }
  }

  for (const sec of bundle.customSections.sections.filter((s) => s.enabled)) {
    addBoth({ view: 'custom-section', sectionSlug: sec.slug }, `/${sec.slug}/`, '0.8', 'weekly');
    const secItems = bundle.customSections.items.filter(
      (it) => it.sectionId === sec.id && it.status === 'published'
    );
    for (const item of secItems) {
      const slug = item.slug || item.id;
      addBoth(
        { view: 'custom-section', sectionSlug: sec.slug, id: slug },
        `/${sec.slug}/${slug}/`,
        '0.7',
        'monthly'
      );
    }
  }

  if (bundle.site.sections.aboutEnabled) {
    addBoth({ view: 'about' }, '/about/', '0.8', 'monthly');
  }

  if (bundle.site.sections.contactEnabled) {
    addBoth({ view: 'contact' }, '/contact/', '0.7', 'monthly');
  }

  return entries;
}

function generateRobotsTxt(baseUrl: string): string {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin/',
    '',
    'User-agent: GPTBot',
    'Allow: /',
    '',
    'User-agent: ClaudeBot',
    'Allow: /',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    '',
    'User-agent: Google-Extended',
    'Allow: /',
    '',
    `Sitemap: ${baseUrl}/sitemap.xml`,
    '',
  ].join('\n');
}

function generateSitemapXml(entries: StaticRouteEntry[], baseUrl: string): string {
  const today = new Date().toISOString().slice(0, 10);
  const urlNodes = entries.map((entry) => {
    const loc = `${baseUrl}${localizedHref(entry.canonicalPath, entry.lang)}`;
    const enHref = `${baseUrl}${localizedHref(entry.canonicalPath, 'en')}`;
    const bnHref = `${baseUrl}${localizedHref(entry.canonicalPath, 'bn')}`;
    return [
      '  <url>',
      `    <loc>${escapeHtml(loc)}</loc>`,
      `    <lastmod>${today}</lastmod>`,
      `    <changefreq>${entry.changefreq}</changefreq>`,
      `    <priority>${entry.priority}</priority>`,
      `    <xhtml:link rel="alternate" hreflang="en" href="${escapeHtml(enHref)}" />`,
      `    <xhtml:link rel="alternate" hreflang="bn" href="${escapeHtml(bnHref)}" />`,
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeHtml(enHref)}" />`,
      '  </url>',
    ].join('\n');
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    '        xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...urlNodes,
    '</urlset>',
    '',
  ].join('\n');
}

function generateLlmsTxt(bundle: PortfolioBundle, baseUrl: string): string {
  const { site, projects, writings } = bundle;
  const publishedWritings = writings.filter((w) => w.status === 'published');

  const lines: string[] = [
    `# ${site.name}`,
    '',
    `> ${site.tagline.en}`,
    '',
    `Canonical Website: ${baseUrl}/`,
    `Bengali Edition: ${baseUrl}/bn/`,
    `Location: ${site.about.location.en}`,
    `Focus: ${site.about.focus.en}`,
    '',
    '## Main Pages',
    `- [Home (English)](${baseUrl}/): Portfolio overview, selected apps, and literary highlights.`,
    `- [হোম (বাংলা)](${baseUrl}/bn/): মূল পোর্টফোলিও, অ্যাপস ও বাংলা সাহিত্য সংগ্রহ।`,
    `- [Apps Directory](${baseUrl}/apps/): All offline-first web and Android apps.`,
    `- [Writings Archive](${baseUrl}/writings/): Short stories, poetry, and essays in Bengali and English.`,
    `- [About](${baseUrl}/about/): Biography, skills, and journey milestones.`,
    `- [Contact](${baseUrl}/contact/): Direct communication channels.`,
    '',
    '## Apps & Software',
  ];

  for (const app of projects) {
    const slug = app.slug || app.id;
    lines.push(
      `- [${app.title}](${baseUrl}/apps/${slug}/) ([বাংলা](${baseUrl}/bn/apps/${slug}/)): ${app.desc.en}`
    );
  }

  lines.push('', '## Published Writings');
  for (const w of publishedWritings) {
    const slug = w.slug || w.id;
    lines.push(
      `- [${w.title.en} / ${w.title.bn}](${baseUrl}/writings/${slug}/) ([বাংলা](${baseUrl}/bn/writings/${slug}/)): ${w.excerpt.en}`
    );
  }

  for (const sec of bundle.customSections.sections.filter((s) => s.enabled)) {
    const secItems = bundle.customSections.items.filter(
      (it) => it.sectionId === sec.id && it.status === 'published'
    );
    lines.push('', `## ${sec.title.en || sec.title.bn}`);
    lines.push(`- [Index (${sec.title.en || sec.slug})](${baseUrl}/${sec.slug}/)`);
    for (const item of secItems) {
      const slug = item.slug || item.id;
      lines.push(
        `- [${item.title.en || item.title.bn}](${baseUrl}/${sec.slug}/${slug}/): ${item.excerpt.en || item.excerpt.bn || ''}`
      );
    }
  }

  lines.push('');
  return lines.join('\n');
}

interface OptimizedOgAsset {
  url: string;
  width: number;
  height: number;
  type: string;
}

const MAX_OG_BYTES = 240 * 1024; // Strictly under WhatsApp 300KB & Messenger/social crawler caps

async function prepareSocialOgImage(
  ogImageUrl: string,
  baseUrl: string,
  cache: Map<string, OptimizedOgAsset | null>
): Promise<OptimizedOgAsset | null> {
  if (cache.has(ogImageUrl)) return cache.get(ogImageUrl) || null;

  const cleanBase = baseUrl.replace(/\/+$/, '');
  if (!ogImageUrl.startsWith(`${cleanBase}/`)) {
    cache.set(ogImageUrl, null);
    return null;
  }

  const relPath = decodeURIComponent(
    ogImageUrl.slice(cleanBase.length + 1).split('?')[0].split('#')[0]
  );
  const srcPublic = path.resolve(PUBLIC_DIR, relPath);
  if (!srcPublic.startsWith(PUBLIC_DIR + path.sep)) {
    cache.set(ogImageUrl, null);
    return null;
  }

  let inputBuffer: Buffer | null = null;
  try {
    inputBuffer = await fs.readFile(srcPublic);
  } catch {
    try {
      const srcDist = path.resolve(DIST_DIR, relPath);
      if (srcDist.startsWith(DIST_DIR + path.sep)) {
        inputBuffer = await fs.readFile(srcDist);
      }
    } catch {
      inputBuffer = null;
    }
  }

  if (!inputBuffer) {
    cache.set(ogImageUrl, null);
    return null;
  }

  try {
    const baseName = relPath
      .replace(/^assets\//i, '')
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'preview';
    const outFileName = `${baseName}.jpg`;
    const outFilePath = path.join(DIST_DIR, 'og', outFileName);

    const attempts: Array<{ maxDim: number; quality: number }> = [
      { maxDim: 1200, quality: 84 },
      { maxDim: 1200, quality: 74 },
      { maxDim: 1080, quality: 68 },
      { maxDim: 900, quality: 64 },
    ];

    let chosenBuffer: Buffer | null = null;
    let chosenWidth = 1200;
    let chosenHeight = 675;

    for (const attempt of attempts) {
      const { data, info } = await sharp(inputBuffer)
        .rotate()
        .flatten({ background: '#040C24' })
        .resize({
          width: attempt.maxDim,
          height: attempt.maxDim,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .jpeg({
          quality: attempt.quality,
          progressive: false,
          chromaSubsampling: '4:2:0',
        })
        .toBuffer({ resolveWithObject: true });

      chosenBuffer = data;
      chosenWidth = info.width;
      chosenHeight = info.height;
      if (data.byteLength <= MAX_OG_BYTES) {
        break;
      }
    }

    if (!chosenBuffer) {
      cache.set(ogImageUrl, null);
      return null;
    }

    await writeFileEnsuringDir(outFilePath, '');
    await fs.writeFile(outFilePath, chosenBuffer);

    const result: OptimizedOgAsset = {
      url: `${cleanBase}/og/${outFileName}`,
      width: chosenWidth,
      height: chosenHeight,
      type: 'image/jpeg',
    };
    cache.set(ogImageUrl, result);
    return result;
  } catch (err) {
    console.warn(`Failed to optimize OG image ${ogImageUrl}:`, err);
    cache.set(ogImageUrl, null);
    return null;
  }
}

async function applyOptimizedOgMeta(
  meta: ReturnType<typeof buildPageMeta>,
  baseUrl: string,
  cache: Map<string, OptimizedOgAsset | null>
): Promise<void> {
  const originalImg = meta.ogImage;
  const opt = await prepareSocialOgImage(originalImg, baseUrl, cache);
  if (!opt) return;

  meta.ogImage = opt.url;
  meta.ogImageType = opt.type;
  meta.ogImageWidth = opt.width;
  meta.ogImageHeight = opt.height;

  for (const schema of meta.jsonLd) {
    if (schema.image === originalImg) {
      schema.image = opt.url;
    }
  }
}

async function run(): Promise<void> {
  const baseUrl = resolveSiteBaseUrl();
  const bundle = await loadBundleFromDisk();
  const templatePath = path.join(DIST_DIR, 'index.html');
  const templateHtml = await fs.readFile(templatePath, 'utf-8');

  const routeEntries = buildRouteMatrix(bundle);
  const ogImageCache = new Map<string, OptimizedOgAsset | null>();

  // 1. Pre-render every canonical EN + BN static page
  for (const entry of routeEntries) {
    const meta = buildPageMeta(entry.route, entry.canonicalPath, entry.lang, bundle, baseUrl);
    await applyOptimizedOgMeta(meta, baseUrl, ogImageCache);
    const bodyHtml = renderToString(
      React.createElement(PortfolioShell, {
        bundle,
        lang: entry.lang,
        route: entry.route,
        canonicalPath: entry.canonicalPath,
      })
    );

    const html = renderDocumentHtml({
      templateHtml,
      lang: entry.lang,
      siteName: bundle.site.name,
      meta,
      bodyHtml,
      bundle,
    });

    const outRel = localizedHref(entry.canonicalPath, entry.lang);
    await writeFileEnsuringDir(outputFilePathForRoute(outRel), html);
  }

  // 2. Render custom 404.html (with static Home + key page links)
  const notFoundMeta = buildPageMeta(
    { view: 'not-found' },
    '/',
    'en',
    bundle,
    baseUrl
  );
  await applyOptimizedOgMeta(notFoundMeta, baseUrl, ogImageCache);
  const notFoundBody = renderToString(
    React.createElement(PortfolioShell, {
      bundle,
      lang: 'en',
      route: { view: 'not-found' },
      canonicalPath: '/',
    })
  );
  const notFoundHtml = renderDocumentHtml({
    templateHtml,
    lang: 'en',
    siteName: bundle.site.name,
    meta: notFoundMeta,
    bodyHtml: notFoundBody,
    bundle,
  });
  await writeFileEnsuringDir(path.join(DIST_DIR, '404.html'), notFoundHtml);

  // 3. Generate clean noindex /admin/ and /admin/ga/ entries
  const adminHtml = templateHtml
    .replace(/<html\s+lang="[^"]*"/i, '<html lang="en"')
    .replace(
      /<!-- SEO_HEAD_START -->[\s\S]*?<!-- SEO_HEAD_END -->/,
      `<!-- SEO_HEAD_START -->\n  <title>Admin Studio — ${escapeHtml(bundle.site.name)}</title>\n  <meta name="robots" content="noindex, nofollow" />\n  <!-- SEO_HEAD_END -->`
    );
  await writeFileEnsuringDir(path.join(DIST_DIR, 'admin/index.html'), adminHtml);

  const adminGaHtml = templateHtml
    .replace(/<html\s+lang="[^"]*"/i, '<html lang="en"')
    .replace(
      /<!-- SEO_HEAD_START -->[\s\S]*?<!-- SEO_HEAD_END -->/,
      `<!-- SEO_HEAD_START -->\n  <title>Analytics Studio — ${escapeHtml(bundle.site.name)}</title>\n  <meta name="robots" content="noindex, nofollow" />\n  <!-- SEO_HEAD_END -->`
    );
  await writeFileEnsuringDir(path.join(DIST_DIR, 'admin/ga/index.html'), adminGaHtml);

  // 4. Generate static standalone Extra Pages (/p/<slug>/)
  const faviconTagsBlock = [
    '<link rel="icon" href="/favicon.ico" sizes="any">',
    '<link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png">',
    '<link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png">',
    '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">',
    '<meta name="theme-color" content="#0b0f1a">',
  ].join('\n  ');

  for (const pg of bundle.extraPages.pages.filter((p) => p.status === 'published')) {
    const slug = pg.slug.trim();
    if (!slug) continue;
    const isFullHtmlDoc =
      pg.format === 'html' && /<!doctype|<html\b/i.test(pg.body);
    let extraContent = isFullHtmlDoc
      ? pg.body
      : templateHtml.replace(
          /<!-- SEO_HEAD_START -->[\s\S]*?<!-- SEO_HEAD_END -->/,
          `<!-- SEO_HEAD_START -->\n  <title>${escapeHtml(pg.title)} — ${escapeHtml(bundle.site.name)}</title>\n  <link rel="canonical" href="${escapeHtml(`${baseUrl}/p/${slug}/`)}" />\n  <!-- SEO_HEAD_END -->`
        );
    if (isFullHtmlDoc && !/rel=["'](?:shortcut\s+)?icon["']/i.test(extraContent)) {
      extraContent = extraContent.replace(
        /(<meta\s+name=["']viewport["'][^>]*>)/i,
        `$1\n  ${faviconTagsBlock}`
      );
    }
    await writeFileEnsuringDir(path.join(DIST_DIR, 'p', slug, 'index.html'), extraContent);
  }

  // Preserve any standalone static files committed directly under /p/ (e.g. GHbuilder.html)
  const rootExtraDir = path.join(ROOT_DIR, 'p');
  try {
    const entries = await fs.readdir(rootExtraDir, { withFileTypes: true });
    for (const item of entries) {
      if (item.isFile()) {
        const srcFile = path.join(rootExtraDir, item.name);
        const destFile = path.join(DIST_DIR, 'p', item.name);
        await fs.mkdir(path.dirname(destFile), { recursive: true });
        await fs.copyFile(srcFile, destFile);
      }
    }
  } catch {
    // /p directory optional
  }

  // 5. Generate static redirects for all legacy paths, old IDs, and historical slugs
  const canonicalRouteSet = new Set(
    routeEntries.map((entry) => localizedHref(entry.canonicalPath, entry.lang))
  );
  const legacyRedirectMap = new Map<string, { from: string; to: string; title: string }>();
  const addRedirect = (from: string, to: string, title: string) => {
    if (!from || from === to || canonicalRouteSet.has(from) || legacyRedirectMap.has(from)) return;
    legacyRedirectMap.set(from, { from, to, title });
  };

  addRedirect('/projects/', '/apps/', 'Redirecting to Apps');
  addRedirect('/bn/projects/', '/bn/apps/', 'Redirecting to Apps (বাংলা)');
  addRedirect('/en/', '/', 'Redirecting to Home');
  addRedirect('/portfolio/', '/', 'Redirecting to Portfolio Home');

  for (const app of bundle.projects) {
    const slug = app.slug || app.id;
    addRedirect(`/projects/${slug}/`, `/apps/${slug}/`, `Redirecting to ${app.title}`);
    addRedirect(`/bn/projects/${slug}/`, `/bn/apps/${slug}/`, `Redirecting to ${app.title}`);

    const oldKeys = new Set(
      [...(app.legacyIds || []), app.id !== slug ? app.id : ''].filter((k) => k && k !== slug)
    );
    for (const oldKey of oldKeys) {
      addRedirect(`/apps/${oldKey}/`, `/apps/${slug}/`, `Redirecting to ${app.title}`);
      addRedirect(`/bn/apps/${oldKey}/`, `/bn/apps/${slug}/`, `Redirecting to ${app.title}`);
      addRedirect(`/projects/${oldKey}/`, `/apps/${slug}/`, `Redirecting to ${app.title}`);
      addRedirect(`/bn/projects/${oldKey}/`, `/bn/apps/${slug}/`, `Redirecting to ${app.title}`);
    }
  }

  for (const piece of bundle.writings.filter((w) => w.status === 'published')) {
    const slug = piece.slug || piece.id;
    const oldKeys = new Set(
      [...(piece.legacyIds || []), piece.id !== slug ? piece.id : ''].filter((k) => k && k !== slug)
    );
    for (const oldKey of oldKeys) {
      addRedirect(
        `/writings/${oldKey}/`,
        `/writings/${slug}/`,
        `Redirecting to ${piece.title.en || piece.title.bn || slug}`
      );
      addRedirect(
        `/bn/writings/${oldKey}/`,
        `/bn/writings/${slug}/`,
        `Redirecting to ${piece.title.bn || piece.title.en || slug}`
      );
    }
  }

  for (const item of bundle.store.filter((s) => s.status !== 'hidden')) {
    const slug = item.slug || item.id;
    const oldKeys = new Set(
      [...(item.legacyIds || []), item.id !== slug ? item.id : ''].filter((k) => k && k !== slug)
    );
    for (const oldKey of oldKeys) {
      addRedirect(
        `/store/${oldKey}/`,
        `/store/${slug}/`,
        `Redirecting to ${item.title.en || item.title.bn || slug}`
      );
      addRedirect(
        `/bn/store/${oldKey}/`,
        `/bn/store/${slug}/`,
        `Redirecting to ${item.title.bn || item.title.en || slug}`
      );
    }
  }

  for (const sec of bundle.customSections.sections.filter((s) => s.enabled)) {
    const secItems = bundle.customSections.items.filter(
      (it) => it.sectionId === sec.id && it.status === 'published'
    );
    for (const item of secItems) {
      const slug = item.slug || item.id;
      const oldKeys = new Set(
        [...(item.legacyIds || []), item.id !== slug ? item.id : ''].filter((k) => k && k !== slug)
      );
      for (const oldKey of oldKeys) {
        addRedirect(
          `/${sec.slug}/${oldKey}/`,
          `/${sec.slug}/${slug}/`,
          `Redirecting to ${item.title.en || item.title.bn || slug}`
        );
        addRedirect(
          `/bn/${sec.slug}/${oldKey}/`,
          `/bn/${sec.slug}/${slug}/`,
          `Redirecting to ${item.title.bn || item.title.en || slug}`
        );
      }
    }
  }

  addRedirect(
    '/bn/writings/writing-mxlely5e/',
    '/bn/writings/the-light-on-nurul-haques-veranda/',
    'Redirecting to The Light on Nurul Haque’s Veranda'
  );
  addRedirect(
    '/writings/writing-mxlely5e/',
    '/writings/the-light-on-nurul-haques-veranda/',
    'Redirecting to The Light on Nurul Haque’s Veranda'
  );

  const legacyRedirects = Array.from(legacyRedirectMap.values());
  for (const item of legacyRedirects) {
    const html = buildRedirectHtml({
      targetUrl: item.to,
      canonicalUrl: `${baseUrl}${item.to}`,
      title: item.title,
    });
    await writeFileEnsuringDir(outputFilePathForRoute(item.from), html);
  }

  // 6. Generate robots.txt, sitemap.xml, llms.txt in both dist/ and public/
  const robotsTxt = generateRobotsTxt(baseUrl);
  const sitemapXml = generateSitemapXml(routeEntries, baseUrl);
  const llmsTxt = generateLlmsTxt(bundle, baseUrl);

  await Promise.all([
    writeFileEnsuringDir(path.join(DIST_DIR, 'robots.txt'), robotsTxt),
    writeFileEnsuringDir(path.join(PUBLIC_DIR, 'robots.txt'), robotsTxt),
    writeFileEnsuringDir(path.join(DIST_DIR, 'sitemap.xml'), sitemapXml),
    writeFileEnsuringDir(path.join(PUBLIC_DIR, 'sitemap.xml'), sitemapXml),
    writeFileEnsuringDir(path.join(DIST_DIR, 'llms.txt'), llmsTxt),
    writeFileEnsuringDir(path.join(PUBLIC_DIR, 'llms.txt'), llmsTxt),
    writeFileEnsuringDir(path.join(DIST_DIR, '.nojekyll'), ''),
  ]);

  console.log(
    `Generated ${routeEntries.length} static localized HTML pages, ${legacyRedirects.length} legacy redirects, 404.html, robots.txt, sitemap.xml, and llms.txt.`
  );
}

run().catch((err) => {
  console.error('Static generation failed:', err);
  process.exit(1);
});
