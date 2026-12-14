import React, { useEffect, useState } from 'react';
import { Clock, ShieldAlert, Trash2, X } from 'lucide-react';
import { Lang } from '../types/portfolio';

export interface DelayedDeleteButtonProps {
  lang: Lang;
  delaySeconds: number;
  targetTitle?: string;
  importanceLabel?: { en: string; bn: string };
  buttonLabel?: { en: string; bn: string };
  confirmLabel?: { en: string; bn: string };
  iconOnly?: boolean;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
  onConfirm: () => void;
}

export const DelayedDeleteButton: React.FC<DelayedDeleteButtonProps> = ({
  lang,
  delaySeconds,
  targetTitle,
  importanceLabel,
  buttonLabel,
  confirmLabel,
  iconOnly = false,
  disabled = false,
  className,
  ariaLabel,
  onConfirm,
}) => {
  const safeDelay = Math.min(30, Math.max(5, Math.round(delaySeconds)));
  const [armed, setArmed] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(safeDelay);

  useEffect(() => {
    if (!armed) return;
    setSecondsLeft(safeDelay);
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [armed, safeDelay]);

  const isBn = lang === 'bn';
  const elapsed = safeDelay - secondsLeft;
  const progressPct = Math.min(100, Math.round((elapsed / safeDelay) * 100));

  const tierText =
    importanceLabel?.[lang] ||
    (safeDelay >= 25
      ? isBn
        ? 'অতি গুরুত্বপূর্ণ আইটেম'
        : 'Critical Deletion'
      : safeDelay >= 15
        ? isBn
          ? 'গুরুত্বপূর্ণ কন্টেন্ট'
          : 'Important Content'
        : safeDelay >= 8
          ? isBn
            ? 'মাঝারি গুরুত্বের তথ্য'
            : 'Moderate Impact'
          : isBn
            ? 'সাধারণ আইটেম'
            : 'Standard Item');

  const triggerText = buttonLabel?.[lang] || (isBn ? 'মুছুন' : 'Delete');
  const finalConfirmText =
    confirmLabel?.[lang] || (isBn ? 'হ্যাঁ, এখনই মুছুন' : 'Yes, Delete Now');

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel || triggerText}
        onClick={() => setArmed(true)}
        className={
          className ||
          'inline-flex items-center justify-center gap-1 rounded border border-red-400/35 px-2.5 py-1 text-xs text-red-300 hover:bg-red-950/60 disabled:opacity-50 cursor-pointer'
        }
      >
        <Trash2 className="h-3.5 w-3.5 shrink-0" />
        {!iconOnly && <span>{triggerText}</span>}
      </button>

      {armed && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#040C24]/85 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-red-400/45 bg-[#071A4A] p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-400/35 bg-red-950/60 text-red-300">
                  <ShieldAlert className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#FFE08A]">
                    {tierText} · {safeDelay}s {isBn ? 'নিরাপত্তা বিরতি' : 'Safety Delay'}
                  </p>
                  <h3 className="font-display mt-0.5 text-base font-bold text-[#F4F6FB] break-words">
                    {isBn ? 'ডিলিট নিশ্চিতকরণ' : 'Confirm Deletion'}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setArmed(false)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-[#040C24] text-[#A9B7D6] hover:text-white cursor-pointer"
                aria-label={isBn ? 'বাতিল করুন' : 'Cancel'}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {targetTitle && (
              <div className="rounded-xl border border-white/10 bg-[#040C24]/80 px-3.5 py-2.5 text-xs text-[#F4F6FB] break-words">
                <span className="text-[#A9B7D6]">{isBn ? 'আইটেম: ' : 'Target: '}</span>
                <strong className="text-[#FFE08A]">{targetTitle}</strong>
              </div>
            )}

            <p className="text-xs leading-relaxed text-[#D8E1F5]">
              {secondsLeft > 0
                ? isBn
                  ? `ভুল করে মুছে ফেলা এড়াতে গুরুত্ব অনুযায়ী ${safeDelay} সেকেন্ড অপেক্ষা করতে হবে। আর ${secondsLeft} সেকেন্ড পর ডিলিট বাটনটি চালু হবে।`
                  : `To prevent accidental removal, please wait ${safeDelay} seconds based on this item's importance. Delete unlocks in ${secondsLeft}s.`
                : isBn
                  ? 'অপেক্ষার সময় শেষ হয়েছে। আপনি নিশ্চিত হলে এখন মুছে ফেলতে পারেন।'
                  : 'Safety countdown finished. You can now confirm permanent removal.'}
            </p>

            {/* Countdown Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="inline-flex items-center gap-1.5 text-[#A9B7D6]">
                  <Clock className="h-3.5 w-3.5 text-[#F5B614]" />
                  <span>{isBn ? 'বাকি সময়:' : 'Time left:'}</span>
                </span>
                <span
                  className={`font-bold tabular-nums ${
                    secondsLeft === 0 ? 'text-red-300' : 'text-[#FFE08A]'
                  }`}
                >
                  {secondsLeft}s
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#040C24]">
                <div
                  style={{ width: `${Math.max(4, progressPct)}%` }}
                  className={`h-full rounded-full transition-all duration-300 ${
                    secondsLeft === 0 ? 'bg-red-500' : 'bg-[#F5B614]'
                  }`}
                />
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setArmed(false)}
                className="min-h-[42px] rounded-xl border border-white/20 bg-[#040C24] px-4 py-2 text-xs font-semibold text-[#F4F6FB] hover:border-[#F5B614] cursor-pointer"
              >
                {isBn ? 'বাতিল করুন' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={secondsLeft > 0}
                onClick={() => {
                  setArmed(false);
                  onConfirm();
                }}
                className={`min-h-[42px] rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                  secondsLeft > 0
                    ? 'cursor-not-allowed border border-red-400/25 bg-red-950/40 text-red-200/60'
                    : 'cursor-pointer bg-red-600 text-white hover:bg-red-500'
                }`}
              >
                {secondsLeft > 0
                  ? isBn
                    ? `অপেক্ষা করুন (${secondsLeft}s)`
                    : `Wait (${secondsLeft}s)`
                  : finalConfirmText}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
