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
  : hasCustomDomain
    ? '/'
    : isGhPages
      ? '/portfolio/'
      : '/';

const DEFAULT_PUBLIC_ORIGIN = 'https://muhammedomor-studio.github.io/portfolio/';
const liveSiteUrl = hasCustomDomain
  ? `https://${customDomain.replace(/^https?:\/\//, '').replace(/\/+$/, '')}/`
  : `https://muhammedomor-studio.github.io${resolvedBase === '/' ? '/portfolio/' : resolvedBase}`;

function ogUrlRewritePlugin(): Plugin {
  return {
    name: 'og-url-rewrite',
    transformIndexHtml(html) {
      if (!isGhPages && !hasCustomDomain) return html;
      return html.replaceAll(DEFAULT_PUBLIC_ORIGIN, liveSiteUrl);
    },
  };
}

export default defineConfig({
  base: resolvedBase,
  plugins: [react(), tailwindcss(), ogUrlRewritePlugin()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
});
