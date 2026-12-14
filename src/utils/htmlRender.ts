import { Lang, PortfolioBundle } from '../types/portfolio';
import { PageMeta } from './seo';

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeJsonForScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

function inferImageMimeType(url: string, explicit?: string): string {
  if (explicit) return explicit;
  const clean = url.split('?')[0].split('#')[0].toLowerCase();
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.gif')) return 'image/gif';
  return 'image/png';
}

export function buildSeoHeadBlock(
  lang: Lang,
  siteName: string,
  meta: PageMeta,
  ogWidth = 1672,
  ogHeight = 941
): string {
  const escTitle = escapeHtml(meta.title);
  const escDesc = escapeHtml(meta.description);
  const escCanon = escapeHtml(meta.canonicalUrl);
  const escEn = escapeHtml(meta.enUrl);
  const escBn = escapeHtml(meta.bnUrl);
  const escImg = escapeHtml(meta.ogImage);
  const escImgType = escapeHtml(inferImageMimeType(meta.ogImage, meta.ogImageType));
  const finalWidth = meta.ogImageWidth ?? ogWidth;
  const finalHeight = meta.ogImageHeight ?? ogHeight;
  const escSite = escapeHtml(siteName);
  const ogLocale = lang === 'bn' ? 'bn_BD' : 'en_US';
  const ogAltLocale = lang === 'bn' ? 'en_US' : 'bn_BD';

  const lines: string[] = [
    `<title>${escTitle}</title>`,
    `<meta name="description" content="${escDesc}" />`,
  ];

  if (meta.noindex) {
    lines.push(`<meta name="robots" content="noindex, nofollow" />`);
  } else {
    lines.push(
      `<link rel="canonical" href="${escCanon}" />`,
      `<link rel="alternate" hreflang="en" href="${escEn}" />`,
      `<link rel="alternate" hreflang="bn" href="${escBn}" />`,
      `<link rel="alternate" hreflang="x-default" href="${escEn}" />`
    );
  }

  lines.push(
    `<meta property="og:type" content="${meta.ogType}" />`,
    `<meta property="og:site_name" content="${escSite}" />`,
    `<meta property="og:title" content="${escTitle}" />`,
    `<meta property="og:description" content="${escDesc}" />`,
    `<meta property="og:url" content="${escCanon}" />`,
    `<meta property="og:locale" content="${ogLocale}" />`,
    `<meta property="og:locale:alternate" content="${ogAltLocale}" />`,
    `<meta property="og:image" content="${escImg}" />`,
    `<meta property="og:image:url" content="${escImg}" />`,
    `<meta property="og:image:secure_url" content="${escImg}" />`,
    `<meta property="og:image:type" content="${escImgType}" />`,
    `<meta property="og:image:width" content="${finalWidth}" />`,
    `<meta property="og:image:height" content="${finalHeight}" />`,
    `<meta property="og:image:alt" content="${escTitle}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escTitle}" />`,
    `<meta name="twitter:description" content="${escDesc}" />`,
    `<meta name="twitter:image" content="${escImg}" />`,
    `<meta name="twitter:image:alt" content="${escTitle}" />`
  );

  for (const schema of meta.jsonLd) {
    lines.push(
      `<script type="application/ld+json">${safeJsonForScript(schema)}</script>`
    );
  }

  return lines.join('\n  ');
}

export function renderDocumentHtml(options: {
  templateHtml: string;
  lang: Lang;
  siteName: string;
  meta: PageMeta;
  bodyHtml: string;
  bundle?: PortfolioBundle | null;
  ogWidth?: number;
  ogHeight?: number;
}): string {
  const { templateHtml, lang, siteName, meta, bodyHtml, bundle, ogWidth, ogHeight } = options;

  let out = templateHtml.replace(/<html\s+lang="[^"]*"/i, `<html lang="${lang}"`);

  const seoBlock = buildSeoHeadBlock(lang, siteName, meta, ogWidth, ogHeight);
  out = out.replace(
    /<!-- SEO_HEAD_START -->[\s\S]*?<!-- SEO_HEAD_END -->/,
    `<!-- SEO_HEAD_START -->\n  ${seoBlock}\n  <!-- SEO_HEAD_END -->`
  );

  const payloadScript = bundle
    ? `\n  <script id="__PORTFOLIO_DATA__" type="application/json">${safeJsonForScript(bundle)}</script>`
    : '';

  const analyticsCfg = bundle?.site?.analytics;
  let gaHeadSnippet = '';
  if (analyticsCfg?.enabled && !meta.noindex) {
    const primaryId = (analyticsCfg.measurementId || '').trim();
    const hostMap: Record<string, string> = {};
    for (const p of analyticsCfg.profiles || []) {
      const h = (p.hostname || '').trim().toLowerCase();
      const mid = (p.measurementId || '').trim();
      if (h && /^G-[A-Z0-9]{4,}$/i.test(mid)) {
        hostMap[h] = mid;
        const bare = h.replace(/^www\./, '');
        if (!hostMap[bare]) hostMap[bare] = mid;
      }
    }
    const validPrimary = /^G-[A-Z0-9]{4,}$/i.test(primaryId) ? primaryId : '';
    if (validPrimary || Object.keys(hostMap).length > 0) {
      gaHeadSnippet = `\n  <script>(function(){var m=${safeJsonForScript(hostMap)};var d=${safeJsonForScript(validPrimary)};var h=(location.hostname||'').toLowerCase();var id=m[h]||m[h.replace(/^www\\./,'')]||d;if(!id)return;window.__omorGaInitializedId=id;window.dataLayer=window.dataLayer||[];window.gtag=function(){window.dataLayer.push(arguments);};var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(id);document.head.appendChild(s);window.gtag('js',new Date());window.gtag('config',id,{send_page_view:false,anonymize_ip:true});})();</script>`;
    }
  }

  if (gaHeadSnippet) {
    out = out.replace('</head>', `${gaHeadSnippet}\n</head>`);
  }

  out = out.replace(
    /<div id="root"><\/div>/,
    `<div id="root">${bodyHtml}</div>${payloadScript}`
  );

  return out;
}

export function buildRedirectHtml(options: {
  targetUrl: string;
  canonicalUrl: string;
  title?: string;
}): string {
  const escTarget = escapeHtml(options.targetUrl);
  const escCanon = escapeHtml(options.canonicalUrl);
  const escTitle = escapeHtml(options.title || 'Redirecting...');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="robots" content="noindex, follow" />
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png">
  <link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
  <meta name="theme-color" content="#0b0f1a">
  <title>${escTitle}</title>
  <link rel="canonical" href="${escCanon}" />
  <meta http-equiv="refresh" content="0; url=${escTarget}" />
  <script>window.location.replace(${JSON.stringify(options.targetUrl)});</script>
</head>
<body style="background:#040C24;color:#F4F6FB;font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:2rem;">
  <p>Redirecting to <a href="${escTarget}" style="color:#F5B614;">${escTarget}</a>...</p>
</body>
</html>
`;
}
