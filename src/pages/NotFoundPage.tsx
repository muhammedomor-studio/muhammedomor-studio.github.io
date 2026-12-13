import React from 'react';
import { ArrowLeft, Compass, Home, Search } from 'lucide-react';
import { Lang } from '../types/portfolio';
import { IslamicDivider } from '../components/MotionPrimitives';

interface NotFoundPageProps {
  lang: Lang;
  attemptedPath?: string;
  onNavigate: (path: string) => void;
  onOpenSearch: () => void;
}

export const NotFoundPage: React.FC<NotFoundPageProps> = ({
  lang,
  attemptedPath,
  onNavigate,
  onOpenSearch,
}) => {
  const isBn = lang === 'bn';

  return (
    <div className="relative overflow-hidden py-16 sm:py-24">
      <div className="islamic-lattice pointer-events-none absolute inset-0 opacity-45" />
      <div className="relative mx-auto max-w-2xl px-4 text-center sm:px-6">
        <div className="rounded-3xl border border-[#F5B614]/35 bg-[#071A4A]/90 p-8 shadow-2xl sm:p-12">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#F5B614]/40 bg-[#040C24] text-[#F5B614]">
            <Compass className="h-7 w-7" />
          </div>

          <p className="font-display mt-5 text-6xl font-bold tracking-tight tabular-nums text-[#F5B614] sm:text-7xl">
            404
          </p>

          <h1
            className="font-display mt-3 text-3xl font-bold text-[#F4F6FB] sm:text-4xl"
            style={{ textWrap: 'balance' }}
          >
            {isBn ? 'দুঃখিত, এই পৃষ্ঠাটি পাওয়া যায়নি' : 'Page Not Found'}
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-[#A9B7D6] sm:text-base">
            {isBn
              ? 'আপনি যে লিংকটি খুলেছেন তা সরানো হয়েছে, ভুল লেখা হয়েছে অথবা বর্তমানে আর উপলব্ধ নেই।'
              : 'The link you opened may have been moved, mistyped, or is no longer published.'}
          </p>

          {attemptedPath && (
            <p className="mt-4 inline-block max-w-full truncate rounded-lg border border-white/10 bg-[#040C24] px-3.5 py-1.5 font-mono text-xs text-[#FFE08A]">
              {attemptedPath}
            </p>
          )}

          <div className="my-8">
            <IslamicDivider />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#F5B614] px-6 py-2.5 text-sm font-semibold text-[#040C24] transition-colors hover:bg-[#FFE08A] cursor-pointer"
            >
              <Home className="h-4 w-4" />
              <span>{isBn ? 'মূল পাতায় ফিরুন' : 'Return Home'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenSearch}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#F5B614]/45 bg-[#040C24] px-5 py-2.5 text-sm font-medium text-[#FFE08A] transition-colors hover:bg-[#0B2158] cursor-pointer"
            >
              <Search className="h-4 w-4" />
              <span>{isBn ? 'দ্রুত খুঁজুন' : 'Quick Search'}</span>
            </button>

            <button
              type="button"
              onClick={() => window.history.back()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 px-5 py-2.5 text-sm font-medium text-[#D8E1F5] transition-colors hover:border-white/35 hover:text-[#F4F6FB] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{isBn ? 'পেছনে যান' : 'Go Back'}</span>
            </button>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-6 border-t border-white/10 pt-6 text-xs text-[#A9B7D6]">
            <button
              type="button"
              onClick={() => onNavigate('/projects')}
              className="hover:text-[#F5B614] cursor-pointer"
            >
              {isBn ? 'প্রজেক্টসমূহ' : 'Projects'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/writings')}
              className="hover:text-[#F5B614] cursor-pointer"
            >
              {isBn ? 'গল্প ও কবিতা' : 'Writings'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/store')}
              className="hover:text-[#F5B614] cursor-pointer"
            >
              {isBn ? 'স্টোর' : 'Store'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/contact')}
              className="hover:text-[#F5B614] cursor-pointer"
            >
              {isBn ? 'যোগাযোগ' : 'Contact'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
