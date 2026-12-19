import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit3,
  Folder,
  PlayCircle,
  Plus,
  Save,
  X,
} from 'lucide-react';
import {
  CustomSectionDefinition,
  CustomSectionItem,
  CustomSectionTemplate,
  Lang,
  PortfolioBundle,
  PublishStatus,
} from '../types/portfolio';
import { sanitizeCustomSectionSlug } from '../utils/dataLoader';
import { AdminSessionConfig, sanitizeSlug } from '../utils/githubApi';
import { fullShareUrl, tryAutoSlug } from '../utils/paths';
import { AdminImageField } from './AdminImageField';
import { DelayedDeleteButton } from './DelayedDeleteButton';
import { extractYouTubeVideoId } from './YouTubeEmbed';
import { YouTubeField } from './YouTubeField';

interface AdminCustomSectionsPanelProps {
  draft: PortfolioBundle;
  lang: Lang;
  sessionCfg: AdminSessionConfig;
  selectedSectionId: string | null;
  creatingNewSection: boolean;
  editingItemId: string | null;
  busy: boolean;
  slugErrorItemId: string | null;
  slugErrorMessage: string;
  onSelectSection: (sectionId: string) => void;
  onCloseCreator: () => void;
  onEditItem: (itemId: string | null) => void;
  onClearSlugError: () => void;
  mutateDraft: (updater: (prev: PortfolioBundle) => PortfolioBundle) => void;
  onSaveAll: (commitMessage?: string) => void;
  setBannerMsg: (msg: { type: 'ok' | 'err'; text: string } | null) => void;
}

const liveSlugInput = (raw: string): string =>
  raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-');

