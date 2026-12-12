import React, { useState } from 'react';
import { ExternalLink, Mail, MessageCircle } from 'lucide-react';
import { Lang, SiteConfig } from '../types/portfolio';
import { UI_TEXT } from '../utils/i18n';
import {
  IslamicDivider,
  ResilientImage,
  ScrollReveal,
  StaggeredHeadline,
} from '../components/MotionPrimitives';

interface AboutPageProps {
  site: SiteConfig;
  lang: Lang;
}

export const AboutPage: React.FC<AboutPageProps> = ({ site, lang }) => {
  const t = UI_TEXT[lang].about;
  const anim = site.animationLevel;

  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <p className="text-xs font-semibold tracking-wider text-[#F5B614]">{t.title}</p>
          <h1
            className="font-display mt-2 text-4xl font-bold leading-tight text-[#F4F6FB] sm:text-5xl"
            style={{ textWrap: 'balance' }}
          >
            <StaggeredHeadline text={site.about.headline[lang]} animationLevel={anim} />
          </h1>

          <div className="mt-6 space-y-5 text-base leading-relaxed text-[#D8E1F5]">
            {site.about.paragraphs.map((p, idx) => (
              <p key={idx}>{p[lang]}</p>
            ))}
          </div>

          {/* Core Facts */}
          <div className="mt-8 grid grid-cols-1 gap-4 border-t border-white/10 pt-6 sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-[#071A4A]/70 p-4">
              <p className="text-xs text-[#A9B7D6]">{t.factsFocus}</p>
              <p className="mt-1 text-sm font-medium text-[#F4F6FB]">{site.about.focus[lang]}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#071A4A]/70 p-4">
              <p className="text-xs text-[#A9B7D6]">{t.factsLocation}</p>
              <p className="mt-1 text-sm font-medium text-[#F4F6FB]">{site.about.location[lang]}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#071A4A]/70 p-4">
              <p className="text-xs text-[#A9B7D6]">{t.factsAvailability}</p>
              <p className="mt-1 text-sm font-medium text-[#F4F6FB]">{site.about.availability[lang]}</p>
            </div>
          </div>
        </div>

        {/* Right Portrait & Quote Card */}
        <div className="lg:col-span-5">
          <div className="overflow-hidden rounded-2xl border border-[#F5B614]/35 bg-[#071A4A]">
            <div className="aspect-[4/4.2] w-full">
              <ResilientImage
                src={site.photo}
                alt={site.name}
                fallbackTitle={site.name}
                className="h-full w-full object-cover object-top"
              />
            </div>
            <div className="p-6 text-center">
              <p className="font-arabic text-xl text-[#FFE08A]" dir="rtl" lang="ar">
                {site.bismillahQuote.arabic}
              </p>
              <p className="mt-2 text-sm text-[#A9B7D6]">{site.bismillahQuote[lang]}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Skills */}
      <div className="mt-14">
        <IslamicDivider />
        <h2 className="font-display mt-10 text-3xl font-bold text-[#F4F6FB]">{t.skillsTitle}</h2>
        <div className="mt-5 flex flex-wrap gap-3">
          {site.skills.map((skill) => (
            <span
              key={skill}
              className="rounded-lg border border-white/12 bg-[#071A4A] px-4 py-2 text-sm font-medium text-[#F4F6FB]"
            >
              {skill}
            </span>
          ))}
        </div>
      </div>

      {/* Timeline */}
      {site.timeline.length > 0 && (
        <div className="mt-14">
          <h2 className="font-display text-3xl font-bold text-[#F4F6FB]">{t.timelineTitle}</h2>
          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
            {site.timeline.map((item, idx) => (
              <ScrollReveal key={item.id} delayMs={idx * 70} animationLevel={anim}>
                <div className="h-full rounded-xl border border-white/10 bg-[#071A4A]/70 p-6">
                  <span className="text-sm font-bold tabular-nums text-[#F5B614]">{item.year}</span>
                  <h3 className="mt-2 text-lg font-semibold text-[#F4F6FB]">{item.title[lang]}</h3>
                  <p className="mt-2 text-sm text-[#A9B7D6]">{item.description[lang]}</p>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

interface ContactPageProps {
  site: SiteConfig;
  lang: Lang;
}

export const ContactPage: React.FC<ContactPageProps> = ({ site, lang }) => {
  const t = UI_TEXT[lang].contact;
  const [senderName, setSenderName] = useState('');
  const [message, setMessage] = useState('');

  const cleanWa = site.whatsapp.replace(/[^0-9]/g, '');
  const composedText = [
    senderName.trim() ? `From: ${senderName.trim()}` : '',
    message.trim(),
  ]
    .filter(Boolean)
    .join('\n\n');

  const channels = [
    site.email
      ? {
          label: 'Email',
          value: site.email,
          href: `mailto:${site.email}`,
        }
      : null,
    cleanWa
      ? {
          label: 'WhatsApp',
          value: `+${cleanWa}`,
          href: `https://wa.me/${cleanWa}`,
        }
      : null,
    site.github
      ? {
          label: 'GitHub',
          value: site.github.replace(/^https?:\/\//, ''),
          href: site.github,
        }
      : null,
    site.linkedin
      ? {
          label: 'LinkedIn',
          value: site.linkedin.replace(/^https?:\/\//, ''),
          href: site.linkedin,
        }
      : null,
    site.youtube
      ? {
          label: 'YouTube',
          value: site.youtube.replace(/^https?:\/\//, ''),
          href: site.youtube,
        }
      : null,
  ].filter((c): c is { label: string; value: string; href: string } => Boolean(c));

  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <div className="max-w-2xl">
        <h1 className="font-display text-4xl font-bold text-[#F4F6FB] sm:text-5xl">
          <StaggeredHeadline text={t.title} animationLevel={site.animationLevel} />
        </h1>
        <p className="mt-3 text-base text-[#A9B7D6]">{t.subtitle}</p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Direct Channels */}
        <div className="space-y-4 lg:col-span-5">
          <h2 className="text-sm font-semibold text-[#FFE08A]">{t.directChannels}</h2>
          {channels.map((ch) => (
            <a
              key={ch.label}
              href={ch.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#071A4A]/80 p-4 transition-colors hover:border-[#F5B614]/50"
            >
              <div className="min-w-0">
                <p className="text-xs text-[#FFE08A]">{ch.label}</p>
                <p className="truncate text-sm font-medium text-[#F4F6FB]">{ch.value}</p>
              </div>
              <ExternalLink className="h-4 w-4 text-[#A9B7D6] shrink-0" />
            </a>
          ))}
        </div>

        {/* Quick Composer */}
        <div className="rounded-2xl border border-white/10 bg-[#071A4A]/80 p-6 sm:p-8 lg:col-span-7">
          <h2 className="font-display text-2xl font-bold text-[#F4F6FB]">{t.quickComposer}</h2>

          <div className="mt-5 space-y-4">
            <div>
              <label className="block text-xs text-[#A9B7D6]" htmlFor="contact-name">
                {t.yourName}
              </label>
              <input
                id="contact-name"
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder={t.namePlaceholder}
                className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#040C24] px-4 py-2.5 text-sm text-[#F4F6FB] placeholder:text-[#A9B7D6]/60 focus:border-[#F5B614] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-[#A9B7D6]" htmlFor="contact-msg">
                {t.yourMessage}
              </label>
              <textarea
                id="contact-msg"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t.msgPlaceholder}
                className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#040C24] px-4 py-2.5 text-sm text-[#F4F6FB] placeholder:text-[#A9B7D6]/60 focus:border-[#F5B614] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              {cleanWa && (
                <a
                  href={`https://wa.me/${cleanWa}?text=${encodeURIComponent(
                    composedText || 'Assalamu Alaikum!'
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#F5B614] px-5 py-2.5 text-sm font-semibold text-[#040C24] hover:bg-[#FFE08A]"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>{t.sendWhatsapp}</span>
                </a>
              )}

              {site.email && (
                <a
                  href={`mailto:${site.email}?subject=${encodeURIComponent(
                    senderName ? `Message from ${senderName}` : 'Portfolio Inquiry'
                  )}&body=${encodeURIComponent(composedText)}`}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-5 py-2.5 text-sm font-semibold text-[#F4F6FB] hover:border-[#F5B614] hover:text-[#F5B614]"
                >
                  <Mail className="h-4 w-4" />
                  <span>{t.sendEmail}</span>
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
