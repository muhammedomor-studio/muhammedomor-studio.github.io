import fs from 'node:fs';
import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const isGhPages = process.env.GITHUB_PAGES === 'true';
const cnamePath = fs.existsSync('public/CNAME')
  ? 'public/CNAME'
  : fs.existsSync('CNAME')
    ? 'CNAME'
    : '';
const customDomain = cnamePath ? fs.readFileSync(cnamePath, 'utf8').trim().split(/\s+/)[0] : '';
const hasCustomDomain = Boolean(customDomain);
const envBase = process.env.VITE_BASE_PATH?.trim();

const resolvedBase = envBase
  ? envBase.endsWith('/')
    ? envBase
    : `${envBase}/`
  : '/';

const DEFAULT_PUBLIC_ORIGIN = 'https://muhammedomor-studio.github.io/';
const envSiteUrl = process.env.VITE_SITE_URL?.trim();
const liveSiteUrl = envSiteUrl
  ? envSiteUrl.endsWith('/')
    ? envSiteUrl
    : `${envSiteUrl}/`
  : hasCustomDomain
    ? `https://${customDomain.replace(/^https?:\/\//, '').replace(/\/+$/, '')}/`
    : `https://muhammedomor-studio.github.io${resolvedBase}`;

function githubPagesResilientPlugin(): Plugin {
  return {
    name: 'github-pages-resilient-base',
    transformIndexHtml(html) {
      let out = html;
      if (isGhPages || hasCustomDomain || envSiteUrl) {
        out = out.replaceAll(DEFAULT_PUBLIC_ORIGIN, liveSiteUrl);
      }
      if (isGhPages) {
        const scriptMatch = out.match(/<script type="module" crossorigin src="([^"]+)"[^>]*><\/script>/);
        const cssMatch = out.match(/<link rel="stylesheet" crossorigin href="([^"]+)">/);
        if (scriptMatch && cssMatch) {
          const jsAssetRel = scriptMatch[1].replace(/^\/portfolio/, '');
          const cssAssetRel = cssMatch[1].replace(/^\/portfolio/, '');
          const loaderSnippet =
            resolvedBase === '/'
              ? `<script>(function(){if(/^\\/portfolio(\\/|$)/i.test(location.pathname)){var n=location.pathname.replace(/^\\/portfolio/i,'')||'/';location.replace(n+location.search+location.hash);return;}var l=document.createElement('link');l.rel='stylesheet';l.crossOrigin='anonymous';l.href='${cssAssetRel}';document.head.appendChild(l);var s=document.createElement('script');s.type='module';s.crossOrigin='anonymous';s.src='${jsAssetRel}';document.head.appendChild(s);})();</script>`
              : `<script>(function(){var b=location.hostname.endsWith('.github.io')&&location.pathname.indexOf('/portfolio')===0?'/portfolio':'';var l=document.createElement('link');l.rel='stylesheet';l.crossOrigin='anonymous';l.href=b+'${cssAssetRel}';document.head.appendChild(l);var s=document.createElement('script');s.type='module';s.crossOrigin='anonymous';s.src=b+'${jsAssetRel}';document.head.appendChild(s);})();</script>`;
          out = out.replace(scriptMatch[0], loaderSnippet).replace(cssMatch[0], '');
        }
      }
      return out;
    },
  };
}

export default defineConfig({
  base: resolvedBase,
  plugins: [react(), tailwindcss(), githubPagesResilientPlugin()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
});
