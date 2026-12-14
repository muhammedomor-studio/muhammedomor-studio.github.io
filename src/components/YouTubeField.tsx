import React from 'react';
import { CheckCircle2, PlayCircle, X } from 'lucide-react';
import { Lang } from '../types/portfolio';
import { extractYouTubeVideoId, getYouTubeThumbnailUrl } from './YouTubeEmbed';

interface YouTubeFieldProps {
  lang: Lang;
  value?: string;
  onChange: (nextVal: string) => void;
}

export const YouTubeField: React.FC<YouTubeFieldProps> = ({ lang, value = '', onChange }) => {
  const trimmed = value.trim();
  const videoId = extractYouTubeVideoId(trimmed);
  const thumb = getYouTubeThumbnailUrl(trimmed);

  return (
    <div className="rounded-xl border border-white/10 bg-[#040C24]/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-xs font-semibold text-[#FFE08A]">
          <PlayCircle className="h-4 w-4 text-[#F5B614]" />
          <span>
            {lang === 'bn'
              ? 'YouTube ভিডিও লিংক (ঐচ্ছিক — পোর্টফোলিওতে সরাসরি প্লেয়ার দেখাবে)'
              : 'YouTube Video Link (Optional — renders embedded player on site)'}
          </span>
        </label>
        {trimmed && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-[11px] text-[#A9B7D6] hover:text-white cursor-pointer"
          >
            <X className="h-3 w-3" />
            <span>{lang === 'bn' ? 'মুছুন' : 'Clear'}</span>
          </button>
        )}
      </div>

      <input
        type="url"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="https://www.youtube.com/watch?v=... অথবা https://youtu.be/..."
        className="mt-2 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#071A4A] px-3.5 py-2 text-sm text-[#F4F6FB] placeholder:text-[#A9B7D6]/50 focus:border-[#F5B614] focus:outline-none"
      />

      {trimmed && videoId ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-3 rounded-lg border border-emerald-500/30 bg-emerald-950/35 p-2.5">
          {thumb && (
            <img
              src={thumb}
              alt="YouTube thumbnail"
              className="h-12 w-20 shrink-0 rounded object-cover"
            />
          )}
          <div className="min-w-0 flex-1 text-xs">
            <p className="flex items-center gap-1.5 font-semibold text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {lang === 'bn' ? 'সঠিক YouTube ভিডিও শনাক্ত হয়েছে' : 'Valid YouTube Video Detected'}
              </span>
            </p>
            <p className="mt-0.5 truncate font-mono text-[11px] text-[#A9B7D6]">
              ID: {videoId} · {lang === 'bn' ? 'কভার ছবি না দিলে অটো থাম্বনেইল ব্যবহার হবে' : 'Auto thumbnail fallback active'}
            </p>
          </div>
        </div>
      ) : trimmed ? (
        <p className="mt-2 text-xs text-amber-300">
          {lang === 'bn'
            ? 'YouTube লিংকটি সঠিক নয় — watch?v=, youtu.be/ অথবা shorts/ লিংক দিন।'
            : 'Invalid YouTube link — paste a watch?v=, youtu.be/, or shorts/ URL.'}
        </p>
      ) : null}
    </div>
  );
};
