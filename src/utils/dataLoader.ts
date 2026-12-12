import {
  ExtraPagesData,
  PortfolioBundle,
  ProjectItem,
  SiteConfig,
  StoreProduct,
  WritingItem,
} from '../types/portfolio';

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error(`Failed to load ${url} (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export async function loadPortfolioBundle(): Promise<PortfolioBundle> {
  const [site, projects, writings, store, extraPages] = await Promise.all([
    fetchJson<SiteConfig>('/data/site.json'),
    fetchJson<ProjectItem[]>('/data/projects.json'),
    fetchJson<WritingItem[]>('/data/writings.json'),
    fetchJson<StoreProduct[]>('/data/store.json'),
    fetchJson<ExtraPagesData>('/data/pages.json').catch(() => ({ folders: [], pages: [] })),
  ]);

  return { site, projects, writings, store, extraPages };
}
