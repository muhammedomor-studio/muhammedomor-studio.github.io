import React, { useState } from 'react';
import { Menu, Search, X } from 'lucide-react';
import { CustomSectionDefinition, Lang, SiteConfig } from '../types/portfolio';
import { UI_TEXT } from '../utils/i18n';
import { localizedHref } from '../utils/paths';

export type RoutePath =
  | { view: 'home' }
  | { view: 'projects'; id?: string }
  | { view: 'writings'; id?: string }
  | { view: 'store'; id?: string }
  | { view: 'custom-section'; sectionSlug: string; id?: string }
  | { view: 'about' }
  | { view: 'contact' }
  | { view: 'admin' }
  | { view: 'admin-ga' }
  | { view: 'extra'; slug: string }
  | { view: 'not-found'; attemptedPath?: string };

interface NavbarProps {
  site: SiteConfig;
  customSections?: CustomSectionDefinition[];
  lang: Lang;
  currentRoute: RoutePath;
  canonicalPath: string;
  onOpenSearch: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  site,
  customSections = [],
  lang,
  currentRoute,
  canonicalPath,
  onOpenSearch,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const t = UI_TEXT[lang];
  const targetLang: Lang = lang === 'en' ? 'bn' : 'en';
  const langSwitchHref = localizedHref(
    currentRoute.view === 'not-found' ? '/' : canonicalPath || '/',
    targetLang
  );

  const dynamicNavItems: Array<{
    key: string;
    label: string;
    path: string;
    active: boolean;
  }> = [
    ...(site.sections.projectsEnabled
      ? [{ key: 'projects', label: t.nav.projects, path: '/apps', active: currentRoute.view === 'projects' }]
      : []),
    ...(site.sections.writingsEnabled
      ? [{ key: 'writings', label: t.nav.writings, path: '/writings', active: currentRoute.view === 'writings' }]
      : []),
    ...(site.sections.storeEnabled
      ? [{ key: 'store', label: t.nav.store, path: '/store', active: currentRoute.view === 'store' }]
      : []),
    ...customSections
      .filter((sec) => sec.enabled && sec.showInNavbar)
      .sort((a, b) => a.order - b.order)
      .map((sec) => ({
        key: `custom-${sec.slug}`,
        label: sec.title[lang] || sec.title.bn || sec.title.en,
        path: `/${sec.slug}`,
        active: currentRoute.view === 'custom-section' && currentRoute.sectionSlug === sec.slug,
      })),
    ...(site.sections.aboutEnabled
      ? [{ key: 'about', label: t.nav.about, path: '/about', active: currentRoute.view === 'about' }]
      : []),
    ...(site.sections.contactEnabled
      ? [{ key: 'contact', label: t.nav.contact, path: '/contact', active: currentRoute.view === 'contact' }]
      : []),
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#040C24]/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Single-element Brand wordmark */}
        <a
          href={localizedHref('/', lang)}
          className="font-display text-2xl font-bold tracking-tight text-[#F4F6FB] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#F5B614]"
        >
          {site.brandMark}
        </a>

        {/* Zone 2: Clean single-line nav links */}
        <nav className="hidden md:flex items-center gap-6 overflow-x-auto" aria-label="Primary Navigation">
          {dynamicNavItems.map((item) => (
            <a
              key={item.key}
              href={localizedHref(item.path, lang)}
              aria-current={item.active ? 'page' : undefined}
              className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                item.active ? 'text-[#F5B614]' : 'text-[#A9B7D6] hover:text-[#F4F6FB]'
              }`}
            >
              {item.label}
              {item.active && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 right-0 h-[1.5px] bg-[#F5B614]"
                />
              )}
            </a>
          ))}
        </nav>

        {/* Zone 3: Quick Search + Language link + mobile menu trigger */}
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

          <a
            href={langSwitchHref}
            hrefLang={targetLang}
            lang={targetLang}
            className="rounded-lg border border-[#F5B614]/45 bg-[#071A4A] px-4 py-2 text-xs font-semibold text-[#FFE08A] transition-colors hover:bg-[#F5B614] hover:text-[#040C24] whitespace-nowrap shrink-0"
          >
            {t.switchLang}
          </a>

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
              onClick={() => setMobileOpen(false)}
              className={`rounded-lg px-3 py-2.5 text-sm font-medium ${
                currentRoute.view === 'home' ? 'bg-[#0B2158] text-[#F5B614]' : 'text-[#F4F6FB]'
              }`}
            >
              {t.nav.home}
            </a>
            {dynamicNavItems.map((item) => (
              <a
                key={item.key}
                href={localizedHref(item.path, lang)}
                onClick={() => setMobileOpen(false)}
                className={`rounded-lg px-3 py-2.5 text-sm font-medium ${
                  item.active ? 'bg-[#0B2158] text-[#F5B614]' : 'text-[#F4F6FB]'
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
