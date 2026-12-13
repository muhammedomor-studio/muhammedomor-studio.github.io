import React, { useState } from 'react';
import { Menu, Search, X } from 'lucide-react';
import { Lang, SiteConfig } from '../types/portfolio';
import { UI_TEXT } from '../utils/i18n';
import { localizedHref } from '../utils/paths';

export type RoutePath =
  | { view: 'home' }
  | { view: 'projects'; id?: string }
  | { view: 'writings'; id?: string }
  | { view: 'store'; id?: string }
  | { view: 'about' }
  | { view: 'contact' }
  | { view: 'admin' }
  | { view: 'extra'; slug: string }
  | { view: 'not-found'; attemptedPath?: string };

interface NavbarProps {
  site: SiteConfig;
  lang: Lang;
  currentRoute: RoutePath;
  onNavigate: (path: string) => void;
  onToggleLang: () => void;
  onOpenSearch: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  site,
  lang,
  currentRoute,
  onNavigate,
  onToggleLang,
  onOpenSearch,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const t = UI_TEXT[lang];

  const rawNavItems: Array<{ key: RoutePath['view']; label: string; path: string; enabled: boolean }> = [
    { key: 'projects', label: t.nav.projects, path: '/projects', enabled: site.sections.projectsEnabled },
    { key: 'writings', label: t.nav.writings, path: '/writings', enabled: site.sections.writingsEnabled },
    { key: 'store', label: t.nav.store, path: '/store', enabled: site.sections.storeEnabled },
    { key: 'about', label: t.nav.about, path: '/about', enabled: site.sections.aboutEnabled },
    { key: 'contact', label: t.nav.contact, path: '/contact', enabled: site.sections.contactEnabled },
  ];
  const navItems = rawNavItems.filter((item) => item.enabled);

  const handleNav = (path: string) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#040C24]/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Single-element Brand wordmark */}
        <a
          href={localizedHref('/', lang)}
          onClick={(e) => {
            e.preventDefault();
            handleNav('/');
          }}
          className="font-display text-2xl font-bold tracking-tight text-[#F4F6FB] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#F5B614]"
        >
          {site.brandMark}
        </a>

        {/* Zone 2: Clean single-line nav links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary Navigation">
          {navItems.map((item) => {
            const active = currentRoute.view === item.key;
            return (
              <a
                key={item.key}
                href={localizedHref(item.path, lang)}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(item.path);
                }}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'text-[#F5B614]' : 'text-[#A9B7D6] hover:text-[#F4F6FB]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 right-0 h-[1.5px] bg-[#F5B614]"
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Quick Search + Language toggle + mobile menu trigger */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            title={UI_TEXT[lang].search.buttonTitle}
            aria-label={UI_TEXT[lang].search.buttonTitle}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#071A4A] text-[#FFE08A] transition-colors hover:border-[#F5B614] hover:text-[#F5B614] cursor-pointer"
          >
            <Search className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleLang}
            className="rounded-lg border border-[#F5B614]/45 bg-[#071A4A] px-4 py-2 text-xs font-semibold text-[#FFE08A] transition-colors hover:bg-[#F5B614] hover:text-[#040C24] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.switchLang}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 text-[#F4F6FB] md:hidden cursor-pointer"
            aria-label="Toggle Menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-white/10 bg-[#050F2B] px-4 py-4 md:hidden animate-page-enter">
          <nav className="flex flex-col gap-1" aria-label="Mobile Navigation">
            <a
              href={localizedHref('/', lang)}
              onClick={(e) => {
                e.preventDefault();
                handleNav('/');
              }}
              className={`rounded-lg px-3 py-2.5 text-sm font-medium ${
                currentRoute.view === 'home' ? 'bg-[#0B2158] text-[#F5B614]' : 'text-[#F4F6FB]'
              }`}
            >
              {t.nav.home}
            </a>
            {navItems.map((item) => (
              <a
                key={item.key}
                href={localizedHref(item.path, lang)}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(item.path);
                }}
                className={`rounded-lg px-3 py-2.5 text-sm font-medium ${
                  currentRoute.view === item.key ? 'bg-[#0B2158] text-[#F5B614]' : 'text-[#F4F6FB]'
                }`}
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
};
