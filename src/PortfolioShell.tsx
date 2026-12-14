import React, { useCallback, useEffect, useState } from 'react';
import { CommandPalette } from './components/CommandPalette';
import { Footer } from './components/Footer';
import { PageTransition, SalamSplash, ScrollProgressBar } from './components/MotionPrimitives';
import { Navbar, RoutePath } from './components/Navbar';
import { AboutPage, ContactPage } from './pages/AboutContactPages';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { StorePage } from './pages/StorePage';
import { WritingsPage } from './pages/WritingsPage';
import { AnimatablePageKey, Lang, PortfolioBundle } from './types/portfolio';
import { DEFAULT_ANIMATION_TIMINGS } from './utils/dataLoader';
import { trackPortfolioNavigation } from './utils/analytics';
import { UI_TEXT } from './utils/i18n';
import { localizedHref, stripBasePath } from './utils/paths';
import { findProjectBySlug, findStoreProductBySlug, findWritingBySlug } from './utils/seo';

const SALAM_SESSION_KEY = 'omorSalamShown';

export interface ParsedLocation {
  route: RoutePath;
  lang: Lang;
  canonicalPath: string;
  needsRedirectTo?: string;
}

const LEGACY_SLUG_REDIRECTS: Record<string, string> = {
  'writing-mxlely5e': 'the-light-on-nurul-haques-veranda',
};

export function stripLegacyPortfolioPrefix(pathname: string): string {
  if (/^\/portfolio(\/|$)/i.test(pathname)) {
    return pathname.replace(/^\/portfolio/i, '') || '/';
  }
  return pathname;
}

