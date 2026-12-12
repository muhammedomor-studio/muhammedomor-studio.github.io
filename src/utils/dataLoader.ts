import {
  ExtraPagesData,
  PortfolioBundle,
  ProjectItem,
  SiteConfig,
  StoreProduct,
  WritingItem,
} from '../types/portfolio';
import { assetUrl } from './paths';

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error(`Failed to load ${url} (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export async function loadExtraPagesOnly(): Promise<ExtraPagesData> {
  return fetchJson<ExtraPagesData>(assetUrl('data/pages.json')).catch(() => ({
    folders: [],
    pages: [],
  }));
}

export async function loadPortfolioBundle(): Promise<PortfolioBundle> {
  const [site, projects, writings, store, extraPages] = await Promise.all([
    fetchJson<SiteConfig>(assetUrl('data/site.json')),
    fetchJson<ProjectItem[]>(assetUrl('data/projects.json')),
    fetchJson<WritingItem[]>(assetUrl('data/writings.json')),
    fetchJson<StoreProduct[]>(assetUrl('data/store.json')),
    loadExtraPagesOnly(),
  ]);

  return { site, projects, writings, store, extraPages };
}
