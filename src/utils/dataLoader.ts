import {
  AnalyticsConfig,
  AnimationTimings,
  CustomSectionDefinition,
  CustomSectionItem,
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
  DEFAULT_PUBLIC_BRANCH,
  DEFAULT_PUBLIC_REPO,
  getCachedLiveCommitSha,
  LEGACY_PUBLIC_REPO,
  setCachedLiveCommitSha,
  toCleanSlug,
} from './paths';

export const DEFAULT_ANIMATION_TIMINGS: AnimationTimings = {
  roleRotationSec: 3.1,
  pageTransitionSec: 0.65,
  scrollRevealSec: 0.7,
  headlineWordSec: 0.72,
  marqueeSec: 34,
  perPageSec: {
    home: 0.65,
    projects: 0.65,
    writings: 0.65,
    store: 0.65,
    about: 0.65,
    contact: 0.65,
  },
};

const DEFAULT_SITE_FALLBACK: SiteConfig = {
  name: 'Muhammed Omor',
  brandMark: 'Omor.',
  photo: 'assets/profile.png',
  heroBackground: 'assets/background.png',
  defaultLang: 'en',
  animationLevel: 'rich',
  animationTimings: DEFAULT_ANIMATION_TIMINGS,
  email: 'muhammedomor.dev@gmail.com',
  whatsapp: '8801700000000',
  github: 'https://github.com/muhammedomor-studio',
  linkedin: '',
  youtube: '',
  roles: [{ en: 'Web & Android Developer', bn: 'ওয়েব ও অ্যান্ড্রয়েড ডেভেলপার' }],
  tagline: { en: '', bn: '' },
  bismillahQuote: {
    arabic: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
    en: '',
    bn: '',
  },
  about: {
    headline: { en: '', bn: '' },
    paragraphs: [],
    location: { en: 'Bangladesh', bn: 'বাংলাদেশ' },
    focus: { en: '', bn: '' },
    availability: { en: '', bn: '' },
  },
  skills: [],
  timeline: [],
  salam: {
    enabled: true,
    showOncePerSession: true,
    arabicText: 'السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ وَبَرَكَاتُهُ',
    englishText: 'Assalamu Alaikum',
    bengaliText: 'আসসালামু আলাইকুম',
    durationMs: 2600,
  },
  sections: {
    projectsEnabled: true,
    writingsEnabled: true,
    storeEnabled: true,
    aboutEnabled: true,
    contactEnabled: true,
    whatsappOrdersEnabled: true,
    cartEnabled: true,
    hireMeEnabled: false,
    paymentMethodsEnabled: true,
  },
  analytics: {
    enabled: false,
    measurementId: '',
    propertyId: '',
    oauthClientId: '',
    profiles: [],
  },
  footerNote: {
    en: 'Muhammed Omor. All rights reserved.',
    bn: 'মুহাম্মদ ওমর। সর্বস্বত্ব সংরক্ষিত।',
  },
};

export const DEFAULT_ANALYTICS_CONFIG: AnalyticsConfig = {
  enabled: false,
  measurementId: '',
  propertyId: '',
  oauthClientId: '',
  profiles: [],
};

export function normalizeSiteConfig(raw: Partial<SiteConfig> | null | undefined): SiteConfig {
  const s = raw || {};
  return {
    ...DEFAULT_SITE_FALLBACK,
    ...s,
    animationTimings: {
      ...DEFAULT_ANIMATION_TIMINGS,
      ...(s.animationTimings || {}),
      perPageSec: {
        ...DEFAULT_ANIMATION_TIMINGS.perPageSec,
        ...(s.animationTimings?.perPageSec || {}),
      },
    },
    roles: Array.isArray(s.roles) && s.roles.length ? s.roles : DEFAULT_SITE_FALLBACK.roles,
    tagline: { ...DEFAULT_SITE_FALLBACK.tagline, ...(s.tagline || {}) },
    bismillahQuote: { ...DEFAULT_SITE_FALLBACK.bismillahQuote, ...(s.bismillahQuote || {}) },
    about: {
      ...DEFAULT_SITE_FALLBACK.about,
      ...(s.about || {}),
      paragraphs: Array.isArray(s.about?.paragraphs) ? s.about.paragraphs : [],
    },
    skills: Array.isArray(s.skills) ? s.skills : [],
    timeline: Array.isArray(s.timeline) ? s.timeline : [],
    salam: { ...DEFAULT_SITE_FALLBACK.salam, ...(s.salam || {}) },
    sections: { ...DEFAULT_SITE_FALLBACK.sections, ...(s.sections || {}) },
    analytics: {
      ...DEFAULT_ANALYTICS_CONFIG,
      ...(s.analytics || {}),
      profiles: Array.isArray(s.analytics?.profiles)
        ? s.analytics.profiles.map((p, idx) => ({
            id: p?.id || `domain-${idx + 1}`,
            label: p?.label || p?.hostname || 'Custom Domain',
            hostname: (p?.hostname || '').trim().toLowerCase(),
            measurementId: (p?.measurementId || '').trim(),
            propertyId: (p?.propertyId || '').trim(),
          }))
        : [],
    },
    footerNote: { ...DEFAULT_SITE_FALLBACK.footerNote, ...(s.footerNote || {}) },
  };
}

