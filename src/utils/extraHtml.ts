export const STARTER_EXTRA_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Custom Page</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: #f8fafc;
      color: #0f172a;
      line-height: 1.65;
      padding: 2.5rem 1.25rem;
    }
    .card {
      max-width: 48rem;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 1rem;
      padding: 2rem;
      box-shadow: 0 4px 24px rgba(15, 23, 42, 0.05);
    }
    h1 {
      margin: 0 0 0.75rem;
      color: #071a4a;
      font-size: 1.875rem;
    }
    p { margin: 0 0 1rem; color: #334155; }
  </style>
</head>
<body>
  <main class="card">
    <h1>Custom Standalone Page</h1>
    <p>Paste any complete HTML file or edit this markup directly from Admin Studio.</p>
  </main>
</body>
</html>`;

export function stripHtmlExtension(slug: string): string {
  return slug.trim().replace(/\.html?$/i, '');
}

export function extractHtmlTitle(html: string): string {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match) return '';
  return match[1].replace(/\s+/g, ' ').trim();
}

function escapeHtmlAttr(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildExtraHtmlSrcDoc(rawHtml: string, fallbackTitle: string): string {
  const trimmed = (rawHtml || '').trim();
  if (/<!doctype\s+html|<html[\s>]/i.test(trimmed)) {
    return trimmed;
  }
  const safeTitle = escapeHtmlAttr(fallbackTitle || 'Standalone Page');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: #f8fafc;
      color: #0f172a;
      line-height: 1.65;
      padding: 2rem 1.25rem;
    }
    main {
      max-width: 56rem;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 1rem;
      padding: 2rem;
    }
  </style>
</head>
<body>
  <main>${trimmed}</main>
</body>
</html>`;
}

export async function readUploadedHtmlFile(file: File): Promise<{
  html: string;
  extractedTitle: string;
  baseName: string;
}> {
  const isHtmlName = /\.html?$/i.test(file.name);
  const isHtmlType = file.type === 'text/html' || file.type === 'application/xhtml+xml' || file.type === '';
  if (!isHtmlName && !isHtmlType) {
    throw new Error('শুধুমাত্র .html বা .htm ফাইল আপলোড করা যাবে।');
  }
  if (file.size > 1.5 * 1024 * 1024) {
    throw new Error('HTML ফাইল ১.৫MB-এর ছোট হতে হবে।');
  }
  const html = await file.text();
  const baseName = stripHtmlExtension(file.name) || 'custom-page';
  const extractedTitle = extractHtmlTitle(html) || baseName;
  return { html, extractedTitle, baseName };
}
