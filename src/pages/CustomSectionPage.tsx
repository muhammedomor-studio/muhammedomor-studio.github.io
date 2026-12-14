import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  FolderOpen,
  PlayCircle,
  Search,
} from 'lucide-react';
import {
  AnimationLevel,
  CustomSectionDefinition,
  CustomSectionItem,
  Lang,
} from '../types/portfolio';
import { estimateReadingTime, formatBDT, UI_TEXT } from '../utils/i18n';
import { fullShareUrl, localizedHref } from '../utils/paths';
import { findCustomSectionItemBySlug } from '../utils/seo';
import { Breadcrumb, ResilientImage, ScrollReveal } from '../components/MotionPrimitives';
import {
  extractYouTubeVideoId,
  getYouTubeThumbnailUrl,
  YouTubeEmbedPlayer,
} from '../components/YouTubeEmbed';

interface CustomSectionPageProps {
  section: CustomSectionDefinition;
  items: CustomSectionItem[];
  lang: Lang;
  animationLevel: AnimationLevel;
  selectedId?: string;
}

export const CustomSectionPage: React.FC<CustomSectionPageProps> = ({
  section,
  items,
  lang,
  animationLevel,
  selectedId,
}) => {
  const nav = UI_TEXT[lang].nav;
  const wt = UI_TEXT[lang].writings;
  const [selectedFolder, setSelectedFolder] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const published = useMemo(
    () =>
      items
        .filter((it) => it.sectionId === section.id && it.status === 'published')
        .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || '')),
    [items, section.id]
  );

  const folders = useMemo(() => {
    const set = new Set<string>();
    published.forEach((it) => {
      const f = (it.folder || it.category || '').trim();
      if (f) set.add(f);
    });
    return Array.from(set);
  }, [published]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return published.filter((it) => {
      const groupVal = (it.folder || it.category || '').trim();
      const folderOk = selectedFolder === 'all' || groupVal === selectedFolder;
      if (!folderOk) return false;
      if (!q) return true;
      const hay = `${it.title.en} ${it.title.bn} ${it.excerpt.en} ${it.excerpt.bn} ${it.category} ${it.tags.join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [published, selectedFolder, query]);

  const selectedItem = useMemo(
    () => (selectedId ? findCustomSectionItemBySlug(published, selectedId) : null),
    [published, selectedId]
  );

  const sectionTitle = section.title[lang] || section.title.bn || section.title.en;
  const sectionSub = section.subtitle[lang] || section.subtitle.bn || section.subtitle.en;
  const basePath = `/${section.slug}`;

  const copyShare = async (itemSlug?: string) => {
    try {
      const target = itemSlug ? `${basePath}/${itemSlug}` : basePath;
      await navigator.clipboard.writeText(fullShareUrl(target, lang));
      setCopiedSlug(itemSlug || 'index');
      window.setTimeout(() => setCopiedSlug(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  if (selectedId && !selectedItem) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6">
        <div className="rounded-2xl border border-[#F5B614]/25 bg-[#071A4A]/70 p-8 sm:p-10">
          <p className="font-mono text-3xl font-bold text-[#F5B614]">404</p>
          <h1 className="font-display mt-3 text-2xl font-bold text-[#F4F6FB] sm:text-3xl">
            {lang === 'bn' ? 'পোস্টটি পাওয়া যায়নি' : 'Entry Not Found'}
          </h1>
          <p className="mt-2 text-sm text-[#A9B7D6]">
            {lang === 'bn'
              ? 'এই লিংকের পোস্টটি সরানো হয়েছে অথবা এখনো প্রকাশিত হয়নি।'
              : 'This entry could not be found or is not yet published.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a
              href={localizedHref(basePath, lang)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F5B614] px-5 py-2.5 text-sm font-semibold text-[#040C24] hover:bg-[#FFE08A]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{sectionTitle}</span>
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

  // Detail View
  if (selectedItem) {
    const itemSlug = selectedItem.slug || selectedItem.id;
    const itemTitle = selectedItem.title[lang] || selectedItem.title.bn || selectedItem.title.en;
    const itemExcerpt =
      selectedItem.excerpt[lang] || selectedItem.excerpt.bn || selectedItem.excerpt.en;
    const itemBody =
      selectedItem.content[lang] || selectedItem.content.bn || selectedItem.content.en;
    const hasVideo = Boolean(extractYouTubeVideoId(selectedItem.videoUrl));
    const displayImg =
      selectedItem.coverImage || getYouTubeThumbnailUrl(selectedItem.videoUrl) || '';
    const readMin = estimateReadingTime(itemBody);

    const idx = published.findIndex((it) => it.id === selectedItem.id);
    const prevItem = idx > 0 ? published[idx - 1] : null;
    const nextItem = idx >= 0 && idx < published.length - 1 ? published[idx + 1] : null;
    const related = published.filter((it) => it.id !== selectedItem.id).slice(0, 3);

    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <Breadcrumb
          items={[
            { label: nav.home, href: localizedHref('/', lang) },
            { label: sectionTitle, href: localizedHref(basePath, lang) },
            { label: itemTitle },
          ]}
        />

        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <a
            href={localizedHref(basePath, lang)}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#FFE08A] hover:text-[#F5B614]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{sectionTitle}</span>
          </a>

          <button
            type="button"
            onClick={() => void copyShare(itemSlug)}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-white/15 bg-[#071A4A] px-3.5 py-1.5 text-xs font-medium text-[#FFE08A] hover:border-[#F5B614] cursor-pointer"
          >
            {copiedSlug === itemSlug ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>
              {copiedSlug === itemSlug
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
          {hasVideo ? (
            <div className="p-4 pb-0 sm:p-6 sm:pb-0">
              <YouTubeEmbedPlayer url={selectedItem.videoUrl} title={itemTitle} />
            </div>
          ) : displayImg ? (
            <div className="aspect-[16/9] w-full overflow-hidden bg-[#040C24]">
              <ResilientImage
                src={displayImg}
                alt={itemTitle}
                fallbackTitle={itemTitle}
                width={1200}
                height={675}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </div>
          ) : null}

          <div className="p-6 sm:p-10">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#A9B7D6]">
              {selectedItem.category && (
                <span className="rounded-md bg-[#F5B614]/15 px-2.5 py-1 font-semibold text-[#FFE08A]">
                  {selectedItem.category}
                </span>
              )}
              {selectedItem.publishedAt && (
                <span className="tabular-nums">{selectedItem.publishedAt}</span>
              )}
              {itemBody && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {readMin} {wt.minRead}
                  </span>
                </>
              )}
              {typeof selectedItem.priceBDT === 'number' && selectedItem.priceBDT > 0 && (
                <span className="rounded-md bg-emerald-500/20 px-2.5 py-1 font-mono font-semibold text-emerald-200 tabular-nums">
                  {formatBDT(selectedItem.priceBDT)}
                </span>
              )}
            </div>

            <h1 className="font-display mt-4 text-3xl font-bold leading-tight text-[#F4F6FB] sm:text-4xl">
              {itemTitle}
            </h1>

            {itemExcerpt && (
              <p className="mt-3 text-base leading-relaxed text-[#D8E1F5]">{itemExcerpt}</p>
            )}

            {hasVideo && selectedItem.coverImage && (
              <div className="mt-6 overflow-hidden rounded-xl border border-white/10 bg-[#040C24]">
                <ResilientImage
                  src={selectedItem.coverImage}
                  alt={itemTitle}
                  fallbackTitle={itemTitle}
                  width={1200}
                  height={675}
                  loading="lazy"
                  className="max-h-[420px] w-full object-cover"
                />
              </div>
            )}

            {itemBody && (
              <div className="mt-7 space-y-4 border-t border-white/10 pt-7 text-base leading-[1.85] text-[#E6ECFA] whitespace-pre-line">
                {itemBody}
              </div>
            )}

            {selectedItem.tags.length > 0 && (
              <div className="mt-8 flex flex-wrap gap-2 border-t border-white/10 pt-5">
                {selectedItem.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-lg border border-white/15 bg-[#040C24] px-3 py-1 text-xs text-[#A9B7D6]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            {selectedItem.actionUrl && (
              <div className="mt-7">
                <a
                  href={selectedItem.actionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#F5B614] px-5 py-2.5 text-sm font-semibold text-[#040C24] hover:bg-[#FFE08A]"
                >
                  <span>
                    {selectedItem.actionLabel?.[lang] ||
                      selectedItem.actionLabel?.en ||
                      selectedItem.actionLabel?.bn ||
                      (lang === 'bn' ? 'লিংক খুলুন' : 'Open Resource')}
                  </span>
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            )}
          </div>
        </article>

        {(prevItem || nextItem) && (
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {prevItem ? (
              <a
                href={localizedHref(`${basePath}/${prevItem.slug || prevItem.id}`, lang)}
                className="rounded-xl border border-white/10 bg-[#071A4A]/70 p-4 hover:border-[#F5B614]/50"
              >
                <p className="text-xs text-[#A9B7D6]">
                  ← {lang === 'bn' ? 'আগের পোস্ট' : 'Previous'}
                </p>
                <p className="mt-1 font-semibold text-[#F4F6FB] line-clamp-1">
                  {prevItem.title[lang] || prevItem.title.bn || prevItem.title.en}
                </p>
              </a>
            ) : (
              <div />
            )}
            {nextItem && (
              <a
                href={localizedHref(`${basePath}/${nextItem.slug || nextItem.id}`, lang)}
                className="rounded-xl border border-white/10 bg-[#071A4A]/70 p-4 text-right hover:border-[#F5B614]/50"
              >
                <p className="text-xs text-[#A9B7D6]">
                  {lang === 'bn' ? 'পরবর্তী পোস্ট' : 'Next'} →
                </p>
                <p className="mt-1 font-semibold text-[#F4F6FB] line-clamp-1">
                  {nextItem.title[lang] || nextItem.title.bn || nextItem.title.en}
                </p>
              </a>
            )}
          </div>
        )}

        {related.length > 0 && (
          <div className="mt-12">
            <h2 className="font-display text-2xl font-bold text-[#F4F6FB]">
              {lang === 'bn' ? `আরও ${sectionTitle}` : `More from ${sectionTitle}`}
            </h2>
            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-3">
              {related.map((rel) => {
                const thumb = rel.coverImage || getYouTubeThumbnailUrl(rel.videoUrl);
                return (
                  <a
                    key={rel.id}
                    href={localizedHref(`${basePath}/${rel.slug || rel.id}`, lang)}
                    className="group overflow-hidden rounded-xl border border-white/10 bg-[#071A4A]/70 hover:border-[#F5B614]/50"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#040C24]">
                      <ResilientImage
                        src={thumb}
                        alt={rel.title[lang] || rel.title.bn || rel.title.en}
                        fallbackTitle={rel.title[lang] || rel.title.bn || rel.title.en}
                        width={900}
                        height={675}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      {extractYouTubeVideoId(rel.videoUrl) && (
                        <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md bg-black/75 px-2 py-1 text-[11px] font-medium text-[#FFE08A]">
                          <PlayCircle className="h-3.5 w-3.5 text-[#F5B614]" />
                          Video
                        </span>
                      )}
                    </div>
                    <div className="p-4">
                      <p className="font-semibold text-[#F4F6FB] group-hover:text-[#F5B614] line-clamp-2">
                        {rel.title[lang] || rel.title.bn || rel.title.en}
                      </p>
                    </div>
                  </a>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Archive / Collection View
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <Breadcrumb
        items={[
          { label: nav.home, href: localizedHref('/', lang) },
          { label: sectionTitle },
        ]}
      />

      <div className="border-b border-white/10 pb-8">
        <h1 className="font-display text-4xl font-bold text-[#F4F6FB] sm:text-5xl">
          {sectionTitle}
        </h1>
        {sectionSub && <p className="mt-3 max-w-2xl text-base text-[#A9B7D6]">{sectionSub}</p>}
      </div>

      {/* Filters & Search */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedFolder('all')}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              selectedFolder === 'all'
                ? 'bg-[#F5B614] text-[#040C24]'
                : 'border border-white/15 bg-[#071A4A] text-[#A9B7D6] hover:text-[#F4F6FB]'
            }`}
          >
            {lang === 'bn' ? 'সবগুলো' : 'All'} ({published.length})
          </button>
          {folders.map((folderName) => (
            <button
              key={folderName}
              type="button"
              onClick={() => setSelectedFolder(folderName)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                selectedFolder === folderName
                  ? 'bg-[#F5B614] text-[#040C24]'
                  : 'border border-white/15 bg-[#071A4A] text-[#A9B7D6] hover:text-[#F4F6FB]'
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>{folderName}</span>
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A9B7D6]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={lang === 'bn' ? 'খুঁজুন...' : 'Search...'}
            className="min-h-[40px] w-full rounded-xl border border-white/15 bg-[#071A4A] pl-9 pr-3 text-sm text-[#F4F6FB] focus:border-[#F5B614] focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-12 rounded-2xl border border-white/10 bg-[#071A4A]/60 p-10 text-center text-sm text-[#A9B7D6]">
          {lang === 'bn'
            ? 'এই সেকশনে এখনো কোনো প্রকাশিত কনটেন্ট পাওয়া যায়নি।'
            : 'No published entries found in this section yet.'}
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          {filtered.map((item, idx) => {
            const slug = item.slug || item.id;
            const title = item.title[lang] || item.title.bn || item.title.en;
            const excerpt = item.excerpt[lang] || item.excerpt.bn || item.excerpt.en;
            const thumb = item.coverImage || getYouTubeThumbnailUrl(item.videoUrl);
            const hasVideo = Boolean(extractYouTubeVideoId(item.videoUrl));
            return (
              <ScrollReveal key={item.id} delayMs={idx * 70} animationLevel={animationLevel}>
                <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-white/10 bg-[#071A4A]/80 transition-all duration-300 hover:-translate-y-1.5 hover:border-[#F5B614]/55">
                  <a href={localizedHref(`${basePath}/${slug}`, lang)} className="flex h-full flex-col">
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#040C24]">
                      <ResilientImage
                        src={thumb}
                        alt={title}
                        fallbackTitle={title}
                        width={1200}
                        height={900}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      {hasVideo && (
                        <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md bg-black/80 px-2.5 py-1 text-[11px] font-semibold text-[#FFE08A]">
                          <PlayCircle className="h-3.5 w-3.5 text-[#F5B614]" />
                          {lang === 'bn' ? 'ভিডিও' : 'Video'}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#A9B7D6]">
                        {item.category && <span className="text-[#FFE08A]">{item.category}</span>}
                        {item.publishedAt && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{item.publishedAt}</span>
                          </>
                        )}
                      </div>
                      <h2 className="font-display mt-2 text-xl font-bold leading-snug text-[#F4F6FB] group-hover:text-[#F5B614] transition-colors">
                        {title}
                      </h2>
                      {excerpt && (
                        <p className="mt-2 flex-1 text-sm text-[#A9B7D6] line-clamp-3">{excerpt}</p>
                      )}
                      <div className="mt-4 flex items-center justify-between gap-2">
                        {typeof item.priceBDT === 'number' && item.priceBDT > 0 ? (
                          <span className="text-sm font-bold text-[#F5B614] tabular-nums">
                            {formatBDT(item.priceBDT)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F5B614]">
                            {section.template === 'editorial'
                              ? wt.readMore
                              : lang === 'bn'
                                ? 'বিস্তারিত দেখুন'
                                : 'View Details'}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                    </div>
                  </a>
                </article>
              </ScrollReveal>
            );
          })}
        </div>
      )}
    </div>
  );
};
