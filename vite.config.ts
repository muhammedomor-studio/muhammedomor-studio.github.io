import fs from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const isGhPages = process.env.GITHUB_PAGES === 'true';
const hasCustomDomain = fs.existsSync('CNAME') || fs.existsSync('public/CNAME');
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

export default defineConfig({
  base: resolvedBase,
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
});
