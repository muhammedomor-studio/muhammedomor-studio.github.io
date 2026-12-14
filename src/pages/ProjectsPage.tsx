import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Copy, ExternalLink, GitBranch, PlayCircle, Search } from 'lucide-react';
import { AnimationLevel, Lang, ProjectItem } from '../types/portfolio';
import { UI_TEXT } from '../utils/i18n';
import { fullShareUrl, localizedHref } from '../utils/paths';
import {
  extractYouTubeVideoId,
  getYouTubeThumbnailUrl,
  YouTubeEmbedPlayer,
} from '../components/YouTubeEmbed';
import {
  Breadcrumb,
  IslamicDivider,
  ResilientImage,
  ScrollReveal,
  StaggeredHeadline,
} from '../components/MotionPrimitives';

interface ProjectsPageProps {
  projects: ProjectItem[];
  lang: Lang;
  animationLevel: AnimationLevel;
  selectedId?: string;
}

export const ProjectsPage: React.FC<ProjectsPageProps> = ({
  projects,
  lang,
  animationLevel,
  selectedId,
}) => {
  const t = UI_TEXT[lang].projects;
  const nav = UI_TEXT[lang].nav;
  const [category, setCategory] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [linkCopied, setLinkCopied] = useState(false);

  const selected = useMemo(
    () =>
      selectedId
        ? projects.find(
            (p) =>
              p.slug === selectedId ||
              p.id === selectedId ||
              (p.legacyIds && p.legacyIds.includes(selectedId))
          ) || null
        : null,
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

  const copyProjectLink = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(fullShareUrl(`/apps/${slug}`, lang));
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
            {lang === 'bn' ? 'অ্যাপটি পাওয়া যায়নি' : 'App Not Found'}
          </h1>
          <p className="mt-2 text-sm text-[#A9B7D6]">
            {lang === 'bn'
              ? 'এই লিংকের অ্যাপটি সরানো হয়েছে অথবা ভুল ঠিকানায় আসা হয়েছে।'
              : 'This app link could not be found or may have been moved.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a
              href={localizedHref('/apps', lang)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F5B614] px-5 py-2.5 text-sm font-semibold text-[#040C24] hover:bg-[#FFE08A]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{t.backToList}</span>
            </a>
            <a
              href={localizedHref('/', lang)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/20 px-5 py-2.5 text-sm font-medium text-[#F4F6FB] hover:border-[#F5B614]"
            >
              <span>{nav.home}</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  // Dedicated App Detail View (/apps/[slug]/ & /bn/apps/[slug]/)
  if (selected) {
    const slug = selected.slug || selected.id;
    const relatedApps = projects.filter((p) => p.id !== selected.id).slice(0, 3);

    return (
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <Breadcrumb
          items={[
            { label: nav.home, href: localizedHref('/', lang) },
            { label: nav.projects, href: localizedHref('/apps', lang) },
            { label: selected.title },
          ]}
        />

        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <a
            href={localizedHref('/apps', lang)}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#FFE08A] hover:text-[#F5B614]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t.backToList}</span>
          </a>

          <button
            type="button"
            onClick={() => void copyProjectLink(slug)}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-white/15 bg-[#071A4A] px-3.5 py-1.5 text-xs font-medium text-[#FFE08A] hover:border-[#F5B614] cursor-pointer"
          >
            {linkCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>
              {linkCopied
                ? lang === 'bn'
                  ? 'লিংক কপি হয়েছে'
                  : 'Link Copied'
                : lang === 'bn'
                  ? 'শেয়ার লিংক কপি'
                  : 'Copy Share Link'}
            </span>
          </button>
        </div>

        <article className="overflow-hidden rounded-2xl border border-[#F5B614]/30 bg-[#071A4A]/90 shadow-2xl">
          {selected.image ? (
            <div className="aspect-[16/9] w-full overflow-hidden bg-[#040C24]">
              <ResilientImage
                src={selected.image}
                alt={selected.title}
                fallbackTitle={selected.title}
                width={1200}
                height={675}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </div>
          ) : extractYouTubeVideoId(selected.videoUrl) ? (
            <div className="p-4 sm:p-6 bg-[#040C24]">
              <YouTubeEmbedPlayer url={selected.videoUrl!} title={selected.title} />
            </div>
          ) : (
            <div className="aspect-[16/9] w-full overflow-hidden bg-[#040C24]">
              <ResilientImage
                src=""
                alt={selected.title}
                fallbackTitle={selected.title}
                width={1200}
                height={675}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </div>
          )}

          <div className="p-6 sm:p-10">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#FFE08A]">
              <span className="font-semibold">{selected.category.toUpperCase()}</span>
              {selected.year && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums text-[#A9B7D6]">{selected.year}</span>
                </>
              )}
              {selected.tags.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#A9B7D6]">{selected.tags.join(' · ')}</span>
                </>
              )}
            </div>

            <h1 className="font-display mt-3 text-3xl font-bold text-[#F4F6FB] sm:text-5xl">
              {selected.title}
            </h1>

            <p className="mt-5 text-base leading-relaxed text-[#D8E1F5] sm:text-lg">
              {selected.desc[lang] || selected.desc.bn || selected.desc.en}
            </p>

            {selected.image && extractYouTubeVideoId(selected.videoUrl) && (
              <div className="mt-6">
                <YouTubeEmbedPlayer url={selected.videoUrl!} title={selected.title} />
              </div>
            )}

            {(selected.details?.[lang] || selected.details?.bn || selected.details?.en) && (
              <div className="mt-7 border-t border-white/10 pt-6">
                <h2 className="text-sm font-semibold tracking-wide text-[#FFE08A]">
                  {t.overview}
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-[#A9B7D6] sm:text-base">
                  {selected.details?.[lang] || selected.details?.bn || selected.details?.en}
                </p>
              </div>
            )}

            <div className="mt-8 flex flex-wrap gap-3 border-t border-white/10 pt-6">
              {selected.link ? (
                <a
                  href={selected.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F5B614] px-6 py-2.5 text-sm font-semibold text-[#040C24] hover:bg-[#FFE08A]"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>{t.viewLive}</span>
                </a>
              ) : (
                <span className="inline-flex items-center rounded-lg border border-white/15 bg-[#040C24]/50 px-4 py-2 text-sm text-[#A9B7D6]">
                  {t.comingSoon}
                </span>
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
            </div>
          </div>
        </article>

        {/* Related Apps */}
        {relatedApps.length > 0 && (
          <section className="mt-14">
            <IslamicDivider />
            <h2 className="font-display mt-8 text-2xl font-bold text-[#F4F6FB] sm:text-3xl">
              {t.relatedApps}
            </h2>
            <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
              {relatedApps.map((app) => (
                <article
                  key={app.id}
                  className="group flex h-full flex-col overflow-hidden rounded-xl border border-white/10 bg-[#071A4A]/75 transition-all duration-300 hover:-translate-y-1 hover:border-[#F5B614]/55"
                >
                  <a
                    href={localizedHref(`/apps/${app.slug || app.id}`, lang)}
                    className="flex h-full flex-col"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#040C24]">
                      <ResilientImage
                        src={app.image || getYouTubeThumbnailUrl(app.videoUrl)}
                        alt={app.title}
                        fallbackTitle={app.title}
                        width={1200}
                        height={900}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      {extractYouTubeVideoId(app.videoUrl) && (
                        <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-md bg-[#040C24]/85 px-2 py-1 text-[11px] font-semibold text-[#FFE08A] backdrop-blur-xs">
                          <PlayCircle className="h-3.5 w-3.5 text-[#F5B614]" />
                          <span>Video</span>
                        </span>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <span className="text-xs text-[#FFE08A]">{app.category.toUpperCase()}</span>
                      <h3 className="mt-1.5 text-lg font-semibold text-[#F4F6FB] group-hover:text-[#F5B614] transition-colors">
                        {app.title}
                      </h3>
                      <p className="mt-2 flex-1 text-sm text-[#A9B7D6]">
                        {app.desc[lang] || app.desc.bn || app.desc.en}
                      </p>
                      <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#F5B614]">
                        {t.overview} <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </a>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  // Apps Directory View (/apps/ & /bn/apps/)
  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <Breadcrumb
        items={[
          { label: nav.home, href: localizedHref('/', lang) },
          { label: nav.projects },
        ]}
      />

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
              <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-white/10 bg-[#071A4A]/80 transition-all duration-300 hover:-translate-y-1.5 hover:border-[#F5B614]/55">
                <a
                  href={localizedHref(`/apps/${project.slug || project.id}`, lang)}
                  className="flex h-full flex-col"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#040C24]">
                    <ResilientImage
                      src={project.image || getYouTubeThumbnailUrl(project.videoUrl)}
                      alt={project.title}
                      fallbackTitle={project.title}
                      width={1200}
                      height={900}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    {extractYouTubeVideoId(project.videoUrl) && (
                      <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-md bg-[#040C24]/85 px-2 py-1 text-[11px] font-semibold text-[#FFE08A] backdrop-blur-xs">
                        <PlayCircle className="h-3.5 w-3.5 text-[#F5B614]" />
                        <span>Video</span>
                      </span>
                    )}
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
                </a>
              </article>
            </ScrollReveal>
          ))}
        </div>
      )}
    </div>
  );
};

