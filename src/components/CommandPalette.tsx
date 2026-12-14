import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, FolderKanban, Search, ShoppingBag, Sparkles, X } from 'lucide-react';
import { Lang, PortfolioBundle } from '../types/portfolio';
import { formatBDT, UI_TEXT } from '../utils/i18n';
import { localizedHref } from '../utils/paths';

interface CommandPaletteProps {
  open: boolean;
  bundle: PortfolioBundle;
  lang: Lang;
  onClose: () => void;
}

interface SearchHit {
  id: string;
  group: 'project' | 'writing' | 'store' | 'custom';
  sectionLabel?: string;
  title: string;
  subtitle: string;
  path: string;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  bundle,
  lang,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const t = UI_TEXT[lang].search;

  const hits = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    const list: SearchHit[] = [];

    if (bundle.site.sections.projectsEnabled) {
      bundle.projects.forEach((p) => {
        const hay = `${p.title} ${p.desc.en} ${p.desc.bn} ${p.tags.join(' ')} ${p.category}`.toLowerCase();
        if (!q || hay.includes(q)) {
          list.push({
            id: `proj-${p.id}`,
            group: 'project',
            title: p.title,
            subtitle: `${p.category.toUpperCase()} · ${(p.desc[lang] || p.desc.bn || p.desc.en).slice(0, 65)}`,
            path: localizedHref(`/apps/${p.slug || p.id}`, lang),
          });
        }
      });
    }

    if (bundle.site.sections.writingsEnabled) {
      bundle.writings
        .filter((w) => w.status === 'published')
        .forEach((w) => {
          const hay = `${w.title.en} ${w.title.bn} ${w.excerpt.en} ${w.excerpt.bn} ${w.tags.join(' ')}`.toLowerCase();
          if (!q || hay.includes(q)) {
            list.push({
              id: `writ-${w.id}`,
              group: 'writing',
              title: w.title[lang] || w.title.bn || w.title.en,
              subtitle: w.excerpt[lang].slice(0, 70),
              path: localizedHref(`/writings/${w.slug || w.id}`, lang),
            });
          }
        });
    }

    if (bundle.site.sections.storeEnabled) {
      bundle.store
        .filter((item) => item.status !== 'hidden')
        .forEach((item) => {
          const hay = `${item.title.en} ${item.title.bn} ${item.summary.en} ${item.summary.bn} ${item.category}`.toLowerCase();
          if (!q || hay.includes(q)) {
            list.push({
              id: `store-${item.id}`,
              group: 'store',
              title: item.title[lang],
              subtitle: `${formatBDT(item.priceBDT)} · ${item.category}`,
              path: localizedHref(`/store/${item.slug || item.id}`, lang),
            });
          }
        });
    }

    const enabledSectionsMap = new Map(
      (bundle.customSections?.sections || [])
        .filter((s) => s.enabled)
        .map((s) => [s.id, s])
    );

    (bundle.customSections?.items || [])
      .filter((it) => it.status === 'published' && enabledSectionsMap.has(it.sectionId))
      .forEach((it) => {
        const sec = enabledSectionsMap.get(it.sectionId)!;
        const secTitle = sec.title[lang] || sec.title.bn || sec.title.en;
        const itTitle = it.title[lang] || it.title.bn || it.title.en;
        const itSummary = it.excerpt[lang] || it.excerpt.bn || it.excerpt.en;
        const hay = `${it.title.en} ${it.title.bn} ${it.excerpt.en} ${it.excerpt.bn} ${it.folder || ''} ${it.tags.join(' ')} ${secTitle}`.toLowerCase();
        if (!q || hay.includes(q)) {
          list.push({
            id: `csec-${it.id}`,
            group: 'custom',
            sectionLabel: secTitle,
            title: itTitle,
            subtitle: `${it.folder ? `${it.folder} · ` : ''}${itSummary.slice(0, 65)}`,
            path: localizedHref(`/${sec.slug}/${it.slug || it.id}`, lang),
          });
        }
      });

    return list.slice(0, 14);
  }, [bundle, lang, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (hits.length ? (prev + 1) % hits.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (hits.length ? (prev - 1 + hits.length) % hits.length : 0));
      } else if (e.key === 'Enter' && hits[activeIndex]) {
        e.preventDefault();
        onClose();
        window.location.href = hits[activeIndex].path;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, hits, activeIndex, onClose]);

  if (!open) return null;

  const groupLabel = (hit: SearchHit) => {
    if (hit.group === 'project') return t.projectsGroup;
    if (hit.group === 'writing') return t.writingsGroup;
    if (hit.group === 'store') return t.storeGroup;
    return hit.sectionLabel || (lang === 'bn' ? 'সেকশন' : 'Section');
  };

  const groupIcon = (group: SearchHit['group']) => {
    if (group === 'project') return <FolderKanban className="h-4 w-4 text-[#F5B614]" />;
    if (group === 'writing') return <BookOpen className="h-4 w-4 text-[#FFE08A]" />;
    if (group === 'custom') return <Sparkles className="h-4 w-4 text-[#FFE08A]" />;
    return <ShoppingBag className="h-4 w-4 text-[#F5B614]" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-20 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t.buttonTitle}
    >
      <div
        className="animate-page-enter w-full max-w-xl overflow-hidden rounded-2xl border border-[#F5B614]/40 bg-[#071A4A] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3.5">
          <Search className="h-4 w-4 text-[#F5B614] shrink-0" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.placeholder}
            className="w-full bg-transparent text-sm text-[#F4F6FB] placeholder:text-[#A9B7D6]/70 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/15 text-[#A9B7D6] hover:text-[#F4F6FB] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="max-h-[360px] overflow-y-auto p-2">
          {hits.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#A9B7D6]">{t.noResults}</p>
          ) : (
            hits.map((hit, idx) => (
              <a
                key={hit.id}
                href={hit.path}
                onClick={onClose}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                  idx === activeIndex ? 'bg-[#0B2158] text-[#F4F6FB]' : 'text-[#D8E1F5] hover:bg-white/5'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#040C24] shrink-0">
                    {groupIcon(hit.group)}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#F4F6FB]">{hit.title}</p>
                    <p className="truncate text-xs text-[#A9B7D6]">{hit.subtitle}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-medium text-[#FFE08A]">
                    {groupLabel(hit)}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#A9B7D6]" />
                </div>
              </a>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-white/10 bg-[#040C24]/70 px-4 py-2 text-[11px] text-[#A9B7D6]">
          <span>Ctrl+K / ⌘K</span>
          <span>{t.hint}</span>
        </div>
      </div>
    </div>
  );
};
