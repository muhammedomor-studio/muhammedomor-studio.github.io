import React, { useEffect, useState } from 'react';
import { ParsedLocation, parseRouteFromLocation, PortfolioShell } from './PortfolioShell';
import { AdminGaPage } from './pages/AdminGaPage';
import { AdminPage } from './pages/AdminPage';
import { ExtraPageView } from './pages/ExtraPageView';
import { ExtraPagesData, Lang, PortfolioBundle } from './types/portfolio';
import { loadExtraPagesOnly, loadPortfolioBundle } from './utils/dataLoader';

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#040C24] px-4 text-center text-[#F4F6FB]">
          <div className="max-w-md rounded-2xl border border-[#F5B614]/40 bg-[#071A4A] p-8">
            <p className="font-display text-2xl font-bold text-[#FFE08A]">Something went wrong</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-lg bg-[#F5B614] px-5 py-2.5 text-sm font-semibold text-[#040C24] cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function readEmbeddedBundle(): PortfolioBundle | null {
  if (typeof document === 'undefined') return null;
  const el = document.getElementById('__PORTFOLIO_DATA__');
  if (!el || !el.textContent) return null;
  try {
    return JSON.parse(el.textContent) as PortfolioBundle;
  } catch {
    return null;
  }
}

export const App: React.FC = () => {
  const [embedded] = useState<PortfolioBundle | null>(() => readEmbeddedBundle());
  const [bundle, setBundle] = useState<PortfolioBundle | null>(embedded);
  const [extraOnlyData, setExtraOnlyData] = useState<ExtraPagesData | null>(null);
  const [loadError, setLoadError] = useState<string>('');
  const [parsed] = useState<ParsedLocation>(() =>
    parseRouteFromLocation(window.location.pathname, window.location.hash)
  );
  const [adminLang, setAdminLang] = useState<Lang>(parsed.lang);

  useEffect(() => {
    if (
      import.meta.env.BASE_URL !== '/portfolio/' &&
      /^\/portfolio(\/|$)/i.test(window.location.pathname)
    ) {
      const nextUrl =
        (window.location.pathname.replace(/^\/portfolio/i, '') || '/') +
        window.location.search +
        window.location.hash;
      window.location.replace(nextUrl);
      return;
    }

    if (parsed.needsRedirectTo && parsed.needsRedirectTo !== window.location.pathname) {
      window.location.replace(parsed.needsRedirectTo);
      return;
    }
  }, [parsed.needsRedirectTo]);

  useEffect(() => {
    let active = true;

    if (parsed.route.view === 'extra') {
      loadExtraPagesOnly()
        .then((pagesData) => {
          if (active) setExtraOnlyData(pagesData);
        })
        .catch(() => {
          if (active) setExtraOnlyData({ folders: [], pages: [] });
        });
      return () => {
        active = false;
      };
    }

    loadPortfolioBundle()
      .then((loaded) => {
        if (active) setBundle(loaded);
      })
      .catch((err) => {
        if (!active || embedded) return;
        setLoadError(err instanceof Error ? err.message : 'Failed to load site data.');
      });

    return () => {
      active = false;
    };
  }, [parsed.route.view, embedded]);

  useEffect(() => {
    document.documentElement.lang =
      parsed.route.view === 'admin' || parsed.route.view === 'admin-ga' ? adminLang : parsed.lang;
  }, [parsed.lang, parsed.route.view, adminLang]);

  // 100% Isolated Extra Page (/p/<slug>)
  if (parsed.route.view === 'extra') {
    const dataSource = bundle?.extraPages || extraOnlyData;
    if (!dataSource) {
      return <div className="min-h-screen bg-[#F8FAFC]" aria-busy="true" />;
    }
    return <ExtraPageView extraPages={dataSource} slug={parsed.route.slug} />;
  }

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

  if (parsed.route.view === 'admin') {
    return (
      <AdminPage
        initialBundle={bundle}
        lang={adminLang}
        onToggleLang={() => setAdminLang((prev) => (prev === 'en' ? 'bn' : 'en'))}
        onBundleUpdated={(next) => setBundle(next)}
      />
    );
  }

  if (parsed.route.view === 'admin-ga') {
    return (
      <AdminGaPage
        initialBundle={bundle}
        lang={adminLang}
        onToggleLang={() => setAdminLang((prev) => (prev === 'en' ? 'bn' : 'en'))}
        onBundleUpdated={(next) => setBundle(next)}
      />
    );
  }

  return (
    <PortfolioShell
      bundle={bundle}
      lang={parsed.lang}
      route={parsed.route}
      canonicalPath={parsed.canonicalPath}
    />
  );
};

export const WrappedApp: React.FC = () => (
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);

export default WrappedApp;
