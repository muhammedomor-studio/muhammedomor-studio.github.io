import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Mail,
  MessageCircle,
  Minus,
  PlayCircle,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { Lang, SiteConfig, StoreProduct } from '../types/portfolio';
import { formatBDT, UI_TEXT } from '../utils/i18n';
import { fullShareUrl, localizedHref } from '../utils/paths';
import {
  extractYouTubeVideoId,
  getYouTubeThumbnailUrl,
  YouTubeEmbedPlayer,
} from '../components/YouTubeEmbed';
import { Breadcrumb, ResilientImage, ScrollReveal, StaggeredHeadline } from '../components/MotionPrimitives';

interface BagEntry {
  product: StoreProduct;
  qty: number;
}

interface StorePageProps {
  products: StoreProduct[];
  site: SiteConfig;
  lang: Lang;
  selectedId?: string;
}

function getHighlights(highlights: StoreProduct['highlights'], lang: Lang): string[] {
  if (Array.isArray(highlights)) return highlights;
  return highlights?.[lang] || highlights?.en || [];
}

export const StorePage: React.FC<StorePageProps> = ({
  products,
  site,
  lang,
  selectedId,
}) => {
  const t = UI_TEXT[lang].store;
  const nav = UI_TEXT[lang].nav;
  const anim = site.animationLevel;

  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [buyerNote, setBuyerNote] = useState('');
  const [bagOpen, setBagOpen] = useState(false);
  const [bag, setBag] = useState<Record<string, number>>({});
  const [receiptCopied, setReceiptCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [orderRef, setOrderRef] = useState('ORD-STUDIO');

  React.useEffect(() => {
    setOrderRef(`ORD-${Date.now().toString(36).slice(-5).toUpperCase()}`);
  }, []);

  const visibleProducts = useMemo(
    () => products.filter((p) => p.status !== 'hidden'),
    [products]
  );

  const categories = useMemo(() => {
    const unique = Array.from(new Set(visibleProducts.map((p) => p.category).filter(Boolean)));
    return ['all', ...unique];
  }, [visibleProducts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visibleProducts.filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.title.en.toLowerCase().includes(q) ||
        p.title.bn.toLowerCase().includes(q) ||
        p.summary[lang].toLowerCase().includes(q)
      );
    });
  }, [visibleProducts, category, query, lang]);

  const bagEntries: BagEntry[] = useMemo(() => {
    return Object.entries(bag)
      .map(([id, qty]) => {
        const prod = visibleProducts.find((p) => p.id === id);
        return prod && qty > 0 ? { product: prod, qty } : null;
      })
      .filter((x): x is BagEntry => Boolean(x));
  }, [bag, visibleProducts]);

  const bagCount = bagEntries.reduce((sum, entry) => sum + entry.qty, 0);
  const bagTotalBDT = bagEntries.reduce((sum, entry) => sum + entry.product.priceBDT * entry.qty, 0);

  const cleanWhatsappNumber = site.whatsapp.replace(/[^0-9]/g, '');

  const buildWhatsappHref = (text: string) => {
    return `https://wa.me/${cleanWhatsappNumber}?text=${encodeURIComponent(text)}`;
  };

  const buildCombinedBagText = () => {
    const lines = bagEntries.map(
      (entry, idx) =>
        `${idx + 1}. ${entry.product.title[lang]} x${entry.qty} (${formatBDT(
          entry.product.priceBDT * entry.qty
        )})`
    );
    return [
      `Assalamu Alaikum! Order Reference: ${orderRef}`,
      ...lines,
      `Estimated Total: ${formatBDT(bagTotalBDT)}`,
      buyerNote.trim() ? `Note: ${buyerNote.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  };

  const buildCombinedBagWhatsappHref = () => buildWhatsappHref(buildCombinedBagText());

  const addToBag = (id: string) => {
    setBag((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
    setBagOpen(true);
  };

  const updateQty = (id: string, delta: number) => {
    setBag((prev) => {
      const nextQty = (prev[id] || 0) + delta;
      const copy = { ...prev };
      if (nextQty <= 0) delete copy[id];
      else copy[id] = nextQty;
      return copy;
    });
  };

  const selectedProduct = useMemo(
    () =>
      selectedId
        ? visibleProducts.find(
            (p) =>
              p.slug === selectedId ||
              p.id === selectedId ||
              (p.legacyIds && p.legacyIds.includes(selectedId))
          ) || null
        : null,
    [visibleProducts, selectedId]
  );

  if (selectedId && !selectedProduct) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6">
        <div className="rounded-2xl border border-[#F5B614]/25 bg-[#071A4A]/70 p-8 sm:p-10">
          <p className="font-mono text-3xl font-bold text-[#F5B614]">404</p>
          <h1 className="font-display mt-3 text-2xl font-bold text-[#F4F6FB] sm:text-3xl">
            {lang === 'bn' ? 'পণ্যটি পাওয়া যায়নি' : 'Product Not Found'}
          </h1>
          <p className="mt-2 text-sm text-[#A9B7D6]">
            {lang === 'bn'
              ? 'এই লিংকের পণ্যটি স্টোরে পাওয়া যায়নি বা সাময়িকভাবে লুকানো আছে।'
              : 'This product link could not be found or is currently unavailable.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a
              href={localizedHref('/store', lang)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F5B614] px-5 py-2.5 text-sm font-semibold text-[#040C24] hover:bg-[#FFE08A]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{t.backToStore}</span>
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

  // Product Detail View (PDP)
  if (selectedProduct) {
    const statusLabel =
      selectedProduct.status === 'available'
        ? t.available
        : selectedProduct.status === 'coming_soon'
          ? t.comingSoon
          : t.soldOut;

    const highlightsList = getHighlights(selectedProduct.highlights, lang);

    const singleWaText = [
      selectedProduct.channels.whatsappMessage ||
        `Assalamu Alaikum! I am interested in: ${selectedProduct.title[lang]}`,
      `Price: ${formatBDT(selectedProduct.priceBDT)}`,
      buyerNote.trim() ? `Note: ${buyerNote.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const canOrderWhatsapp =
      site.sections.whatsappOrdersEnabled &&
      selectedProduct.channels.whatsapp &&
      selectedProduct.status !== 'sold_out' &&
      Boolean(cleanWhatsappNumber);

    const canBuyDirect =
      selectedProduct.channels.directLink &&
      Boolean(selectedProduct.channels.directUrl) &&
      selectedProduct.status === 'available';

    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <Breadcrumb
          items={[
            { label: nav.home, href: localizedHref('/', lang) },
            { label: nav.store, href: localizedHref('/store', lang) },
            { label: selectedProduct.title[lang] || selectedProduct.title.bn || selectedProduct.title.en },
          ]}
        />

        <a
          href={localizedHref('/store', lang)}
          className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-[#FFE08A] hover:text-[#F5B614]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.backToStore}</span>
        </a>

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-6">
            {selectedProduct.image || !extractYouTubeVideoId(selectedProduct.videoUrl) ? (
              <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#071A4A]">
                <div className="aspect-[4/3] w-full">
                  <ResilientImage
                    src={selectedProduct.image}
                    alt={selectedProduct.title[lang] || selectedProduct.title.bn || selectedProduct.title.en}
                    fallbackTitle={selectedProduct.title[lang] || selectedProduct.title.bn || selectedProduct.title.en}
                    width={1200}
                    height={900}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            ) : null}

            {extractYouTubeVideoId(selectedProduct.videoUrl) && (
              <YouTubeEmbedPlayer
                url={selectedProduct.videoUrl!}
                title={selectedProduct.title[lang] || selectedProduct.title.bn || selectedProduct.title.en}
              />
            )}
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-white/10 bg-[#071A4A]/85 p-6 sm:p-8">
              <div className="flex items-center gap-2 text-xs text-[#A9B7D6]">
                <span className="font-semibold text-[#FFE08A]">{selectedProduct.category}</span>
                <span aria-hidden="true">·</span>
                <span>{statusLabel}</span>
              </div>

              <h1 className="font-display mt-2 text-3xl font-bold text-[#F4F6FB] sm:text-4xl">
                {selectedProduct.title[lang] || selectedProduct.title.bn || selectedProduct.title.en}
              </h1>

              <div className="mt-4 flex flex-wrap items-baseline gap-3 tabular-nums">
                <span className="text-3xl font-bold text-[#F5B614]">
                  {formatBDT(selectedProduct.priceBDT)}
                </span>
                {selectedProduct.originalPriceBDT &&
                  selectedProduct.originalPriceBDT > selectedProduct.priceBDT && (
                    <span className="text-base text-[#A9B7D6] line-through">
                      {formatBDT(selectedProduct.originalPriceBDT)}
                    </span>
                  )}
                {selectedProduct.priceUSD && (
                  <span className="text-sm text-[#A9B7D6]">(${selectedProduct.priceUSD} USD)</span>
                )}
              </div>

              <p className="mt-5 text-base leading-relaxed text-[#D8E1F5]">
                {selectedProduct.description[lang] ||
                  selectedProduct.description.bn ||
                  selectedProduct.description.en ||
                  selectedProduct.summary[lang] ||
                  selectedProduct.summary.bn ||
                  selectedProduct.summary.en}
              </p>

              {highlightsList.length > 0 && (
                <div className="mt-6 border-t border-white/10 pt-5">
                  <p className="text-xs font-semibold tracking-wide text-[#FFE08A]">
                    {t.whatsIncluded}
                  </p>
                  <ul className="mt-3 space-y-2 text-sm text-[#D8E1F5]">
                    {highlightsList.map((h, i) => (
                      <li key={i} className="flex items-center gap-2">
                        <Check className="h-4 w-4 text-[#F5B614] shrink-0" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-6 border-t border-white/10 pt-5">
                <label className="block text-xs text-[#A9B7D6]" htmlFor="buyer-note">
                  {t.buyerNoteLabel}
                </label>
                <input
                  id="buyer-note"
                  type="text"
                  value={buyerNote}
                  onChange={(e) => setBuyerNote(e.target.value)}
                  placeholder={t.buyerNotePlaceholder}
                  className="mt-2 w-full rounded-lg border border-white/15 bg-[#040C24] px-3.5 py-2.5 text-sm text-[#F4F6FB] placeholder:text-[#A9B7D6]/60 focus:border-[#F5B614] focus:outline-none"
                />
              </div>

              <div className="mt-6 flex flex-col gap-3">
                {canOrderWhatsapp && (
                  <a
                    href={buildWhatsappHref(singleWaText)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#F5B614] px-6 py-3 text-sm font-semibold text-[#040C24] transition-colors hover:bg-[#FFE08A]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>{t.orderWhatsapp}</span>
                  </a>
                )}

                {!site.sections.whatsappOrdersEnabled && selectedProduct.channels.whatsapp && (
                  <p className="text-xs text-[#A9B7D6]">{t.whatsappDisabled}</p>
                )}

                {site.sections.paymentMethodsEnabled !== false &&
                  site.paymentInstructions?.[lang] && (
                    <div className="rounded-xl border border-white/10 bg-[#040C24]/70 p-3.5 text-xs text-[#A9B7D6]">
                      <p className="font-semibold text-[#FFE08A]">{t.paymentGuide}</p>
                      <p className="mt-1">{site.paymentInstructions[lang]}</p>
                    </div>
                  )}

                {canBuyDirect && (
                  <a
                    href={selectedProduct.channels.directUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#F5B614]/50 bg-[#040C24] px-6 py-3 text-sm font-semibold text-[#FFE08A] transition-colors hover:bg-[#F5B614] hover:text-[#040C24]"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>{selectedProduct.channels.directLabel?.[lang] || t.buyDirect}</span>
                  </a>
                )}

                {site.sections.cartEnabled &&
                  site.sections.whatsappOrdersEnabled &&
                  selectedProduct.status === 'available' && (
                    <button
                      type="button"
                      onClick={() => addToBag(selectedProduct.id)}
                      className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/20 px-6 py-2.5 text-sm font-semibold text-[#F4F6FB] transition-colors hover:border-[#F5B614] hover:text-[#F5B614] cursor-pointer"
                    >
                      <ShoppingBag className="h-4 w-4" />
                      <span>{bag[selectedProduct.id] ? t.addedToBag : t.addToBag}</span>
                    </button>
                  )}

                {selectedProduct.channels.emailInquiry && site.email && (
                  <a
                    href={`mailto:${site.email}?subject=${encodeURIComponent(
                      `Product Inquiry: ${selectedProduct.title[lang]}`
                    )}&body=${encodeURIComponent(buyerNote || '')}`}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 px-5 py-2.5 text-xs font-medium text-[#A9B7D6] hover:border-white/35 hover:text-[#F4F6FB]"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>{t.inquireEmail}</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        fullShareUrl(`/store/${selectedProduct.slug || selectedProduct.id}`, lang)
                      );
                      setLinkCopied(true);
                      window.setTimeout(() => setLinkCopied(false), 1800);
                    } catch {
                      // ignore clipboard errors
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-white/15 px-5 py-2.5 text-xs font-medium text-[#FFE08A] hover:border-[#F5B614] cursor-pointer"
                >
                  {linkCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>
                    {linkCopied
                      ? lang === 'bn'
                        ? 'শেয়ার লিংক কপি হয়েছে'
                        : 'Share Link Copied'
                      : lang === 'bn'
                        ? 'পণ্যের শেয়ার লিংক কপি করুন'
                        : 'Copy Product Share Link'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Store Grid View
  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <Breadcrumb
        items={[
          { label: nav.home, href: localizedHref('/', lang) },
          { label: nav.store },
        ]}
      />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="font-display text-4xl font-bold text-[#F4F6FB] sm:text-5xl">
            <StaggeredHeadline text={t.title} animationLevel={anim} />
          </h1>
          <p className="mt-3 text-base text-[#A9B7D6]">{t.subtitle}</p>
        </div>

        {site.sections.cartEnabled && site.sections.whatsappOrdersEnabled && (
          <button
            type="button"
            onClick={() => setBagOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-[#F5B614]/50 bg-[#071A4A] px-4 py-2.5 text-sm font-semibold text-[#FFE08A] hover:bg-[#F5B614] hover:text-[#040C24] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="h-4 w-4" />
            <span>
              {t.bagTitle} ({bagCount})
            </span>
          </button>
        )}
      </div>

      {/* Filters + Search */}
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
              {cat === 'all' ? t.all : cat}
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
          {filtered.map((product, idx) => (
            <ScrollReveal key={product.id} delayMs={idx * 55} animationLevel={anim}>
              <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-white/10 bg-[#071A4A]/80 transition-all duration-300 hover:-translate-y-1.5 hover:border-[#F5B614]/55">
                <a
                  href={localizedHref(`/store/${product.slug || product.id}`, lang)}
                  className="relative aspect-[4/3] block w-full overflow-hidden bg-[#040C24]"
                >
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
                </a>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center gap-2 text-xs text-[#A9B7D6]">
                    <span className="text-[#FFE08A]">{product.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {product.status === 'available'
                        ? t.available
                        : product.status === 'coming_soon'
                          ? t.comingSoon
                          : t.soldOut}
                    </span>
                  </div>

                  <h2 className="mt-2 text-base font-semibold text-[#F4F6FB] group-hover:text-[#F5B614] transition-colors">
                    <a href={localizedHref(`/store/${product.slug || product.id}`, lang)}>
                      {product.title[lang] || product.title.bn || product.title.en}
                    </a>
                  </h2>
                  <p className="mt-2 flex-1 text-sm text-[#A9B7D6]">
                    {product.summary[lang] || product.summary.bn || product.summary.en}
                  </p>

                  <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
                    <div className="flex items-baseline gap-2 tabular-nums">
                      <span className="text-lg font-bold text-[#F5B614]">
                        {formatBDT(product.priceBDT)}
                      </span>
                      {product.originalPriceBDT &&
                        product.originalPriceBDT > product.priceBDT && (
                          <span className="text-xs text-[#A9B7D6] line-through">
                            {formatBDT(product.originalPriceBDT)}
                          </span>
                        )}
                    </div>

                    <div className="flex items-center gap-2">
                      {site.sections.cartEnabled &&
                        site.sections.whatsappOrdersEnabled &&
                        product.status === 'available' && (
                          <button
                            type="button"
                            onClick={() => addToBag(product.id)}
                            className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-medium text-[#F4F6FB] hover:border-[#F5B614] hover:text-[#F5B614] cursor-pointer whitespace-nowrap"
                          >
                            + {t.bagTitle}
                          </button>
                        )}
                      <a
                        href={localizedHref(`/store/${product.slug || product.id}`, lang)}
                        className="rounded-lg bg-[#F5B614] px-3.5 py-1.5 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] whitespace-nowrap"
                      >
                        {lang === 'bn' ? 'বিস্তারিত' : 'Details'}
                      </a>
                    </div>
                  </div>
                </div>
              </article>
            </ScrollReveal>
          ))}
        </div>
      )}

      {/* Slide-over Order Bag Drawer */}
      {bagOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
          onClick={() => setBagOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="animate-page-enter flex h-full w-full max-w-md flex-col border-l border-white/15 bg-[#050F2B] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h2 className="font-display text-2xl font-bold text-[#F4F6FB]">{t.bagTitle}</h2>
              <button
                type="button"
                onClick={() => setBagOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-[#A9B7D6] hover:text-[#F4F6FB] cursor-pointer"
                aria-label="Close bag"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex-1 space-y-4 overflow-y-auto">
              {bagEntries.length === 0 ? (
                <p className="py-12 text-center text-sm text-[#A9B7D6]">{t.bagEmpty}</p>
              ) : (
                bagEntries.map(({ product, qty }) => (
                  <div
                    key={product.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#071A4A]/70 p-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#F4F6FB]">
                        {product.title[lang]}
                      </p>
                      <p className="mt-0.5 text-xs tabular-nums text-[#F5B614]">
                        {formatBDT(product.priceBDT * qty)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateQty(product.id, -1)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-white/15 text-[#F4F6FB] cursor-pointer"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-6 text-center text-xs tabular-nums">{qty}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(product.id, 1)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-white/15 text-[#F4F6FB] cursor-pointer"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {bagEntries.length > 0 && (
              <div className="border-t border-white/10 pt-4">
                <div className="mb-1 flex items-center justify-between text-xs text-[#A9B7D6]">
                  <span>{t.orderRef}</span>
                  <span className="font-mono font-semibold text-[#FFE08A]">{orderRef}</span>
                </div>
                <div className="mb-3 flex items-center justify-between text-sm">
                  <span className="text-[#A9B7D6]">{t.bagTotal}</span>
                  <span className="text-xl font-bold tabular-nums text-[#F5B614]">
                    {formatBDT(bagTotalBDT)}
                  </span>
                </div>

                {site.sections.paymentMethodsEnabled !== false &&
                  site.paymentInstructions?.[lang] && (
                    <p className="mb-3 rounded-lg border border-white/10 bg-[#040C24]/70 px-3 py-2 text-[11px] text-[#A9B7D6]">
                      {site.paymentInstructions[lang]}
                    </p>
                  )}

                <input
                  type="text"
                  value={buyerNote}
                  onChange={(e) => setBuyerNote(e.target.value)}
                  placeholder={t.buyerNotePlaceholder}
                  className="mb-3 w-full rounded-lg border border-white/15 bg-[#040C24] px-3 py-2 text-xs text-[#F4F6FB] placeholder:text-[#A9B7D6]/60 focus:border-[#F5B614] focus:outline-none"
                />

                {cleanWhatsappNumber && (
                  <a
                    href={buildCombinedBagWhatsappHref()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#F5B614] px-4 py-3 text-sm font-semibold text-[#040C24] hover:bg-[#FFE08A]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>{t.sendBagWhatsapp}</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(buildCombinedBagText());
                    setReceiptCopied(true);
                    window.setTimeout(() => setReceiptCopied(false), 1800);
                  }}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 px-4 py-2 text-xs font-medium text-[#FFE08A] hover:border-[#F5B614] cursor-pointer"
                >
                  {receiptCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{receiptCopied ? t.receiptCopied : t.copyReceipt}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setBag({})}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 py-2 text-xs text-[#A9B7D6] hover:text-[#F4F6FB] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t.clearBag}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
