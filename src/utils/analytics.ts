import { RoutePath } from '../components/Navbar';
import { AnalyticsConfig, Lang, PortfolioBundle } from '../types/portfolio';
import { localizedHref } from './paths';
import {
  findCustomSectionBySlug,
  findCustomSectionItemBySlug,
  findProjectBySlug,
  findStoreProductBySlug,
  findWritingBySlug,
} from './seo';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __omorGaInitializedId?: string;
    __omorGaTrackedPath?: string;
  }
}

const VALID_MEASUREMENT_ID = /^G-[A-Z0-9]{4,}$/i;

export function isValidMeasurementId(id: string | undefined): boolean {
  return Boolean(id && VALID_MEASUREMENT_ID.test(id.trim()));
}

export function resolveMeasurementIdForHost(
  analytics: AnalyticsConfig | undefined,
  hostname?: string
): string {
  if (!analytics?.enabled) return '';
  const cleanHost = (hostname || '').trim().toLowerCase();
  const bareHost = cleanHost.replace(/^www\./, '');
  if (cleanHost && Array.isArray(analytics.profiles)) {
    const exact = analytics.profiles.find(
      (p) => p.hostname && p.hostname.trim().toLowerCase() === cleanHost && isValidMeasurementId(p.measurementId)
    );
    if (exact) return exact.measurementId.trim();

    const normalized = analytics.profiles.find(
      (p) =>
        p.hostname &&
        p.hostname.trim().toLowerCase().replace(/^www\./, '') === bareHost &&
        isValidMeasurementId(p.measurementId)
    );
    if (normalized) return normalized.measurementId.trim();
  }
  const primary = (analytics.measurementId || '').trim();
  return isValidMeasurementId(primary) ? primary : '';
}

function ensureGtag(measurementId: string): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (!isValidMeasurementId(measurementId)) return false;

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtagProxy(...args: unknown[]) {
      window.dataLayer!.push(args);
    };
  }

  if (window.__omorGaInitializedId !== measurementId) {
    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src*="googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}"]`
    );
    if (!existingScript) {
      const s = document.createElement('script');
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
      document.head.appendChild(s);
    }
    window.gtag('js', new Date());
    window.gtag('config', measurementId, {
      send_page_view: false,
      anonymize_ip: true,
    });
    window.__omorGaInitializedId = measurementId;
  }

  return true;
}

export function trackPortfolioNavigation(options: {
  bundle: PortfolioBundle;
  route: RoutePath;
  lang: Lang;
  canonicalPath: string;
}): () => void {
  const { bundle, route, lang, canonicalPath } = options;
  if (typeof window === 'undefined') return () => {};
  if (route.view === 'admin' || route.view === 'admin-ga' || route.view === 'extra' || route.view === 'not-found') {
    return () => {};
  }

  const measurementId = resolveMeasurementIdForHost(
    bundle.site.analytics,
    window.location.hostname
  );
  if (!measurementId || !ensureGtag(measurementId) || !window.gtag) {
    return () => {};
  }

  const pagePath = localizedHref(canonicalPath, lang);
  const trackKey = `${measurementId}:${pagePath}`;
  if (window.__omorGaTrackedPath !== trackKey) {
    window.__omorGaTrackedPath = trackKey;
    window.gtag('event', 'page_view', {
      send_to: measurementId,
      page_title: document.title,
      page_location: window.location.href,
      page_path: pagePath,
      site_lang: lang,
      site_host: window.location.hostname,
    });

    if (route.view === 'projects' && route.id) {
      const app = findProjectBySlug(bundle.projects, route.id);
      if (app) {
        window.gtag('event', 'view_project', {
          send_to: measurementId,
          content_slug: app.slug || app.id,
          content_title: app.title,
          content_category: app.category,
          site_lang: lang,
        });
      }
    } else if (route.view === 'writings' && route.id) {
      const piece = findWritingBySlug(bundle.writings, route.id);
      if (piece) {
        window.gtag('event', 'view_writing', {
          send_to: measurementId,
          content_slug: piece.slug || piece.id,
          content_title: piece.title[lang] || piece.title.en || piece.title.bn,
          content_category: piece.category,
          site_lang: lang,
        });
      }
    } else if (route.view === 'store' && route.id) {
      const prod = findStoreProductBySlug(bundle.store, route.id);
      if (prod) {
        window.gtag('event', 'view_product', {
          send_to: measurementId,
          content_slug: prod.slug || prod.id,
          content_title: prod.title[lang] || prod.title.en || prod.title.bn,
          content_category: prod.category,
          site_lang: lang,
        });
      }
    } else if (route.view === 'custom-section' && route.id) {
      const sec = findCustomSectionBySlug(bundle.customSections.sections, route.sectionSlug);
      const item = sec
        ? findCustomSectionItemBySlug(
            bundle.customSections.items.filter((it) => it.sectionId === sec.id),
            route.id
          )
        : null;
      if (sec && item) {
        window.gtag('event', 'view_custom_section_item', {
          send_to: measurementId,
          section_slug: sec.slug,
          content_slug: item.slug || item.id,
          content_title: item.title[lang] || item.title.en || item.title.bn,
          content_category: item.folder || sec.slug,
          site_lang: lang,
        });
      }
    }
  }

  // Scroll depth & active dwell time tracker
  const contentSlug = 'id' in route && route.id ? route.id : 'index';
  const firedScrolls = new Set<number>();
  const onScroll = () => {
    const doc = document.documentElement;
    const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
    const pct = Math.min(100, Math.round(((window.scrollY || 0) / scrollable) * 100));
    for (const milestone of [25, 50, 75, 100]) {
      if (pct >= milestone && !firedScrolls.has(milestone)) {
        firedScrolls.add(milestone);
        window.gtag?.('event', 'content_scroll', {
          send_to: measurementId,
          scroll_percent: milestone,
          page_view_type: route.view,
          content_slug: contentSlug,
          site_lang: lang,
        });
      }
    }
  };

  let visibleStartedAt = document.visibilityState === 'visible' ? Date.now() : 0;
  let accumulatedMs = 0;
  let dwellFlushed = false;

  const flushDwell = () => {
    if (dwellFlushed) return;
    if (visibleStartedAt) {
      accumulatedMs += Math.max(0, Date.now() - visibleStartedAt);
      visibleStartedAt = 0;
    }
    const sec = Math.round(accumulatedMs / 1000);
    if (sec >= 5) {
      dwellFlushed = true;
      window.gtag?.('event', 'content_dwell_time', {
        send_to: measurementId,
        dwell_seconds: sec,
        page_view_type: route.view,
        content_slug: contentSlug,
        site_lang: lang,
      });
    }
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      if (visibleStartedAt) {
        accumulatedMs += Math.max(0, Date.now() - visibleStartedAt);
        visibleStartedAt = 0;
      }
    } else if (!visibleStartedAt) {
      visibleStartedAt = Date.now();
    }
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', flushDwell);

  return () => {
    window.removeEventListener('scroll', onScroll);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pagehide', flushDwell);
    flushDwell();
  };
}
