import fs from 'node:fs/promises';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import siteConfigJson from '../site.config.json';
import { RoutePath } from '../src/components/Navbar';
import { PortfolioShell } from '../src/PortfolioShell';
import { Lang, PortfolioBundle, SiteConfig } from '../src/types/portfolio';
import {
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
  const [rawSite, rawProjects, rawWritings, rawStore, rawPages] = await Promise.all([
    readJsonFile('data/site.json', {}),
    readJsonFile('data/projects.json', []),
    readJsonFile('data/writings.json', []),
    readJsonFile('data/store.json', []),
    readJsonFile('data/pages.json', { folders: [], pages: [] }),
  ]);

  return {
    site: normalizeSiteConfig(rawSite as Partial<SiteConfig>),
    projects: normalizeProjects(rawProjects),
    writings: normalizeWritings(rawWritings),
    store: normalizeStore(rawStore),
    extraPages: normalizeExtraPages(rawPages),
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
      addBoth({ view: 'store', id: item.id }, `/store/${item.id}/`, '0.6', 'monthly');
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

  lines.push('');
  return lines.join('\n');
}

async function run(): Promise<void> {
  const baseUrl = resolveSiteBaseUrl();
  const bundle = await loadBundleFromDisk();
  const templatePath = path.join(DIST_DIR, 'index.html');
  const templateHtml = await fs.readFile(templatePath, 'utf-8');

  const routeEntries = buildRouteMatrix(bundle);

  // 1. Pre-render every canonical EN + BN static page
  for (const entry of routeEntries) {
    const meta = buildPageMeta(entry.route, entry.canonicalPath, entry.lang, bundle, baseUrl);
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

  // 3. Generate clean noindex /admin/ entry
  const adminHtml = templateHtml
    .replace(/<html\s+lang="[^"]*"/i, '<html lang="en"')
    .replace(
      /<!-- SEO_HEAD_START -->[\s\S]*?<!-- SEO_HEAD_END -->/,
      `<!-- SEO_HEAD_START -->\n  <title>Admin Studio — ${escapeHtml(bundle.site.name)}</title>\n  <meta name="robots" content="noindex, nofollow" />\n  <!-- SEO_HEAD_END -->`
    );
  await writeFileEnsuringDir(path.join(DIST_DIR, 'admin/index.html'), adminHtml);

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

  // 5. Generate static redirects for legacy paths (including /bn/writings/writing-mxlely5e/)
  const legacyRedirects: Array<{ from: string; to: string; title: string }> = [
    {
      from: '/bn/writings/writing-mxlely5e/',
      to: '/bn/writings/the-light-on-nurul-haques-veranda/',
      title: 'Redirecting to The Light on Nurul Haque’s Veranda',
    },
    {
      from: '/writings/writing-mxlely5e/',
      to: '/writings/the-light-on-nurul-haques-veranda/',
      title: 'Redirecting to The Light on Nurul Haque’s Veranda',
    },
    {
      from: '/projects/',
      to: '/apps/',
      title: 'Redirecting to Apps',
    },
    {
      from: '/bn/projects/',
      to: '/bn/apps/',
      title: 'Redirecting to Apps (বাংলা)',
    },
    {
      from: '/en/',
      to: '/',
      title: 'Redirecting to Home',
    },
    {
      from: '/portfolio/',
      to: '/',
      title: 'Redirecting to Portfolio Home',
    },
  ];

  for (const app of bundle.projects) {
    const slug = app.slug || app.id;
    legacyRedirects.push(
      { from: `/projects/${slug}/`, to: `/apps/${slug}/`, title: `Redirecting to ${app.title}` },
      { from: `/bn/projects/${slug}/`, to: `/bn/apps/${slug}/`, title: `Redirecting to ${app.title}` }
    );
    if (app.id !== slug) {
      legacyRedirects.push(
        { from: `/projects/${app.id}/`, to: `/apps/${slug}/`, title: `Redirecting to ${app.title}` },
        { from: `/bn/projects/${app.id}/`, to: `/bn/apps/${slug}/`, title: `Redirecting to ${app.title}` }
      );
    }
  }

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
