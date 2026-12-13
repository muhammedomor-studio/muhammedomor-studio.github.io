import siteConfig from '../../site.config.json';

export const LIVE_COMMIT_SHA_KEY = 'omorLiveCommitSha';
export const SITE_BASE_URL = (siteConfig.baseUrl || 'https://muhammedomor-studio.github.io').replace(/\/+$/, '');
export const DEFAULT_PUBLIC_REPO = siteConfig.repo || 'muhammedomor-studio/muhammedomor-studio.github.io';
export const LEGACY_PUBLIC_REPO = siteConfig.legacyRepo || 'muhammedomor-studio/portfolio';
export const DEFAULT_PUBLIC_BRANCH = siteConfig.branch || 'main';

function resolveRuntimeBasePath(): string {
  const viteBase = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    if (host.endsWith('.github.io')) {
      if (viteBase === '/portfolio/') {
        const firstSeg = window.location.pathname.split('/').filter(Boolean)[0];
        return firstSeg === 'portfolio' ? '/portfolio' : '';
      }
      return '';
    }
    if (host !== 'localhost' && host !== '127.0.0.1' && !host.endsWith('.run.app')) {
      return '';
    }
  }
  return viteBase.replace(/\/+$/, '');
}

export const BASE_PATH = resolveRuntimeBasePath();

export function tryAutoSlug(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

export function toCleanSlug(input: string): string {
  return tryAutoSlug(input) || 'item';
}

export function normalizeCanonicalRoute(routePath: string): string {
  let clean = (routePath.startsWith('/') ? routePath : `/${routePath}`)
    .replace(/^\/(en|bn)(?=\/|$)/, '') || '/';

  // Map legacy /projects paths cleanly to /apps
  if (clean === '/projects' || clean === '/projects/') {
    clean = '/apps';
  } else if (clean.startsWith('/projects/')) {
    clean = `/apps/${clean.slice('/projects/'.length)}`;
  }

  if (clean === '/' || clean === '') return '/';
  if (clean.startsWith('/p/')) return clean;
  const trimmed = clean.replace(/\/+$/, '');
  return `${trimmed}/`;
}

export function assetUrl(relPath: string): string {
  if (!relPath) return '';
  if (relPath.startsWith('http') || relPath.startsWith('data:') || relPath.startsWith('blob:')) {
    return relPath;
  }
  const clean = relPath.replace(/^\/+/, '');
  return `${BASE_PATH}/${clean}`;
}

export function rawGithubAssetUrl(relPath: string, commitSha?: string): string {
  if (!relPath) return '';
  if (relPath.startsWith('http') || relPath.startsWith('data:') || relPath.startsWith('blob:')) {
    return relPath;
  }
  let repo = DEFAULT_PUBLIC_REPO;
  let branch = DEFAULT_PUBLIC_BRANCH;
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem('omorAdminRepoSettings');
      if (raw) {
        const parsed = JSON.parse(raw) as { repo?: string; branch?: string };
        if (parsed.repo && parsed.repo !== LEGACY_PUBLIC_REPO) {
          repo = parsed.repo;
        }
        if (parsed.branch) branch = parsed.branch;
      }
    } catch {
      // ignore storage errors
    }
  }
  const clean = relPath.replace(/^\/+/, '');
  const ref = commitSha || getCachedLiveCommitSha() || branch;
  return `https://raw.githubusercontent.com/${repo}/${ref}/public/${clean}`;
}

export function getCachedLiveCommitSha(maxAgeMs?: number): string {
  if (typeof sessionStorage === 'undefined') return '';
  try {
    const raw = sessionStorage.getItem(LIVE_COMMIT_SHA_KEY) || '';
    if (!raw) return '';
    if (raw.startsWith('{')) {
      const parsed = JSON.parse(raw) as { sha?: string; ts?: number };
      if (!parsed.sha) return '';
      if (maxAgeMs && parsed.ts && Date.now() - parsed.ts > maxAgeMs) {
        return '';
      }
      return parsed.sha;
    }
    return maxAgeMs ? '' : raw;
  } catch {
    return '';
  }
}

export function setCachedLiveCommitSha(sha: string): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    if (sha) {
      sessionStorage.setItem(LIVE_COMMIT_SHA_KEY, JSON.stringify({ sha, ts: Date.now() }));
    }
  } catch {
    // ignore storage restriction
  }
}

export function appHref(routePath: string): string {
  const clean = routePath.startsWith('/') ? routePath : `/${routePath}`;
  return `${BASE_PATH}${clean}` || '/';
}

export function localizedHref(routePath: string, lang: 'en' | 'bn'): string {
  const canonical = normalizeCanonicalRoute(routePath);
  if (canonical.startsWith('/admin') || canonical.startsWith('/p/')) {
    return `${BASE_PATH}${canonical}`;
  }
  if (lang === 'bn') {
    return `${BASE_PATH}/bn${canonical === '/' ? '/' : canonical}`;
  }
  return `${BASE_PATH}${canonical}` || '/';
}

export function absoluteUrl(routePath: string, lang?: 'en' | 'bn'): string {
  const rel = lang ? localizedHref(routePath, lang) : appHref(routePath);
  return `${SITE_BASE_URL}${rel.startsWith('/') ? rel : `/${rel}`}`;
}

export function fullShareUrl(routePath: string, lang?: 'en' | 'bn'): string {
  const origin =
    typeof window !== 'undefined' && window.location.origin ? window.location.origin : SITE_BASE_URL;
  const path = lang ? localizedHref(routePath, lang) : appHref(routePath);
  return `${origin}${path}`;
}

export function stripBasePath(pathname: string): string {
  if (BASE_PATH && (pathname === BASE_PATH || pathname.startsWith(`${BASE_PATH}/`))) {
    const stripped = pathname.slice(BASE_PATH.length);
    return stripped || '/';
  }
  return pathname || '/';
}
