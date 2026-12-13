import React, { useEffect, useState } from 'react';
import { FileText, Mail, Moon, Sun } from 'lucide-react';
import { ExtraPagesData } from '../types/portfolio';
import { ResilientImage } from '../components/MotionPrimitives';
import { buildExtraHtmlSrcDoc, stripHtmlExtension } from '../utils/extraHtml';

interface ExtraPageViewProps {
  extraPages: ExtraPagesData;
  slug: string;
}

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderStructuredBody(body: string, isDark: boolean): React.ReactNode {
  const blocks = body.split(/\n\n+/);
  const hCls = isDark ? 'text-[#FFE08A]' : 'text-[#071A4A]';
  const pCls = isDark ? 'text-[#D8E1F5]' : 'text-[#1E293B]';

  return blocks.map((rawBlock, idx) => {
    const block = rawBlock.trim();
    if (!block) return null;

    if (block.startsWith('## ')) {
      return (
        <h2 key={idx} className={`font-display mt-8 text-2xl font-bold ${hCls}`}>
          {block.slice(3)}
        </h2>
      );
    }
    if (block.startsWith('### ')) {
      return (
        <h3 key={idx} className={`mt-6 text-lg font-semibold ${hCls}`}>
          {block.slice(4)}
        </h3>
      );
    }

    const lines = block.split('\n');
    const isList = lines.every((l) => l.trim().startsWith('- ') || l.trim().startsWith('* '));
    if (isList) {
      return (
        <ul key={idx} className={`mt-3 list-disc space-y-2 pl-6 text-base leading-relaxed ${pCls}`}>
          {lines.map((line, lIdx) => (
            <li key={lIdx}>{renderInlineBold(line.trim().slice(2))}</li>
          ))}
        </ul>
      );
    }

    return (
      <p key={idx} className={`mt-4 whitespace-pre-line text-base leading-relaxed ${pCls}`}>
        {renderInlineBold(block)}
      </p>
    );
  });
}

export const ExtraPageView: React.FC<ExtraPageViewProps> = ({ extraPages, slug }) => {
  const [darkTheme, setDarkTheme] = useState(false);

  const cleanTarget = stripHtmlExtension(decodeURIComponent(slug)).toLowerCase();
  const page = extraPages.pages.find((p) => {
    if (p.status !== 'published') return false;
    const candidate = stripHtmlExtension(p.slug).toLowerCase();
    return (
      candidate === cleanTarget ||
      candidate.replace(/\s+/g, '-') === cleanTarget.replace(/\s+/g, '-')
    );
  });

  useEffect(() => {
    if (page) {
      document.title = page.title || page.appName || 'Page';
    }
  }, [page]);

  if (!page) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 text-[#0F172A]">
        <div className="max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center shadow-xs">
          <FileText className="mx-auto h-10 w-10 text-[#64748B]" />
          <h1 className="font-display mt-3 text-2xl font-bold text-[#071A4A]">Document Not Found</h1>
          <p className="mt-2 text-sm text-[#475569]">
            The requested document could not be found or is no longer published.
          </p>
        </div>
      </div>
    );
  }

  if (page.format === 'html') {
    const srcDoc = buildExtraHtmlSrcDoc(page.body, page.title);
    return (
      <iframe
        title={page.title || 'Standalone HTML Page'}
        srcDoc={srcDoc}
        sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-top-navigation-by-user-activation allow-modals"
        className="block h-screen w-full border-0 bg-white"
      />
    );
  }

  const folderTrail: string[] = [];
  let cursorId: string | null | undefined = page.folderId;
  const seen = new Set<string>();
  while (cursorId && !seen.has(cursorId)) {
    seen.add(cursorId);
    const hit = extraPages.folders.find((f) => f.id === cursorId);
    if (!hit) break;
    folderTrail.unshift(hit.name);
    cursorId = hit.parentId;
  }
  const folderPathLabel = folderTrail.join(' / ');

  return (
    <div
      className={`min-h-screen transition-colors ${
        darkTheme ? 'bg-[#040C24] text-[#F4F6FB]' : 'bg-[#F8FAFC] text-[#0F172A]'
      }`}
    >
      {/* Standalone Official Document Header — Zero Portfolio Navigation */}
      <header
        className={`border-b px-4 py-4 sm:px-6 ${
          darkTheme ? 'border-white/10 bg-[#071A4A]' : 'border-[#E2E8F0] bg-white'
        }`}
      >
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs font-medium">
            <span className={darkTheme ? 'text-[#FFE08A]' : 'text-[#071A4A]'}>
              {page.appName || folderPathLabel || 'Official Document'}
            </span>
            {folderPathLabel && page.appName && (
              <>
                <span aria-hidden="true">·</span>
                <span className={darkTheme ? 'text-[#A9B7D6]' : 'text-[#64748B]'}>
                  {folderPathLabel}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setDarkTheme((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
              darkTheme
                ? 'border-white/15 bg-[#040C24] text-[#FFE08A]'
                : 'border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A]'
            }`}
          >
            {darkTheme ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span>{darkTheme ? 'Light Paper' : 'Navy Night'}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <article
          className={`rounded-2xl border p-6 sm:p-12 ${
            darkTheme ? 'border-white/10 bg-[#071A4A]' : 'border-[#E2E8F0] bg-white shadow-xs'
          }`}
        >
          {page.bannerImage && (
            <div className="mb-8 aspect-[16/7] w-full overflow-hidden rounded-xl">
              <ResilientImage
                src={page.bannerImage}
                alt={page.title}
                fallbackTitle={page.title}
                className="h-full w-full object-cover"
              />
            </div>
          )}

          <div
            className={`flex flex-wrap items-center gap-2 text-xs ${
              darkTheme ? 'text-[#A9B7D6]' : 'text-[#64748B]'
            }`}
          >
            {page.appName && <span>{page.appName}</span>}
            {page.appName && page.effectiveDate && <span aria-hidden="true">·</span>}
            {page.effectiveDate && (
              <span className="tabular-nums">Effective: {page.effectiveDate}</span>
            )}
          </div>

          <h1
            className={`font-display mt-2 text-3xl font-bold sm:text-5xl ${
              darkTheme ? 'text-[#F4F6FB]' : 'text-[#071A4A]'
            }`}
          >
            {page.title}
          </h1>

          <div
            className={`my-6 h-px w-full ${darkTheme ? 'bg-white/10' : 'bg-[#E2E8F0]'}`}
            aria-hidden="true"
          />

          <div>{renderStructuredBody(page.body, darkTheme)}</div>

          {page.contactEmail && (
            <div
              className={`mt-10 flex flex-wrap items-center justify-between gap-4 border-t pt-6 text-xs ${
                darkTheme ? 'border-white/10 text-[#A9B7D6]' : 'border-[#E2E8F0] text-[#64748B]'
              }`}
            >
              <span>Questions or support inquiries</span>
              <a
                href={`mailto:${page.contactEmail}`}
                className={`inline-flex items-center gap-1.5 font-semibold ${
                  darkTheme ? 'text-[#FFE08A]' : 'text-[#071A4A]'
                }`}
              >
                <Mail className="h-3.5 w-3.5" />
                <span>{page.contactEmail}</span>
              </a>
            </div>
          )}
        </article>
      </main>
    </div>
  );
};
