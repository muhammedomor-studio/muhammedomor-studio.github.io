import React from 'react';
import { CustomSectionDefinition, Lang, SiteConfig } from '../types/portfolio';
import { UI_TEXT } from '../utils/i18n';
import { localizedHref } from '../utils/paths';
import { IslamicDivider } from './MotionPrimitives';

interface FooterProps {
  site: SiteConfig;
  customSections?: CustomSectionDefinition[];
  lang: Lang;
}

export const Footer: React.FC<FooterProps> = ({ site, customSections = [], lang }) => {
  const t = UI_TEXT[lang];
  const year = 2026;

  const rawNote = site.footerNote?.[lang] || '';
  const cleanCopyright =
    rawNote && !/dark navy|ডার্ক নেভি/i.test(rawNote)
      ? rawNote
      : lang === 'bn'
        ? `${site.name}। সর্বস্বত্ব সংরক্ষিত।`
        : `${site.name}. All rights reserved.`;

  const footerCustomSections = customSections
    .filter((sec) => sec.enabled && Boolean(sec.showInFooter))
    .sort((a, b) => a.order - b.order);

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

          <nav aria-label="Footer Navigation" className="flex flex-wrap items-center justify-center gap-6 text-xs">
            <a
              href={localizedHref('/', lang)}
              className="hover:text-[#F5B614] transition-colors whitespace-nowrap"
            >
              {t.nav.home}
            </a>
            {site.sections.projectsEnabled && (
              <a
                href={localizedHref('/apps', lang)}
                className="hover:text-[#F5B614] transition-colors whitespace-nowrap"
              >
                {t.nav.projects}
              </a>
            )}
            {site.sections.writingsEnabled && (
              <a
                href={localizedHref('/writings', lang)}
                className="hover:text-[#F5B614] transition-colors whitespace-nowrap"
              >
                {t.nav.writings}
              </a>
            )}
            {site.sections.storeEnabled && (
              <a
                href={localizedHref('/store', lang)}
                className="hover:text-[#F5B614] transition-colors whitespace-nowrap"
              >
                {t.nav.store}
              </a>
            )}
            {footerCustomSections.map((sec) => (
              <a
                key={sec.id}
                href={localizedHref(`/${sec.slug}`, lang)}
                className="hover:text-[#F5B614] transition-colors whitespace-nowrap"
              >
                {sec.title[lang] || sec.title.bn || sec.title.en}
              </a>
            ))}
            {site.sections.aboutEnabled && (
              <a
                href={localizedHref('/about', lang)}
                className="hover:text-[#F5B614] transition-colors whitespace-nowrap"
              >
                {t.nav.about}
              </a>
            )}
            {site.sections.contactEnabled && (
              <a
                href={localizedHref('/contact', lang)}
                className="hover:text-[#F5B614] transition-colors whitespace-nowrap"
              >
                {t.nav.contact}
              </a>
            )}
          </nav>
        </div>
      </div>
    </footer>
  );
};
