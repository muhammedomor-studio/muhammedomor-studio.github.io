export const BASE_PATH = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
export const LIVE_COMMIT_SHA_KEY = 'omorLiveCommitSha';
export const DEFAULT_PUBLIC_REPO = 'muhammedomor-studio/portfolio';
export const DEFAULT_PUBLIC_BRANCH = 'main';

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
  try {
    const raw = localStorage.getItem('omorAdminRepoSettings');
    if (raw) {
      const parsed = JSON.parse(raw) as { repo?: string; branch?: string };
      if (parsed.repo) repo = parsed.repo;
      if (parsed.branch) branch = parsed.branch;
    }
  } catch {
    // ignore storage errors
  }
  const clean = relPath.replace(/^\/+/, '');
  const ref = commitSha || getCachedLiveCommitSha() || branch;
  return `https://raw.githubusercontent.com/${repo}/${ref}/public/${clean}`;
}

export function getCachedLiveCommitSha(maxAgeMs?: number): string {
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

export function stripBasePath(pathname: string): string {
  if (BASE_PATH && (pathname === BASE_PATH || pathname.startsWith(`${BASE_PATH}/`))) {
    const stripped = pathname.slice(BASE_PATH.length);
    return stripped || '/';
  }
  return pathname || '/';
}
