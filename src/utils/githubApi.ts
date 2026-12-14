import {
  CustomSectionsData,
  ExtraPagesData,
  PortfolioBundle,
  ProjectItem,
  SiteConfig,
  StoreProduct,
  WritingItem,
} from '../types/portfolio';
import {
  assetUrl,
  DEFAULT_PUBLIC_REPO,
  LEGACY_PUBLIC_REPO,
  setCachedLiveCommitSha,
} from './paths';
import {
  normalizeCustomSections,
  normalizeExtraPages,
  normalizeProjects,
  normalizeSiteConfig,
  normalizeStore,
  normalizeWritings,
} from './dataLoader';

export const ADMIN_TOKEN_KEY = 'omorAdminTokenSession';
export const ADMIN_REPO_SETTINGS_KEY = 'omorAdminRepoSettings';
export const ADMIN_GA_PORTAL_GRANT_KEY = 'omorAdminGaPortalGrant';

// Preserved SHA-256 gate hash from the original admin panel
const GATE_QUESTION = 'পোর্টফোলিওর মালিকের প্রথম নাম কী?';
const GATE_HASH = 'a32d52adec31163ca76b3549effb9484a9cdd58f47afb469acf455389d588f40';

export interface RepoTargetSettings {
  username: string;
  email: string;
  repo: string;
  branch: string;
}

export const DEFAULT_REPO_SETTINGS: RepoTargetSettings = {
  username: 'muhammedomor-studio',
  email: 'muhammedomor.dev@gmail.com',
  repo: DEFAULT_PUBLIC_REPO,
  branch: 'main',
};

export interface AdminSessionConfig extends RepoTargetSettings {
  token: string;
  remember: boolean;
}

export interface RepoShas {
  site?: string;
  projects?: string;
  writings?: string;
  store?: string;
  extraPages?: string;
  customSections?: string;
}

export function getGateQuestion(): string {
  return GATE_QUESTION;
}

export async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text.trim().toLowerCase()));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function verifyGateAnswer(answer: string): Promise<boolean> {
  const digest = await sha256(answer);
  return digest === GATE_HASH;
}

export function b64EncodeUtf8(str: string): string {
  let bin = '';
  new TextEncoder().encode(str).forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin);
}

export function b64DecodeUtf8(b64: string): string {
  const clean = b64.replace(/\n/g, '');
  return new TextDecoder().decode(Uint8Array.from(atob(clean), (c) => c.charCodeAt(0)));
}

export function getRepoSettings(): RepoTargetSettings {
  try {
    const raw = localStorage.getItem(ADMIN_REPO_SETTINGS_KEY);
    if (!raw) return DEFAULT_REPO_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<RepoTargetSettings>;
    const merged: RepoTargetSettings = { ...DEFAULT_REPO_SETTINGS, ...parsed };
    if (!merged.repo || merged.repo === LEGACY_PUBLIC_REPO) {
      merged.repo = DEFAULT_PUBLIC_REPO;
      localStorage.setItem(ADMIN_REPO_SETTINGS_KEY, JSON.stringify(merged));
    }
    return merged;
  } catch {
    return DEFAULT_REPO_SETTINGS;
  }
}

export function saveRepoSettings(settings: RepoTargetSettings): void {
  localStorage.setItem(ADMIN_REPO_SETTINGS_KEY, JSON.stringify(settings));
}