export function normalizeProjects(raw: unknown): ProjectItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    const p = (item || {}) as Partial<ProjectItem>;
    const rawId = p.id || `proj-${Math.random().toString(36).slice(2)}`;
    const slug = toCleanSlug(p.slug || rawId || p.title || 'app');
    return {
      id: rawId,
      slug,
      legacyIds: Array.isArray(p.legacyIds) ? p.legacyIds : [],
      title: p.title || 'Untitled Project',
      category: p.category || 'general',
      featured: Boolean(p.featured),
      tags: Array.isArray(p.tags) ? p.tags : [],
      image: p.image || '',
      videoUrl: p.videoUrl || '',
      link: p.link || '',
      repoLink: p.repoLink || '',
      year: p.year || '',
      desc: { en: p.desc?.en || p.desc?.bn || '', bn: p.desc?.bn || p.desc?.en || '' },
      details: p.details ? { en: p.details.en || '', bn: p.details.bn || '' } : undefined,
    };
  });
}

export function normalizeWritings(raw: unknown): WritingItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    const w = (item || {}) as Partial<WritingItem>;
    const rawId = w.id || `writing-${Math.random().toString(36).slice(2)}`;
    const slug = toCleanSlug(w.slug || rawId || w.title?.en || 'writing');
    return {
      id: rawId,
      slug,
      legacyIds: Array.isArray(w.legacyIds) ? w.legacyIds : [],
      title: { en: w.title?.en || w.title?.bn || 'Untitled', bn: w.title?.bn || w.title?.en || 'শিরোনামহীন' },
      category: w.category || 'story',
      folder: w.folder || '',
      primaryLang: w.primaryLang || 'bn',
      status: w.status || 'published',
      featured: Boolean(w.featured),
      coverImage: w.coverImage || '',
      videoUrl: w.videoUrl || '',
      publishedAt: w.publishedAt || '',
      tags: Array.isArray(w.tags) ? w.tags : [],
      excerpt: { en: w.excerpt?.en || w.excerpt?.bn || '', bn: w.excerpt?.bn || w.excerpt?.en || '' },
      content: { en: w.content?.en || w.content?.bn || '', bn: w.content?.bn || w.content?.en || '' },
    };
  });
}

export function normalizeStore(raw: unknown): StoreProduct[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    const s = (item || {}) as Partial<StoreProduct>;
    const rawId = s.id || `item-${Math.random().toString(36).slice(2)}`;
    const slug = toCleanSlug(s.slug || rawId || s.title?.en || 'product');
    return {
      id: rawId,
      slug,
      legacyIds: Array.isArray(s.legacyIds) ? s.legacyIds : [],
      title: { en: s.title?.en || s.title?.bn || 'Product', bn: s.title?.bn || s.title?.en || 'পণ্য' },
      category: s.category || 'Digital',
      featured: Boolean(s.featured),
      status: s.status || 'available',
      priceBDT: typeof s.priceBDT === 'number' ? s.priceBDT : 0,
      originalPriceBDT: s.originalPriceBDT,
      priceUSD: s.priceUSD,
      image: s.image || '',
      videoUrl: s.videoUrl || '',
      summary: { en: s.summary?.en || s.summary?.bn || '', bn: s.summary?.bn || s.summary?.en || '' },
      description: {
        en: s.description?.en || s.description?.bn || '',
        bn: s.description?.bn || s.description?.en || '',
      },
      highlights: s.highlights || { en: [], bn: [] },
      channels: {
        whatsapp: s.channels?.whatsapp ?? true,
        whatsappMessage: s.channels?.whatsappMessage || '',
        directLink: Boolean(s.channels?.directLink),
        directUrl: s.channels?.directUrl || '',
        directLabel: s.channels?.directLabel || { en: 'Buy Direct', bn: 'সরাসরি কিনুন' },
        emailInquiry: s.channels?.emailInquiry ?? true,
      },
    };
  });
}

