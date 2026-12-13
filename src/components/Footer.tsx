import React from 'react';
import { Lang, SiteConfig } from '../types/portfolio';
import { UI_TEXT } from '../utils/i18n';
import { localizedHref } from '../utils/paths';
import { IslamicDivider } from './MotionPrimitives';

interface FooterProps {
  site: SiteConfig;
  lang: Lang;
  onNavigate: (path: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ site, lang, onNavigate }) => {
  const t = UI_TEXT[lang];
  const year = new Date().getFullYear();

  const rawNote = site.footerNote?.[lang] || '';
  const cleanCopyright =
    rawNote && !/dark navy|ডার্ক নেভি/i.test(rawNote)
      ? rawNote
      : lang === 'bn'
        ? `${site.name}। সর্বস্বত্ব সংরক্ষিত।`
        : `${site.name}. All rights reserved.`;

  return (
    <footer className="border-t border-white/10 bg-[#040C24] py-10 text-sm text-[#A9B7D6]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <IslamicDivider />
        <div className="mt-8 flex flex-col items-center justify-between gap-6 text-center sm:flex-row sm:text-left">
          <div>
            <p className="text-sm font-medium text-[#F4F6FB]">
              © {year} {cleanCopyright}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 text-xs">
            {site.sections.projectsEnabled && (
              <a
                href={localizedHref('/projects', lang)}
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
                href={localizedHref('/writings', lang)}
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
                href={localizedHref('/store', lang)}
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
                href={localizedHref('/about', lang)}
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
                href={localizedHref('/contact', lang)}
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
