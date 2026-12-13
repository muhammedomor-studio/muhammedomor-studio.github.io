import React, { useMemo, useState } from 'react';
import { ArrowLeft, Check, Copy, ExternalLink, GitBranch, Search, X } from 'lucide-react';
import { AnimationLevel, Lang, ProjectItem } from '../types/portfolio';
import { UI_TEXT } from '../utils/i18n';
import { fullShareUrl } from '../utils/paths';
import { ResilientImage, ScrollReveal, StaggeredHeadline } from '../components/MotionPrimitives';

interface ProjectsPageProps {
  projects: ProjectItem[];
  lang: Lang;
  animationLevel: AnimationLevel;
  selectedId?: string;
  onNavigate: (path: string) => void;
}

export const ProjectsPage: React.FC<ProjectsPageProps> = ({
  projects,
  lang,
  animationLevel,
  selectedId,
  onNavigate,
}) => {
  const t = UI_TEXT[lang].projects;
  const [category, setCategory] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [linkCopied, setLinkCopied] = useState(false);

  const selected = useMemo(
    () => (selectedId ? projects.find((p) => p.id === selectedId) || null : null),
    [projects, selectedId]
  );

  const categories = useMemo(() => {
    const unique = Array.from(new Set(projects.map((p) => p.category).filter(Boolean)));
    return ['all', ...unique];
  }, [projects]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      const catOk = category === 'all' || p.category === category;
      if (!catOk) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.desc[lang].toLowerCase().includes(q) ||
        p.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [projects, category, query, lang]);

  const copyProjectLink = async (id: string) => {
    try {
      await navigator.clipboard.writeText(fullShareUrl(`/projects/${id}`, lang));
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  if (selectedId && !selected) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6">
        <div className="rounded-2xl border border-[#F5B614]/25 bg-[#071A4A]/70 p-8 sm:p-10">
          <p className="font-mono text-3xl font-bold text-[#F5B614]">404</p>
          <h1 className="font-display mt-3 text-2xl font-bold text-[#F4F6FB] sm:text-3xl">
            {lang === 'bn' ? 'প্রজেক্টটি পাওয়া যায়নি' : 'Project Not Found'}
          </h1>
          <p className="mt-2 text-sm text-[#A9B7D6]">
            {lang === 'bn'
              ? 'এই লিংকের প্রজেক্টটি সরানো হয়েছে অথবা ভুল ঠিকানায় আসা হয়েছে।'
              : 'This project link could not be found or may have been removed.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/projects')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F5B614] px-5 py-2.5 text-sm font-semibold text-[#040C24] hover:bg-[#FFE08A] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{lang === 'bn' ? 'সব প্রজেক্ট দেখুন' : 'All Projects'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/20 px-5 py-2.5 text-sm font-medium text-[#F4F6FB] hover:border-[#F5B614] cursor-pointer"
            >
              <span>{lang === 'bn' ? 'হোম পেজ' : 'Home'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <div className="max-w-2xl">
        <h1 className="font-display text-4xl font-bold text-[#F4F6FB] sm:text-5xl">
          <StaggeredHeadline text={t.title} animationLevel={animationLevel} />
        </h1>
        <p className="mt-3 text-base text-[#A9B7D6]">{t.subtitle}</p>
      </div>

      {/* Filters + Search Toolbar */}
      <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#071A4A] p-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                category === cat
                  ? 'bg-[#F5B614] text-[#040C24]'
                  : 'text-[#A9B7D6] hover:text-[#F4F6FB]'
              }`}
            >
              {cat === 'all' ? t.all : cat.toUpperCase()}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A9B7D6]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full rounded-lg border border-white/15 bg-[#071A4A] py-2.5 pl-9 pr-3 text-sm text-[#F4F6FB] placeholder:text-[#A9B7D6]/70 focus:border-[#F5B614] focus:outline-none"
          />
        </div>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="mt-14 rounded-xl border border-white/10 bg-[#071A4A]/50 p-10 text-center text-sm text-[#A9B7D6]">
          {t.empty}
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((project, idx) => (
            <ScrollReveal key={project.id} delayMs={idx * 55} animationLevel={animationLevel}>
              <article
                onClick={() => onNavigate(`/projects/${project.id}`)}
                className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-xl border border-white/10 bg-[#071A4A]/80 transition-all duration-300 hover:-translate-y-1.5 hover:border-[#F5B614]/55"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#040C24]">
                  <ResilientImage
                    src={project.image}
                    alt={project.title}
                    fallbackTitle={project.title}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center gap-2 text-xs text-[#FFE08A]">
                    <span>{project.category.toUpperCase()}</span>
                    {project.year && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums text-[#A9B7D6]">{project.year}</span>
                      </>
                    )}
                  </div>
                  <h2 className="mt-2 text-lg font-semibold text-[#F4F6FB] group-hover:text-[#F5B614] transition-colors">
                    {project.title}
                  </h2>
                  <p className="mt-2 flex-1 text-sm text-[#A9B7D6]">
                    {project.desc[lang] || project.desc.bn || project.desc.en}
                  </p>
                  <p className="mt-4 text-xs text-[#A9B7D6]/85">{project.tags.join(' · ')}</p>
                </div>
              </article>
            </ScrollReveal>
          ))}
        </div>
      )}

      {/* Detail Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => onNavigate('/projects')}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="animate-page-enter relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#F5B614]/35 bg-[#071A4A] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => onNavigate('/projects')}
              aria-label={t.close}
              className="absolute right-4 top-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-[#040C24]/80 text-[#F4F6FB] hover:border-[#F5B614] hover:text-[#F5B614] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="aspect-[16/9] w-full overflow-hidden bg-[#040C24]">
              <ResilientImage
                src={selected.image}
                alt={selected.title}
                fallbackTitle={selected.title}
                className="h-full w-full object-cover"
              />
            </div>

            <div className="p-6 sm:p-8">
              <div className="flex items-center gap-2 text-xs text-[#FFE08A]">
                <span>{selected.category.toUpperCase()}</span>
                {selected.year && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums text-[#A9B7D6]">{selected.year}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="text-[#A9B7D6]">{selected.tags.join(' · ')}</span>
              </div>

              <h3 className="font-display mt-2 text-3xl font-bold text-[#F4F6FB]">{selected.title}</h3>
              <p className="mt-4 text-base leading-relaxed text-[#D8E1F5]">
                {selected.desc[lang] || selected.desc.bn || selected.desc.en}
              </p>
              {(selected.details?.[lang] || selected.details?.bn || selected.details?.en) && (
                <p className="mt-3 text-sm leading-relaxed text-[#A9B7D6]">
                  {selected.details?.[lang] || selected.details?.bn || selected.details?.en}
                </p>
              )}

              <div className="mt-6 flex flex-wrap gap-3 border-t border-white/10 pt-5">
                {selected.link ? (
                  <a
                    href={selected.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F5B614] px-5 py-2.5 text-sm font-semibold text-[#040C24] hover:bg-[#FFE08A]"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>{t.viewLive}</span>
                  </a>
                ) : (
                  <span className="inline-flex items-center text-sm text-[#A9B7D6]">{t.comingSoon}</span>
                )}

                {selected.repoLink && (
                  <a
                    href={selected.repoLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/20 px-5 py-2.5 text-sm font-semibold text-[#F4F6FB] hover:border-[#F5B614] hover:text-[#F5B614]"
                  >
                    <GitBranch className="h-4 w-4" />
                    <span>{t.viewRepo}</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => void copyProjectLink(selected.id)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/20 px-4 py-2.5 text-sm font-medium text-[#FFE08A] hover:border-[#F5B614] cursor-pointer"
                >
                  {linkCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  <span>
                    {linkCopied
                      ? lang === 'bn'
                        ? 'লিংক কপি হয়েছে'
                        : 'Link Copied'
                      : lang === 'bn'
                        ? 'শেয়ার লিংক কপি'
                        : 'Copy Link'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

