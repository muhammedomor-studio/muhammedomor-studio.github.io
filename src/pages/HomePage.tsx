import React, { useState } from 'react';
import { ArrowRight, BookOpen, PlayCircle, ShoppingBag, Sparkles } from 'lucide-react';
import { Lang, PortfolioBundle } from '../types/portfolio';
import { estimateReadingTime, formatBDT, UI_TEXT } from '../utils/i18n';
import { assetUrl, localizedHref } from '../utils/paths';
import { extractYouTubeVideoId, getYouTubeThumbnailUrl } from '../components/YouTubeEmbed';
import {
  AnimatedCounter,
  EditorialMarquee,
  IslamicDivider,
  KineticRoleRotator,
  ResilientImage,
  ScrollReveal,
  SpotlightCard,
  StaggeredHeadline,
} from '../components/MotionPrimitives';

interface HomePageProps {
  bundle: PortfolioBundle;
  lang: Lang;
  onReplaySalam: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  bundle,
  lang,
  onReplaySalam,
}) => {
  const { site, projects, writings, store } = bundle;
  const t = UI_TEXT[lang];
  const anim = site.animationLevel;

  const featuredProjects = projects.filter((p) => p.featured).slice(0, 3);
  const displayProjects = featuredProjects.length ? featuredProjects : projects.slice(0, 3);

  const publishedWritings = writings.filter((w) => w.status === 'published');
  const featuredWritings = publishedWritings.filter((w) => w.featured).slice(0, 3);
  const displayWritings = featuredWritings.length ? featuredWritings : publishedWritings.slice(0, 3);

  const visibleProducts = store.filter((item) => item.status !== 'hidden');
  const featuredStore = visibleProducts.filter((item) => item.featured).slice(0, 3);
  const displayStore = featuredStore.length ? featuredStore : visibleProducts.slice(0, 3);

  const customSectionsList = [...(bundle.customSections?.sections || [])]
    .filter((sec) => sec.enabled && sec.showOnHome)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const bgPath = assetUrl(site.heroBackground || 'assets/background.png');
  const [heroSpot, setHeroSpot] = useState<{ x: number; y: number; active: boolean }>({
    x: 50,
    y: 35,
    active: false,
  });

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (anim !== 'rich') return;
    const rect = e.currentTarget.getBoundingClientRect();
    setHeroSpot({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
      active: true,
    });
  };

  return (
    <div>
      {/* HERO SPLIT */}
      <section
        onMouseMove={handleHeroMouseMove}
        onMouseLeave={() => setHeroSpot((prev) => ({ ...prev, active: false }))}
        className="relative overflow-hidden border-b border-white/10 bg-[#071A4A]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cover bg-right opacity-20"
          style={{ backgroundImage: `url("${bgPath}")` }}
        />
        <div className="islamic-lattice pointer-events-none absolute inset-0 opacity-65" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-500"
          style={{
            background: heroSpot.active
              ? `radial-gradient(520px circle at ${heroSpot.x}% ${heroSpot.y}%, rgba(245, 182, 20, 0.16) 0%, rgba(31, 79, 214, 0.25) 35%, rgba(4, 12, 36, 0.94) 80%)`
              : 'radial-gradient(circle at 75% 25%, rgba(31, 79, 214, 0.35) 0%, rgba(7, 26, 74, 0.92) 55%, rgba(4, 12, 36, 0.98) 100%)',
          }}
        />

        <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            {/* Left Column: Typographic Hierarchy */}
            <div className="lg:col-span-7">
              <p className="font-arabic text-xl text-[#FFE08A]/90 sm:text-2xl" dir="rtl" lang="ar">
                {site.bismillahQuote.arabic}
              </p>

              <div className="mt-3 text-sm sm:text-base">
                <KineticRoleRotator
                  roles={site.roles}
                  lang={lang}
                  animationLevel={anim}
                  intervalSec={site.animationTimings?.roleRotationSec}
                />
              </div>

              <h1
                className="font-display mt-3 text-4xl font-bold leading-[1.06] tracking-tight text-[#F4F6FB] sm:text-6xl"
                style={{ textWrap: 'balance' }}
              >
                <span className={anim === 'rich' ? 'animate-gold-shimmer' : 'text-[#F5B614]'}>
                  <StaggeredHeadline text={site.name} animationLevel={anim} />
                </span>
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#D8E1F5] sm:text-lg">
                {site.tagline[lang]}
              </p>

              <p className="mt-3 text-sm italic text-[#A9B7D6]">
                {site.bismillahQuote[lang]}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                {site.sections.projectsEnabled && (
                  <a
                    href={localizedHref('/apps', lang)}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#F5B614] px-6 py-3 text-sm font-semibold text-[#040C24] transition-transform hover:-translate-y-0.5 hover:bg-[#FFE08A] whitespace-nowrap shrink-0"
                  >
                    <span>{t.hero.exploreWork}</span>
                    <ArrowRight className="h-4 w-4" />
                  </a>
                )}

                {site.sections.writingsEnabled && (
                  <a
                    href={localizedHref('/writings', lang)}
                    className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-[#040C24]/55 px-6 py-3 text-sm font-semibold text-[#F4F6FB] transition-colors hover:border-[#F5B614] hover:text-[#F5B614] whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="h-4 w-4" />
                    <span>{t.hero.readWritings}</span>
                  </a>
                )}

                {site.sections.storeEnabled && (
                  <a
                    href={localizedHref('/store', lang)}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#F5B614]/35 px-5 py-3 text-sm font-semibold text-[#FFE08A] transition-colors hover:bg-[#F5B614]/15 whitespace-nowrap shrink-0"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    <span>{t.hero.visitStore}</span>
                  </a>
                )}
              </div>

              {site.salam.enabled && (
                <button
                  type="button"
                  onClick={onReplaySalam}
                  className="mt-6 inline-flex items-center gap-1.5 text-xs text-[#A9B7D6] underline decoration-[#F5B614]/40 underline-offset-4 transition-colors hover:text-[#FFE08A] cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#F5B614]" />
                  <span>{t.hero.replaySalam}</span>
                </button>
              )}
            </div>

            {/* Right Column: Compact Circular Medallion Portrait */}
            <div className="flex flex-col items-center justify-center lg:col-span-5 lg:items-end">
              <div className="flex flex-col items-center">
                <div className="relative flex h-60 w-60 items-center justify-center sm:h-64 sm:w-64">
                  {/* Soft Royal Aura */}
                  <div
                    aria-hidden="true"
                    className="animate-aura pointer-events-none absolute -inset-4 rounded-full"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(245,182,20,0.22) 0%, rgba(31,79,214,0.18) 50%, transparent 72%)',
                    }}
                  />

                  {/* Outer Slow-Rotating Dotted Orbital Ring */}
                  <svg
                    viewBox="0 0 260 260"
                    className={`${anim === 'off' ? '' : 'animate-slow-spin'} pointer-events-none absolute inset-0 h-full w-full text-[#F5B614]/55`}
                    fill="none"
                    aria-hidden="true"
                  >
                    <circle
                      cx="130"
                      cy="130"
                      r="124"
                      stroke="currentColor"
                      strokeWidth="1.2"
                      strokeDasharray="6 6"
                    />
                    <circle
                      cx="130"
                      cy="130"
                      r="114"
                      stroke="currentColor"
                      strokeOpacity="0.35"
                      strokeWidth="1"
                    />
                  </svg>

                  {/* Circular Avatar Core */}
                  <div className="relative h-48 w-48 overflow-hidden rounded-full border-2 border-[#F5B614]/80 bg-[#040C24] shadow-[0_0_40px_rgba(245,182,20,0.18)] sm:h-52 sm:w-52">
                    <ResilientImage
                      src={site.photo}
                      alt={site.name}
                      fallbackTitle={site.name}
                      width={1254}
                      height={1254}
                      loading="lazy"
                      className="h-full w-full object-cover object-top transition-transform duration-700 hover:scale-105"
                    />
                  </div>
                </div>

                {/* Clean Caption Below Circle */}
                <div className="mt-4 text-center">
                  <p className="font-display text-xl font-semibold text-[#FFE08A]">{site.name}</p>
                  <p className="text-xs text-[#A9B7D6]">{site.about.location[lang]}</p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-column full-width metrics row below hero split */}
          <div className="mt-14 grid grid-cols-2 gap-4 border-t border-white/10 pt-8 sm:grid-cols-4">
            <div className="rounded-xl border border-white/10 bg-[#040C24]/60 px-5 py-4">
              <p className="text-xs text-[#A9B7D6]">{t.metrics.projects}</p>
              <p className="font-display mt-1 text-3xl font-bold tabular-nums text-[#F5B614]">
                <AnimatedCounter value={projects.length} animationLevel={anim} />
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#040C24]/60 px-5 py-4">
              <p className="text-xs text-[#A9B7D6]">{t.metrics.writings}</p>
              <p className="font-display mt-1 text-3xl font-bold tabular-nums text-[#F5B614]">
                <AnimatedCounter value={publishedWritings.length} animationLevel={anim} />
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#040C24]/60 px-5 py-4">
              <p className="text-xs text-[#A9B7D6]">{t.metrics.products}</p>
              <p className="font-display mt-1 text-3xl font-bold tabular-nums text-[#F5B614]">
                <AnimatedCounter value={visibleProducts.length} animationLevel={anim} />
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#040C24]/60 px-5 py-4">
              <p className="text-xs text-[#A9B7D6]">{t.metrics.availability}</p>
              <p className="mt-2 text-sm font-medium text-[#F4F6FB]">
                {site.about.availability[lang]}
              </p>
            </div>
          </div>
        </div>
      </section>

      <EditorialMarquee
        animationLevel={anim}
        items={
          lang === 'bn'
            ? ['অফলাইন-প্রথম অ্যাপ', 'অ্যান্ড্রয়েড ও ওয়েব', 'গল্প ও কবিতা', 'ডিজিটাল সংগ্রহ', 'ডার্ক নেভি ও গোল্ড']
            : ['Offline-First Apps', 'Android & Web', 'Stories & Poetry', 'Digital Editions', 'Crafted with Sincerity']
        }
      />

      {/* FEATURED APPS */}
      {site.sections.projectsEnabled && displayProjects.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-3xl font-bold text-[#F4F6FB] sm:text-4xl">
                {t.sections.featuredProjects}
              </h2>
              <p className="mt-1 text-sm text-[#A9B7D6]">{t.sections.featuredProjectsSub}</p>
            </div>
            <a
              href={localizedHref('/apps', lang)}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#F5B614] hover:text-[#FFE08A] whitespace-nowrap"
            >
              <span>{t.sections.viewAll}</span>
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {displayProjects.map((project, idx) => (
              <ScrollReveal key={project.id} delayMs={idx * 85} animationLevel={anim}>
                <SpotlightCard
                  animationLevel={anim}
                  className="group flex h-full flex-col rounded-xl border border-white/10 bg-[#071A4A]/80 transition-all duration-300 hover:-translate-y-1.5 hover:border-[#F5B614]/55"
                >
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
                      <h3 className="mt-2 text-lg font-semibold text-[#F4F6FB] group-hover:text-[#F5B614] transition-colors">
                        {project.title}
                      </h3>
                      <p className="mt-2 flex-1 text-sm text-[#A9B7D6]">
                        {project.desc[lang] || project.desc.bn || project.desc.en}
                      </p>
                      <p className="mt-4 text-xs text-[#A9B7D6]/85">
                        {project.tags.join(' · ')}
                      </p>
                    </div>
                  </a>
                </SpotlightCard>
              </ScrollReveal>
            ))}
          </div>
        </section>
      )}

      {/* LATEST WRITINGS */}
      {site.sections.writingsEnabled && displayWritings.length > 0 && (
        <section className="border-t border-white/10 bg-[#050F2B]">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-3xl font-bold text-[#F4F6FB] sm:text-4xl">
                  {t.sections.latestWritings}
                </h2>
                <p className="mt-1 text-sm text-[#A9B7D6]">{t.sections.latestWritingsSub}</p>
              </div>
              <a
                href={localizedHref('/writings', lang)}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#F5B614] hover:text-[#FFE08A] whitespace-nowrap"
              >
                <span>{t.sections.viewAll}</span>
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
              {displayWritings.map((item, idx) => {
                const readMin = estimateReadingTime(item.content[lang] || item.content.bn || item.content.en);
                const catLabel = t.writings[item.category];
                return (
                  <ScrollReveal key={item.id} delayMs={idx * 85} animationLevel={anim}>
                    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-white/10 bg-[#071A4A]/70 transition-all duration-300 hover:-translate-y-1.5 hover:border-[#F5B614]/55">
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
                          <div className="flex items-center gap-2 text-xs text-[#A9B7D6]">
                            <span className="text-[#FFE08A]">{catLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{item.publishedAt}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {readMin} {t.writings.minRead}
                            </span>
                          </div>
                          <h3 className="font-display mt-2 text-2xl font-bold leading-snug text-[#F4F6FB] group-hover:text-[#F5B614] transition-colors">
                            {item.title[lang] || item.title.bn || item.title.en}
                          </h3>
                          <p className="mt-2 flex-1 text-sm text-[#A9B7D6]">
                            {item.excerpt[lang] || item.excerpt.bn || item.excerpt.en}
                          </p>
                          <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5B614]">
                            {t.writings.readMore} <ArrowRight className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </a>
                    </article>
                  </ScrollReveal>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* FEATURED STORE */}
      {site.sections.storeEnabled && displayStore.length > 0 && (
        <section className="border-t border-white/10 bg-[#040C24]">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <IslamicDivider />
            <div className="mt-10 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-3xl font-bold text-[#F4F6FB] sm:text-4xl">
                  {t.sections.featuredStore}
                </h2>
                <p className="mt-1 text-sm text-[#A9B7D6]">{t.sections.featuredStoreSub}</p>
              </div>
              <a
                href={localizedHref('/store', lang)}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#F5B614] hover:text-[#FFE08A] whitespace-nowrap"
              >
                <span>{t.sections.viewAll}</span>
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
              {displayStore.map((product, idx) => (
                <ScrollReveal key={product.id} delayMs={idx * 85} animationLevel={anim}>
                  <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-white/10 bg-[#071A4A]/75 transition-all duration-300 hover:-translate-y-1.5 hover:border-[#F5B614]/55">
                    <a
                      href={localizedHref(`/store/${product.slug || product.id}`, lang)}
                      className="flex h-full flex-col"
                    >
                      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#040C24]">
                        <ResilientImage
                          src={product.image || getYouTubeThumbnailUrl(product.videoUrl)}
                          alt={product.title[lang] || product.title.bn || product.title.en}
                          fallbackTitle={product.title[lang] || product.title.bn || product.title.en}
                          width={1200}
                          height={900}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        {extractYouTubeVideoId(product.videoUrl) && (
                          <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-md bg-[#040C24]/85 px-2 py-1 text-[11px] font-semibold text-[#FFE08A] backdrop-blur-xs">
                            <PlayCircle className="h-3.5 w-3.5 text-[#F5B614]" />
                            <span>Video</span>
                          </span>
                        )}
                      </div>
                      <div className="flex flex-1 flex-col p-5">
                        <div className="flex items-center gap-2 text-xs text-[#A9B7D6]">
                          <span className="text-[#FFE08A]">{product.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {product.status === 'available'
                              ? t.store.available
                              : product.status === 'coming_soon'
                                ? t.store.comingSoon
                                : t.store.soldOut}
                          </span>
                        </div>
                        <h3 className="mt-2 text-base font-semibold text-[#F4F6FB] group-hover:text-[#F5B614] transition-colors">
                          {product.title[lang] || product.title.bn || product.title.en}
                        </h3>
                        <p className="mt-2 flex-1 text-sm text-[#A9B7D6]">
                          {product.summary[lang] || product.summary.bn || product.summary.en}
                        </p>
                        <div className="mt-4 flex items-baseline gap-2.5 tabular-nums">
                          <span className="text-lg font-bold text-[#F5B614]">
                            {formatBDT(product.priceBDT)}
                          </span>
                          {product.originalPriceBDT && product.originalPriceBDT > product.priceBDT && (
                            <span className="text-xs text-[#A9B7D6] line-through">
                              {formatBDT(product.originalPriceBDT)}
                            </span>
                          )}
                        </div>
                      </div>
                    </a>
                  </article>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* USER-CREATED CUSTOM SECTIONS */}
      {customSectionsList.map((sec, secIdx) => {
        const secItems = (bundle.customSections?.items || []).filter(
          (item) => item.sectionId === sec.id && item.status === 'published'
        );
        const featuredSecItems = secItems.filter((item) => item.featured).slice(0, 3);
        const displaySecItems = featuredSecItems.length ? featuredSecItems : secItems.slice(0, 3);
        if (displaySecItems.length === 0) return null;

        const secTitle = sec.title[lang] || sec.title.bn || sec.title.en;
        const secDesc = sec.subtitle[lang] || sec.subtitle.bn || sec.subtitle.en;

        return (
          <section
            key={sec.id}
            className={`border-t border-white/10 ${secIdx % 2 === 0 ? 'bg-[#050F2B]' : 'bg-[#040C24]'}`}
          >
            <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-3xl font-bold text-[#F4F6FB] sm:text-4xl">
                    {secTitle}
                  </h2>
                  {secDesc && <p className="mt-1 text-sm text-[#A9B7D6]">{secDesc}</p>}
                </div>
                <a
                  href={localizedHref(`/${sec.slug}`, lang)}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#F5B614] hover:text-[#FFE08A] whitespace-nowrap"
                >
                  <span>{t.sections.viewAll}</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
              </div>

              <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
                {displaySecItems.map((item, idx) => {
                  const itemTitle = item.title[lang] || item.title.bn || item.title.en;
                  const itemSummary = item.excerpt[lang] || item.excerpt.bn || item.excerpt.en;
                  const hasVideo = Boolean(extractYouTubeVideoId(item.videoUrl));
                  return (
                    <ScrollReveal key={item.id} delayMs={idx * 85} animationLevel={anim}>
                      <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-white/10 bg-[#071A4A]/75 transition-all duration-300 hover:-translate-y-1.5 hover:border-[#F5B614]/55">
                        <a
                          href={localizedHref(`/${sec.slug}/${item.slug || item.id}`, lang)}
                          className="flex h-full flex-col"
                        >
                          <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#040C24]">
                            <ResilientImage
                              src={item.coverImage || getYouTubeThumbnailUrl(item.videoUrl)}
                              alt={itemTitle}
                              fallbackTitle={itemTitle}
                              width={1200}
                              height={900}
                              loading="lazy"
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                            {hasVideo && (
                              <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-md bg-[#040C24]/85 px-2 py-1 text-[11px] font-semibold text-[#FFE08A] backdrop-blur-xs">
                                <PlayCircle className="h-3.5 w-3.5 text-[#F5B614]" />
                                <span>Video</span>
                              </span>
                            )}
                          </div>
                          <div className="flex flex-1 flex-col p-5">
                            <div className="flex items-center gap-2 text-xs text-[#A9B7D6]">
                              {item.folder && (
                                <span className="text-[#FFE08A]">{item.folder}</span>
                              )}
                              {item.folder && item.publishedAt && <span aria-hidden="true">·</span>}
                              {item.publishedAt && (
                                <span className="tabular-nums">{item.publishedAt}</span>
                              )}
                            </div>
                            <h3 className="mt-2 text-lg font-semibold text-[#F4F6FB] group-hover:text-[#F5B614] transition-colors">
                              {itemTitle}
                            </h3>
                            <p className="mt-2 flex-1 text-sm text-[#A9B7D6] line-clamp-2">
                              {itemSummary}
                            </p>
                            {sec.template === 'catalog' && typeof item.priceBDT === 'number' && item.priceBDT > 0 ? (
                              <div className="mt-4 text-lg font-bold tabular-nums text-[#F5B614]">
                                {formatBDT(item.priceBDT)}
                              </div>
                            ) : (
                              <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#F5B614]">
                                {lang === 'bn' ? 'আরও দেখুন' : 'Explore'} <ArrowRight className="h-3.5 w-3.5" />
                              </span>
                            )}
                          </div>
                        </a>
                      </article>
                    </ScrollReveal>
                  );
                })}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
};