const RESERVED_SECTION_SLUGS = new Set([
  'apps',
  'projects',
  'writings',
  'store',
  'about',
  'contact',
  'admin',
  'p',
  'bn',
  'en',
  'assets',
  'data',
]);

export function sanitizeCustomSectionSlug(raw: string): string {
  const clean = toCleanSlug(raw || 'section');
  if (RESERVED_SECTION_SLUGS.has(clean)) {
    return `${clean}-hub`;
  }
  return clean;
}

export function normalizeCustomSections(raw: unknown): CustomSectionsData {
  const cs = (raw || {}) as Partial<CustomSectionsData>;
  const rawSections = Array.isArray(cs.sections) ? cs.sections : [];
  const rawItems = Array.isArray(cs.items) ? cs.items : [];

  const sections: CustomSectionDefinition[] = rawSections.map((sec, idx) => {
    const s = (sec || {}) as Partial<CustomSectionDefinition>;
    const titleEn = s.title?.en || s.title?.bn || `Section ${idx + 1}`;
    const titleBn = s.title?.bn || s.title?.en || `সেকশন ${idx + 1}`;
    const template =
      s.template === 'showcase' || s.template === 'catalog' ? s.template : 'editorial';
    return {
      id: s.id || `sec-${idx + 1}`,
      slug: sanitizeCustomSectionSlug(s.slug || titleEn || `section-${idx + 1}`),
      title: { en: titleEn, bn: titleBn },
      subtitle: {
        en: s.subtitle?.en || s.subtitle?.bn || '',
        bn: s.subtitle?.bn || s.subtitle?.en || '',
      },
      template,
      enabled: s.enabled !== false,
      showInNavbar: s.showInNavbar !== false,
      showInFooter: typeof s.showInFooter === 'boolean' ? s.showInFooter : false,
      showOnHome: s.showOnHome !== false,
      order: typeof s.order === 'number' ? s.order : idx + 1,
    };
  });

  const items: CustomSectionItem[] = rawItems.map((it) => {
    const item = (it || {}) as Partial<CustomSectionItem>;
    const rawId = item.id || `citem-${Math.random().toString(36).slice(2)}`;
    const slug = toCleanSlug(item.slug || rawId || item.title?.en || 'item');
    return {
      id: rawId,
      sectionId: item.sectionId || sections[0]?.id || '',
      slug,
      legacyIds: Array.isArray(item.legacyIds) ? item.legacyIds : [],
      title: {
        en: item.title?.en || item.title?.bn || 'Untitled',
        bn: item.title?.bn || item.title?.en || 'শিরোনামহীন',
      },
      category: item.category || 'general',
      folder: item.folder || '',
      primaryLang: item.primaryLang || 'bn',
      status: item.status === 'draft' ? 'draft' : 'published',
      featured: Boolean(item.featured),
      publishedAt: item.publishedAt || '',
      coverImage: item.coverImage || '',
      videoUrl: item.videoUrl || '',
      tags: Array.isArray(item.tags) ? item.tags : [],
      excerpt: {
        en: item.excerpt?.en || item.excerpt?.bn || '',
        bn: item.excerpt?.bn || item.excerpt?.en || '',
      },
      content: {
        en: item.content?.en || item.content?.bn || '',
        bn: item.content?.bn || item.content?.en || '',
      },
      actionLabel: item.actionLabel
        ? {
            en: item.actionLabel.en || item.actionLabel.bn || 'Open Link',
            bn: item.actionLabel.bn || item.actionLabel.en || 'লিংক খুলুন',
          }
        : undefined,
      actionUrl: item.actionUrl || '',
      priceBDT: typeof item.priceBDT === 'number' ? item.priceBDT : undefined,
    };
  });

  return { sections, items };
}