export const AdminCustomSectionsPanel: React.FC<AdminCustomSectionsPanelProps> = ({
  draft,
  lang,
  sessionCfg,
  selectedSectionId,
  creatingNewSection,
  editingItemId,
  busy,
  slugErrorItemId,
  slugErrorMessage,
  onSelectSection,
  onCloseCreator,
  onEditItem,
  onClearSlugError,
  mutateDraft,
  onSaveAll,
  setBannerMsg,
}) => {
  const [newTitleEn, setNewTitleEn] = useState('');
  const [newTitleBn, setNewTitleBn] = useState('');
  const [newSubEn, setNewSubEn] = useState('');
  const [newSubBn, setNewSubBn] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newTemplate, setNewTemplate] = useState<CustomSectionTemplate>('editorial');
  const [newNavbar, setNewNavbar] = useState(true);
  const [newFooter, setNewFooter] = useState(true);
  const [newOnHome, setNewOnHome] = useState(true);

  const [editingMetaOpen, setEditingMetaOpen] = useState(false);
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [manualSlugMap, setManualSlugMap] = useState<Record<string, boolean>>({});

  const inputCls =
    'mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#040C24] px-3.5 py-2 text-sm text-[#F4F6FB] focus:border-[#F5B614] focus:outline-none';
  const labelCls = 'block text-xs font-medium text-[#A9B7D6] mt-3';

  const copyShare = async (key: string, path: string, targetLang: Lang) => {
    try {
      await navigator.clipboard.writeText(fullShareUrl(path, targetLang));
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const activeSection = useMemo(
    () =>
      selectedSectionId
        ? draft.customSections.sections.find((s) => s.id === selectedSectionId) || null
        : null,
    [draft.customSections.sections, selectedSectionId]
  );

  const sectionItems = useMemo(
    () =>
      activeSection
        ? draft.customSections.items.filter((it) => it.sectionId === activeSection.id)
        : [],
    [draft.customSections.items, activeSection]
  );

  const groupedFolders = useMemo(() => {
    const map = new Map<string, CustomSectionItem[]>();
    sectionItems.forEach((it) => {
      const f = (it.folder || it.category || 'General').trim() || 'General';
      map.set(f, [...(map.get(f) || []), it]);
    });
    return Array.from(map.entries());
  }, [sectionItems]);

  const editingItem =
    editingItemId && activeSection
      ? draft.customSections.items.find(
          (it) => it.id === editingItemId && it.sectionId === activeSection.id
        ) || null
      : null;
  const editingItemIdx = editingItem
    ? draft.customSections.items.findIndex((it) => it.id === editingItem.id)
    : -1;

  // Create New Custom Section Screen
  if (creatingNewSection) {
    const previewSlug = sanitizeCustomSectionSlug(newSlug || newTitleEn || 'my-section');
    return (
      <div className="rounded-2xl border border-[#F5B614]/45 bg-[#071A4A] p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
          <h3 className="font-display text-xl font-bold text-[#FFE08A]">
            {lang === 'bn' ? 'নতুন সেকশন তৈরি করুন' : 'Create New Portfolio Section'}
          </h3>
          <button
            type="button"
            onClick={onCloseCreator}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-white/20 px-3 py-1.5 text-xs text-[#F4F6FB] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            <span>{lang === 'bn' ? 'বাতিল' : 'Cancel'}</span>
          </button>
        </div>

        <p className="mt-2 text-xs text-[#A9B7D6]">
          {lang === 'bn'
            ? 'নতুন সেকশনটি প্রজেক্ট, লেখালেখি বা স্টোরের মতোই সম্পূর্ণ আলাদা URL, SEO, নেভবার লিংক, YouTube ভিডিও এবং অ্যানালিটিক্স রিপোর্টসহ কাজ করবে।'
            : 'New sections work just like Projects, Writings, or Store — with dedicated EN/BN URLs, SEO, YouTube video support, and Analytics reporting.'}
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Section Title (English)</label>
            <input
              className={inputCls}
              value={newTitleEn}
              placeholder="e.g. Video Tutorials, Courses, Resources"
              onChange={(e) => {
                const v = e.target.value;
                setNewTitleEn(v);
                if (!newSlug || newSlug === tryAutoSlug(newTitleEn)) {
                  setNewSlug(tryAutoSlug(v));
                }
              }}
            />
          </div>
          <div>
            <label className={labelCls}>সেকশনের নাম (বাংলা)</label>
            <input
              className={inputCls}
              value={newTitleBn}
              placeholder="যেমন: ভিডিও টিউটোরিয়াল, রিসোর্স, কোর্স"
              onChange={(e) => setNewTitleBn(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>
              {lang === 'bn' ? 'URL Slug (ইংরেজি ছোট হাতের)' : 'URL Slug (lowercase English)'}
            </label>
            <input
              className={`${inputCls} font-mono`}
              value={newSlug}
              placeholder="e.g. videos"
              onChange={(e) => setNewSlug(liveSlugInput(e.target.value))}
            />
            <p className="mt-1 break-all font-mono text-[11px] text-[#FFE08A]">
              EN: /{previewSlug}/ · BN: /bn/{previewSlug}/
            </p>
          </div>
          <div>
            <label className={labelCls}>{lang === 'bn' ? 'লেআউট স্টাইল' : 'Layout Template'}</label>
            <select
              className={inputCls}
              value={newTemplate}
              onChange={(e) => setNewTemplate(e.target.value as CustomSectionTemplate)}
            >
              <option value="editorial">
                {lang === 'bn' ? 'লেখা ও ভিডিও স্টাইল (Editorial)' : 'Editorial / Reading & Video'}
              </option>
              <option value="showcase">
                {lang === 'bn' ? 'প্রজেক্ট শোকেস স্টাইল (Showcase)' : 'Showcase / Project Grid'}
              </option>
              <option value="catalog">
                {lang === 'bn' ? 'ক্যাটালগ / মূল্যসহ স্টাইল (Catalog)' : 'Catalog / Store Style'}
              </option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Subtitle (English)</label>
            <input
              className={inputCls}
              value={newSubEn}
              placeholder="Short English description..."
              onChange={(e) => setNewSubEn(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>সংক্ষিপ্ত বিবরণ (বাংলা)</label>
            <input
              className={inputCls}
              value={newSubBn}
              placeholder="বাংলা সংক্ষিপ্ত বিবরণ..."
              onChange={(e) => setNewSubBn(e.target.value)}
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <label className="flex min-h-[44px] items-center gap-2.5 rounded-xl border border-white/10 bg-[#040C24]/70 px-3.5 py-2 text-xs text-[#F4F6FB] hover:border-[#F5B614]/40 cursor-pointer">
            <input
              type="checkbox"
              checked={newNavbar}
              onChange={(e) => setNewNavbar(e.target.checked)}
              className="h-4 w-4 shrink-0 accent-[#F5B614]"
            />
            <span>{lang === 'bn' ? 'মেনু অপশনে (Navbar) রাখুন' : 'Show in Top Menu (Navbar)'}</span>
          </label>
          <label className="flex min-h-[44px] items-center gap-2.5 rounded-xl border border-white/10 bg-[#040C24]/70 px-3.5 py-2 text-xs text-[#F4F6FB] hover:border-[#F5B614]/40 cursor-pointer">
            <input
              type="checkbox"
              checked={newFooter}
              onChange={(e) => setNewFooter(e.target.checked)}
              className="h-4 w-4 shrink-0 accent-[#F5B614]"
            />
            <span>{lang === 'bn' ? 'ফুটারে কুইক লিংক হিসেবে রাখুন' : 'Show in Footer Quick Links'}</span>
          </label>
          <label className="flex min-h-[44px] items-center gap-2.5 rounded-xl border border-white/10 bg-[#040C24]/70 px-3.5 py-2 text-xs text-[#F4F6FB] hover:border-[#F5B614]/40 cursor-pointer">
            <input
              type="checkbox"
              checked={newOnHome}
              onChange={(e) => setNewOnHome(e.target.checked)}
              className="h-4 w-4 shrink-0 accent-[#F5B614]"
            />
            <span>{lang === 'bn' ? 'হোম পেজে ফিচার সেকশন দেখান' : 'Show Featured Grid on Home Page'}</span>
          </label>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!newTitleEn.trim() && !newTitleBn.trim()) {
                setBannerMsg({
                  type: 'err',
                  text:
                    lang === 'bn'
                      ? 'সেকশনের কমপক্ষে একটি নাম লিখুন।'
                      : 'Please enter a section title.',
                });
                return;
              }
              const existingSlugs = new Set(
                draft.customSections.sections.map((s) => s.slug.toLowerCase())
              );
              let candidate = sanitizeCustomSectionSlug(newSlug || newTitleEn || `section-${Date.now().toString(36).slice(-4)}`);
              while (existingSlugs.has(candidate)) {
                candidate = `${candidate}-${Math.floor(Math.random() * 90 + 10)}`;
              }
              const id = `sec-${Date.now().toString(36)}`;
              const created: CustomSectionDefinition = {
                id,
                slug: candidate,
                title: {
                  en: newTitleEn.trim() || newTitleBn.trim(),
                  bn: newTitleBn.trim() || newTitleEn.trim(),
                },
                subtitle: { en: newSubEn.trim(), bn: newSubBn.trim() },
                template: newTemplate,
                enabled: true,
                showInNavbar: newNavbar,
                showInFooter: newFooter,
                showOnHome: newOnHome,
                order: draft.customSections.sections.length + 1,
              };
              mutateDraft((p) => {
                p.customSections.sections.push(created);
                return p;
              });
              setNewTitleEn('');
              setNewTitleBn('');
              setNewSubEn('');
              setNewSubBn('');
              setNewSlug('');
              onSelectSection(id);
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#F5B614] px-5 py-2 text-xs font-bold text-[#040C24] hover:bg-[#FFE08A] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{lang === 'bn' ? 'সেকশন তৈরি করুন' : 'Create Section'}</span>
          </button>
        </div>
      </div>
    );
  }

  if (!activeSection) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-8 text-center text-sm text-[#A9B7D6]">
        {lang === 'bn'
          ? 'এডিট করার জন্য উপরের তালিকা থেকে একটি সেকশন সিলেক্ট করুন অথবা "+ নতুন সেকশন" তৈরি করুন।'
          : 'Select a section above or click "+ New Section" to create one.'}
      </div>
    );
  }

  const secTitle = activeSection.title[lang] || activeSection.title.bn || activeSection.title.en;

  return (
    <div className="space-y-5">
      {/* Custom Section Header & Quick Controls */}
      <div className="rounded-2xl border border-[#F5B614]/35 bg-[#071A4A] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-xl font-bold text-[#F4F6FB]">{secTitle}</h3>
              <span className="rounded-md bg-[#040C24] px-2 py-0.5 font-mono text-xs text-[#FFE08A]">
                /{activeSection.slug}/
              </span>
              <span
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                  activeSection.enabled
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-white/10 text-[#A9B7D6]'
                }`}
              >
                {activeSection.enabled
                  ? lang === 'bn'
                    ? 'চালু'
                    : 'Active'
                  : lang === 'bn'
                    ? 'বন্ধ'
                    : 'Hidden'}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#A9B7D6]">
              {activeSection.subtitle[lang] || activeSection.subtitle.en || activeSection.subtitle.bn}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label
                className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  activeSection.showInNavbar
                    ? 'border-[#F5B614]/50 bg-[#F5B614]/15 text-[#FFE08A]'
                    : 'border-white/15 bg-[#040C24]/70 text-[#A9B7D6] hover:border-white/30'
                }`}
              >
                <input
                  type="checkbox"
                  checked={activeSection.showInNavbar}
                  onChange={(e) =>
                    mutateDraft((p) => {
                      const s = p.customSections.sections.find((x) => x.id === activeSection.id);
                      if (s) s.showInNavbar = e.target.checked;
                      return p;
                    })
                  }
                  className="h-3.5 w-3.5 accent-[#F5B614]"
                />
                <span>{lang === 'bn' ? 'মেনু অপশনে (Navbar)' : 'In Menu (Navbar)'}</span>
              </label>

              <label
                className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  Boolean(activeSection.showInFooter)
                    ? 'border-[#F5B614]/50 bg-[#F5B614]/15 text-[#FFE08A]'
                    : 'border-white/15 bg-[#040C24]/70 text-[#A9B7D6] hover:border-white/30'
                }`}
              >
                <input
                  type="checkbox"
                  checked={Boolean(activeSection.showInFooter)}
                  onChange={(e) =>
                    mutateDraft((p) => {
                      const s = p.customSections.sections.find((x) => x.id === activeSection.id);
                      if (s) s.showInFooter = e.target.checked;
                      return p;
                    })
                  }
                  className="h-3.5 w-3.5 accent-[#F5B614]"
                />
                <span>{lang === 'bn' ? 'ফুটার কুইক লিংক' : 'Footer Quick Link'}</span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditingMetaOpen((prev) => !prev)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#040C24] px-3 py-1.5 text-xs font-medium text-[#FFE08A] hover:border-[#F5B614] cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>{lang === 'bn' ? 'সেকশন সেটিংস' : 'Section Settings'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const id = `citem-${Date.now().toString(36)}`;
                const nextItem: CustomSectionItem = {
                  id,
                  sectionId: activeSection.id,
                  slug: '',
                  legacyIds: [],
                  title: { en: '', bn: '' },
                  category: 'General',
                  folder: '',
                  primaryLang: lang,
                  status: 'published',
                  featured: false,
                  publishedAt: new Date().toISOString().slice(0, 10),
                  coverImage: '',
                  videoUrl: '',
                  excerpt: { en: '', bn: '' },
                  content: { en: '', bn: '' },
                  tags: [],
                };
                mutateDraft((p) => {
                  p.customSections.items.unshift(nextItem);
                  return p;
                });
                onClearSlugError();
                onEditItem(id);
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#F5B614] px-3.5 py-1.5 text-xs font-bold text-[#040C24] hover:bg-[#FFE08A] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{lang === 'bn' ? 'নতুন পোস্ট যোগ করুন' : 'Add New Entry'}</span>
            </button>
          </div>
        </div>

        {/* Section Metadata Settings Drawer */}
        {editingMetaOpen && (
          <div className="mt-4 border-t border-white/10 pt-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className={labelCls}>Title (English)</label>
                <input
                  className={inputCls}
                  value={activeSection.title.en}
                  onChange={(e) =>
                    mutateDraft((p) => {
                      const s = p.customSections.sections.find((x) => x.id === activeSection.id);
                      if (s) s.title.en = e.target.value;
                      return p;
                    })
                  }
                />
              </div>
              <div>
                <label className={labelCls}>শিরোনাম (বাংলা)</label>
                <input
                  className={inputCls}
                  value={activeSection.title.bn}
                  onChange={(e) =>
                    mutateDraft((p) => {
                      const s = p.customSections.sections.find((x) => x.id === activeSection.id);
                      if (s) s.title.bn = e.target.value;
                      return p;
                    })
                  }
                />
              </div>
              <div>
                <label className={labelCls}>URL Slug</label>
                <input
                  className={`${inputCls} font-mono`}
                  value={activeSection.slug}
                  onChange={(e) =>
                    mutateDraft((p) => {
                      const s = p.customSections.sections.find((x) => x.id === activeSection.id);
                      if (s) s.slug = sanitizeCustomSectionSlug(e.target.value);
                      return p;
                    })
                  }
                />
              </div>
              <div>
                <label className={labelCls}>{lang === 'bn' ? 'টেমপ্লেট' : 'Template'}</label>
                <select
                  className={inputCls}
                  value={activeSection.template}
                  onChange={(e) =>
                    mutateDraft((p) => {
                      const s = p.customSections.sections.find((x) => x.id === activeSection.id);
                      if (s) s.template = e.target.value as CustomSectionTemplate;
                      return p;
                    })
                  }
                >
                  <option value="editorial">Editorial</option>
                  <option value="showcase">Showcase</option>
                  <option value="catalog">Catalog</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Subtitle (English)</label>
                <input
                  className={inputCls}
                  value={activeSection.subtitle.en}
                  onChange={(e) =>
                    mutateDraft((p) => {
                      const s = p.customSections.sections.find((x) => x.id === activeSection.id);
                      if (s) s.subtitle.en = e.target.value;
                      return p;
                    })
                  }
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>সাবটাইটেল (বাংলা)</label>
                <input
                  className={inputCls}
                  value={activeSection.subtitle.bn}
                  onChange={(e) =>
                    mutateDraft((p) => {
                      const s = p.customSections.sections.find((x) => x.id === activeSection.id);
                      if (s) s.subtitle.bn = e.target.value;
                      return p;
                    })
                  }
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-xs text-[#F4F6FB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeSection.enabled}
                    onChange={(e) =>
                      mutateDraft((p) => {
                        const s = p.customSections.sections.find((x) => x.id === activeSection.id);
                        if (s) s.enabled = e.target.checked;
                        return p;
                      })
                    }
                    className="h-4 w-4 accent-[#F5B614]"
                  />
                  <span>{lang === 'bn' ? 'সেকশন চালু' : 'Enabled'}</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-[#F4F6FB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeSection.showInNavbar}
                    onChange={(e) =>
                      mutateDraft((p) => {
                        const s = p.customSections.sections.find((x) => x.id === activeSection.id);
                        if (s) s.showInNavbar = e.target.checked;
                        return p;
                      })
                    }
                    className="h-4 w-4 accent-[#F5B614]"
                  />
                  <span>{lang === 'bn' ? 'মেনু অপশনে (Navbar)' : 'Show in Menu (Navbar)'}</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-[#F4F6FB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(activeSection.showInFooter)}
                    onChange={(e) =>
                      mutateDraft((p) => {
                        const s = p.customSections.sections.find((x) => x.id === activeSection.id);
                        if (s) s.showInFooter = e.target.checked;
                        return p;
                      })
                    }
                    className="h-4 w-4 accent-[#F5B614]"
                  />
                  <span>{lang === 'bn' ? 'ফুটারে কুইক লিংক' : 'Show in Footer Quick Links'}</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-[#F4F6FB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeSection.showOnHome}
                    onChange={(e) =>
                      mutateDraft((p) => {
                        const s = p.customSections.sections.find((x) => x.id === activeSection.id);
                        if (s) s.showOnHome = e.target.checked;
                        return p;
                      })
                    }
                    className="h-4 w-4 accent-[#F5B614]"
                  />
                  <span>{lang === 'bn' ? 'হোম পেজে দেখান' : 'Show on Home'}</span>
                </label>
              </div>

              <DelayedDeleteButton
                lang={lang}
                delaySeconds={30}
                targetTitle={activeSection.title[lang] || activeSection.title.bn || activeSection.title.en}
                importanceLabel={{
                  en: 'Entire Section & All Posts',
                  bn: 'সম্পূর্ণ সেকশন ও ভেতরের সব পোস্ট',
                }}
                buttonLabel={{ en: 'Delete Section', bn: 'সেকশন ডিলিট' }}
                confirmLabel={{ en: 'Yes, Delete Section', bn: 'হ্যাঁ, পুরো সেকশন মুছুন' }}
                className="inline-flex items-center gap-1 rounded-lg border border-red-400/35 px-3 py-1.5 text-xs text-red-300 hover:bg-red-950/60 cursor-pointer"
                onConfirm={() => {
                  mutateDraft((p) => {
                    p.customSections.sections = p.customSections.sections.filter(
                      (s) => s.id !== activeSection.id
                    );
                    p.customSections.items = p.customSections.items.filter(
                      (it) => it.sectionId !== activeSection.id
                    );
                    return p;
                  });
                  setEditingMetaOpen(false);
                  onEditItem(null);
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Item Editor */}
      {editingItem && editingItemIdx >= 0 && (
        <div className="rounded-2xl border border-[#F5B614]/50 bg-[#071A4A] p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <strong className="text-base text-[#FFE08A]">
              {editingItem.title[lang] ||
                editingItem.title.bn ||
                editingItem.title.en ||
                (lang === 'bn' ? 'নতুন পোস্ট' : 'New Entry')}
            </strong>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void copyShare(
                    `ci-en-${editingItem.id}`,
                    `/${activeSection.slug}/${editingItem.slug || editingItem.id}/`,
                    'en'
                  )
                }
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-white/15 px-3 py-1.5 text-xs text-[#F4F6FB] cursor-pointer"
              >
                {copiedKey === `ci-en-${editingItem.id}` ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>Copy EN</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void copyShare(
                    `ci-bn-${editingItem.id}`,
                    `/${activeSection.slug}/${editingItem.slug || editingItem.id}/`,
                    'bn'
                  )
                }
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#F5B614]/35 px-3 py-1.5 text-xs text-[#FFE08A] cursor-pointer"
              >
                {copiedKey === `ci-bn-${editingItem.id}` ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>বাংলা (/bn/)</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  onSaveAll(`Update ${activeSection.slug}: ${editingItem.slug || editingItem.id}`)
                }
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#F5B614] px-3.5 py-1.5 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{busy ? '...' : lang === 'bn' ? 'সেভ ও লাইভ' : 'Save & Live'}</span>
              </button>
              <button
                type="button"
                onClick={() => onEditItem(null)}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-white/20 px-3 py-1.5 text-xs text-[#F4F6FB] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>{lang === 'bn' ? 'সম্পন্ন' : 'Done'}</span>
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className={labelCls}>Title (English)</label>
              <input
                className={inputCls}
                value={editingItem.title.en}
                placeholder={lang === 'bn' ? 'ইংরেজি শিরোনাম...' : 'English title...'}
                onChange={(e) => {
                  const nextEn = e.target.value;
                  mutateDraft((p) => {
                    const target = p.customSections.items[editingItemIdx];
                    const prevEn = target.title.en;
                    target.title.en = nextEn;
                    if (
                      !manualSlugMap[editingItem.id] &&
                      (!target.slug || target.slug === tryAutoSlug(prevEn))
                    ) {
                      target.slug = tryAutoSlug(nextEn);
                    }
                    return p;
                  });
                  if (slugErrorItemId === editingItem.id && tryAutoSlug(nextEn)) {
                    onClearSlugError();
                  }
                }}
              />
            </div>
            <div>
              <label className={labelCls}>শিরোনাম (বাংলা)</label>
              <input
                className={inputCls}
                value={editingItem.title.bn}
                placeholder={lang === 'bn' ? 'বাংলা শিরোনাম...' : 'Bengali title...'}
                onChange={(e) =>
                  mutateDraft((p) => {
                    p.customSections.items[editingItemIdx].title.bn = e.target.value;
                    return p;
                  })
                }
              />
            </div>
            <div>
              <label className={labelCls}>{lang === 'bn' ? 'ফোল্ডার / ক্যাটাগরি' : 'Folder / Category'}</label>
              <input
                className={inputCls}
                value={editingItem.folder || editingItem.category}
                onChange={(e) =>
                  mutateDraft((p) => {
                    p.customSections.items[editingItemIdx].category = e.target.value;
                    p.customSections.items[editingItemIdx].folder = e.target.value;
                    return p;
                  })
                }
              />
            </div>
            <div>
              <label className={labelCls}>{lang === 'bn' ? 'অবস্থা' : 'Status'}</label>
              <select
                className={inputCls}
                value={editingItem.status}
                onChange={(e) =>
                  mutateDraft((p) => {
                    p.customSections.items[editingItemIdx].status = e.target.value as PublishStatus;
                    return p;
                  })
                }
              >
                <option value="published">{lang === 'bn' ? 'প্রকাশিত' : 'Published'}</option>
                <option value="draft">{lang === 'bn' ? 'খসড়া' : 'Draft'}</option>
              </select>
            </div>
          </div>

          {/* Slug Bar */}
          <div className="mt-3 rounded-xl border border-white/10 bg-[#040C24]/55 p-3">
            <label className="block text-xs font-medium text-[#FFE08A]">
              {lang === 'bn'
                ? 'কাস্টম Slug (URL — ছোট হাতের ইংরেজি অক্ষর ও হাইফেন)'
                : 'Custom Slug (URL — lowercase English & hyphens)'}
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                className={`${inputCls} mt-0 font-mono ${
                  slugErrorItemId === editingItem.id ? 'border-red-500 ring-1 ring-red-500/60' : ''
                }`}
                value={editingItem.slug}
                placeholder="e.g. my-video-guide"
                onChange={(e) => {
                  const val = liveSlugInput(e.target.value);
                  setManualSlugMap((prev) => ({ ...prev, [editingItem.id]: Boolean(val) }));
                  if (slugErrorItemId === editingItem.id && tryAutoSlug(val)) {
                    onClearSlugError();
                  }
                  mutateDraft((p) => {
                    p.customSections.items[editingItemIdx].slug = val;
                    return p;
                  });
                }}
              />
              <button
                type="button"
                onClick={() => {
                  const auto = tryAutoSlug(editingItem.title.en);
                  setManualSlugMap((prev) => ({ ...prev, [editingItem.id]: false }));
                  mutateDraft((p) => {
                    p.customSections.items[editingItemIdx].slug = auto;
                    return p;
                  });
                  if (auto && slugErrorItemId === editingItem.id) {
                    onClearSlugError();
                  }
                }}
                className="min-h-[44px] shrink-0 rounded-xl border border-[#F5B614]/40 bg-[#071A4A] px-3 text-xs font-semibold text-[#FFE08A] cursor-pointer"
              >
                Auto
              </button>
            </div>
            <p className="mt-1.5 break-all font-mono text-[11px] text-[#A9B7D6]">
              EN: /{activeSection.slug}/{tryAutoSlug(editingItem.slug || '') || '...'}/ · BN: /bn/
              {activeSection.slug}/{tryAutoSlug(editingItem.slug || '') || '...'}/
            </p>
            {slugErrorItemId === editingItem.id && (
              <p className="mt-1 text-xs font-medium text-red-300">{slugErrorMessage}</p>
            )}
          </div>

          {/* YouTube Video URL */}
          <div className="mt-3">
            <YouTubeField
              lang={lang}
              value={editingItem.videoUrl || ''}
              onChange={(nextVal) =>
                mutateDraft((p) => {
                  p.customSections.items[editingItemIdx].videoUrl = nextVal;
                  return p;
                })
              }
            />
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className={labelCls}>{lang === 'bn' ? 'প্রকাশের তারিখ' : 'Publish Date'}</label>
              <input
                type="date"
                className={inputCls}
                value={editingItem.publishedAt}
                onChange={(e) =>
                  mutateDraft((p) => {
                    p.customSections.items[editingItemIdx].publishedAt = e.target.value;
                    return p;
                  })
                }
              />
            </div>
            <div>
              <label className={labelCls}>
                {lang === 'bn' ? 'মূল্য (৳ — না থাকলে 0)' : 'Price BDT (optional, 0 if free)'}
              </label>
              <input
                type="number"
                className={inputCls}
                value={editingItem.priceBDT || ''}
                onChange={(e) =>
                  mutateDraft((p) => {
                    p.customSections.items[editingItemIdx].priceBDT = e.target.value
                      ? Number(e.target.value)
                      : undefined;
                    return p;
                  })
                }
              />
            </div>
            <div>
              <label className={labelCls}>{lang === 'bn' ? 'ট্যাগ (কমা দিয়ে)' : 'Tags (comma separated)'}</label>
              <input
                className={inputCls}
                value={editingItem.tags.join(', ')}
                onChange={(e) =>
                  mutateDraft((p) => {
                    p.customSections.items[editingItemIdx].tags = e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean);
                    return p;
                  })
                }
              />
            </div>
          </div>

          <label className="mt-3 flex items-center gap-2 text-xs text-[#FFE08A] cursor-pointer">
            <input
              type="checkbox"
              checked={editingItem.featured}
              onChange={(e) =>
                mutateDraft((p) => {
                  p.customSections.items[editingItemIdx].featured = e.target.checked;
                  return p;
                })
              }
              className="accent-[#F5B614]"
            />
            <span>{lang === 'bn' ? 'হোম পেজে ফিচার করুন' : 'Feature on Home Page'}</span>
          </label>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Excerpt (English)</label>
              <textarea
                rows={2}
                className={inputCls}
                value={editingItem.excerpt.en}
                onChange={(e) =>
                  mutateDraft((p) => {
                    p.customSections.items[editingItemIdx].excerpt.en = e.target.value;
                    return p;
                  })
                }
              />
            </div>
            <div>
              <label className={labelCls}>সারসংক্ষেপ (বাংলা)</label>
              <textarea
                rows={2}
                className={inputCls}
                value={editingItem.excerpt.bn}
                onChange={(e) =>
                  mutateDraft((p) => {
                    p.customSections.items[editingItemIdx].excerpt.bn = e.target.value;
                    return p;
                  })
                }
              />
            </div>
            <div>
              <label className={labelCls}>Full Content (English)</label>
              <textarea
                rows={5}
                className={inputCls}
                value={editingItem.content.en}
                onChange={(e) =>
                  mutateDraft((p) => {
                    p.customSections.items[editingItemIdx].content.en = e.target.value;
                    return p;
                  })
                }
              />
            </div>
            <div>
              <label className={labelCls}>মূল বিবরণ (বাংলা)</label>
              <textarea
                rows={5}
                className={inputCls}
                value={editingItem.content.bn}
                onChange={(e) =>
                  mutateDraft((p) => {
                    p.customSections.items[editingItemIdx].content.bn = e.target.value;
                    return p;
                  })
                }
              />
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className={labelCls}>{lang === 'bn' ? 'এক্সটার্নাল লিংক (ঐচ্ছিক)' : 'Action URL (optional)'}</label>
              <input
                className={inputCls}
                value={editingItem.actionUrl || ''}
                placeholder="https://..."
                onChange={(e) =>
                  mutateDraft((p) => {
                    p.customSections.items[editingItemIdx].actionUrl = e.target.value;
                    return p;
                  })
                }
              />
            </div>
            <div>
              <label className={labelCls}>Button Label (EN)</label>
              <input
                className={inputCls}
                value={editingItem.actionLabel?.en || ''}
                placeholder="Open Resource"
                onChange={(e) =>
                  mutateDraft((p) => {
                    const prev = p.customSections.items[editingItemIdx].actionLabel || { en: '', bn: '' };
                    p.customSections.items[editingItemIdx].actionLabel = {
                      ...prev,
                      en: e.target.value,
                    };
                    return p;
                  })
                }
              />
            </div>
            <div>
              <label className={labelCls}>বাটনের লেখা (বাংলা)</label>
              <input
                className={inputCls}
                value={editingItem.actionLabel?.bn || ''}
                placeholder="লিংক খুলুন"
                onChange={(e) =>
                  mutateDraft((p) => {
                    const prev = p.customSections.items[editingItemIdx].actionLabel || { en: '', bn: '' };
                    p.customSections.items[editingItemIdx].actionLabel = {
                      ...prev,
                      bn: e.target.value,
                    };
                    return p;
                  })
                }
              />
            </div>
          </div>

          <div className="mt-4">
            <AdminImageField
              cfg={sessionCfg}
              lang={lang}
              label={lang === 'bn' ? 'কভার ছবি (ঐচ্ছিক)' : 'Cover Image (Optional)'}
              currentPath={editingItem.coverImage}
              suggestedBaseName={`${activeSection.slug}-${sanitizeSlug(editingItem.slug || editingItem.title.en || editingItem.id)}`}
              onChangePath={(nextPath) =>
                mutateDraft((p) => {
                  p.customSections.items[editingItemIdx].coverImage = nextPath;
                  return p;
                })
              }
              onError={(msg) => setBannerMsg({ type: 'err', text: msg })}
            />
          </div>
        </div>
      )}

      {/* Folder List */}
      {groupedFolders.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-8 text-center text-sm text-[#A9B7D6]">
          {lang === 'bn'
            ? 'এই সেকশনে এখনো কোনো পোস্ট নেই। উপরে "নতুন পোস্ট যোগ করুন" চাপুন।'
            : 'No entries in this section yet. Click "Add New Entry" above.'}
        </div>
      ) : (
        groupedFolders.map(([folderName, items]) => {
          const fKey = `csec-${activeSection.id}-${folderName}`;
          const open = openFolders[fKey] ?? true;
          return (
            <div key={fKey} className="overflow-hidden rounded-2xl border border-white/10 bg-[#071A4A]">
              <button
                type="button"
                onClick={() => setOpenFolders((prev) => ({ ...prev, [fKey]: !open }))}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left hover:bg-white/5 cursor-pointer sm:px-5"
              >
                <span className="flex items-center gap-2 text-sm font-semibold text-[#FFE08A]">
                  {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  <Folder className="h-4 w-4 text-[#F5B614]" />
                  <span>{folderName}</span>
                  <span className="text-xs font-normal text-[#A9B7D6]">({items.length})</span>
                </span>
              </button>

              {open && (
                <div className="divide-y divide-white/10 border-t border-white/10">
                  {items.map((item) => {
                    const globalIdx = draft.customSections.items.findIndex(
                      (it) => it.id === item.id
                    );
                    const hasVideo = Boolean(extractYouTubeVideoId(item.videoUrl));
                    return (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 bg-[#040C24]/45 px-4 py-3 sm:px-5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#F4F6FB]">
                            <span className="truncate">
                              {item.title[lang] || item.title.bn || item.title.en || item.id}
                            </span>
                            {hasVideo && (
                              <span className="inline-flex items-center gap-1 rounded bg-[#F5B614]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#FFE08A]">
                                <PlayCircle className="h-3 w-3" />
                                Video
                              </span>
                            )}
                          </p>
                          <p className="truncate text-xs text-[#A9B7D6]">
                            /{activeSection.slug}/{item.slug || item.id}/ · {item.status} · {item.publishedAt}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onEditItem(item.id)}
                            className="rounded-lg bg-[#F5B614] px-3 py-1.5 text-xs font-semibold text-[#040C24] cursor-pointer"
                          >
                            {lang === 'bn' ? 'এডিট' : 'Edit'}
                          </button>

                          <DelayedDeleteButton
                            lang={lang}
                            delaySeconds={15}
                            targetTitle={item.title[lang] || item.title.bn || item.title.en}
                            importanceLabel={{ en: 'Section Entry', bn: 'সেকশন পোস্ট' }}
                            onConfirm={() => {
                              if (editingItemId === item.id) onEditItem(null);
                              mutateDraft((p) => {
                                p.customSections.items.splice(globalIdx, 1);
                                return p;
                              });
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
};