export function parseRouteFromLocation(pathname: string, hash = ''): ParsedLocation {
  const hashClean = hash.replace(/^#/, '');
  const rawPath = hashClean.startsWith('/')
    ? hashClean
    : stripLegacyPortfolioPrefix(stripBasePath(pathname));
  const cleanPath = rawPath.replace(/\/+$/, '') || '/';
  const rawParts = cleanPath.split('/').filter(Boolean);

  let lang: Lang = 'en';
  let hadExplicitEn = false;
  let parts = rawParts;

  if (parts[0] === 'bn') {
    lang = 'bn';
    parts = parts.slice(1);
  } else if (parts[0] === 'en') {
    lang = 'en';
    hadExplicitEn = true;
    parts = parts.slice(1);
  }

  let needsRedirectTo: string | undefined;
  let head = parts[0];
  let rest = parts.slice(1);

  if (head === 'projects') {
    head = 'apps';
    const nextCanonical = rest[0] ? `/apps/${rest[0]}/` : '/apps/';
    needsRedirectTo = localizedHref(nextCanonical, lang);
  }

  if (head === 'writings' && rest[0] && LEGACY_SLUG_REDIRECTS[rest[0]]) {
    const mappedSlug = LEGACY_SLUG_REDIRECTS[rest[0]];
    rest = [mappedSlug];
    needsRedirectTo = localizedHref(`/writings/${mappedSlug}/`, lang);
  }

  const rebuiltParts = head ? [head, ...rest] : [];
  const canonicalPath = rebuiltParts.length ? `/${rebuiltParts.join('/')}/` : '/';

  if (hadExplicitEn && !needsRedirectTo) {
    needsRedirectTo = localizedHref(canonicalPath, 'en');
  }

  if (rebuiltParts.length === 0) {
    return { route: { view: 'home' }, lang, canonicalPath: '/', needsRedirectTo };
  }

  if (head === 'admin' && rest.length === 0 && lang === 'en' && !hadExplicitEn) {
    return { route: { view: 'admin' }, lang: 'en', canonicalPath: '/admin/' };
  }
  if (head === 'admin' && rest.length === 1 && rest[0] === 'ga' && lang === 'en' && !hadExplicitEn) {
    return { route: { view: 'admin-ga' }, lang: 'en', canonicalPath: '/admin/ga/' };
  }
  if (head === 'p' && rest.length > 0 && lang === 'en' && !hadExplicitEn) {
    return { route: { view: 'extra', slug: rest[rest.length - 1] }, lang: 'en', canonicalPath: `/p/${rest[rest.length - 1]}` };
  }
  if (head === 'apps' && rest.length <= 1) {
    return { route: { view: 'projects', id: rest[0] }, lang, canonicalPath, needsRedirectTo };
  }
  if (head === 'writings' && rest.length <= 1) {
    return { route: { view: 'writings', id: rest[0] }, lang, canonicalPath, needsRedirectTo };
  }
  if (head === 'store' && rest.length <= 1) {
    return { route: { view: 'store', id: rest[0] }, lang, canonicalPath, needsRedirectTo };
  }
  if (head === 'about' && rest.length === 0) {
    return { route: { view: 'about' }, lang, canonicalPath, needsRedirectTo };
  }
  if (head === 'contact' && rest.length === 0) {
    return { route: { view: 'contact' }, lang, canonicalPath, needsRedirectTo };
  }

  return {
    route: { view: 'not-found', attemptedPath: cleanPath },
    lang,
    canonicalPath: '/',
    needsRedirectTo,
  };
}

interface PortfolioShellProps {
  bundle: PortfolioBundle;
  lang: Lang;
  route: RoutePath;
  canonicalPath: string;
}

export const PortfolioShell: React.FC<PortfolioShellProps> = ({
  bundle,
  lang,
  route,
  canonicalPath,
}) => {
  const [showSalam, setShowSalam] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);

  const { site } = bundle;

  const activePageKey: AnimatablePageKey | null =
    route.view === 'home' ||
    route.view === 'projects' ||
    route.view === 'writings' ||
    route.view === 'store' ||
    route.view === 'about' ||
    route.view === 'contact'
      ? route.view
      : null;

  const activeTimings = site.animationTimings || DEFAULT_ANIMATION_TIMINGS;
  const activePageDurationSec =
    activePageKey && typeof activeTimings.perPageSec?.[activePageKey] === 'number'
      ? activeTimings.perPageSec[activePageKey]!
      : activeTimings.pageTransitionSec;

  const effectiveAnimLevel = activePageDurationSec <= 0 ? 'off' : site.animationLevel;
  const effectiveSite =
    effectiveAnimLevel === site.animationLevel
      ? site
      : { ...site, animationLevel: effectiveAnimLevel };
  const effectiveBundle =
    effectiveAnimLevel === bundle.site.animationLevel
      ? bundle
      : { ...bundle, site: effectiveSite };

  useEffect(() => {
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--anim-page-dur', `${Math.max(0.01, activePageDurationSec)}s`);
    rootStyle.setProperty('--anim-scroll-dur', `${Math.max(0.05, activeTimings.scrollRevealSec)}s`);
    rootStyle.setProperty('--anim-headline-dur', `${Math.max(0.05, activeTimings.headlineWordSec)}s`);
    rootStyle.setProperty('--anim-marquee-dur', `${Math.max(4, activeTimings.marqueeSec)}s`);
  }, [
    activePageDurationSec,
    activeTimings.scrollRevealSec,
    activeTimings.headlineWordSec,
    activeTimings.marqueeSec,
  ]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !('id' in route) || !route.id) return;
    let targetPath: string | null = null;
    if (route.view === 'projects') {
      const app = findProjectBySlug(bundle.projects, route.id);
      const slug = app ? app.slug || app.id : '';
      if (app && slug && slug !== route.id) {
        targetPath = localizedHref(`/apps/${slug}/`, lang);
      }
    } else if (route.view === 'writings') {
      const piece = findWritingBySlug(bundle.writings, route.id);
      const slug = piece ? piece.slug || piece.id : '';
      if (piece && slug && slug !== route.id) {
        targetPath = localizedHref(`/writings/${slug}/`, lang);
      }
    } else if (route.view === 'store') {
      const prod = findStoreProductBySlug(bundle.store, route.id);
      const slug = prod ? prod.slug || prod.id : '';
      if (prod && slug && slug !== route.id) {
        targetPath = localizedHref(`/store/${slug}/`, lang);
      }
    }
    if (targetPath && window.location.pathname !== targetPath) {
      window.location.replace(`${targetPath}${window.location.search}`);
    }
  }, [bundle.projects, bundle.store, bundle.writings, lang, route]);

  useEffect(() => {
    return trackPortfolioNavigation({ bundle, route, lang, canonicalPath });
  }, [bundle, route, lang, canonicalPath]);

  const handleSalamDone = useCallback(() => {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(SALAM_SESSION_KEY, '1');
    }
    setShowSalam(false);
  }, []);

  const animClass =
    effectiveAnimLevel === 'off'
      ? 'motion-off'
      : effectiveAnimLevel === 'subtle'
        ? 'motion-subtle'
        : '';

  const routeKey = `${route.view}-${'id' in route && route.id ? route.id : 'index'}-${lang}`;

  const renderSectionDisabled = (message: string) => (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-8">
        <p className="text-base text-[#D8E1F5]">{message}</p>
        <a
          href={localizedHref('/', lang)}
          className="mt-6 inline-block rounded-lg bg-[#F5B614] px-5 py-2.5 text-sm font-semibold text-[#040C24] hover:bg-[#FFE08A]"
        >
          {UI_TEXT[lang].common.returnHome}
        </a>
      </div>
    </div>
  );

  const renderPage = () => {
    switch (route.view) {
      case 'home':
        return (
          <HomePage
            bundle={effectiveBundle}
            lang={lang}
            onReplaySalam={() => setShowSalam(true)}
          />
        );
      case 'projects':
        return site.sections.projectsEnabled ? (
          <ProjectsPage
            projects={bundle.projects}
            lang={lang}
            animationLevel={effectiveAnimLevel}
            selectedId={route.id}
          />
        ) : (
          renderSectionDisabled(UI_TEXT[lang].common.sectionHidden)
        );
      case 'writings':
        return site.sections.writingsEnabled ? (
          <WritingsPage
            writings={bundle.writings}
            lang={lang}
            animationLevel={effectiveAnimLevel}
            selectedId={route.id}
          />
        ) : (
          renderSectionDisabled(UI_TEXT[lang].common.sectionHidden)
        );
      case 'store':
        return site.sections.storeEnabled ? (
          <StorePage
            products={bundle.store}
            site={effectiveSite}
            lang={lang}
            selectedId={route.id}
          />
        ) : (
          renderSectionDisabled(UI_TEXT[lang].store.disabledNotice)
        );
      case 'about':
        return site.sections.aboutEnabled ? (
          <AboutPage site={effectiveSite} lang={lang} />
        ) : (
          renderSectionDisabled(UI_TEXT[lang].common.sectionHidden)
        );
      case 'contact':
        return site.sections.contactEnabled ? (
          <ContactPage site={effectiveSite} lang={lang} />
        ) : (
          renderSectionDisabled(UI_TEXT[lang].common.sectionHidden)
        );
      case 'not-found':
      default:
        return (
          <NotFoundPage
            lang={lang}
            attemptedPath={route.view === 'not-found' ? route.attemptedPath : undefined}
            onOpenSearch={() => setSearchOpen(true)}
          />
        );
    }
  };

  return (
    <div className={`min-h-screen flex flex-col bg-[#040C24] text-[#F4F6FB] ${animClass}`}>
      <ScrollProgressBar animationLevel={effectiveAnimLevel} />
      {showSalam && <SalamSplash salam={site.salam} lang={lang} onComplete={handleSalamDone} />}

      <CommandPalette
        open={searchOpen}
        bundle={bundle}
        lang={lang}
        onClose={() => setSearchOpen(false)}
      />

      <Navbar
        site={site}
        lang={lang}
        currentRoute={route}
        canonicalPath={canonicalPath}
        onOpenSearch={() => setSearchOpen(true)}
      />

      <main className="flex-1">
        <PageTransition
          routeKey={routeKey}
          animationLevel={effectiveAnimLevel}
          durationSec={activePageDurationSec}
        >
          {renderPage()}
        </PageTransition>
      </main>

      <Footer site={site} lang={lang} />
    </div>
  );
};
