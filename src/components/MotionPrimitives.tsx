import React, { useEffect, useRef, useState } from 'react';
import { AnimationLevel, BilingualText, Lang, SalamSettings } from '../types/portfolio';
import { UI_TEXT } from '../utils/i18n';
import { assetUrl, rawGithubAssetUrl } from '../utils/paths';

interface SalamSplashProps {
  salam: SalamSettings;
  lang: Lang;
  onComplete: () => void;
}

export const SalamSplash: React.FC<SalamSplashProps> = ({ salam, lang, onComplete }) => {
  const [phase, setPhase] = useState<'active' | 'curtain'>('active');
  const [typedLength, setTypedLength] = useState(0);
  const [progress, setProgress] = useState(0);
  const subtitle = lang === 'bn' ? salam.bengaliText : salam.englishText;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    setTypedLength(0);
    setProgress(0);
    const totalMs = Math.max(500, salam.durationMs);

    const stepMs = Math.max(16, Math.floor(1100 / Math.max(1, subtitle.length)));
    const typer = window.setInterval(() => {
      setTypedLength((prev) => {
        if (prev >= subtitle.length) {
          window.clearInterval(typer);
          return prev;
        }
        return prev + 1;
      });
    }, stepMs);

    const progStart = performance.now();
    let rafId = 0;
    const tick = (now: number) => {
      const pct = Math.min(100, ((now - progStart) / totalMs) * 100);
      setProgress(pct);
      if (pct < 100) rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    const curtainTimer = window.setTimeout(() => {
      setPhase('curtain');
    }, totalMs);

    const doneTimer = window.setTimeout(() => {
      onCompleteRef.current();
    }, totalMs + 750);

    return () => {
      window.clearInterval(typer);
      cancelAnimationFrame(rafId);
      window.clearTimeout(curtainTimer);
      window.clearTimeout(doneTimer);
    };
  }, [salam.durationMs, subtitle]);

  const handleEnter = () => {
    if (phase === 'curtain') return;
    setPhase('curtain');
    window.setTimeout(() => onCompleteRef.current(), 700);
  };

  const isCurtain = phase === 'curtain';

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center overflow-hidden ${
        isCurtain ? 'pointer-events-none' : ''
      }`}
      role="dialog"
      aria-label="Islamic Greeting"
    >
      {/* Parting Left & Right Royal Navy Architectural Curtain Panels */}
      <div
        aria-hidden="true"
        className={`islamic-lattice absolute inset-y-0 left-0 w-1/2 border-r border-[#F5B614]/30 bg-[#040C24] transition-transform duration-700 ease-[cubic-bezier(0.77,0,0.175,1)] ${
          isCurtain ? '-translate-x-full' : 'translate-x-0'
        }`}
      />
      <div
        aria-hidden="true"
        className={`islamic-lattice absolute inset-y-0 right-0 w-1/2 border-l border-[#F5B614]/30 bg-[#040C24] transition-transform duration-700 ease-[cubic-bezier(0.77,0,0.175,1)] ${
          isCurtain ? 'translate-x-full' : 'translate-x-0'
        }`}
      />

      {/* Ambient Royal Aura */}
      <div
        aria-hidden="true"
        className={`animate-aura pointer-events-none absolute h-[420px] w-[420px] rounded-full transition-opacity duration-500 ${
          isCurtain ? 'opacity-0' : 'opacity-100'
        }`}
        style={{
          background:
            'radial-gradient(circle, rgba(245,182,20,0.16) 0%, rgba(31,79,214,0.22) 45%, transparent 72%)',
        }}
      />

      {/* Center Ceremonial Content */}
      <div
        className={`relative z-10 flex max-w-2xl flex-col items-center px-6 text-center transition-all duration-500 ${
          isCurtain ? 'scale-95 opacity-0' : 'scale-100 opacity-100'
        }`}
      >
        {/* Self-Drawing Islamic 12-Point Geometric Star Emblem */}
        <div className="relative mb-8 flex h-28 w-28 items-center justify-center">
          <svg
            viewBox="0 0 120 120"
            className="animate-slow-spin h-28 w-28 text-[#F5B614]/55"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            aria-hidden="true"
          >
            <rect x="24" y="24" width="72" height="72" className="animate-svg-draw" />
            <rect
              x="24"
              y="24"
              width="72"
              height="72"
              transform="rotate(30 60 60)"
              className="animate-svg-draw"
            />
            <rect
              x="24"
              y="24"
              width="72"
              height="72"
              transform="rotate(60 60 60)"
              className="animate-svg-draw"
            />
            <circle cx="60" cy="60" r="52" strokeDasharray="4 5" />
          </svg>
          <svg
            viewBox="0 0 64 64"
            className="absolute h-11 w-11 text-[#F5B614]"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path d="M38 14a18 18 0 1 0 12 31 15 15 0 0 1-12-31Z" fill="currentColor" fillOpacity="0.2" />
            <path d="M44 18l1.6 3.5L49 23l-3.4 1.5L44 28l-1.6-3.5L39 23l3.4-1.5Z" fill="currentColor" />
          </svg>
        </div>

        {/* Arabic Calligraphy */}
        <p
          className="font-arabic animate-calligraphy text-3xl leading-relaxed text-[#FFE08A] drop-shadow-[0_4px_24px_rgba(245,182,20,0.28)] sm:text-5xl"
          dir="rtl"
          lang="ar"
        >
          {salam.arabicText}
        </p>

        {/* Gold Ornamental Divider */}
        <div className="my-6 flex items-center gap-3">
          <span className="h-px w-16 bg-gradient-to-r from-transparent to-[#F5B614]" />
          <span className="h-2 w-2 rotate-45 border border-[#F5B614]" />
          <span className="h-px w-16 bg-gradient-to-l from-transparent to-[#F5B614]" />
        </div>

        {/* Primary Greeting Line */}
        <p className="min-h-[3.2rem] max-w-xl text-base font-medium tracking-wide text-[#F4F6FB] sm:text-xl">
          <span>{subtitle.slice(0, typedLength)}</span>
          <span className="ml-0.5 inline-block h-5 w-0.5 align-middle bg-[#F5B614] animate-pulse" />
        </p>

        {lang === 'en' && salam.bengaliText && (
          <p className="mt-1.5 text-sm text-[#A9B7D6] animate-page-enter" style={{ animationDelay: '350ms' }}>
            {salam.bengaliText}
          </p>
        )}

        {/* Progress Track + Enter Trigger */}
        <div className="mt-8 w-44 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-0.5 bg-gradient-to-r from-[#F5B614] to-[#FFE08A] transition-none"
            style={{ width: `${progress}%` }}
          />
        </div>

        <button
          type="button"
          onClick={handleEnter}
          className="mt-6 rounded-lg border border-[#F5B614]/45 bg-[#071A4A]/90 px-7 py-2.5 text-sm font-semibold text-[#FFE08A] transition-all hover:-translate-y-0.5 hover:bg-[#F5B614] hover:text-[#040C24] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {UI_TEXT[lang].common.enterSite}
        </button>
      </div>
    </div>
  );
};

interface PageTransitionProps {
  routeKey: string;
  animationLevel: AnimationLevel;
  durationSec?: number;
  children: React.ReactNode;
}

export const PageTransition: React.FC<PageTransitionProps> = ({
  routeKey,
  animationLevel,
  durationSec,
  children,
}) => {
  if (animationLevel === 'off' || (durationSec !== undefined && durationSec <= 0)) {
    return <div key={routeKey}>{children}</div>;
  }

  return (
    <div key={routeKey} className="relative">
      {animationLevel === 'rich' && (
        <>
          <div
            aria-hidden="true"
            className="animate-page-veil pointer-events-none fixed inset-0 z-30 bg-gradient-to-b from-[#071A4A] via-[#040C24]/90 to-transparent"
          />
          <div
            aria-hidden="true"
            className="animate-sweep-line pointer-events-none fixed left-0 right-0 top-16 z-40 h-[2px] bg-gradient-to-r from-[#F5B614]/25 via-[#F5B614] to-transparent"
          />
        </>
      )}
      <div className="animate-page-enter">{children}</div>
    </div>
  );
};

interface StaggeredHeadlineProps {
  text: string;
  className?: string;
  animationLevel: AnimationLevel;
}

export const StaggeredHeadline: React.FC<StaggeredHeadlineProps> = ({
  text,
  className = '',
  animationLevel,
}) => {
  const words = text.split(' ');
  if (animationLevel === 'off') {
    return <span className={className}>{text}</span>;
  }
  return (
    <span className={className}>
      {words.map((word, idx) => (
        <span
          key={`${word}-${idx}`}
          className="inline-block overflow-hidden align-bottom"
          style={{ marginRight: idx === words.length - 1 ? 0 : '0.26em' }}
        >
          <span
            className="inline-block animate-word-mask"
            style={{
              animationDelay: `${idx * (animationLevel === 'rich' ? 75 : 35)}ms`,
            }}
          >
            {word}
          </span>
        </span>
      ))}
    </span>
  );
};

interface KineticRoleRotatorProps {
  roles: BilingualText[];
  lang: Lang;
  animationLevel: AnimationLevel;
  intervalSec?: number;
}

export const KineticRoleRotator: React.FC<KineticRoleRotatorProps> = ({
  roles,
  lang,
  animationLevel,
  intervalSec = 3.1,
}) => {
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (roles.length <= 1 || animationLevel === 'off') return;
    const intervalMs = Math.max(500, Math.round(intervalSec * 1000));
    const timer = window.setInterval(() => {
      setVisible(false);
      window.setTimeout(() => {
        setIndex((prev) => (prev + 1) % roles.length);
        setVisible(true);
      }, 260);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [roles.length, animationLevel, intervalSec]);

  const current = roles[index % Math.max(1, roles.length)]?.[lang] || '';

  return (
    <span
      className={`inline-block font-semibold tracking-wide text-[#FFE08A] transition-all duration-300 ${
        visible ? 'opacity-100 translate-y-0 filter-none' : 'opacity-0 translate-y-2 blur-[2px]'
      }`}
    >
      {current}
    </span>
  );
};

interface ScrollRevealProps {
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
  animationLevel: AnimationLevel;
}

export const ScrollReveal: React.FC<ScrollRevealProps> = ({
  children,
  delayMs = 0,
  className = '',
  animationLevel,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [shown, setShown] = useState(animationLevel === 'off');

  useEffect(() => {
    if (animationLevel === 'off') {
      setShown(true);
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShown(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setShown(true);
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 }
    );
    obs.observe(el);
    const fallback = window.setTimeout(() => setShown(true), 600);
    return () => {
      obs.disconnect();
      window.clearTimeout(fallback);
    };
  }, [animationLevel]);

  return (
    <div
      ref={ref}
      className={`${className} transition-all ease-[cubic-bezier(0.22,1,0.36,1)] ${
        shown ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-6 scale-[0.98]'
      }`}
      style={{
        transitionDelay: `${delayMs}ms`,
        transitionDuration: 'var(--anim-scroll-dur, 0.7s)',
      }}
    >
      {children}
    </div>
  );
};

interface AnimatedCounterProps {
  value: number;
  animationLevel: AnimationLevel;
}

export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({ value, animationLevel }) => {
  const [display, setDisplay] = useState(animationLevel === 'off' ? value : 0);

  useEffect(() => {
    if (animationLevel === 'off') {
      setDisplay(value);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const duration = 750;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(eased * value));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, animationLevel]);

  return <>{display}</>;
};

export const IslamicDivider: React.FC = () => (
  <div className="my-2 flex items-center justify-center gap-4" aria-hidden="true">
    <div className="h-px flex-1 bg-gradient-to-r from-transparent to-[#F5B614]/35" />
    <svg viewBox="0 0 32 32" className="h-5 w-5 text-[#F5B614]/75" fill="none" stroke="currentColor" strokeWidth="1.4">
      <rect x="7" y="7" width="18" height="18" />
      <rect x="7" y="7" width="18" height="18" transform="rotate(45 16 16)" />
      <circle cx="16" cy="16" r="3" fill="currentColor" />
    </svg>
    <div className="h-px flex-1 bg-gradient-to-l from-transparent to-[#F5B614]/35" />
  </div>
);

interface MarqueeRibbonProps {
  items: string[];
  animationLevel: AnimationLevel;
}

export const EditorialMarquee: React.FC<MarqueeRibbonProps> = ({ items, animationLevel }) => {
  const repeated = [...items, ...items, ...items, ...items];
  return (
    <div className="overflow-hidden border-y border-white/10 bg-[#071A4A]/65 py-3 select-none" aria-hidden="true">
      <div className={animationLevel === 'rich' ? 'animate-marquee flex items-center gap-8' : 'flex flex-wrap justify-center gap-8'}>
        {(animationLevel === 'rich' ? repeated : items).map((label, idx) => (
          <span key={`${label}-${idx}`} className="flex items-center gap-8 text-xs tracking-widest text-[#FFE08A]/75 whitespace-nowrap">
            <span>{label}</span>
            <span className="text-[#F5B614]/50">✦</span>
          </span>
        ))}
      </div>
    </div>
  );
};

interface ResilientImageProps {
  src?: string;
  alt: string;
  fallbackTitle: string;
  className?: string;
}

export const ResilientImage: React.FC<ResilientImageProps> = ({
  src,
  alt,
  fallbackTitle,
  className = '',
}) => {
  const [stage, setStage] = useState<'primary' | 'raw' | 'failed'>('primary');

  useEffect(() => {
    setStage('primary');
  }, [src]);

  if (!src || stage === 'failed') {
    return (
      <div
        className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#071A4A] via-[#0D286B] to-[#040C24] ${className}`}
      >
        <div className="islamic-lattice absolute inset-0 opacity-75" />
        <div className="relative z-10 flex flex-col items-center px-4 text-center">
          <span className="font-display text-4xl font-bold text-[#F5B614]">
            {fallbackTitle.trim().charAt(0).toUpperCase() || 'O'}
          </span>
          <span className="mt-1 line-clamp-1 text-xs text-[#A9B7D6]">{fallbackTitle}</span>
        </div>
      </div>
    );
  }

  const primaryUrl = assetUrl(src);
  const rawUrl = rawGithubAssetUrl(src);
  const resolvedSrc = stage === 'raw' ? rawUrl : primaryUrl;

  const handleError = () => {
    if (stage === 'primary' && rawUrl && rawUrl !== primaryUrl) {
      setStage('raw');
    } else {
      setStage('failed');
    }
  };

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={handleError}
      className={className}
    />
  );
};

