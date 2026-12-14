import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Bookmark, Check, Copy, PlayCircle, Search } from 'lucide-react';
import { AnimationLevel, Lang, WritingCategory, WritingItem } from '../types/portfolio';
import { estimateReadingTime, UI_TEXT } from '../utils/i18n';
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

const BOOKMARKS_KEY = 'omorWritingBookmarks';

function loadBookmarks(): string[] {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(BOOKMARKS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

interface WritingsPageProps {
  writings: WritingItem[];
  lang: Lang;
  animationLevel: AnimationLevel;
  selectedId?: string;
}

export const WritingsPage: React.FC<WritingsPageProps> = ({
  writings,
  lang,
  animationLevel,
  selectedId,
}) => {
  const t = UI_TEXT[lang].writings;
  const nav = UI_TEXT[lang].nav;
  const [category, setCategory] = useState<'all' | 'saved' | WritingCategory>('all');
  const [query, setQuery] = useState('');
  const [bookmarks, setBookmarks] = useState<string[]>(loadBookmarks);
  const [readerTheme, setReaderTheme] = useState<'navy' | 'sepia' | 'paper'>('navy');
  const [fontSize, setFontSize] = useState<number>(18);
  const [copied, setCopied] = useState(false);
  const [quoteCopied, setQuoteCopied] = useState(false);

  const published = useMemo(() => writings.filter((w) => w.status === 'published'), [writings]);

  const toggleBookmark = (id: string) => {
    const next = bookmarks.includes(id)
      ? bookmarks.filter((item) => item !== id)
      : [...bookmarks, id];
    setBookmarks(next);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage restriction
      }
    }
  };

  const selectedPiece = useMemo(
    () =>
      selectedId
        ? published.find(
            (w) =>
              w.slug === selectedId ||
              w.id === selectedId ||
              (w.legacyIds && w.legacyIds.includes(selectedId))
          ) || null
        : null,
    [published, selectedId]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return published.filter((w) => {
      if (category === 'saved' && !bookmarks.includes(w.id)) return false;
      if (category !== 'all' && category !== 'saved' && w.category !== category) return false;
      if (!q) return true;
      return (
        w.title.en.toLowerCase().includes(q) ||
        w.title.bn.toLowerCase().includes(q) ||
        w.excerpt[lang].toLowerCase().includes(q) ||
        w.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [published, category, query, lang, bookmarks]);

  if (selectedId && !selectedPiece) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6">
        <div className="rounded-2xl border border-[#F5B614]/25 bg-[#071A4A]/70 p-8 sm:p-10">
          <p className="font-mono text-3xl font-bold text-[#F5B614]">404</p>
          <h1 className="font-display mt-3 text-2xl font-bold text-[#F4F6FB] sm:text-3xl">
            {lang === 'bn' ? 'লেখাটি পাওয়া যায়নি' : 'Writing Not Found'}
          </h1>
          <p className="mt-2 text-sm text-[#A9B7D6]">
            {lang === 'bn'
              ? 'এই লিংকের লেখাটি পাওয়া যায়নি বা এখনো প্রকাশিত হয়নি।'
              : 'This piece could not be found or is not yet published.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a
              href={localizedHref('/writings', lang)}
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

  // Dedicated Reader View
  if (selectedPiece) {
    const pieceSlug = selectedPiece.slug || selectedPiece.id;
    const pieceTitle = selectedPiece.title[lang] || selectedPiece.title.bn || selectedPiece.title.en;
    const currentIdx = published.findIndex((w) => w.id === selectedPiece.id);
    const prevPiece = currentIdx > 0 ? published[currentIdx - 1] : null;
    const nextPiece = currentIdx >= 0 && currentIdx < published.length - 1 ? published[currentIdx + 1] : null;
    const relatedWritings = published.filter((w) => w.id !== selectedPiece.id).slice(0, 3);

    const textBody = selectedPiece.content[lang] || selectedPiece.content.bn || selectedPiece.content.en;
    const readMin = estimateReadingTime(textBody);
    const isSaved = bookmarks.includes(selectedPiece.id);

    const surfaceStyle =
      readerTheme === 'navy'
        ? 'bg-[#071A4A] text-[#F4F6FB] border-white/10'
        : readerTheme === 'sepia'
          ? 'bg-[#F5EBD6] text-[#2C2218] border-[#DFCFAF]'
          : 'bg-[#F8FAFC] text-[#0F172A] border-[#E2E8F0]';

    const mutedStyle =
      readerTheme === 'navy'
        ? 'text-[#A9B7D6]'
        : readerTheme === 'sepia'
          ? 'text-[#6A5741]'
          : 'text-[#475569]';

    const handleCopy = async () => {
      try {
        await navigator.clipboard.writeText(fullShareUrl(`/writings/${pieceSlug}`, lang));
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      } catch {
        // ignore clipboard failure
      }
    };

    const handleCopyQuote = async () => {
      try {
        const excerpt =
          selectedPiece.excerpt[lang] || textBody.split('\n\n')[0]?.slice(0, 220) || '';
        await navigator.clipboard.writeText(`"${excerpt}"\n— ${pieceTitle}`);
        setQuoteCopied(true);
        window.setTimeout(() => setQuoteCopied(false), 1800);
      } catch {
        // ignore clipboard failure
      }
    };

    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <Breadcrumb
          items={[
            { label: nav.home, href: localizedHref('/', lang) },
            { label: nav.writings, href: localizedHref('/writings', lang) },
            { label: pieceTitle },
          ]}
        />

        {/* Top Reader Toolbar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <a
            href={localizedHref('/writings', lang)}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#FFE08A] hover:text-[#F5B614]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t.backToList}</span>
          </a>

          <div className="flex flex-wrap items-center gap-2">
            {/* Theme Picker */}
            <div className="flex items-center rounded-lg border border-white/15 bg-[#071A4A] p-1 text-xs">
              {(['navy', 'sepia', 'paper'] as const).map((themeKey) => (
                <button
                  key={themeKey}
                  type="button"
                  onClick={() => setReaderTheme(themeKey)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    readerTheme === themeKey
                      ? 'bg-[#F5B614] text-[#040C24]'
                      : 'text-[#A9B7D6] hover:text-[#F4F6FB]'
                  }`}
                >
                  {themeKey === 'navy'
                    ? t.themeNavy
                    : themeKey === 'sepia'
                      ? t.themeSepia
                      : t.themePaper}
                </button>
              ))}
            </div>

            {/* Font Size */}
            <div className="flex items-center rounded-lg border border-white/15 bg-[#071A4A] p-1 text-xs">
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.max(15, s - 2))}
                className="rounded px-2 py-1 text-[#F4F6FB] hover:bg-white/10 cursor-pointer"
                aria-label="Decrease font size"
              >
                A-
              </button>
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.min(24, s + 2))}
                className="rounded px-2 py-1 text-[#F4F6FB] hover:bg-white/10 cursor-pointer"
                aria-label="Increase font size"
              >
                A+
              </button>
            </div>

            {/* Bookmark */}
            <button
              type="button"
              onClick={() => toggleBookmark(selectedPiece.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                isSaved
                  ? 'border-[#F5B614] bg-[#F5B614]/15 text-[#FFE08A]'
                  : 'border-white/15 bg-[#071A4A] text-[#A9B7D6] hover:text-[#F4F6FB]'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" fill={isSaved ? 'currentColor' : 'none'} />
              <span>{isSaved ? t.bookmarked : t.bookmark}</span>
            </button>

            {/* Copy Quote / Excerpt */}
            <button
              type="button"
              onClick={handleCopyQuote}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#071A4A] px-3 py-1.5 text-xs font-medium text-[#A9B7D6] hover:text-[#F4F6FB] cursor-pointer"
            >
              {quoteCopied ? <Check className="h-3.5 w-3.5 text-[#F5B614]" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{quoteCopied ? t.quoteCopied : t.copyQuote}</span>
            </button>

            {/* Share / Copy */}
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#071A4A] px-3 py-1.5 text-xs font-medium text-[#A9B7D6] hover:text-[#F4F6FB] cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#F5B614]" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? t.copied : t.share}</span>
            </button>
          </div>
        </div>

        {/* Reading Manuscript Surface */}
        <article className={`rounded-2xl border p-6 sm:p-12 transition-colors ${surfaceStyle}`}>
          {selectedPiece.coverImage && (
            <div className="mb-8 aspect-[16/9] w-full overflow-hidden rounded-xl">
              <ResilientImage
                src={selectedPiece.coverImage}
                alt={pieceTitle}
                fallbackTitle={pieceTitle}
                width={1200}
                height={675}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </div>
          )}

          <div className={`flex flex-wrap items-center gap-2 text-xs ${mutedStyle}`}>
            <span className="font-semibold text-[#D99B00]">{t[selectedPiece.category]}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{selectedPiece.publishedAt}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {readMin} {t.minRead}
            </span>
            {selectedPiece.tags.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{selectedPiece.tags.join(' · ')}</span>
              </>
            )}
          </div>

          <h1
            className="font-display mt-3 text-3xl font-bold leading-tight sm:text-5xl"
            style={{ textWrap: 'balance' }}
          >
            {pieceTitle}
          </h1>

          <div className="my-7">
            <IslamicDivider />
          </div>

          {extractYouTubeVideoId(selectedPiece.videoUrl) && (
            <div className="mb-8">
              <YouTubeEmbedPlayer url={selectedPiece.videoUrl!} title={pieceTitle} />
            </div>
          )}

          {selectedPiece.category === 'poem' ? (
            <div
              className="mx-auto max-w-xl whitespace-pre-line text-center leading-loose"
              style={{ fontSize: `${fontSize}px` }}
            >
              {textBody}
            </div>
          ) : (
            <div
              className="mx-auto max-w-[65ch] space-y-5 leading-relaxed"
              style={{ fontSize: `${fontSize}px` }}
            >
              {textBody.split('\n\n').map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
          )}
        </article>

        {/* Prev / Next navigation */}
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {prevPiece ? (
            <a
              href={localizedHref(`/writings/${prevPiece.slug || prevPiece.id}`, lang)}
              className="flex flex-col items-start rounded-xl border border-white/10 bg-[#071A4A]/70 p-4 text-left hover:border-[#F5B614]/45"
            >
              <span className="inline-flex items-center gap-1 text-xs text-[#A9B7D6]">
                <ArrowLeft className="h-3.5 w-3.5" /> {t.prevPiece}
              </span>
              <span className="font-display mt-1 text-lg font-semibold text-[#F4F6FB]">
                {prevPiece.title[lang] || prevPiece.title.bn || prevPiece.title.en}
              </span>
            </a>
          ) : (
            <div />
          )}

          {nextPiece && (
            <a
              href={localizedHref(`/writings/${nextPiece.slug || nextPiece.id}`, lang)}
              className="flex flex-col items-end rounded-xl border border-white/10 bg-[#071A4A]/70 p-4 text-right hover:border-[#F5B614]/45"
            >
              <span className="inline-flex items-center gap-1 text-xs text-[#A9B7D6]">
                {t.nextPiece} <ArrowRight className="h-3.5 w-3.5" />
              </span>
              <span className="font-display mt-1 text-lg font-semibold text-[#F4F6FB]">
                {nextPiece.title[lang] || nextPiece.title.bn || nextPiece.title.en}
              </span>
            </a>
          )}
        </div>

        {/* Related Writings */}
        {relatedWritings.length > 0 && (
          <section className="mt-14">
            <IslamicDivider />
            <h2 className="font-display mt-8 text-2xl font-bold text-[#F4F6FB] sm:text-3xl">
              {t.relatedWritings}
            </h2>
            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-3">
              {relatedWritings.map((rel) => {
                const relTitle = rel.title[lang] || rel.title.bn || rel.title.en;
                return (
                  <article
                    key={rel.id}
                    className="group flex h-full flex-col overflow-hidden rounded-xl border border-white/10 bg-[#071A4A]/70 transition-all duration-300 hover:-translate-y-1 hover:border-[#F5B614]/55"
                  >
                    <a
                      href={localizedHref(`/writings/${rel.slug || rel.id}`, lang)}
                      className="flex h-full flex-col p-5"
                    >
                      <span className="text-xs text-[#FFE08A]">{t[rel.category]}</span>
                      <h3 className="font-display mt-1.5 text-xl font-bold text-[#F4F6FB] group-hover:text-[#F5B614] transition-colors">
                        {relTitle}
                      </h3>
                      <p className="mt-2 flex-1 text-xs text-[#A9B7D6] line-clamp-2">
                        {rel.excerpt[lang] || rel.excerpt.bn || rel.excerpt.en}
                      </p>
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#F5B614]">
                        {t.readMore} <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </a>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </div>
    );
  }

  // Archive List View
  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <Breadcrumb
        items={[
          { label: nav.home, href: localizedHref('/', lang) },
          { label: nav.writings },
        ]}
      />

      <div className="max-w-2xl">
        <h1 className="font-display text-4xl font-bold text-[#F4F6FB] sm:text-5xl">
          <StaggeredHeadline text={t.title} animationLevel={animationLevel} />
        </h1>
        <p className="mt-3 text-base text-[#A9B7D6]">{t.subtitle}</p>
      </div>

      {/* Filters + Search */}
      <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#071A4A] p-1">
          {(['all', 'story', 'poem', 'article', 'saved'] as const).map((cat) => (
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
              {cat === 'saved' ? `${t.savedFilter} (${bookmarks.length})` : t[cat]}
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

      {filtered.length === 0 ? (
        <div className="mt-14 rounded-xl border border-white/10 bg-[#071A4A]/50 p-10 text-center text-sm text-[#A9B7D6]">
          {t.empty}
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item, idx) => {
            const readMin = estimateReadingTime(item.content[lang] || item.content.bn || item.content.en);
            const saved = bookmarks.includes(item.id);
            return (
              <ScrollReveal key={item.id} delayMs={idx * 55} animationLevel={animationLevel}>
                <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-white/10 bg-[#071A4A]/80 transition-all duration-300 hover:-translate-y-1.5 hover:border-[#F5B614]/55">
                  <a
                    href={localizedHref(`/writings/${item.slug || item.id}`, lang)}
                    className="flex h-full flex-col"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#040C24]">
                      <ResilientImage
                        src={item.coverImage || getYouTubeThumbnailUrl(item.videoUrl)}
                        alt={item.title[lang] || item.title.bn || item.title.en}
                        fallbackTitle={item.title[lang] || item.title.bn || item.title.en}
                        width={1200}
                        height={900}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      {extractYouTubeVideoId(item.videoUrl) && (
                        <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-md bg-[#040C24]/85 px-2 py-1 text-[11px] font-semibold text-[#FFE08A] backdrop-blur-xs">
                          <PlayCircle className="h-3.5 w-3.5 text-[#F5B614]" />
                          <span>Video</span>
                        </span>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#A9B7D6]">
                        <div className="flex items-center gap-2">
                          <span className="text-[#FFE08A]">{t[item.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{item.publishedAt}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {readMin} {t.minRead}
                          </span>
                        </div>
                        {saved && <Bookmark className="h-3.5 w-3.5 text-[#F5B614]" fill="currentColor" />}
                      </div>

                      <h2 className="font-display mt-2 text-2xl font-bold leading-snug text-[#F4F6FB] group-hover:text-[#F5B614] transition-colors">
                        {item.title[lang] || item.title.bn || item.title.en}
                      </h2>
                      <p className="mt-2 flex-1 text-sm text-[#A9B7D6]">
                        {item.excerpt[lang] || item.excerpt.bn || item.excerpt.en}
                      </p>

                      <div className="mt-4 flex items-center justify-between text-xs">
                        <span className="text-[#A9B7D6]/85">{item.tags.join(' · ')}</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#F5B614]">
                          {t.readMore} <ArrowRight className="h-3.5 w-3.5" />
                        </span>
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
