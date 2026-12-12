import React, { useCallback, useEffect, useState } from 'react';
import { Footer } from './components/Footer';
import { PageTransition, SalamSplash } from './components/MotionPrimitives';
import { Navbar, RoutePath } from './components/Navbar';
import { AboutPage, ContactPage } from './pages/AboutContactPages';
import { AdminPage } from './pages/AdminPage';
import { ExtraPageView } from './pages/ExtraPageView';
import { HomePage } from './pages/HomePage';
import { ProjectsPage } from './pages/ProjectsPage';
import { StorePage } from './pages/StorePage';
import { WritingsPage } from './pages/WritingsPage';
import { Lang, PortfolioBundle } from './types/portfolio';
import { loadPortfolioBundle } from './utils/dataLoader';
import { UI_TEXT } from './utils/i18n';
import { appHref, stripBasePath } from './utils/paths';

const SALAM_SESSION_KEY = 'omorSalamShown';
const LANG_PREF_KEY = 'omorLangPref';

function parseRoute(): RoutePath {
  const hashClean = window.location.hash.replace(/^#/, '');
  const rawPath = hashClean.startsWith('/')
    ? hashClean
    : stripBasePath(window.location.pathname);
  const cleanPath = rawPath.replace(/\/+$/, '') || '/';
  const parts = cleanPath.split('/').filter(Boolean);

  if (parts.length === 0) return { view: 'home' };
  const [head, ...rest] = parts;

  if (head === 'admin') return { view: 'admin' };
  if (head === 'p' && rest.length > 0) {
    return { view: 'extra', slug: rest[rest.length - 1] };
  }
  if (head === 'projects') return { view: 'projects' };
  if (head === 'writings') return { view: 'writings', id: rest[0] };
  if (head === 'store') return { view: 'store', id: rest[0] };
  if (head === 'about') return { view: 'about' };
  if (head === 'contact') return { view: 'contact' };
  return { view: 'home' };
}

export const App: React.FC = () => {
  const [bundle, setBundle] = useState<PortfolioBundle | null>(null);
  const [loadError, setLoadError] = useState<string>('');
  const [lang, setLang] = useState<Lang>('en');
  const [route, setRoute] = useState<RoutePath>(parseRoute);
  const [showSalam, setShowSalam] = useState<boolean>(false);

  useEffect(() => {
    const syncRoute = () => {
      setRoute(parseRoute());
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  useEffect(() => {
    let active = true;
    loadPortfolioBundle()
      .then((loaded) => {
        if (!active) return;
        setBundle(loaded);

        const savedLang = localStorage.getItem(LANG_PREF_KEY) as Lang | null;
        const resolvedLang: Lang =
          savedLang === 'en' || savedLang === 'bn'
            ? savedLang
            : loaded.site.defaultLang || 'en';
        setLang(resolvedLang);

        const initialRoute = parseRoute();
        if (
          initialRoute.view !== 'admin' &&
          initialRoute.view !== 'extra' &&
          loaded.site.salam.enabled
        ) {
          const alreadyShown = sessionStorage.getItem(SALAM_SESSION_KEY) === '1';
          if (!loaded.site.salam.showOncePerSession || !alreadyShown) {
            setShowSalam(true);
          }
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Failed to load site data.');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const handleNavigate = useCallback((targetPath: string) => {
    const clean = targetPath.startsWith('#') ? targetPath.slice(1) : targetPath;
    const normalized = clean.startsWith('/') ? clean : `/${clean}`;
    const targetHref = appHref(normalized);
    if (window.location.pathname === targetHref && !window.location.hash) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    window.history.pushState(null, '', targetHref);
    setRoute(parseRoute());
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleToggleLang = useCallback(() => {
    setLang((prev) => {
      const next: Lang = prev === 'en' ? 'bn' : 'en';
      localStorage.setItem(LANG_PREF_KEY, next);
      return next;
    });
  }, []);

  const handleSalamDone = useCallback(() => {
    sessionStorage.setItem(SALAM_SESSION_KEY, '1');
    setShowSalam(false);
  }, []);

  if (loadError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#040C24] px-4 text-center text-[#F4F6FB]">
        <div className="max-w-md rounded-2xl border border-red-400/40 bg-[#071A4A] p-8">
          <p className="font-display text-2xl font-bold text-[#FFE08A]">Unable to Load Page</p>
          <p className="mt-2 text-sm text-[#A9B7D6]">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!bundle) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#040C24] text-[#FFE08A]">
        <p className="font-arabic text-2xl">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p>
      </div>
    );
  }

  // Completely isolated Extra Page (/p/<slug>) — zero portfolio nav, footer, or Salam
  if (route.view === 'extra') {
    return <ExtraPageView extraPages={bundle.extraPages} slug={route.slug} />;
  }

  // Standalone Admin Panel (/admin) — zero portfolio nav, footer, or Salam
  if (route.view === 'admin') {
    return (
      <AdminPage
        initialBundle={bundle}
        lang={lang}
        onToggleLang={handleToggleLang}
        onBundleUpdated={(next) => setBundle(next)}
      />
    );
  }

  const { site } = bundle;
  const animClass =
    site.animationLevel === 'off'
      ? 'motion-off'
      : site.animationLevel === 'subtle'
        ? 'motion-subtle'
        : '';

  const routeKey = `${route.view}-${'id' in route && route.id ? route.id : 'index'}`;

  const renderSectionDisabled = (message: string) => (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-8">
        <p className="text-base text-[#D8E1F5]">{message}</p>
        <button
          type="button"
          onClick={() => handleNavigate('/')}
          className="mt-6 rounded-lg bg-[#F5B614] px-5 py-2.5 text-sm font-semibold text-[#040C24] hover:bg-[#FFE08A] cursor-pointer"
        >
          {UI_TEXT[lang].common.returnHome}
        </button>
      </div>
    </div>
  );

  const renderPage = () => {
    switch (route.view) {
      case 'home':
        return (
          <HomePage
            bundle={bundle}
            lang={lang}
            onNavigate={handleNavigate}
            onReplaySalam={() => setShowSalam(true)}
          />
        );
      case 'projects':
        return site.sections.projectsEnabled ? (
          <ProjectsPage
            projects={bundle.projects}
            lang={lang}
            animationLevel={site.animationLevel}
          />
        ) : (
          renderSectionDisabled(UI_TEXT[lang].common.sectionHidden)
        );
      case 'writings':
        return site.sections.writingsEnabled ? (
          <WritingsPage
            writings={bundle.writings}
            lang={lang}
            animationLevel={site.animationLevel}
            selectedId={route.id}
            onNavigate={handleNavigate}
          />
        ) : (
          renderSectionDisabled(UI_TEXT[lang].common.sectionHidden)
        );
      case 'store':
        return site.sections.storeEnabled ? (
          <StorePage
            products={bundle.store}
            site={site}
            lang={lang}
            selectedId={route.id}
            onNavigate={handleNavigate}
          />
        ) : (
          renderSectionDisabled(UI_TEXT[lang].store.disabledNotice)
        );
      case 'about':
        return site.sections.aboutEnabled ? (
          <AboutPage site={site} lang={lang} />
        ) : (
          renderSectionDisabled(UI_TEXT[lang].common.sectionHidden)
        );
      case 'contact':
        return site.sections.contactEnabled ? (
          <ContactPage site={site} lang={lang} />
        ) : (
          renderSectionDisabled(UI_TEXT[lang].common.sectionHidden)
        );
    }
  };

  return (
    <div className={`min-h-screen flex flex-col bg-[#040C24] text-[#F4F6FB] ${animClass}`}>
      {showSalam && <SalamSplash salam={site.salam} lang={lang} onComplete={handleSalamDone} />}

      <Navbar
        site={site}
        lang={lang}
        currentRoute={route}
        onNavigate={handleNavigate}
        onToggleLang={handleToggleLang}
      />

      <main className="flex-1">
        <PageTransition routeKey={routeKey} animationLevel={site.animationLevel}>
          {renderPage()}
        </PageTransition>
      </main>

      <Footer site={site} lang={lang} onNavigate={handleNavigate} />
    </div>
  );
};

export default App;
