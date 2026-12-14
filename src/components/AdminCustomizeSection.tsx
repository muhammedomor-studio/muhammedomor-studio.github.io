import React, { useEffect, useState } from 'react';
import { Clock, Globe, Plus, RefreshCw, Sparkles } from 'lucide-react';
import { AnimatablePageKey, AnimationLevel, AnimationTimings, Lang, PortfolioBundle } from '../types/portfolio';
import { DEFAULT_ANIMATION_TIMINGS } from '../utils/dataLoader';
import {
  AdminSessionConfig,
  triggerWorkflowRebuild,
  updateCustomDomainOnGitHub,
} from '../utils/githubApi';
import { AdminImageField } from './AdminImageField';
import { DelayedDeleteButton } from './DelayedDeleteButton';

interface AdminCustomizeSectionProps {
  draft: PortfolioBundle;
  lang: Lang;
  sessionCfg: AdminSessionConfig;
  pagesCname: string | null;
  pagesHtmlUrl: string;
  onCnameChanged: (cname: string | null) => void;
  mutateDraft: (updater: (prev: PortfolioBundle) => PortfolioBundle) => void;
  setBannerMsg: (msg: { type: 'ok' | 'err'; text: string } | null) => void;
}

export const AdminCustomizeSection: React.FC<AdminCustomizeSectionProps> = ({
  draft,
  lang,
  sessionCfg,
  pagesCname,
  pagesHtmlUrl,
  onCnameChanged,
  mutateDraft,
  setBannerMsg,
}) => {
  const [domainInput, setDomainInput] = useState(pagesCname || '');
  const [domainBusy, setDomainBusy] = useState(false);

  useEffect(() => {
    setDomainInput(pagesCname || '');
  }, [pagesCname]);

  const inputCls =
    'mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#040C24] px-3.5 py-2 text-sm text-[#F4F6FB] focus:border-[#F5B614] focus:outline-none';
  const labelCls = 'block text-xs font-medium text-[#A9B7D6] mt-3';

  const handleApplyDomain = async (targetDomain: string | null) => {
    setDomainBusy(true);
    setBannerMsg(null);
    const res = await updateCustomDomainOnGitHub(sessionCfg, targetDomain);
    setDomainBusy(false);
    if (!res.ok) {
      setBannerMsg({
        type: 'err',
        text: res.error || (lang === 'bn' ? 'ডোমেইন আপডেট ব্যর্থ হয়েছে।' : 'Failed to update custom domain.'),
      });
      return;
    }
    onCnameChanged(res.cname);
    setDomainInput(res.cname || '');
    setBannerMsg({
      type: 'ok',
      text: res.cname
        ? lang === 'bn'
          ? `কাস্টম ডোমেইন (${res.cname}) যুক্ত হয়েছে এবং অটো-রিপাবলিশ শুরু হয়েছে!`
          : `Custom domain (${res.cname}) saved and site rebuild triggered automatically!`
        : lang === 'bn'
          ? 'কাস্টম ডোমেইন সরিয়ে আবার muhammedomor-studio.github.io/ লিংকে ফিরিয়ে আনা হয়েছে এবং অটো-রিপাবলিশ শুরু হয়েছে!'
          : 'Custom domain removed. Restored to muhammedomor-studio.github.io/ with automatic rebuild triggered!',
    });
  };

  const handleManualRebuild = async () => {
    setDomainBusy(true);
    setBannerMsg(null);
    const ok = await triggerWorkflowRebuild(sessionCfg);
    setDomainBusy(false);
    setBannerMsg({
      type: ok ? 'ok' : 'err',
      text: ok
        ? lang === 'bn'
          ? 'লাইভ সাইট অটো-রিবিল্ড শুরু হয়েছে। ১ মিনিটের মধ্যে আপডেট দেখা যাবে।'
          : 'Live site rebuild workflow started. Changes will be live within ~1 minute.'
        : lang === 'bn'
          ? 'রিবিল্ড শুরু করা যায়নি। টোকেনের workflow পারমিশন যাচাই করুন।'
          : 'Could not trigger rebuild. Check token permissions.',
    });
  };

  return (
    <div className="space-y-6">
      {/* GitHub Pages Custom Domain & Auto-Rebuild Manager */}
      <div className="rounded-2xl border border-[#F5B614]/35 bg-[#071A4A] p-5 sm:p-6">
        <div className="flex items-center gap-2 text-[#F5B614]">
          <Globe className="h-5 w-5" />
          <h2 className="font-display text-xl font-bold text-[#F4F6FB] sm:text-2xl">
            {lang === 'bn' ? 'কাস্টম ডোমেইন ও অটো-লাইভ ম্যানেজার' : 'Custom Domain & Auto-Rebuild'}
          </h2>
        </div>
        <p className="mt-1 text-xs text-[#A9B7D6]">
          {lang === 'bn'
            ? 'এখান থেকেই কাস্টম ডোমেইন যোগ বা ডিলিট করলে অটোমেটিক রিবিল্ড শুরু হবে—GitHub অ্যাকশন থেকে ম্যানুয়াল কিছু করতে হবে না।'
            : 'Add or remove a custom domain here and trigger an automatic Pages rebuild without touching GitHub Actions.'}
        </p>

        <div className="mt-4 min-w-0 rounded-xl border border-white/10 bg-[#040C24]/70 p-3.5 text-xs">
          <p className="text-[#A9B7D6]">
            {lang === 'bn' ? 'বর্তমান লাইভ ঠিকানা: ' : 'Active Live URL: '}
            <span className="break-all font-mono text-[#FFE08A]">{pagesHtmlUrl || '—'}</span>
          </p>
          <p className="mt-1 text-[#A9B7D6]">
            {lang === 'bn' ? 'কাস্টম ডোমেইন: ' : 'Custom Domain: '}
            <span className="break-all font-mono text-[#F4F6FB]">
              {pagesCname || (lang === 'bn' ? 'যুক্ত নেই (ডিফল্ট github.io)' : 'None (default github.io)')}
            </span>
          </p>
        </div>

        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <input
            type="text"
            value={domainInput}
            onChange={(e) => setDomainInput(e.target.value)}
            placeholder="example.com"
            className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-white/15 bg-[#040C24] px-3.5 py-2 text-sm text-[#F4F6FB] focus:border-[#F5B614] focus:outline-none"
          />
          <button
            type="button"
            disabled={domainBusy || !domainInput.trim()}
            onClick={() => void handleApplyDomain(domainInput.trim())}
            className="min-h-[44px] rounded-xl bg-[#F5B614] px-4 py-2 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {lang === 'bn' ? 'ডোমেইন সেট ও লাইভ করুন' : 'Save Domain & Rebuild'}
          </button>
          {pagesCname && (
            <DelayedDeleteButton
              lang={lang}
              delaySeconds={25}
              targetTitle={pagesCname}
              importanceLabel={{
                en: 'Custom Domain Connection',
                bn: 'কাস্টম ডোমেইন সংযোগ',
              }}
              buttonLabel={{ en: 'Remove Domain', bn: 'ডোমেইন ডিলিট করুন' }}
              confirmLabel={{ en: 'Yes, Remove Domain', bn: 'হ্যাঁ, ডোমেইন সরান' }}
              disabled={domainBusy}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-red-400/45 px-4 py-2 text-xs font-semibold text-red-200 hover:bg-red-950/60 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              onConfirm={() => void handleApplyDomain(null)}
            />
          )}
          <button
            type="button"
            disabled={domainBusy}
            onClick={() => void handleManualRebuild()}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/20 px-4 py-2 text-xs font-medium text-[#FFE08A] hover:border-[#F5B614] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${domainBusy ? 'animate-spin' : ''}`} />
            <span>{lang === 'bn' ? 'রিবিল্ড করুন' : 'Rebuild Now'}</span>
          </button>
        </div>
      </div>

      {/* Site Identity, Hero Tagline, Socials & Roles */}
      <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-5 sm:p-6 space-y-5">
        <h2 className="font-display flex items-center gap-2 text-xl font-bold text-[#F4F6FB] sm:text-2xl">
          <Sparkles className="h-5 w-5 text-[#F5B614]" />
          <span>{lang === 'bn' ? 'ব্র্যান্ডিং, হিরো ও সোশ্যাল কাস্টমাইজেশন' : 'Branding, Hero & Socials'}</span>
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls}>{lang === 'bn' ? 'প্রদর্শিত নাম' : 'Display Name'}</label>
            <input
              className={inputCls}
              value={draft.site.name}
              onChange={(e) =>
                mutateDraft((p) => {
                  p.site.name = e.target.value;
                  return p;
                })
              }
            />
          </div>
          <div>
            <label className={labelCls}>{lang === 'bn' ? 'ব্র্যান্ড মার্ক (নেভবার)' : 'Brand Mark (Navbar)'}</label>
            <input
              className={inputCls}
              value={draft.site.brandMark}
              onChange={(e) =>
                mutateDraft((p) => {
                  p.site.brandMark = e.target.value;
                  return p;
                })
              }
            />
          </div>
          <div>
            <label className={labelCls}>Hero Tagline (English)</label>
            <input
              className={inputCls}
              value={draft.site.tagline.en}
              onChange={(e) =>
                mutateDraft((p) => {
                  p.site.tagline.en = e.target.value;
                  return p;
                })
              }
            />
          </div>
          <div>
            <label className={labelCls}>হিরো ট্যাগলাইন (বাংলা)</label>
            <input
              className={inputCls}
              value={draft.site.tagline.bn}
              onChange={(e) =>
                mutateDraft((p) => {
                  p.site.tagline.bn = e.target.value;
                  return p;
                })
              }
            />
          </div>
          <div>
            <label className={labelCls}>{lang === 'bn' ? 'ডিফল্ট ভাষা' : 'Default Language'}</label>
            <select
              className={inputCls}
              value={draft.site.defaultLang}
              onChange={(e) =>
                mutateDraft((p) => {
                  p.site.defaultLang = e.target.value as Lang;
                  return p;
                })
              }
            >
              <option value="en">English</option>
              <option value="bn">বাংলা</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>{lang === 'bn' ? 'এনিমেশন মাত্রা' : 'Animation Intensity'}</label>
            <select
              className={inputCls}
              value={draft.site.animationLevel}
              onChange={(e) =>
                mutateDraft((p) => {
                  p.site.animationLevel = e.target.value as AnimationLevel;
                  return p;
                })
              }
            >
              <option value="rich">Rich</option>
              <option value="subtle">Subtle</option>
              <option value="off">Off</option>
            </select>
          </div>
        </div>

        {/* Dynamic Rotating Roles */}
        <div className="rounded-xl border border-white/10 bg-[#040C24]/70 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#FFE08A]">
              {lang === 'bn' ? 'হিরো রোটেটিং পদবি (Roles)' : 'Hero Rotating Roles'}
            </p>
            <button
              type="button"
              onClick={() =>
                mutateDraft((p) => {
                  p.site.roles.push({ en: 'Creator', bn: 'নির্মাতা' });
                  return p;
                })
              }
              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#F5B614] px-3 py-1.5 text-xs font-semibold text-[#040C24] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{lang === 'bn' ? 'নতুন পদবি' : 'Add Role'}</span>
            </button>
          </div>
          <div className="mt-3 space-y-2.5">
            {draft.site.roles.map((role, idx) => (
              <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-11 sm:items-center">
                <input
                  className={`${inputCls} sm:col-span-5`}
                  value={role.en}
                  placeholder="Role (English)"
                  onChange={(e) =>
                    mutateDraft((p) => {
                      p.site.roles[idx].en = e.target.value;
                      return p;
                    })
                  }
                />
                <input
                  className={`${inputCls} sm:col-span-5`}
                  value={role.bn}
                  placeholder="পদবি (বাংলা)"
                  onChange={(e) =>
                    mutateDraft((p) => {
                      p.site.roles[idx].bn = e.target.value;
                      return p;
                    })
                  }
                />
                <DelayedDeleteButton
                  lang={lang}
                  delaySeconds={5}
                  targetTitle={role[lang] || role.en || role.bn}
                  importanceLabel={{ en: 'Hero Role Label', bn: 'হিরো পদবি' }}
                  iconOnly
                  ariaLabel="Remove role"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-red-400/35 px-3 text-red-300 hover:bg-red-950/60 sm:col-span-1 cursor-pointer"
                  onConfirm={() =>
                    mutateDraft((p) => {
                      p.site.roles.splice(idx, 1);
                      return p;
                    })
                  }
                />
              </div>
            ))}
          </div>
        </div>

        {/* Contact & Social Channels */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls}>{lang === 'bn' ? 'যোগাযোগ ইমেইল' : 'Contact Email'}</label>
            <input
              className={inputCls}
              value={draft.site.email}
              onChange={(e) =>
                mutateDraft((p) => {
                  p.site.email = e.target.value;
                  return p;
                })
              }
            />
          </div>
          <div>
            <label className={labelCls}>{lang === 'bn' ? 'WhatsApp নম্বর' : 'WhatsApp Number'}</label>
            <input
              className={inputCls}
              value={draft.site.whatsapp}
              onChange={(e) =>
                mutateDraft((p) => {
                  p.site.whatsapp = e.target.value;
                  return p;
                })
              }
            />
          </div>
          <div>
            <label className={labelCls}>GitHub URL</label>
            <input
              className={inputCls}
              value={draft.site.github}
              onChange={(e) =>
                mutateDraft((p) => {
                  p.site.github = e.target.value;
                  return p;
                })
              }
            />
          </div>
          <div>
            <label className={labelCls}>LinkedIn URL</label>
            <input
              className={inputCls}
              value={draft.site.linkedin}
              onChange={(e) =>
                mutateDraft((p) => {
                  p.site.linkedin = e.target.value;
                  return p;
                })
              }
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>YouTube URL</label>
            <input
              className={inputCls}
              value={draft.site.youtube}
              onChange={(e) =>
                mutateDraft((p) => {
                  p.site.youtube = e.target.value;
                  return p;
                })
              }
            />
          </div>
        </div>

        {/* Bismillah Quote */}
        <div className="rounded-xl border border-white/10 bg-[#040C24]/70 p-4 space-y-3">
          <p className="text-xs font-semibold text-[#FFE08A]">
            {lang === 'bn' ? 'বিসমিল্লাহ বাণী (হোম পেজ)' : 'Bismillah / Quote Card'}
          </p>
          <input
            dir="rtl"
            className={inputCls}
            value={draft.site.bismillahQuote.arabic}
            placeholder="Arabic Quote"
            onChange={(e) =>
              mutateDraft((p) => {
                p.site.bismillahQuote.arabic = e.target.value;
                return p;
              })
            }
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              className={inputCls}
              value={draft.site.bismillahQuote.en}
              placeholder="English Quote"
              onChange={(e) =>
                mutateDraft((p) => {
                  p.site.bismillahQuote.en = e.target.value;
                  return p;
                })
              }
            />
            <input
              className={inputCls}
              value={draft.site.bismillahQuote.bn}
              placeholder="বাংলা অনুবাদ"
              onChange={(e) =>
                mutateDraft((p) => {
                  p.site.bismillahQuote.bn = e.target.value;
                  return p;
                })
              }
            />
          </div>
        </div>

        {/* Opening Salam Intro */}
        <div className="rounded-xl border border-white/10 bg-[#040C24]/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold text-[#FFE08A]">
              {lang === 'bn' ? 'ওপেনিং সালাম অ্যানিমেশন' : 'Opening Salam Intro'}
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex min-h-[44px] items-center gap-2 text-xs text-[#F4F6FB] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.site.salam.showOncePerSession}
                  onChange={(e) =>
                    mutateDraft((p) => {
                      p.site.salam.showOncePerSession = e.target.checked;
                      return p;
                    })
                  }
                  className="h-4 w-4 accent-[#F5B614]"
                />
                <span>{lang === 'bn' ? 'সেশনে একবার দেখান' : 'Once per session'}</span>
              </label>
              <label className="flex min-h-[44px] items-center gap-2 text-xs text-[#F4F6FB] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.site.salam.enabled}
                  onChange={(e) =>
                    mutateDraft((p) => {
                      p.site.salam.enabled = e.target.checked;
                      return p;
                    })
                  }
                  className="h-4 w-4 accent-[#F5B614]"
                />
                <span>{lang === 'bn' ? 'চালু' : 'Enabled'}</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Arabic Salam</label>
              <input
                className={inputCls}
                dir="rtl"
                value={draft.site.salam.arabicText}
                onChange={(e) =>
                  mutateDraft((p) => {
                    p.site.salam.arabicText = e.target.value;
                    return p;
                  })
                }
              />
            </div>
            <div>
              <label className={labelCls}>English Salam</label>
              <input
                className={inputCls}
                value={draft.site.salam.englishText}
                onChange={(e) =>
                  mutateDraft((p) => {
                    p.site.salam.englishText = e.target.value;
                    return p;
                  })
                }
              />
            </div>
            <div>
              <label className={labelCls}>বাংলা সালাম</label>
              <input
                className={inputCls}
                value={draft.site.salam.bengaliText}
                onChange={(e) =>
                  mutateDraft((p) => {
                    p.site.salam.bengaliText = e.target.value;
                    return p;
                  })
                }
              />
            </div>
            <div>
              <label className={labelCls}>
                {lang === 'bn' ? 'সালাম সময়কাল (সেকেন্ড)' : 'Salam Duration (Seconds)'}
              </label>
              <input
                type="number"
                min={0.5}
                max={12}
                step={0.1}
                className={inputCls}
                value={Number((draft.site.salam.durationMs / 1000).toFixed(1))}
                onChange={(e) => {
                  const sec = parseFloat(e.target.value);
                  mutateDraft((p) => {
                    p.site.salam.durationMs = Number.isFinite(sec)
                      ? Math.max(500, Math.round(sec * 1000))
                      : 2600;
                    return p;
                  });
                }}
              />
            </div>
          </div>
        </div>

        {/* Animation Timings & Per-Page Seconds Controls */}
        {(() => {
          const timings: AnimationTimings = {
            ...DEFAULT_ANIMATION_TIMINGS,
            ...(draft.site.animationTimings || {}),
            perPageSec: {
              ...DEFAULT_ANIMATION_TIMINGS.perPageSec,
              ...(draft.site.animationTimings?.perPageSec || {}),
            },
          };

          const updateTimings = (
            fn: (t: AnimationTimings) => AnimationTimings
          ) => {
            mutateDraft((p) => {
              const cur: AnimationTimings = {
                ...DEFAULT_ANIMATION_TIMINGS,
                ...(p.site.animationTimings || {}),
                perPageSec: {
                  ...DEFAULT_ANIMATION_TIMINGS.perPageSec,
                  ...(p.site.animationTimings?.perPageSec || {}),
                },
              };
              p.site.animationTimings = fn(cur);
              return p;
            });
          };

          const pageRows: Array<{ key: AnimatablePageKey; en: string; bn: string }> = [
            { key: 'home', en: 'Home Page', bn: 'হোম পেজ' },
            { key: 'projects', en: 'Projects Page', bn: 'প্রজেক্ট পেজ' },
            { key: 'writings', en: 'Writings Page', bn: 'লেখালেখি পেজ' },
            { key: 'store', en: 'Store Page', bn: 'স্টোর পেজ' },
            { key: 'about', en: 'About Page', bn: 'পরিচিতি পেজ' },
            { key: 'contact', en: 'Contact Page', bn: 'যোগাযোগ পেজ' },
          ];

          const applyPreset = (sec: number) => {
            updateTimings((t) => ({
              ...t,
              pageTransitionSec: sec,
              scrollRevealSec: sec === 0 ? 0.05 : sec,
              headlineWordSec: sec === 0 ? 0.05 : sec,
              perPageSec: {
                home: sec,
                projects: sec,
                writings: sec,
                store: sec,
                about: sec,
                contact: sec,
              },
            }));
          };

          return (
            <div className="rounded-xl border border-[#F5B614]/30 bg-[#040C24]/70 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="flex items-center gap-2 text-xs font-semibold text-[#FFE08A]">
                    <Clock className="h-4 w-4 text-[#F5B614]" />
                    <span>
                      {lang === 'bn'
                        ? 'রোটেশন ও পেজ এনিমেশন সময় নিয়ন্ত্রণ (সেকেন্ড)'
                        : 'Rotation & Per-Page Animation Timings (Seconds)'}
                    </span>
                  </p>
                  <p className="mt-1 text-[11px] text-[#A9B7D6]">
                    {lang === 'bn'
                      ? 'হিরো রোটেশন কত সেকেন্ড পর পর ঘুরবে এবং প্রতিটি পেজের এনিমেশন কত সেকেন্ড চলবে তা এখান থেকে ঠিক করুন (0 দিলে ওই পেজে এনিমেশন বন্ধ হবে)।'
                      : 'Control how many seconds Hero rotation waits and how long each page entrance animation runs (set 0 to disable animation on a page).'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { label: lang === 'bn' ? 'দ্রুত (0.4s)' : 'Fast (0.4s)', sec: 0.4 },
                    { label: lang === 'bn' ? 'স্বাভাবিক (0.7s)' : 'Balanced (0.7s)', sec: 0.7 },
                    { label: lang === 'bn' ? 'সিনেম্যাটিক (1.4s)' : 'Cinematic (1.4s)', sec: 1.4 },
                    { label: lang === 'bn' ? 'বন্ধ (0s)' : 'Off (0s)', sec: 0 },
                  ].map((preset) => (
                    <button
                      key={preset.sec}
                      type="button"
                      onClick={() => applyPreset(preset.sec)}
                      className="min-h-[44px] rounded-lg border border-white/15 bg-[#071A4A] px-3 py-1.5 text-[11px] font-medium text-[#FFE08A] hover:border-[#F5B614] cursor-pointer whitespace-nowrap"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className={labelCls}>
                    {lang === 'bn' ? 'হিরো পদবি রোটেশন (সেকেন্ড)' : 'Hero Role Rotation (sec)'}
                  </label>
                  <input
                    type="number"
                    min={0.5}
                    max={20}
                    step={0.1}
                    className={inputCls}
                    value={timings.roleRotationSec}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      updateTimings((t) => ({
                        ...t,
                        roleRotationSec: Number.isFinite(v) ? Math.max(0.5, v) : 3.1,
                      }));
                    }}
                  />
                </div>
                <div>
                  <label className={labelCls}>
                    {lang === 'bn' ? 'ডিফল্ট পেজ এনিমেশন (সেকেন্ড)' : 'Default Page Transition (sec)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={5}
                    step={0.05}
                    className={inputCls}
                    value={timings.pageTransitionSec}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      updateTimings((t) => ({
                        ...t,
                        pageTransitionSec: Number.isFinite(v) ? Math.max(0, v) : 0.65,
                      }));
                    }}
                  />
                </div>
                <div>
                  <label className={labelCls}>
                    {lang === 'bn' ? 'কার্ড স্ক্রল রিভিল (সেকেন্ড)' : 'Scroll Card Reveal (sec)'}
                  </label>
                  <input
                    type="number"
                    min={0.05}
                    max={5}
                    step={0.05}
                    className={inputCls}
                    value={timings.scrollRevealSec}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      updateTimings((t) => ({
                        ...t,
                        scrollRevealSec: Number.isFinite(v) ? Math.max(0.05, v) : 0.7,
                      }));
                    }}
                  />
                </div>
                <div>
                  <label className={labelCls}>
                    {lang === 'bn' ? 'হেডলাইন অক্ষর এনিমেশন (সেকেন্ড)' : 'Headline Word Reveal (sec)'}
                  </label>
                  <input
                    type="number"
                    min={0.05}
                    max={5}
                    step={0.05}
                    className={inputCls}
                    value={timings.headlineWordSec}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      updateTimings((t) => ({
                        ...t,
                        headlineWordSec: Number.isFinite(v) ? Math.max(0.05, v) : 0.72,
                      }));
                    }}
                  />
                </div>
                <div>
                  <label className={labelCls}>
                    {lang === 'bn' ? 'স্কিল মার্কি লুপ (সেকেন্ড)' : 'Marquee Loop Speed (sec)'}
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={120}
                    step={1}
                    className={inputCls}
                    value={timings.marqueeSec}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      updateTimings((t) => ({
                        ...t,
                        marqueeSec: Number.isFinite(v) ? Math.max(5, v) : 34,
                      }));
                    }}
                  />
                </div>
              </div>

              <div className="border-t border-white/10 pt-3">
                <p className="text-xs font-semibold text-[#F4F6FB]">
                  {lang === 'bn'
                    ? 'প্রতিটি পেজের আলাদা এনিমেশন সময় (সেকেন্ড)'
                    : 'Individual Page Animation Durations (Seconds)'}
                </p>
                <div className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {pageRows.map((row) => {
                    const currentSec =
                      timings.perPageSec?.[row.key] ?? timings.pageTransitionSec;
                    return (
                      <div key={row.key}>
                        <label className={labelCls}>{row[lang]}</label>
                        <input
                          type="number"
                          min={0}
                          max={5}
                          step={0.1}
                          className={inputCls}
                          value={currentSec}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value);
                            updateTimings((t) => ({
                              ...t,
                              perPageSec: {
                                ...(t.perPageSec || {}),
                                [row.key]: Number.isFinite(v) ? Math.max(0, v) : 0.65,
                              },
                            }));
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Store Payment & Footer */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Store Payment Guide (English)</label>
            <input
              className={inputCls}
              value={draft.site.paymentInstructions?.en || ''}
              onChange={(e) =>
                mutateDraft((p) => {
                  p.site.paymentInstructions = {
                    en: e.target.value,
                    bn: p.site.paymentInstructions?.bn || '',
                  };
                  return p;
                })
              }
            />
          </div>
          <div>
            <label className={labelCls}>স্টোর পেমেন্ট নির্দেশিকা (বাংলা)</label>
            <input
              className={inputCls}
              value={draft.site.paymentInstructions?.bn || ''}
              onChange={(e) =>
                mutateDraft((p) => {
                  p.site.paymentInstructions = {
                    en: p.site.paymentInstructions?.en || '',
                    bn: e.target.value,
                  };
                  return p;
                })
              }
            />
          </div>
          <div>
            <label className={labelCls}>Footer Copyright (English)</label>
            <input
              className={inputCls}
              value={draft.site.footerNote?.en || ''}
              onChange={(e) =>
                mutateDraft((p) => {
                  p.site.footerNote = {
                    en: e.target.value,
                    bn: p.site.footerNote?.bn || '',
                  };
                  return p;
                })
              }
            />
          </div>
          <div>
            <label className={labelCls}>ফুটার কপিরাইট লেখা (বাংলা)</label>
            <input
              className={inputCls}
              value={draft.site.footerNote?.bn || ''}
              onChange={(e) =>
                mutateDraft((p) => {
                  p.site.footerNote = {
                    en: p.site.footerNote?.en || '',
                    bn: e.target.value,
                  };
                  return p;
                })
              }
            />
          </div>
        </div>

        {/* Profile Photo & Hero Background (og-image.png stays fixed & uneditable) */}
        <AdminImageField
          cfg={sessionCfg}
          lang={lang}
          label={lang === 'bn' ? 'প্রোফাইল ছবি' : 'Profile Photo'}
          currentPath={draft.site.photo}
          suggestedBaseName="profile"
          onChangePath={(nextPath) =>
            mutateDraft((p) => {
              p.site.photo = nextPath;
              return p;
            })
          }
          onError={(msg) => setBannerMsg({ type: 'err', text: msg })}
        />

        <AdminImageField
          cfg={sessionCfg}
          lang={lang}
          label={lang === 'bn' ? 'হিরো ব্যাকগ্রাউন্ড ছবি' : 'Hero Background Image'}
          currentPath={draft.site.heroBackground}
          suggestedBaseName="background"
          onChangePath={(nextPath) =>
            mutateDraft((p) => {
              p.site.heroBackground = nextPath;
              return p;
            })
          }
          onError={(msg) => setBannerMsg({ type: 'err', text: msg })}
        />
      </div>
    </div>
  );
};
