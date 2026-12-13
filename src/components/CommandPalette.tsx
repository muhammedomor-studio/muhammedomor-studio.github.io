import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, FolderKanban, Search, ShoppingBag, X } from 'lucide-react';
import { Lang, PortfolioBundle } from '../types/portfolio';
import { formatBDT, UI_TEXT } from '../utils/i18n';

interface CommandPaletteProps {
  open: boolean;
  bundle: PortfolioBundle;
  lang: Lang;
  onClose: () => void;
  onNavigate: (path: string) => void;
}

interface SearchHit {
  id: string;
  group: 'project' | 'writing' | 'store';
  title: string;
  subtitle: string;
  path: string;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  bundle,
  lang,
  onClose,
  onNavigate,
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
            path: `/projects/${p.id}`,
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
              path: `/writings/${w.id}`,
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
              path: `/store/${item.id}`,
            });
          }
        });
    }

    return list.slice(0, 12);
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
        onNavigate(hits[activeIndex].path);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, hits, activeIndex, onClose, onNavigate]);

  if (!open) return null;

  const groupLabel = (group: SearchHit['group']) => {
    if (group === 'project') return t.projectsGroup;
    if (group === 'writing') return t.writingsGroup;
    return t.storeGroup;
  };

  const groupIcon = (group: SearchHit['group']) => {
    if (group === 'project') return <FolderKanban className="h-4 w-4 text-[#F5B614]" />;
    if (group === 'writing') return <BookOpen className="h-4 w-4 text-[#FFE08A]" />;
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
              <button
                key={hit.id}
                type="button"
                onClick={() => {
                  onNavigate(hit.path);
                  onClose();
                }}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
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
                    {groupLabel(hit.group)}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#A9B7D6]" />
                </div>
              </button>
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