export function getStoredAdminSession(): AdminSessionConfig | null {
  try {
    const raw = sessionStorage.getItem(ADMIN_TOKEN_KEY) || localStorage.getItem(ADMIN_TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdminSessionConfig>;
    if (!parsed.token) return null;
    return {
      ...getRepoSettings(),
      token: parsed.token,
      remember: Boolean(parsed.remember),
    };
  } catch {
    return null;
  }
}

export function storeAdminSession(cfg: AdminSessionConfig): void {
  sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  localStorage.removeItem(ADMIN_TOKEN_KEY);
  saveRepoSettings({
    username: cfg.username,
    email: cfg.email,
    repo: cfg.repo,
    branch: cfg.branch,
  });
  const target = cfg.remember ? localStorage : sessionStorage;
  target.setItem(
    ADMIN_TOKEN_KEY,
    JSON.stringify({ token: cfg.token, remember: cfg.remember })
  );
}

export function grantAdminGaPortalAccess(repo: string): void {
  try {
    sessionStorage.setItem(
      ADMIN_GA_PORTAL_GRANT_KEY,
      JSON.stringify({ grantedAt: Date.now(), repo })
    );
  } catch {
    // ignore storage restriction
  }
}

export function hasAdminGaPortalGrant(): boolean {
  try {
    const raw = sessionStorage.getItem(ADMIN_GA_PORTAL_GRANT_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { grantedAt?: number; repo?: string };
    if (!parsed.grantedAt || typeof parsed.grantedAt !== 'number') return false;
    // Grant valid for up to 12 hours in the active browser tab session
    return Date.now() - parsed.grantedAt < 12 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

export function revokeAdminGaPortalAccess(): void {
  try {
    sessionStorage.removeItem(ADMIN_GA_PORTAL_GRANT_KEY);
  } catch {
    // ignore storage restriction
  }
}

export function clearAdminSession(): void {
  sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  localStorage.removeItem(ADMIN_TOKEN_KEY);
  revokeAdminGaPortalAccess();
}

interface GitHubResponse {
  sha?: string;
  content?: string;
  permissions?: { push?: boolean };
  message?: string;
}

export async function githubFetch<T = GitHubResponse>(
  token: string,
  path: string,
  opts: RequestInit = {}
): Promise<T> {
  const res = await fetch(`https://api.github.com${path}`, {
    ...opts,
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
  });
  if (!res.ok) {
    let detail = '';
    try {
      const errBody = (await res.json()) as { message?: string };
      detail = errBody.message || '';
    } catch {
      // ignore non-json error response
    }
    throw new Error(`GitHub ${res.status}${detail ? `: ${detail}` : ''}`);
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : {}) as T;
}

export type PagesBuildType = 'workflow' | 'legacy' | 'unknown';

export async function ensurePagesWorkflowMode(cfg: AdminSessionConfig): Promise<{
  ok: boolean;
  buildType: PagesBuildType;
  switched: boolean;
  cname: string | null;
  htmlUrl: string;
}> {
  let detected: PagesBuildType = 'unknown';
  let cname: string | null = null;
  let htmlUrl = '';
  try {
    const info = await githubFetch<{ build_type?: string; cname?: string | null; html_url?: string }>(
      cfg.token,
      `/repos/${cfg.repo}/pages`
    );
    cname = info.cname || null;
    htmlUrl = info.html_url || '';
    if (info.build_type === 'workflow') {
      return { ok: true, buildType: 'workflow', switched: false, cname, htmlUrl };
    }
    if (info.build_type === 'legacy') {
      detected = 'legacy';
    }
    await githubFetch(cfg.token, `/repos/${cfg.repo}/pages`, {
      method: 'PUT',
      body: JSON.stringify({ build_type: 'workflow' }),
    });
    return { ok: true, buildType: 'workflow', switched: true, cname, htmlUrl };
  } catch {
    return { ok: false, buildType: detected, switched: false, cname, htmlUrl };
  }
}

export async function triggerWorkflowRebuild(cfg: AdminSessionConfig): Promise<boolean> {
  try {
    await githubFetch(cfg.token, `/repos/${cfg.repo}/actions/workflows/deploy.yml/dispatches`, {
      method: 'POST',
      body: JSON.stringify({ ref: cfg.branch }),
    });
    return true;
  } catch {
    return false;
  }
}

export async function updateCustomDomainOnGitHub(
  cfg: AdminSessionConfig,
  rawDomain: string | null
): Promise<{ ok: boolean; cname: string | null; rebuilt: boolean; error?: string }> {
  const cleanDomain = rawDomain
    ? rawDomain
        .trim()
        .replace(/^https?:\/\//i, '')
        .replace(/\/.*$/, '')
        .toLowerCase()
    : null;
  try {
    await githubFetch(cfg.token, `/repos/${cfg.repo}/pages`, {
      method: 'PUT',
      body: JSON.stringify({
        build_type: 'workflow',
        cname: cleanDomain || null,
      }),
    });
    const rebuilt = await triggerWorkflowRebuild(cfg);
    return { ok: true, cname: cleanDomain || null, rebuilt };
  } catch (err) {
    return {
      ok: false,
      cname: cleanDomain || null,
      rebuilt: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function cancelLegacyPagesBuilds(cfg: AdminSessionConfig): Promise<number> {
  try {
    const runsRes = await githubFetch<{
      workflow_runs?: Array<{ id: number; name?: string; event?: string; status?: string }>;
    }>(cfg.token, `/repos/${cfg.repo}/actions/runs?per_page=10`);
    const legacyRuns = (runsRes.workflow_runs || []).filter(
      (r) =>
        (r.event === 'dynamic' || r.name === 'pages build and deployment') &&
        r.status !== 'completed'
    );
    await Promise.all(
      legacyRuns.map((r) =>
        githubFetch(cfg.token, `/repos/${cfg.repo}/actions/runs/${r.id}/cancel`, {
          method: 'POST',
        }).catch(() => undefined)
      )
    );
    return legacyRuns.length;
  } catch {
    return 0;
  }
}

function scheduleLegacyPagesCleanup(cfg: AdminSessionConfig): void {
  void cancelLegacyPagesBuilds(cfg);
  window.setTimeout(() => {
    void cancelLegacyPagesBuilds(cfg);
  }, 2500);
}

export async function verifyRepoWriteAccess(cfg: AdminSessionConfig): Promise<void> {
  const info = await githubFetch<GitHubResponse>(cfg.token, `/repos/${cfg.repo}`);
  if (!info.permissions || !info.permissions.push) {
    throw new Error('এই টোকেনে রিপোতে লেখার (push) অনুমতি নেই।');
  }
}

async function readRepoJsonOrFallback<T>(
  cfg: AdminSessionConfig,
  repoPath: string,
  fallbackUrl: string,
  refOverride?: string
): Promise<{ data: T; sha?: string }> {
  const targetRef = refOverride || cfg.branch;
  try {
    const file = await githubFetch<{ sha: string; content: string }>(
      cfg.token,
      `/repos/${cfg.repo}/contents/${repoPath}?ref=${encodeURIComponent(targetRef)}`
    );
    return {
      data: JSON.parse(b64DecodeUtf8(file.content)) as T,
      sha: file.sha,
    };
  } catch (err) {
    if (err instanceof Error && err.message.includes('404')) {
      const res = await fetch(fallbackUrl, { cache: 'no-cache' });
      const data = (await res.json()) as T;
      return { data, sha: undefined };
    }
    throw err;
  }
}

export async function loadBundleFromGitHub(
  cfg: AdminSessionConfig
): Promise<{ bundle: PortfolioBundle; shas: RepoShas }> {
  let latestSha = '';
  try {
    const refData = await githubFetch<{ object?: { sha?: string } }>(
      cfg.token,
      `/repos/${cfg.repo}/git/ref/heads/${encodeURIComponent(cfg.branch)}?_t=${Date.now()}`
    );
    if (refData.object?.sha) {
      latestSha = refData.object.sha;
      setCachedLiveCommitSha(latestSha);
    }
  } catch {
    // fall back to branch ref if ref lookup fails
  }

  const refToUse = latestSha || cfg.branch;
  const [siteRes, projectsRes, writingsRes, storeRes, pagesRes, sectionsRes] = await Promise.all([
    readRepoJsonOrFallback<SiteConfig>(cfg, 'public/data/site.json', assetUrl('data/site.json'), refToUse),
    readRepoJsonOrFallback<ProjectItem[]>(cfg, 'public/data/projects.json', assetUrl('data/projects.json'), refToUse),
    readRepoJsonOrFallback<WritingItem[]>(cfg, 'public/data/writings.json', assetUrl('data/writings.json'), refToUse),
    readRepoJsonOrFallback<StoreProduct[]>(cfg, 'public/data/store.json', assetUrl('data/store.json'), refToUse),
    readRepoJsonOrFallback<ExtraPagesData>(cfg, 'public/data/pages.json', assetUrl('data/pages.json'), refToUse),
    readRepoJsonOrFallback<CustomSectionsData>(
      cfg,
      'public/data/sections.json',
      assetUrl('data/sections.json'),
      refToUse
    ).catch(() => ({ data: { sections: [], items: [] } as CustomSectionsData, sha: undefined })),
  ]);

  return {
    bundle: {
      site: normalizeSiteConfig(siteRes.data),
      projects: normalizeProjects(projectsRes.data),
      writings: normalizeWritings(writingsRes.data),
      store: normalizeStore(storeRes.data),
      extraPages: normalizeExtraPages(pagesRes.data),
      customSections: normalizeCustomSections(sectionsRes.data),
    },
    shas: {
      site: siteRes.sha,
      projects: projectsRes.sha,
      writings: writingsRes.sha,
      store: storeRes.sha,
      extraPages: pagesRes.sha,
      customSections: sectionsRes.sha,
    },
  };
}

export async function saveJsonFileToGitHub(
  cfg: AdminSessionConfig,
  repoPath: string,
  payload: unknown,
  sha: string | undefined,
  commitMessage: string
): Promise<string> {
  const body: Record<string, unknown> = {
    message: commitMessage,
    content: b64EncodeUtf8(JSON.stringify(payload, null, 2) + '\n'),
    branch: cfg.branch,
  };
  if (sha) {
    body.sha = sha;
  }

  const res = await githubFetch<{ content: { sha: string } }>(
    cfg.token,
    `/repos/${cfg.repo}/contents/${repoPath}`,
    {
      method: 'PUT',
      body: JSON.stringify(body),
    }
  );
  return res.content.sha;
}

export async function commitBundleAtomically(
  cfg: AdminSessionConfig,
  bundle: PortfolioBundle,
  commitMessage = 'Publish portfolio updates from Admin Studio'
): Promise<string> {
  const filesToCommit: Array<{ path: string; payload: unknown }> = [
    { path: 'public/data/site.json', payload: bundle.site },
    { path: 'public/data/projects.json', payload: bundle.projects },
    { path: 'public/data/writings.json', payload: bundle.writings },
    { path: 'public/data/store.json', payload: bundle.store },
    { path: 'public/data/pages.json', payload: bundle.extraPages },
    { path: 'public/data/sections.json', payload: bundle.customSections },
  ];

  const attemptCommit = async (): Promise<string> => {
    const refData = await githubFetch<{ object: { sha: string } }>(
      cfg.token,
      `/repos/${cfg.repo}/git/ref/heads/${encodeURIComponent(cfg.branch)}`
    );
    const parentCommitSha = refData.object.sha;

    const commitData = await githubFetch<{ tree: { sha: string } }>(
      cfg.token,
      `/repos/${cfg.repo}/git/commits/${parentCommitSha}`
    );
    const baseTreeSha = commitData.tree.sha;

    const blobs = await Promise.all(
      filesToCommit.map(async (file) => {
        const blob = await githubFetch<{ sha: string }>(
          cfg.token,
          `/repos/${cfg.repo}/git/blobs`,
          {
            method: 'POST',
            body: JSON.stringify({
              content: b64EncodeUtf8(JSON.stringify(file.payload, null, 2) + '\n'),
              encoding: 'base64',
            }),
          }
        );
        return {
          path: file.path,
          mode: '100644',
          type: 'blob',
          sha: blob.sha,
        };
      })
    );

    const newTree = await githubFetch<{ sha: string }>(
      cfg.token,
      `/repos/${cfg.repo}/git/trees`,
      {
        method: 'POST',
        body: JSON.stringify({
          base_tree: baseTreeSha,
          tree: blobs,
        }),
      }
    );

    const newCommit = await githubFetch<{ sha: string }>(
      cfg.token,
      `/repos/${cfg.repo}/git/commits`,
      {
        method: 'POST',
        body: JSON.stringify({
          message: commitMessage,
          tree: newTree.sha,
          parents: [parentCommitSha],
        }),
      }
    );

    await githubFetch(
      cfg.token,
      `/repos/${cfg.repo}/git/refs/heads/${encodeURIComponent(cfg.branch)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          sha: newCommit.sha,
          force: false,
        }),
      }
    );

    setCachedLiveCommitSha(newCommit.sha);
    scheduleLegacyPagesCleanup(cfg);
    return newCommit.sha;
  };

  try {
    return await attemptCommit();
  } catch (err) {
    // Retry once if another concurrent commit moved HEAD
    if (err instanceof Error && (err.message.includes('422') || err.message.includes('409'))) {
      return await attemptCommit();
    }
    throw err;
  }
}

export function sanitizeSlug(raw: string): string {
  return (
    raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || `item-${Date.now().toString(36)}`
  );
}

async function getExistingFileMeta(
  cfg: AdminSessionConfig,
  repoPath: string
): Promise<{ sha: string; content: string } | null> {
  try {
    return await githubFetch<{ sha: string; content: string }>(
      cfg.token,
      `/repos/${cfg.repo}/contents/${repoPath}?ref=${encodeURIComponent(cfg.branch)}`
    );
  } catch {
    return null;
  }
}

async function optimizeImageForSocialUpload(
  file: File
): Promise<{ base64: string; ext: string }> {
  const rawExt =
    (file.name.split('.').pop() || 'png')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '') || 'png';

  const readRawBase64 = () =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
      reader.onerror = () => reject(new Error('ফাইল পড়া যায়নি'));
      reader.readAsDataURL(file);
    });

  const isRasterOptimizable =
    typeof document !== 'undefined' &&
    file.type.startsWith('image/') &&
    rawExt !== 'svg' &&
    rawExt !== 'gif' &&
    rawExt !== 'ico';

  if (!isRasterOptimizable || file.size <= 240 * 1024) {
    return { base64: await readRawBase64(), ext: rawExt };
  }

  try {
    const objUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Image decode failed'));
      image.src = objUrl;
    });
    URL.revokeObjectURL(objUrl);

    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1200) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 675) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { base64: await readRawBase64(), ext: rawExt };

    ctx.fillStyle = '#040C24';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    for (const q of [0.76, 0.68, 0.6]) {
      const approxBytes = Math.round(((dataUrl.split(',')[1] || '').length * 3) / 4);
      if (approxBytes <= 240 * 1024) break;
      dataUrl = canvas.toDataURL('image/jpeg', q);
    }

    const optimizedBase64 = dataUrl.split(',')[1];
    if (optimizedBase64) {
      return { base64: optimizedBase64, ext: 'jpg' };
    }
  } catch {
    // Fallback to raw upload if canvas fails
  }

  return { base64: await readRawBase64(), ext: rawExt };
}

export async function uploadImageToGitHub(
  cfg: AdminSessionConfig,
  file: File,
  customBaseName: string
): Promise<string> {
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('ছবি ১২MB-এর বড়। অনুগ্রহ করে ছোট ফাইল দিন।');
  }

  const { base64, ext } = await optimizeImageForSocialUpload(file);
  const cleanName = sanitizeSlug(customBaseName || file.name.replace(/\.[^.]+$/, ''));
  const fileName = `${cleanName}.${ext}`;
  const repoPath = `public/assets/${fileName}`;

  const existing = await getExistingFileMeta(cfg, repoPath);

  const uploadRes = await githubFetch<{ commit?: { sha?: string } }>(
    cfg.token,
    `/repos/${cfg.repo}/contents/${repoPath}`,
    {
      method: 'PUT',
      body: JSON.stringify({
        message: `Upload ${repoPath}`,
        content: base64,
        branch: cfg.branch,
        ...(existing ? { sha: existing.sha } : {}),
      }),
    }
  );

  if (uploadRes.commit?.sha) {
    setCachedLiveCommitSha(uploadRes.commit.sha);
  }
  scheduleLegacyPagesCleanup(cfg);

  return `assets/${fileName}`;
}

export async function renameAssetInGitHub(
  cfg: AdminSessionConfig,
  currentAssetPath: string,
  newBaseName: string
): Promise<string> {
  const normalizedOld = currentAssetPath.replace(/^\/+/, '');
  if (!normalizedOld.startsWith('assets/')) {
    throw new Error('শুধুমাত্র assets ফোল্ডারের ছবি রিনেম করা যাবে।');
  }
  const oldRepoPath = `public/${normalizedOld}`;
  const ext = normalizedOld.split('.').pop() || 'png';
  const cleanNew = sanitizeSlug(newBaseName);
  const newAssetPath = `assets/${cleanNew}.${ext}`;
  const newRepoPath = `public/${newAssetPath}`;

  if (oldRepoPath === newRepoPath) return currentAssetPath;

  const oldMeta = await getExistingFileMeta(cfg, oldRepoPath);
  if (!oldMeta) {
    throw new Error('পুরনো ছবিটি রিপোজিটরিতে পাওয়া যায়নি।');
  }

  const targetMeta = await getExistingFileMeta(cfg, newRepoPath);

  // Create new path with exact existing base64 content
  await githubFetch(cfg.token, `/repos/${cfg.repo}/contents/${newRepoPath}`, {
    method: 'PUT',
    body: JSON.stringify({
      message: `Rename ${normalizedOld} to ${newAssetPath}`,
      content: oldMeta.content.replace(/\n/g, ''),
      branch: cfg.branch,
      ...(targetMeta ? { sha: targetMeta.sha } : {}),
    }),
  });

  // Delete old path
  const delRes = await githubFetch<{ commit?: { sha?: string } }>(
    cfg.token,
    `/repos/${cfg.repo}/contents/${oldRepoPath}`,
    {
      method: 'DELETE',
      body: JSON.stringify({
        message: `Remove old asset ${normalizedOld}`,
        sha: oldMeta.sha,
        branch: cfg.branch,
      }),
    }
  );

  if (delRes.commit?.sha) {
    setCachedLiveCommitSha(delRes.commit.sha);
  }
  scheduleLegacyPagesCleanup(cfg);

  return newAssetPath;
}
