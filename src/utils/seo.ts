import siteConfig from '../../site.config.json';
import { RoutePath } from '../components/Navbar';
import { getYouTubeThumbnailUrl } from '../components/YouTubeEmbed';
import {
  CustomSectionDefinition,
  CustomSectionItem,
  Lang,
  PortfolioBundle,
  ProjectItem,
  StoreProduct,
  WritingItem,
} from '../types/portfolio';
import { localizedHref, normalizeCanonicalRoute, SITE_BASE_URL } from './paths';

export interface PageMeta {
  title: string;
  description: string;
  canonicalUrl: string;
  enUrl: string;
  bnUrl: string;
  ogType: 'website' | 'article';
  ogImage: string;
  ogImageType?: string;
  ogImageWidth?: number;
  ogImageHeight?: number;
  noindex?: boolean;
  jsonLd: Array<Record<string, unknown>>;
}

function summarizePlainText(raw: string | undefined, maxLen = 158): string {
  if (!raw) return '';
  const cleaned = raw
    .replace(/---+/g, ' ')
    .replace(/[#*_`>~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trimEnd()}…`;
}

function absOrigin(baseUrl?: string): string {
  return (baseUrl || SITE_BASE_URL).replace(/\/+$/, '');
}

function resolveAbsAsset(relOrAbs: string | undefined, origin: string): string {
  const target = relOrAbs || siteConfig.ogImage || '/assets/og-image.png';
  if (target.startsWith('http://') || target.startsWith('https://')) return target;
  const clean = target.startsWith('/') ? target : `/${target}`;
  return `${origin}${clean}`;
}

export function findProjectBySlug(projects: ProjectItem[], slugOrId?: string): ProjectItem | null {
  if (!slugOrId) return null;
  return (
    projects.find(
      (p) =>
        p.slug === slugOrId ||
        p.id === slugOrId ||
        (p.legacyIds && p.legacyIds.includes(slugOrId))
    ) || null
  );
}

export function findWritingBySlug(writings: WritingItem[], slugOrId?: string): WritingItem | null {
  if (!slugOrId) return null;
  return (
    writings.find(
      (w) =>
        w.slug === slugOrId ||
        w.id === slugOrId ||
        (w.legacyIds && w.legacyIds.includes(slugOrId))
    ) || null
  );
}

export function findStoreProductBySlug(products: StoreProduct[], slugOrId?: string): StoreProduct | null {
  if (!slugOrId) return null;
  return (
    products.find(
      (s) =>
        s.slug === slugOrId ||
        s.id === slugOrId ||
        (s.legacyIds && s.legacyIds.includes(slugOrId))
    ) || null
  );
}

export function findCustomSectionBySlug(
  sections: CustomSectionDefinition[],
  sectionSlug?: string
): CustomSectionDefinition | null {
  if (!sectionSlug) return null;
  return sections.find((s) => s.slug.toLowerCase() === sectionSlug.toLowerCase()) || null;
}

export function findCustomSectionItemBySlug(
  items: CustomSectionItem[],
  slugOrId?: string
): CustomSectionItem | null {
  if (!slugOrId) return null;
  return (
    items.find(
      (it) =>
        it.slug === slugOrId ||
        it.id === slugOrId ||
        (it.legacyIds && it.legacyIds.includes(slugOrId))
    ) || null
  );
}

export function buildPageMeta(
  route: RoutePath,
  canonicalPath: string,
  lang: Lang,
  bundle: PortfolioBundle,
  originOverride?: string
): PageMeta {
  const origin = absOrigin(originOverride);
  const { site, projects, writings, store } = bundle;
  const isBn = lang === 'bn';
  const defaultOgImage = resolveAbsAsset(siteConfig.ogImage, origin);

  const normalizedPath = normalizeCanonicalRoute(canonicalPath || '/');
  const canonicalRel = localizedHref(normalizedPath, lang);
  const enRel = localizedHref(normalizedPath, 'en');
  const bnRel = localizedHref(normalizedPath, 'bn');

  const canonicalUrl = `${origin}${canonicalRel}`;
  const enUrl = `${origin}${enRel}`;
  const bnUrl = `${origin}${bnRel}`;

  const homeName = isBn ? 'হোম' : 'Home';
  const appsName = isBn ? 'অ্যাপস' : 'Apps';
  const writingsName = isBn ? 'লেখালেখি' : 'Writings';
  const storeName = isBn ? 'স্টোর' : 'Store';
  const aboutName = isBn ? 'পরিচিতি' : 'About';
  const contactName = isBn ? 'যোগাযোগ' : 'Contact';

  if (route.view === 'home') {
    const title = isBn
      ? `${site.name} — অ্যাপস, সফটওয়্যার ও বাংলা সাহিত্য`
      : `${site.name} — Web & Android Developer, Writer`;
    const description =
      site.tagline[lang] ||
      (isBn
        ? 'মুহাম্মদ ওমর — ওয়েব ও অ্যান্ড্রয়েড ডেভেলপার, অফলাইন-প্রথম সফটওয়্যার নির্মাতা ও লেখক।'
        : 'Muhammed Omor — web and Android developer building offline-first apps, stories, and essays.');

    return {
      title,
      description,
      canonicalUrl,
      enUrl,
      bnUrl,
      ogType: 'website',
      ogImage: defaultOgImage,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'Person',
          name: site.name,
          url: `${origin}/`,
          image: resolveAbsAsset(site.photo, origin),
          jobTitle: isBn ? 'ওয়েব ও অ্যান্ড্রয়েড ডেভেলপার' : 'Web & Android Developer',
          description,
          sameAs: [site.github, site.linkedin, site.youtube].filter(Boolean),
        },
        {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: site.name,
          url: canonicalUrl,
          inLanguage: lang,
          description,
        },
      ],
    };
  }

  if (route.view === 'projects') {
    const app = route.id ? findProjectBySlug(projects, route.id) : null;
    if (app) {
      const appSlug = app.slug || app.id;
      const appCanon = localizedHref(`/apps/${appSlug}/`, lang);
      const appEn = localizedHref(`/apps/${appSlug}/`, 'en');
      const appBn = localizedHref(`/apps/${appSlug}/`, 'bn');
      const desc =
        app.desc[lang] || app.details?.[lang] || app.desc.en || `${app.title} by ${site.name}`;
      return {
        title: isBn
          ? `${app.title} — ${site.name}-এর তৈরি অ্যাপ`
          : `${app.title} — App by ${site.name}`,
        description: desc,
        canonicalUrl: `${origin}${appCanon}`,
        enUrl: `${origin}${appEn}`,
        bnUrl: `${origin}${appBn}`,
        ogType: 'website',
        ogImage: resolveAbsAsset(app.image || getYouTubeThumbnailUrl(app.videoUrl), origin),
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'SoftwareApplication',
            name: app.title,
            applicationCategory: app.category.toUpperCase() || 'SoftwareApplication',
            operatingSystem: app.category === 'android' ? 'Android' : 'Web, Cross-Platform',
            description: desc,
            url: `${origin}${appCanon}`,
            image: resolveAbsAsset(app.image || getYouTubeThumbnailUrl(app.videoUrl), origin),
            author: {
              '@type': 'Person',
              name: site.name,
              url: `${origin}/`,
            },
            offers: {
              '@type': 'Offer',
              price: '0',
              priceCurrency: 'USD',
            },
          },
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: homeName, item: enUrl.replace(enRel, localizedHref('/', lang)) },
              { '@type': 'ListItem', position: 2, name: appsName, item: `${origin}${localizedHref('/apps/', lang)}` },
              { '@type': 'ListItem', position: 3, name: app.title, item: `${origin}${appCanon}` },
            ],
          },
        ],
      };
    }

    const title = isBn
      ? `অ্যাপস ও সফটওয়্যার — ${site.name}`
      : `Apps & Software — ${site.name}`;
    const description = isBn
      ? 'মুহাম্মদ ওমরের নির্মিত ওয়েব অ্যাপ, PWA এবং অ্যান্ড্রয়েড সফটওয়্যারসমূহ।'
      : 'Offline-first web applications, PWAs, and Android utilities built by Muhammed Omor.';
    return {
      title,
      description,
      canonicalUrl,
      enUrl,
      bnUrl,
      ogType: 'website',
      ogImage: defaultOgImage,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: title,
          url: canonicalUrl,
          inLanguage: lang,
          description,
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: homeName, item: `${origin}${localizedHref('/', lang)}` },
            { '@type': 'ListItem', position: 2, name: appsName, item: canonicalUrl },
          ],
        },
      ],
    };
  }

  if (route.view === 'writings') {
    const piece = route.id ? findWritingBySlug(writings, route.id) : null;
    if (piece) {
      const pieceSlug = piece.slug || piece.id;
      const pieceTitle = piece.title[lang] || piece.title.bn || piece.title.en;
      const pieceDesc =
        piece.excerpt[lang]?.trim() ||
        piece.excerpt.bn?.trim() ||
        piece.excerpt.en?.trim() ||
        summarizePlainText(piece.content[lang] || piece.content.bn || piece.content.en) ||
        pieceTitle;
      const wCanon = localizedHref(`/writings/${pieceSlug}/`, lang);
      const wEn = localizedHref(`/writings/${pieceSlug}/`, 'en');
      const wBn = localizedHref(`/writings/${pieceSlug}/`, 'bn');

      return {
        title: `${pieceTitle} — ${site.name}`,
        description: pieceDesc,
        canonicalUrl: `${origin}${wCanon}`,
        enUrl: `${origin}${wEn}`,
        bnUrl: `${origin}${wBn}`,
        ogType: 'article',
        ogImage: resolveAbsAsset(piece.coverImage || getYouTubeThumbnailUrl(piece.videoUrl), origin),
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: pieceTitle,
            description: pieceDesc,
            image: resolveAbsAsset(piece.coverImage || getYouTubeThumbnailUrl(piece.videoUrl), origin),
            datePublished: piece.publishedAt || '2026-01-01',
            dateModified: piece.publishedAt || '2026-01-01',
            inLanguage: lang,
            url: `${origin}${wCanon}`,
            author: {
              '@type': 'Person',
              name: site.name,
              url: `${origin}/`,
            },
            publisher: {
              '@type': 'Person',
              name: site.name,
              url: `${origin}/`,
            },
          },
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: homeName, item: `${origin}${localizedHref('/', lang)}` },
              { '@type': 'ListItem', position: 2, name: writingsName, item: `${origin}${localizedHref('/writings/', lang)}` },
              { '@type': 'ListItem', position: 3, name: pieceTitle, item: `${origin}${wCanon}` },
            ],
          },
        ],
      };
    }

    const title = isBn
      ? `গল্প, কবিতা ও লেখালেখি — ${site.name}`
      : `Writings, Stories & Essays — ${site.name}`;
    const description = isBn
      ? 'বাংলা ও ইংরেজিতে লেখা ছোটগল্প, কবিতা ও জীবনঘনিষ্ঠ প্রবন্ধ সংগ্রহ।'
      : 'Literary archive of short stories, poetry, and reflective essays in Bengali and English.';
    return {
      title,
      description,
      canonicalUrl,
      enUrl,
      bnUrl,
      ogType: 'website',
      ogImage: defaultOgImage,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: title,
          url: canonicalUrl,
          inLanguage: lang,
          description,
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: homeName, item: `${origin}${localizedHref('/', lang)}` },
            { '@type': 'ListItem', position: 2, name: writingsName, item: canonicalUrl },
          ],
        },
      ],
    };
  }

  if (route.view === 'store') {
    const prod = route.id ? findStoreProductBySlug(store, route.id) : null;
    if (prod) {
      const prodSlug = prod.slug || prod.id;
      const prodTitle = prod.title[lang] || prod.title.bn || prod.title.en;
      const prodDesc = prod.summary[lang] || prod.description[lang] || prodTitle;
      const sCanon = localizedHref(`/store/${prodSlug}/`, lang);
      const sEn = localizedHref(`/store/${prodSlug}/`, 'en');
      const sBn = localizedHref(`/store/${prodSlug}/`, 'bn');
      return {
        title: `${prodTitle} — ${site.name}`,
        description: prodDesc,
        canonicalUrl: `${origin}${sCanon}`,
        enUrl: `${origin}${sEn}`,
        bnUrl: `${origin}${sBn}`,
        ogType: 'website',
        ogImage: resolveAbsAsset(prod.image || getYouTubeThumbnailUrl(prod.videoUrl), origin),
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: prodTitle,
            description: prodDesc,
            image: resolveAbsAsset(prod.image || getYouTubeThumbnailUrl(prod.videoUrl), origin),
            offers: {
              '@type': 'Offer',
              price: String(prod.priceBDT),
              priceCurrency: 'BDT',
            },
          },
        ],
      };
    }
    const title = isBn ? `স্টোর ও সংগ্রহ — ${site.name}` : `Store & Editions — ${site.name}`;
    const description = isBn
      ? 'ডিজিটাল ই-বুক, সফটওয়্যার লাইসেন্স এবং প্রকাশিত সংস্করণ।'
      : 'Digital editions, handbooks, and software licenses from Muhammed Omor.';
    return {
      title,
      description,
      canonicalUrl,
      enUrl,
      bnUrl,
      ogType: 'website',
      ogImage: defaultOgImage,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: homeName, item: `${origin}${localizedHref('/', lang)}` },
            { '@type': 'ListItem', position: 2, name: storeName, item: canonicalUrl },
          ],
        },
      ],
    };
  }

  if (route.view === 'custom-section') {
    const sec = findCustomSectionBySlug(bundle.customSections.sections, route.sectionSlug);
    if (sec) {
      const secTitle = sec.title[lang] || sec.title.bn || sec.title.en;
      const secSub = sec.subtitle[lang] || sec.subtitle.bn || sec.subtitle.en || secTitle;
      const secItems = bundle.customSections.items.filter(
        (it) => it.sectionId === sec.id && it.status === 'published'
      );
      const item = route.id ? findCustomSectionItemBySlug(secItems, route.id) : null;

      if (item) {
        const itemSlug = item.slug || item.id;
        const itemTitle = item.title[lang] || item.title.bn || item.title.en;
        const itemDesc =
          item.excerpt[lang]?.trim() ||
          item.excerpt.bn?.trim() ||
          item.excerpt.en?.trim() ||
          summarizePlainText(item.content[lang] || item.content.bn || item.content.en) ||
          itemTitle;
        const cCanon = localizedHref(`/${sec.slug}/${itemSlug}/`, lang);
        const cEn = localizedHref(`/${sec.slug}/${itemSlug}/`, 'en');
        const cBn = localizedHref(`/${sec.slug}/${itemSlug}/`, 'bn');
        const cImg = resolveAbsAsset(
          item.coverImage || getYouTubeThumbnailUrl(item.videoUrl),
          origin
        );
        return {
          title: `${itemTitle} — ${site.name}`,
          description: itemDesc,
          canonicalUrl: `${origin}${cCanon}`,
          enUrl: `${origin}${cEn}`,
          bnUrl: `${origin}${cBn}`,
          ogType: 'article',
          ogImage: cImg,
          jsonLd: [
            {
              '@context': 'https://schema.org',
              '@type': 'Article',
              headline: itemTitle,
              description: itemDesc,
              image: cImg,
              datePublished: item.publishedAt || '2026-01-01',
              inLanguage: lang,
              url: `${origin}${cCanon}`,
              author: { '@type': 'Person', name: site.name, url: `${origin}/` },
            },
            {
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: homeName, item: `${origin}${localizedHref('/', lang)}` },
                { '@type': 'ListItem', position: 2, name: secTitle, item: `${origin}${localizedHref(`/${sec.slug}/`, lang)}` },
                { '@type': 'ListItem', position: 3, name: itemTitle, item: `${origin}${cCanon}` },
              ],
            },
          ],
        };
      }

      const sCanon = localizedHref(`/${sec.slug}/`, lang);
      const sEn = localizedHref(`/${sec.slug}/`, 'en');
      const sBn = localizedHref(`/${sec.slug}/`, 'bn');
      return {
        title: `${secTitle} — ${site.name}`,
        description: secSub,
        canonicalUrl: `${origin}${sCanon}`,
        enUrl: `${origin}${sEn}`,
        bnUrl: `${origin}${sBn}`,
        ogType: 'website',
        ogImage: defaultOgImage,
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: secTitle,
            url: `${origin}${sCanon}`,
            inLanguage: lang,
            description: secSub,
          },
        ],
      };
    }
  }

  if (route.view === 'about') {
    const title = isBn ? `পরিচিতি — ${site.name}` : `About ${site.name}`;
    const description =
      site.about.paragraphs[0]?.[lang] ||
      (isBn
        ? 'মুহাম্মদ ওমরের পরিচিতি, দক্ষতা, সফটওয়্যার তৈরি ও লেখালেখির পথচলা।'
        : 'Biography, craft, technologies, and creative journey of Muhammed Omor.');
    return {
      title,
      description,
      canonicalUrl,
      enUrl,
      bnUrl,
      ogType: 'website',
      ogImage: resolveAbsAsset(site.photo, origin),
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'AboutPage',
          name: title,
          url: canonicalUrl,
          inLanguage: lang,
          description,
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: homeName, item: `${origin}${localizedHref('/', lang)}` },
            { '@type': 'ListItem', position: 2, name: aboutName, item: canonicalUrl },
          ],
        },
      ],
    };
  }

  if (route.view === 'contact') {
    const title = isBn ? `যোগাযোগ — ${site.name}` : `Contact — ${site.name}`;
    const description = isBn
      ? 'সফটওয়্যার প্রজেক্ট, পরামর্শ বা লেখালেখি নিয়ে মুহাম্মদ ওমরের সাথে সরাসরি যোগাযোগ করুন।'
      : 'Get in touch with Muhammed Omor via email, WhatsApp, or GitHub.';
    return {
      title,
      description,
      canonicalUrl,
      enUrl,
      bnUrl,
      ogType: 'website',
      ogImage: defaultOgImage,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'ContactPage',
          name: title,
          url: canonicalUrl,
          inLanguage: lang,
          description,
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: homeName, item: `${origin}${localizedHref('/', lang)}` },
            { '@type': 'ListItem', position: 2, name: contactName, item: canonicalUrl },
          ],
        },
      ],
    };
  }

  return {
    title: isBn ? `৪০৪ — পৃষ্ঠা পাওয়া যায়নি | ${site.name}` : `404 — Page Not Found | ${site.name}`,
    description: isBn
      ? 'অনুরোধকৃত পৃষ্ঠাটি পাওয়া যায়নি। মূল পাতা বা অন্যান্য বিভাগে ফিরে যান।'
      : 'The requested page could not be found.',
    canonicalUrl: `${origin}/`,
    enUrl: `${origin}/`,
    bnUrl: `${origin}/bn/`,
    ogType: 'website',
    ogImage: defaultOgImage,
    noindex: true,
    jsonLd: [],
  };
}
