import React, { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Link2, Search } from 'lucide-react';
import { Lang, PortfolioBundle } from '../types/portfolio';
import { appHref, fullShareUrl, localizedHref } from '../utils/paths';

interface AdminLinksTabProps {
  draft: PortfolioBundle;
  lang: Lang;
  pagesHtmlUrl?: string;
}

interface LinkEntry {
  id: string;
  group: 'main' | 'projects' | 'writings' | 'store' | 'custom' | 'pages';
  title: string;
  meta: string;
  routePath: string;
  standaloneOnly?: boolean;
}

export const AdminLinksTab: React.FC<AdminLinksTabProps> = ({ draft, lang, pagesHtmlUrl }) => {
  const [query, setQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore clipboard restriction
    }
  };

  const entries: LinkEntry[] = useMemo(() => {
    const list: LinkEntry[] = [
      {
        id: 'main-home',
        group: 'main',
        title: lang === 'bn' ? 'হোম পেজ (মূল পোর্টফোলিও)' : 'Home Page',
        meta: 'Main Portfolio',
        routePath: '/',
      },
      {
        id: 'main-projects',
        group: 'main',
        title: lang === 'bn' ? 'সব অ্যাপস' : 'Apps Directory',
        meta: 'Apps Archive',
        routePath: '/apps/',
      },
      {
        id: 'main-writings',
        group: 'main',
        title: lang === 'bn' ? 'গল্প, কবিতা ও প্রবন্ধ' : 'Writings Archive',
        meta: 'Stories & Poems',
        routePath: '/writings/',
      },
      {
        id: 'main-store',
        group: 'main',
        title: lang === 'bn' ? 'ডিজিটাল স্টোর' : 'Digital Store',
        meta: 'Store Catalog',
        routePath: '/store/',
      },
      {
        id: 'main-about',
        group: 'main',
        title: lang === 'bn' ? 'পরিচিতি পেজ' : 'About Page',
        meta: 'Biography & Timeline',
        routePath: '/about/',
      },
      {
        id: 'main-contact',
        group: 'main',
        title: lang === 'bn' ? 'যোগাযোগ ও হায়ার মি' : 'Contact Page',
        meta: 'Channels & Inquiry',
        routePath: '/contact/',
      },
    ];

    draft.projects.forEach((p) => {
      list.push({
        id: `proj-${p.id}`,
        group: 'projects',
        title: p.title,
        meta: `${p.category.toUpperCase()}${p.year ? ` · ${p.year}` : ''}`,
        routePath: `/apps/${p.slug || p.id}/`,
      });
    });

    draft.writings.forEach((w) => {
      list.push({
        id: `writing-${w.id}`,
        group: 'writings',
        title: w.title[lang] || w.title.bn || w.title.en,
        meta: `${w.category} · ${w.status}`,
        routePath: `/writings/${w.slug || w.id}/`,
      });
    });

    draft.store.forEach((s) => {
      list.push({
        id: `store-${s.id}`,
        group: 'store',
        title: s.title[lang] || s.title.bn || s.title.en,
        meta: `৳${s.priceBDT} · ${s.status}`,
        routePath: `/store/${s.slug || s.id}/`,
      });
    });

    draft.extraPages.pages.forEach((pg) => {
      list.push({
        id: `ep-${pg.id}`,
        group: 'pages',
        title: pg.title,
        meta: `${pg.format === 'html' ? 'HTML Page' : pg.appName || 'Document'} · ${pg.status}`,
        routePath: `/p/${pg.slug}`,
        standaloneOnly: true,
      });
    });

    draft.customSections.sections.forEach((sec) => {
      const secTitle = sec.title[lang] || sec.title.bn || sec.title.en || sec.slug;
      list.push({
        id: `csec-idx-${sec.id}`,
        group: 'custom',
        title: `${secTitle} (${lang === 'bn' ? 'সেকশন' : 'Section'})`,
        meta: `${sec.enabled ? 'active' : 'hidden'} · ${sec.template}`,
        routePath: `/${sec.slug}/`,
      });
      draft.customSections.items
        .filter((it) => it.sectionId === sec.id)
        .forEach((it) => {
          list.push({
            id: `csec-item-${it.id}`,
            group: 'custom',
            title: `${secTitle}: ${it.title[lang] || it.title.bn || it.title.en || it.id}`,
            meta: `${it.category || sec.slug} · ${it.status}`,
            routePath: `/${sec.slug}/${it.slug || it.id}/`,
          });
        });
    });

    return list;
  }, [draft, lang]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.routePath.toLowerCase().includes(q) ||
        e.meta.toLowerCase().includes(q)
    );
  }, [entries, query]);

  const groups: Array<{ key: LinkEntry['group']; en: string; bn: string }> = [
    { key: 'main', en: 'Main Website Pages', bn: 'মূল ওয়েবসাইটের পেজসমূহ' },
    { key: 'store', en: 'Store Products', bn: 'স্টোরের প্রতিটি পণ্য' },
    { key: 'writings', en: 'Writings (Stories & Poems)', bn: 'গল্প ও কবিতাসমূহ' },
    { key: 'projects', en: 'Projects', bn: 'প্রজেক্টসমূহ' },
    { key: 'custom', en: 'Custom Sections & Entries', bn: 'কাস্টম সেকশন ও পোস্ট' },
    { key: 'pages', en: 'Standalone Extra Pages', bn: 'এক্সট্রা পেজ (/p/...)' },
  ];

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display flex items-center gap-2 text-xl font-bold text-[#F4F6FB] sm:text-2xl">
              <Link2 className="h-5 w-5 text-[#F5B614]" />
              <span>{lang === 'bn' ? 'সব পেজ ও শেয়ার লিংক তালিকা' : 'All Shareable Page & Item Links'}</span>
            </h2>
            <p className="mt-1 text-xs text-[#A9B7D6]">
              {lang === 'bn'
                ? 'ইংরেজি এবং বাংলা (/bn/) — যেকোনো পেজ বা পণ্যের আলাদা লিংক ১ ক্লিকে কপি করে শেয়ার করুন।'
                : 'One-tap copy for every English and Bengali (/bn/) page, product, writing, and project URL.'}
            </p>
            {pagesHtmlUrl && (
              <p className="mt-1 text-[11px] text-[#FFE08A]">
                {lang === 'bn' ? 'লাইভ ডোমেইন: ' : 'Live Origin: '}
                {pagesHtmlUrl}
              </p>
            )}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A9B7D6]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={lang === 'bn' ? 'লিংক বা নাম খুঁজুন...' : 'Search pages or items...'}
              className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#040C24] py-2 pl-9 pr-3 text-sm text-[#F4F6FB] placeholder:text-[#A9B7D6]/60 focus:border-[#F5B614] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {groups.map((grp) => {
        const items = filtered.filter((item) => item.group === grp.key);
        if (items.length === 0) return null;

        return (
          <div key={grp.key} className="overflow-hidden rounded-2xl border border-white/10 bg-[#071A4A]">
            <div className="border-b border-white/10 px-4 py-3 sm:px-5">
              <h3 className="text-sm font-semibold text-[#FFE08A]">
                {grp[lang]} <span className="text-xs font-normal text-[#A9B7D6]">({items.length})</span>
              </h3>
            </div>

            <div className="divide-y divide-white/10">
              {items.map((item) => {
                const enUrl = item.standaloneOnly
                  ? fullShareUrl(item.routePath)
                  : fullShareUrl(item.routePath, 'en');
                const bnUrl = item.standaloneOnly
                  ? fullShareUrl(item.routePath)
                  : fullShareUrl(item.routePath, 'bn');
                const openHref = item.standaloneOnly
                  ? appHref(item.routePath)
                  : localizedHref(item.routePath, lang);

                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-3 bg-[#040C24]/45 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#F4F6FB]">{item.title}</p>
                      <p className="mt-0.5 truncate font-mono text-xs text-[#A9B7D6]">
                        {item.routePath} · {item.meta}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {item.standaloneOnly ? (
                        <button
                          type="button"
                          onClick={() => void copyText(`${item.id}-solo`, enUrl)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#071A4A] px-3.5 py-2 text-xs font-medium text-[#FFE08A] hover:border-[#F5B614] cursor-pointer whitespace-nowrap"
                        >
                          {copiedKey === `${item.id}-solo` ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {copiedKey === `${item.id}-solo`
                              ? lang === 'bn'
                                ? 'কপি হয়েছে'
                                : 'Copied'
                              : lang === 'bn'
                                ? 'লিংক কপি'
                                : 'Copy URL'}
                          </span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => void copyText(`${item.id}-en`, enUrl)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#071A4A] px-3 py-2 text-xs font-medium text-[#F4F6FB] hover:border-[#F5B614] cursor-pointer whitespace-nowrap"
                          >
                            {copiedKey === `${item.id}-en` ? (
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            <span>{copiedKey === `${item.id}-en` ? 'EN ✓' : 'Copy EN'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void copyText(`${item.id}-bn`, bnUrl)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#F5B614]/35 bg-[#071A4A] px-3 py-2 text-xs font-medium text-[#FFE08A] hover:border-[#F5B614] cursor-pointer whitespace-nowrap"
                          >
                            {copiedKey === `${item.id}-bn` ? (
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            <span>{copiedKey === `${item.id}-bn` ? 'BN ✓' : 'বাংলা (/bn/)'}</span>
                          </button>
                        </>
                      )}

                      <a
                        href={openHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#F5B614] px-3.5 py-2 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] whitespace-nowrap"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>{lang === 'bn' ? 'খুলুন' : 'Open'}</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
};
