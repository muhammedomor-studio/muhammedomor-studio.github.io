import React from 'react';
import { Lang, SiteConfig } from '../types/portfolio';
import { UI_TEXT } from '../utils/i18n';
import { appHref } from '../utils/paths';
import { IslamicDivider } from './MotionPrimitives';

interface FooterProps {
  site: SiteConfig;
  lang: Lang;
  onNavigate: (path: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ site, lang, onNavigate }) => {
  const t = UI_TEXT[lang];
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-white/10 bg-[#040C24] py-12 text-sm text-[#A9B7D6]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <IslamicDivider />
        <div className="mt-8 flex flex-col items-center justify-between gap-6 text-center sm:flex-row sm:text-left">
          <div>
            <p className="font-arabic text-lg text-[#FFE08A]/85" dir="rtl" lang="ar">
              {site.bismillahQuote.arabic}
            </p>
            <p className="mt-1 text-xs text-[#A9B7D6]">
              © {year} {site.footerNote[lang]}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 text-xs">
            {site.sections.projectsEnabled && (
              <a
                href={appHref('/projects')}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/projects');
                }}
                className="hover:text-[#F5B614] transition-colors whitespace-nowrap"
              >
                {t.nav.projects}
              </a>
            )}
            {site.sections.writingsEnabled && (
              <a
                href={appHref('/writings')}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/writings');
                }}
                className="hover:text-[#F5B614] transition-colors whitespace-nowrap"
              >
                {t.nav.writings}
              </a>
            )}
            {site.sections.storeEnabled && (
              <a
                href={appHref('/store')}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/store');
                }}
                className="hover:text-[#F5B614] transition-colors whitespace-nowrap"
              >
                {t.nav.store}
              </a>
            )}
            {site.sections.aboutEnabled && (
              <a
                href={appHref('/about')}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/about');
                }}
                className="hover:text-[#F5B614] transition-colors whitespace-nowrap"
              >
                {t.nav.about}
              </a>
            )}
            {site.sections.contactEnabled && (
              <a
                href={appHref('/contact')}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/contact');
                }}
                className="hover:text-[#F5B614] transition-colors whitespace-nowrap"
              >
                {t.nav.contact}
              </a>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
};
