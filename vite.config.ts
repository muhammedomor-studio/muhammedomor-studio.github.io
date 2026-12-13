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