export function normalizeExtraPages(raw: unknown): ExtraPagesData {
  const ep = (raw || {}) as Partial<ExtraPagesData>;
  const folders = Array.isArray(ep.folders) ? ep.folders : [];
  const rawPages = Array.isArray(ep.pages) ? ep.pages : [];
  const pages = rawPages.map((item) => {
    const p = (item || {}) as Partial<ExtraPagesData['pages'][number]>;
    return {
      id: p.id || `page-${Math.random().toString(36).slice(2)}`,
      folderId: p.folderId || folders[0]?.id || '',
      slug: p.slug || 'page',
      title: p.title || 'Untitled Page',
      format: (p.format === 'html' ? 'html' : 'markdown') as 'markdown' | 'html',
      appName: p.appName || '',
      effectiveDate: p.effectiveDate || '',
      status: p.status === 'draft' ? ('draft' as const) : ('published' as const),
      contactEmail: p.contactEmail || '',
      bannerImage: p.bannerImage || '',
      body: typeof p.body === 'string' ? p.body : '',
    };
  });
  return { folders, pages };
}

function isLocalDevHost(): boolean {
  if (typeof window === 'undefined') return true;
  const h = window.location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h.endsWith('.run.app');
}

async function fetchRepoCommitSha(repo: string): Promise<string> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 2200);
  try {
    const res = await fetch(
      `https://api.github.com/repos/${repo}/commits/${DEFAULT_PUBLIC_BRANCH}`,
      {
        headers: { Accept: 'application/vnd.github.sha' },
        cache: 'no-store',
        signal: ctrl.signal,
      }
    );
    if (!res.ok) return '';
    const sha = (await res.text()).trim();
    return /^[0-9a-f]{40}$/i.test(sha) ? sha : '';
  } catch {
    return '';
  } finally {
    window.clearTimeout(timer);
  }
}

async function resolveLatestCommitTarget(): Promise<{ repo: string; sha: string }> {
  const freshCached = getCachedLiveCommitSha(15_000);
  if (freshCached) return { repo: DEFAULT_PUBLIC_REPO, sha: freshCached };

  const fallbackCached = getCachedLiveCommitSha();
  const primarySha = await fetchRepoCommitSha(DEFAULT_PUBLIC_REPO);
  if (primarySha) {
    setCachedLiveCommitSha(primarySha);
    return { repo: DEFAULT_PUBLIC_REPO, sha: primarySha };
  }

  const legacySha = await fetchRepoCommitSha(LEGACY_PUBLIC_REPO);
  if (legacySha) {
    setCachedLiveCommitSha(legacySha);
    return { repo: LEGACY_PUBLIC_REPO, sha: legacySha };
  }

  return { repo: DEFAULT_PUBLIC_REPO, sha: fallbackCached };
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error(`Failed to load ${url} (${res.status})`);
  }
  return res.json() as Promise<T>;
}

async function fetchLiveOrStatic<T>(
  relJsonPath: string,
  target: { repo: string; sha: string }
): Promise<T> {
  if (target.sha && !isLocalDevHost()) {
    try {
      const rawUrl = `https://raw.githubusercontent.com/${target.repo}/${target.sha}/public/${relJsonPath}`;
      return await fetchJson<T>(rawUrl);
    } catch {
      // fall through cleanly to static dist asset
    }
  }
  return fetchJson<T>(assetUrl(relJsonPath));
}

export async function loadExtraPagesOnly(): Promise<ExtraPagesData> {
  const target = isLocalDevHost()
    ? { repo: DEFAULT_PUBLIC_REPO, sha: '' }
    : await resolveLatestCommitTarget();
  const raw = await fetchLiveOrStatic<unknown>('data/pages.json', target).catch(() => ({
    folders: [],
    pages: [],
  }));
  return normalizeExtraPages(raw);
}

export async function loadPortfolioBundle(): Promise<PortfolioBundle> {
  const target = isLocalDevHost()
    ? { repo: DEFAULT_PUBLIC_REPO, sha: '' }
    : await resolveLatestCommitTarget();

  const [rawSite, rawProjects, rawWritings, rawStore, rawPages, rawSections] = await Promise.all([
    fetchLiveOrStatic<unknown>('data/site.json', target),
    fetchLiveOrStatic<unknown>('data/projects.json', target),
    fetchLiveOrStatic<unknown>('data/writings.json', target),
    fetchLiveOrStatic<unknown>('data/store.json', target),
    fetchLiveOrStatic<unknown>('data/pages.json', target).catch(() => ({ folders: [], pages: [] })),
    fetchLiveOrStatic<unknown>('data/sections.json', target).catch(() => ({ sections: [], items: [] })),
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