export const ScrollProgressBar: React.FC<{ animationLevel: AnimationLevel }> = ({
  animationLevel,
}) => {
  const [ratio, setRatio] = useState(0);

  useEffect(() => {
    if (animationLevel === 'off') return;
    let raf = 0;
    const update = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const pct = max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0;
      setRatio(pct);
    };
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
    };
  }, [animationLevel]);

  if (animationLevel === 'off') return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed left-0 right-0 top-0 z-50 h-[2px] bg-transparent"
    >
      <div
        className="h-full bg-gradient-to-r from-[#F5B614] via-[#FFE08A] to-[#F5B614] transition-[width] duration-75"
        style={{ width: `${ratio}%` }}
      />
    </div>
  );
};

interface SpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  animationLevel: AnimationLevel;
  onClick?: () => void;
}

export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  children,
  className = '',
  animationLevel,
  onClick,
}) => {
  const [pos, setPos] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (animationLevel !== 'rich') return;
    const rect = e.currentTarget.getBoundingClientRect();
    setPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    });
  };

  return (
    <div
      onClick={onClick}
      onMouseMove={handleMove}
      onMouseLeave={() => setPos((prev) => ({ ...prev, active: false }))}
      className={`relative overflow-hidden ${className}`}
    >
      {animationLevel === 'rich' && pos.active && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-px rounded-[inherit] transition-opacity duration-300"
          style={{
            background: `radial-gradient(280px circle at ${pos.x}px ${pos.y}px, rgba(245, 182, 20, 0.14), transparent 70%)`,
          }}
        />
      )}
      {children}
    </div>
  );
};

