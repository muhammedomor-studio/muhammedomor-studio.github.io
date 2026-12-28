// Private Cloudflare Worker backend for App Store (MiniAppStoreBD).
// Features:
//  - Zero-temp-storage direct APK upload streaming to GitHub draft Releases (with PK\x03\x04 integrity & SHA-256)
//  - 100%-completed download streaming proxy with deduplicated server-side count & daily analytics
//  - Full Telegram Developer Bot (safe 1-time code linking via permanent numeric Telegram ID)
//  - Instant Telegram Admin Alerts with 1-tap Approve / Hold / Reject / Ban / Maintenance Kill-Switch
//  - Auto-broadcast newly approved apps to a public Telegram Channel (optional)
//  - 2-minute Cron: 5–7 min auto-approve, publish draft releases, delete rejected/banned releases & tags, link health check

const ADMIN_EMAIL = 'muhammedomor.dev@gmail.com';
const PKG_REGEX = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/;
const MAX_APK_BYTES = 520 * 1024 * 1024; // 520 MiB total (500 MB+ split into <=45 MiB chunks, max 12 parts)
const MAX_SINGLE_CHUNK_BYTES = 95 * 1024 * 1024; // Safe ceiling under Cloudflare Workers 100 MiB ingress cap
const MAX_TG_FILE_BYTES = 20 * 1024 * 1024; // Telegram Bot API download cap
const DEFAULT_BLOCKED_KEYWORDS = [
  'gambling', 'betting', 'casino', '1xbet', 'melbet', 'mostbet', 'teen patti',
  'poker', 'slot machine', 'porn', 'xxx', 'hentai', 'nsfw', 'sex chat', 'adult video', '18+',
  'জুয়া', 'বেটিং', 'ক্যাসিনো', 'পর্ন', 'অ্যাডাল্ট',
];

function detectBlockedKeyword(fields, blockedKeywords = DEFAULT_BLOCKED_KEYWORDS) {
  const haystack = fields.map((f) => String(f || '').toLowerCase()).join(' ');
  const list = Array.isArray(blockedKeywords) && blockedKeywords.length ? blockedKeywords : DEFAULT_BLOCKED_KEYWORDS;
  for (const raw of list) {
    const kw = String(raw || '').trim().toLowerCase();
    if (kw.length >= 2 && haystack.includes(kw)) return kw;
  }
  return null;
}

let cachedSaToken = { token: '', exp: 0 };

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    try {
      if (url.pathname === '/health' || url.pathname === '/') {
        return json({ ok: true, service: 'miniappstorebd-worker', version: '2.0.0' }, 200, request, env);
      }
      if (url.pathname === '/upload-apk' && request.method === 'POST') {
        return await handleUploadApk(request, env, ctx);
      }
      if (url.pathname === '/upload-apk/init' && request.method === 'POST') {
        return await handleUploadApkInit(request, env);
      }
      if (url.pathname === '/upload-apk/chunk' && request.method === 'POST') {
        return await handleUploadApkChunk(request, env);
      }
      if (url.pathname === '/upload-apk/complete' && request.method === 'POST') {
        return await handleUploadApkComplete(request, env);
      }
      if (url.pathname === '/upload-apk/status' && request.method === 'GET') {
        return await handleUploadApkStatus(request, env);
      }
      if (url.pathname === '/upload-apk/abort' && request.method === 'POST') {
        return await handleUploadApkAbort(request, env);
      }
      if (url.pathname.startsWith('/download/') && (request.method === 'GET' || request.method === 'HEAD')) {
        const pkg = decodeURIComponent(url.pathname.slice('/download/'.length)).trim().toLowerCase();
        return await handleDownloadApk(request, env, ctx, pkg);
      }
      if (url.pathname === '/stats/dev' && request.method === 'GET') {
        return await handleDevStats(request, env);
      }
      if (url.pathname.startsWith('/stats/app/') && request.method === 'GET') {
        const pkg = decodeURIComponent(url.pathname.slice('/stats/app/'.length)).trim().toLowerCase();
        return await handleAppStats(request, env, pkg);
      }
      if (url.pathname.startsWith('/media/store/') && (request.method === 'GET' || request.method === 'HEAD')) {
        return await handleStoreMedia(request, env, url.pathname);
      }
      if (url.pathname.startsWith('/media/app/') && (request.method === 'GET' || request.method === 'HEAD')) {
        return await handleAppMedia(request, env, url.pathname);
      }
      if (url.pathname.startsWith('/media/dev/') && (request.method === 'GET' || request.method === 'HEAD')) {
        return await handleDevMedia(request, env, url.pathname);
      }
      if ((url.pathname === '/og/store' || url.pathname === '/og/store/') && (request.method === 'GET' || request.method === 'HEAD')) {
        return await handleDynamicStoreOg(request, env, url.origin, `${url.origin}/og/store`);
      }
      if (url.pathname.startsWith('/og/app/') && (request.method === 'GET' || request.method === 'HEAD')) {
        const pkg = decodeURIComponent(url.pathname.slice('/og/app/'.length)).replace(/\/+$/, '').trim().toLowerCase();
        return await handleDynamicAppOg(request, env, url.origin, `${url.origin}/og/app/${encodeURIComponent(pkg)}`, pkg);
      }
      if (url.pathname.startsWith('/og/dev/') && (request.method === 'GET' || request.method === 'HEAD')) {
        const devId = decodeURIComponent(url.pathname.slice('/og/dev/'.length)).replace(/\/+$/, '').trim().toLowerCase();
        return await handleDynamicDevOg(request, env, url.origin, `${url.origin}/og/dev/${encodeURIComponent(devId)}`, devId);
      }
      if (url.pathname === '/apps/delete' && request.method === 'POST') {
        return await handleDeleteApp(request, env);
      }
      if (url.pathname === '/notify' && request.method === 'POST') {
        return await handleNotify(request, env);
      }
      if (url.pathname === '/telegram/webhook' && request.method === 'POST') {
        return await handleTelegramWebhook(request, env, ctx);
      }
      return json({ error: 'Not found' }, 404, request, env);
    } catch (err) {
      console.error('Worker error:', err);
      const code = Number(err?.status) >= 400 && Number(err?.status) < 600 ? Number(err.status) : 500;
      return json({ error: err?.message || 'Internal worker error' }, code, request, env);
    }
  },

  async scheduled(_event, env, ctx) {
    ctx.waitUntil(runCronTasks(env));
  },
};

// ============================================================
// CORS & HTTP Helpers
// ============================================================
function corsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowedList = String(env.ALLOWED_ORIGINS || 'https://omor.is-a.dev').split(',').map((s) => s.trim()).filter(Boolean);
  const ok = !origin
    || allowedList.includes(origin)
    || /^https:\/\/[a-z0-9-]+\.run\.app$/i.test(origin);
  return {
    'Access-Control-Allow-Origin': ok ? (origin || '*') : allowedList[0],
    'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, Range, If-Range, X-Pkg, X-Version, X-File-Size, X-Sha256, X-Release-Id, X-Part-Index, X-Asset-Prefix, X-Part-Count, X-Total-Size',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Content-Disposition, Accept-Ranges, ETag',
    'Vary': 'Origin',
  };
}

function json(data, status = 200, request = null, env = {}, extraHeaders = null) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8' };
  if (request) Object.assign(headers, corsHeaders(request, env));
  if (extraHeaders && typeof extraHeaders === 'object') Object.assign(headers, extraHeaders);
  return new Response(JSON.stringify(data), { status, headers });
}

function isSafeHttpsUrl(raw) {
  try {
    const u = new URL(String(raw || ''));
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.local')) return false;
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(h)) return false;
    return true;
  } catch {
    return false;
  }
}

function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (!n || n <= 0) return '0 MB';
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function isValidApkMagic(buf) {
  const u8 = new Uint8Array(buf);
  return u8.length >= 4 && u8[0] === 0x50 && u8[1] === 0x4b && u8[2] === 0x03 && u8[3] === 0x04;
}

async function sha256Hex(input) {
  const data = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const hash = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function escapeHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function slugTag(pkg, version) {
  const safePkg = String(pkg).toLowerCase().replace(/[^a-z0-9._-]/g, '');
  const safeVer = String(version || '1.0.0').replace(/[^a-zA-Z0-9._-]/g, '');
  return `${safePkg}-v${safeVer}-${Date.now().toString(36)}`;
}

// ============================================================
// Firebase Auth & Service Account OAuth2 (WebCrypto RS256)
// ============================================================
async function verifyFirebaseIdToken(request, env) {
  const authHdr = request.headers.get('Authorization') || '';
  const m = authHdr.match(/^Bearer\s+(.+)$/i);
  if (!m) throw new Error('Missing Authorization token.');
  const apiKey = env.FIREBASE_WEB_API_KEY;
  if (!apiKey) throw new Error('FIREBASE_WEB_API_KEY is not configured.');

  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: m[1] }),
  });
  if (!res.ok) throw new Error('Invalid or expired sign-in token.');
  const data = await res.json();
  const user = data?.users?.[0];
  if (!user?.localId || !user.emailVerified) {
    throw new Error('Verified Google account required.');
  }
  return {
    uid: user.localId,
    email: String(user.email || '').toLowerCase(),
    displayName: user.displayName || '',
    isAdmin: String(user.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase(),
  };
}

function pemToArrayBuffer(pem) {
  const clean = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const bin = atob(clean);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf.buffer;
}

function base64Url(input) {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function getAccessToken(env) {
  const now = Math.floor(Date.now() / 1000);
  if (cachedSaToken.token && cachedSaToken.exp > now + 60) return cachedSaToken.token;
  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON) throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON secret is missing.');
  const sa = typeof env.FIREBASE_SERVICE_ACCOUNT_JSON === 'string'
    ? JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON)
    : env.FIREBASE_SERVICE_ACCOUNT_JSON;

  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64Url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = `${header}.${claim}`;

  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(sa.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
  const jwt = `${unsigned}.${base64Url(sig)}`;

  const tokRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
  });
  if (!tokRes.ok) throw new Error(`Google OAuth token failed: HTTP ${tokRes.status}`);
  const tokData = await tokRes.json();
  cachedSaToken = { token: tokData.access_token, exp: now + Number(tokData.expires_in || 3500) };
  return cachedSaToken.token;
}

// ============================================================
// Firestore REST API Helpers
// ============================================================
function fsBase(env) {
  const project = env.FIREBASE_PROJECT_ID || 'miniappstorebd';
  return `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
}

function toFsVal(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (val instanceof Date) return { timestampValue: val.toISOString() };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) return { arrayValue: { values: val.map(toFsVal) } };
  if (typeof val === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) fields[k] = toFsVal(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFsVal(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue?.values || []).map(fromFsVal);
  if ('mapValue' in v) {
    const obj = {};
    for (const [k, sv] of Object.entries(v.mapValue?.fields || {})) obj[k] = fromFsVal(sv);
    return obj;
  }
  return null;
}

function decodeDoc(doc) {
  if (!doc?.name) return null;
  const out = { _id: doc.name.split('/').pop() };
  for (const [k, v] of Object.entries(doc.fields || {})) out[k] = fromFsVal(v);
  return out;
}

async function fsGet(env, path) {
  const token = await getAccessToken(env);
  const res = await fetch(`${fsBase(env)}/${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Firestore GET ${path} failed (${res.status})`);
  return decodeDoc(await res.json());
}

async function fsList(env, colPath, pageSize = 200) {
  const token = await getAccessToken(env);
  const res = await fetch(`${fsBase(env)}/${colPath}?pageSize=${pageSize}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Firestore LIST ${colPath} failed (${res.status})`);
  const data = await res.json();
  return (data.documents || []).map(decodeDoc).filter(Boolean);
}

async function fsPatch(env, path, fieldsObj) {
  const token = await getAccessToken(env);
  const keys = Object.keys(fieldsObj);
  const mask = keys.map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&');
  const fields = {};
  for (const k of keys) fields[k] = toFsVal(fieldsObj[k]);
  const res = await fetch(`${fsBase(env)}/${path}?${mask}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
  });
  if (!res.ok) throw new Error(`Firestore PATCH ${path} failed (${res.status}): ${await res.text()}`);
  return decodeDoc(await res.json());
}

async function fsDelete(env, path) {
  const token = await getAccessToken(env);
  const res = await fetch(`${fsBase(env)}/${path}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.ok || res.status === 404;
}

async function fsIncrement(env, path, fieldPath, delta = 1) {
  const token = await getAccessToken(env);
  const project = env.FIREBASE_PROJECT_ID || 'miniappstorebd';
  const docName = `projects/${project}/databases/(default)/documents/${path}`;
  const res = await fetch(`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents:commit`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      writes: [{
        transform: {
          document: docName,
          fieldTransforms: [{ fieldPath, increment: { integerValue: String(delta) } }],
        },
      }],
    }),
  });
  if (!res.ok) console.error('fsIncrement error:', res.status, await res.text());
}

// ============================================================
// GitHub Releases API Helpers (Zero Temp Storage)
// ============================================================
function ghHeaders(env, contentType = 'application/json') {
  return {
    Authorization: `Bearer ${env.GITHUB_PAT}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'MiniAppStoreBD-Worker/1.0',
    ...(contentType ? { 'Content-Type': contentType } : {}),
  };
}

async function recordUploadRelease(env, { releaseId, releaseTag, pkg, ownerId, assetPrefix, partCount = 1, totalSize = 0, draft = true }) {
  if (!releaseId) return;
  await fsPatch(env, `upload_releases/${releaseId}`, {
    releaseId: Number(releaseId),
    releaseTag: String(releaseTag || '').slice(0, 160),
    packageName: String(pkg || '').toLowerCase().slice(0, 120),
    ownerId: String(ownerId || '').slice(0, 128),
    assetPrefix: String(assetPrefix || '').slice(0, 200),
    partCount: Number(partCount || 1),
    totalSize: Number(totalSize || 0),
    draft: Boolean(draft),
    createdAt: new Date(),
  });
}

async function verifyReleaseOwnership(env, releaseId, pkg, user = null, expectedOwnerId = '') {
  if (!releaseId || releaseId <= 0) return null;
  const rec = await fsGet(env, `upload_releases/${releaseId}`).catch(() => null);
  if (rec) {
    if (pkg && rec.packageName && rec.packageName !== String(pkg).toLowerCase()) {
      throw Object.assign(new Error('Release does not belong to this package.'), { status: 403 });
    }
    if (user && !user.isAdmin && rec.ownerId && rec.ownerId !== user.uid) {
      throw Object.assign(new Error('Release does not belong to your account.'), { status: 403 });
    }
    if (expectedOwnerId && rec.ownerId && rec.ownerId !== expectedOwnerId) {
      throw Object.assign(new Error('Release ownership mismatch.'), { status: 403 });
    }
    return rec;
  }
  // If no upload_releases record exists (e.g. legacy draft), fall back to admin-only / package body check
  if (user && !user.isAdmin) {
    throw Object.assign(new Error('Unverified upload release session.'), { status: 403 });
  }
  return null;
}

async function createReleaseAndUploadApk(env, { pkg, version, ownerId = '', apkStream, contentLength, draft = true }) {
  if (!env.GITHUB_PAT) throw new Error('GITHUB_PAT secret is missing on Worker.');
  const repo = env.GITHUB_REPO || 'muhammedomor-studio/appstore';
  const tag = slugTag(pkg, version);
  const assetName = `${pkg}-v${String(version).replace(/[^a-zA-Z0-9._-]/g, '')}.apk`;

  const relRes = await fetch(`https://api.github.com/repos/${repo}/releases`, {
    method: 'POST',
    headers: ghHeaders(env),
    body: JSON.stringify({
      tag_name: tag,
      name: `${pkg} v${version}`,
      body: `${draft ? 'Pending review' : 'Published release'} | pkg:${pkg} | owner:${ownerId || 'system'}`,
      draft,
      prerelease: false,
    }),
  });
  if (!relRes.ok) throw new Error(`Release create failed (HTTP ${relRes.status}): ${await relRes.text()}`);
  const rel = await relRes.json();

  const uploadUrl = String(rel.upload_url || '').replace(/\{.*$/, '') + `?name=${encodeURIComponent(assetName)}`;
  const upHeaders = ghHeaders(env, 'application/vnd.android.package-archive');
  if (contentLength > 0) upHeaders['Content-Length'] = String(contentLength);

  const upRes = await fetch(uploadUrl, {
    method: 'POST',
    headers: upHeaders,
    body: apkStream,
    duplex: 'half',
  });
  if (!upRes.ok) {
    await deleteReleaseAndTag(env, rel.id, tag).catch(() => {});
    throw new Error(`APK asset upload failed (HTTP ${upRes.status})`);
  }
  const asset = await upRes.json();
  const releaseId = Number(rel.id || 0);
  if (releaseId > 0) {
    const recPayload = {
      releaseId,
      releaseTag: tag,
      pkg,
      ownerId,
      assetPrefix: assetName,
      partCount: 1,
      totalSize: Number(contentLength || 0),
      draft,
    };
    try {
      await recordUploadRelease(env, recPayload);
    } catch (firstErr) {
      console.error('recordUploadRelease attempt 1 failed:', firstErr?.message || firstErr);
      try {
        await recordUploadRelease(env, recPayload);
      } catch (secondErr) {
        console.error('recordUploadRelease attempt 2 failed:', secondErr?.message || secondErr);
        await deleteReleaseAndTag(env, releaseId, tag).catch(() => {});
        throw new Error('Could not register uploaded APK release. Please try again.');
      }
    }
  }
  return {
    releaseId,
    releaseTag: tag,
    downloadUrl: asset.browser_download_url || '',
    assetName,
  };
}

async function publishDraftRelease(env, releaseId, pkg, version, expectedOwnerId = '') {
  if (!releaseId || !env.GITHUB_PAT) return null;
  const repo = env.GITHUB_REPO || 'muhammedomor-studio/appstore';
  // Verify release belongs to pkg (and expectedOwnerId when provided) before publishing!
  const rec = await fsGet(env, `upload_releases/${releaseId}`).catch(() => null);
  if (rec) {
    if (pkg && rec.packageName && rec.packageName !== String(pkg).toLowerCase()) return null;
    if (expectedOwnerId && rec.ownerId && rec.ownerId !== expectedOwnerId) return null;
  }
  const checkRes = await fetch(`https://api.github.com/repos/${repo}/releases/${releaseId}`, {
    headers: ghHeaders(env),
  });
  if (!checkRes.ok) return null;
  const current = await checkRes.json();
  const bodyStr = String(current.body || '');
  const tagStr = String(current.tag_name || '').toLowerCase();
  const pkgLow = String(pkg || '').toLowerCase();
  if (!rec && pkgLow && !tagStr.startsWith(`${pkgLow}-`) && !bodyStr.includes(`pkg:${pkgLow}`)) {
    return null;
  }
  if (!current.draft) {
    const existingApk = (current.assets || []).find((a) => /\.apk\.part0$/i.test(a.name))
      || (current.assets || []).find((a) => /\.apk$/i.test(a.name));
    return existingApk?.browser_download_url || null;
  }
  const res = await fetch(`https://api.github.com/repos/${repo}/releases/${releaseId}`, {
    method: 'PATCH',
    headers: ghHeaders(env),
    body: JSON.stringify({ draft: false, body: `Published release for ${pkg} v${version} | pkg:${pkgLow}` }),
  });
  if (!res.ok) return null;
  const rel = await res.json();
  await fsPatch(env, `upload_releases/${releaseId}`, { draft: false }).catch(() => {});
  const apk = (rel.assets || []).find((a) => /\.apk\.part0$/i.test(a.name))
    || (rel.assets || []).find((a) => /\.apk$/i.test(a.name));
  return apk?.browser_download_url || null;
}

async function deleteReleaseAndTag(env, releaseId, releaseTag, pkg = '') {
  if (!env.GITHUB_PAT) return false;
  const repo = env.GITHUB_REPO || 'muhammedomor-studio/appstore';
  if (releaseId > 0) {
    const rec = await fsGet(env, `upload_releases/${releaseId}`).catch(() => null);
    if (rec && pkg && rec.packageName && rec.packageName !== String(pkg).toLowerCase()) {
      return false;
    }
    await fetch(`https://api.github.com/repos/${repo}/releases/${releaseId}`, {
      method: 'DELETE',
      headers: ghHeaders(env),
    }).catch(() => {});
    await fsDelete(env, `upload_releases/${releaseId}`).catch(() => {});
  }
  if (releaseTag) {
    await fetch(`https://api.github.com/repos/${repo}/git/refs/tags/${encodeURIComponent(releaseTag)}`, {
      method: 'DELETE',
      headers: ghHeaders(env),
    }).catch(() => {});
  }
  return true;
}

// ============================================================
// Endpoint: POST /apps/delete (Owner or Admin permanent delete)
// ============================================================
async function handleDeleteApp(request, env) {
  const user = await verifyFirebaseIdToken(request, env);
  const body = await request.json().catch(() => ({}));
  const pkg = String(body?.packageName || '').trim().toLowerCase();
  if (!PKG_REGEX.test(pkg)) return json({ error: 'Invalid Android package name.' }, 400, request, env);

  const app = await fsGet(env, `apps/${pkg}`);
  if (!app) return json({ ok: true, alreadyDeleted: true, packageName: pkg }, 200, request, env);

  if (!user.isAdmin && app.ownerId !== user.uid) {
    return json({ error: 'Forbidden: you do not own this app.' }, 403, request, env);
  }
  if (!user.isAdmin && app.status === 'banned') {
    return json({ error: 'Banned apps cannot be deleted.' }, 403, request, env);
  }

  // Delete subcollections first (media, versions) and collect release tags to clean up
  const mediaList = await fsList(env, `apps/${pkg}/media`, 100).catch(() => []);
  const verList = await fsList(env, `apps/${pkg}/versions`, 100).catch(() => []);
  const tagsToDelete = new Set();
  const safePkgPrefix = `${pkg}-`;
  if (app.releaseTag && String(app.releaseTag).toLowerCase().startsWith(safePkgPrefix)) {
    tagsToDelete.add(String(app.releaseTag));
  }
  if (app.previousReleaseTag && String(app.previousReleaseTag).toLowerCase().startsWith(safePkgPrefix)) {
    tagsToDelete.add(String(app.previousReleaseTag));
  }
  for (const v of verList) {
    if (v.releaseTag && String(v.releaseTag).toLowerCase().startsWith(safePkgPrefix)) {
      tagsToDelete.add(String(v.releaseTag));
    }
  }

  const primaryReleaseId = Number(app.releaseId || 0);
  const primaryReleaseTag = String(app.releaseTag || '');
  if (primaryReleaseId > 0 || (primaryReleaseTag && primaryReleaseTag.toLowerCase().startsWith(safePkgPrefix))) {
    await deleteReleaseAndTag(env, primaryReleaseId, primaryReleaseTag, pkg).catch(() => {});
    tagsToDelete.delete(primaryReleaseTag);
  }
  for (const tag of tagsToDelete) {
    await deleteReleaseAndTag(env, 0, tag, pkg).catch(() => {});
  }

  for (const m of mediaList) {
    await fsDelete(env, `apps/${pkg}/media/${m._id}`).catch(() => {});
  }
  for (const v of verList) {
    await fsDelete(env, `apps/${pkg}/versions/${v._id}`).catch(() => {});
  }
  await fsDelete(env, `apps/${pkg}`);

  return json({ ok: true, deleted: true, packageName: pkg }, 200, request, env);
}

// ============================================================
// Endpoint: POST /upload-apk (Zero-RAM Streaming!)
// ============================================================
async function handleUploadApk(request, env) {
  const user = await verifyFirebaseIdToken(request, env);
  const pkg = String(request.headers.get('X-Pkg') || '').trim().toLowerCase();
  const version = String(request.headers.get('X-Version') || '1.0.0').trim().slice(0, 32);
  if (!PKG_REGEX.test(pkg)) return json({ error: 'Invalid Android package name.' }, 400, request, env);

  // Verify developer exists & is not banned
  const dev = await fsGet(env, `developers/${user.uid}`);
  if (!user.isAdmin && (!dev || dev.banned)) {
    return json({ error: 'Valid developer account required.' }, 403, request, env);
  }
  const banned = await fsGet(env, `banned_packages/${pkg}`);
  if (banned) return json({ error: 'This package name is permanently banned.' }, 403, request, env);
  const existingApp = await fsGet(env, `apps/${pkg}`);
  if (!user.isAdmin && existingApp?.ownerId && existingApp.ownerId !== user.uid) {
    return json({ error: 'This package name belongs to another developer.' }, 403, request, env);
  }

  const declaredSize = Number(request.headers.get('X-File-Size') || request.headers.get('Content-Length') || 0);
  if (!declaredSize || declaredSize <= 0) {
    return json({ error: 'Missing APK file size header.' }, 400, request, env);
  }
  if (declaredSize > MAX_SINGLE_CHUNK_BYTES) {
    return json({
      error: 'Single-stream uploads support up to 90 MB. Use chunked upload for APKs up to 500 MB.',
    }, 413, request, env);
  }
  if (!request.body) return json({ error: 'Empty APK body.' }, 400, request, env);

  const clientSha = String(request.headers.get('X-Sha256') || '').trim().toLowerCase();
  const sha256 = /^[a-f0-9]{64}$/.test(clientSha) ? clientSha : '';

  // Zero-RAM streaming: inspect first 4 bytes (PK\x03\x04) via reader, then pipe directly to GitHub Release
  const reader = request.body.getReader();
  const firstRead = await reader.read();
  if (firstRead.done || !firstRead.value || firstRead.value.byteLength < 4) {
    return json({ error: 'Invalid or empty APK file.' }, 400, request, env);
  }
  const firstChunk = firstRead.value;
  if (firstChunk[0] !== 0x50 || firstChunk[1] !== 0x4b || firstChunk[2] !== 0x03 || firstChunk[3] !== 0x04) {
    reader.cancel().catch(() => {});
    return json({ error: 'File is not a valid Android APK (invalid archive header).' }, 400, request, env);
  }

  let totalBytes = firstChunk.byteLength;
  const { readable, writable } = typeof FixedLengthStream === 'function'
    ? new FixedLengthStream(declaredSize)
    : new TransformStream();

  const pumpPromise = (async () => {
    const writer = writable.getWriter();
    try {
      await writer.write(firstChunk);
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value.byteLength;
        if (totalBytes > MAX_SINGLE_CHUNK_BYTES) {
          await writer.abort(new Error('APK exceeded single-stream limit.'));
          return;
        }
        await writer.write(value);
      }
      await writer.close();
    } catch (err) {
      await writer.abort(err).catch(() => {});
    }
  })();

  const [uploaded] = await Promise.all([
    createReleaseAndUploadApk(env, {
      pkg,
      version,
      ownerId: user.uid,
      apkStream: readable,
      contentLength: declaredSize,
      draft: true,
    }),
    pumpPromise,
  ]);

  return json({
    ok: true,
    downloadUrl: uploaded.downloadUrl,
    releaseTag: uploaded.releaseTag,
    releaseId: uploaded.releaseId,
    sha256,
    size: formatBytes(declaredSize),
    byteSize: declaredSize,
  }, 200, request, env);
}

// ============================================================
// Chunked Split-Part APK Upload (up to 520 MB via <=45 MB zero-RAM streams)
// ============================================================
async function requireValidUploader(request, env, pkg) {
  const user = await verifyFirebaseIdToken(request, env);
  if (!PKG_REGEX.test(pkg)) throw Object.assign(new Error('Invalid Android package name.'), { status: 400 });
  const dev = await fsGet(env, `developers/${user.uid}`);
  if (!user.isAdmin && (!dev || dev.banned)) {
    throw Object.assign(new Error('Valid developer account required.'), { status: 403 });
  }
  const banned = await fsGet(env, `banned_packages/${pkg}`);
  if (banned) throw Object.assign(new Error('This package name is permanently banned.'), { status: 403 });
  const existingApp = await fsGet(env, `apps/${pkg}`);
  if (!user.isAdmin && existingApp?.ownerId && existingApp.ownerId !== user.uid) {
    throw Object.assign(new Error('This package name belongs to another developer.'), { status: 403 });
  }
  return user;
}

async function handleUploadApkInit(request, env) {
  const body = await request.json().catch(() => ({}));
  const pkg = String(body.packageName || '').trim().toLowerCase();
  const version = String(body.version || '1.0.0').trim().slice(0, 32);
  const totalSize = Number(body.totalSize || 0);
  const partCount = Number(body.partCount || 0);

  const user = await requireValidUploader(request, env, pkg);
  if (!env.GITHUB_PAT) return json({ error: 'GITHUB_PAT secret is missing on Worker.' }, 500, request, env);
  if (!Number.isFinite(totalSize) || totalSize <= 0) {
    return json({ error: 'Invalid total APK size.' }, 400, request, env);
  }
  if (totalSize > MAX_APK_BYTES) {
    return json({ error: 'Direct upload supports APKs up to 500 MB. For larger APKs, paste a direct https:// APK URL.' }, 413, request, env);
  }
  if (!Number.isInteger(partCount) || partCount < 1 || partCount > 12) {
    return json({ error: 'Invalid chunk count.' }, 400, request, env);
  }

  const repo = env.GITHUB_REPO || 'muhammedomor-studio/appstore';
  const tag = slugTag(pkg, version);
  const assetPrefix = `${pkg}-v${String(version).replace(/[^a-zA-Z0-9._-]/g, '')}.apk`;

  const relRes = await fetch(`https://api.github.com/repos/${repo}/releases`, {
    method: 'POST',
    headers: ghHeaders(env),
    body: JSON.stringify({
      tag_name: tag,
      name: `${pkg} v${version}`,
      body: `Pending review (${partCount} parts, ${formatBytes(totalSize)}) | pkg:${pkg} | owner:${user.uid}`,
      draft: true,
      prerelease: false,
    }),
  });
  if (!relRes.ok) {
    return json({ error: `Release init failed (HTTP ${relRes.status}).` }, 502, request, env);
  }
  const rel = await relRes.json();
  const releaseId = Number(rel.id || 0);
  await recordUploadRelease(env, {
    releaseId,
    releaseTag: tag,
    pkg,
    ownerId: user.uid,
    assetPrefix,
    partCount,
    totalSize,
    draft: true,
  });
  return json({
    ok: true,
    releaseId,
    releaseTag: tag,
    assetPrefix,
  }, 200, request, env);
}

async function handleUploadApkStatus(request, env) {
  const url = new URL(request.url);
  const pkg = String(url.searchParams.get('pkg') || '').trim().toLowerCase();
  const releaseId = Number(url.searchParams.get('releaseId') || 0);
  const user = await requireValidUploader(request, env, pkg);
  if (!Number.isInteger(releaseId) || releaseId <= 0) {
    return json({ error: 'Invalid releaseId.' }, 400, request, env);
  }
  const rec = await verifyReleaseOwnership(env, releaseId, pkg, user);
  const repo = env.GITHUB_REPO || 'muhammedomor-studio/appstore';
  const relRes = await fetch(`https://api.github.com/repos/${repo}/releases/${releaseId}`, {
    headers: ghHeaders(env),
  });
  if (!relRes.ok) return json({ ok: false, exists: false, uploadedParts: [] }, 200, request, env);
  const rel = await relRes.json();
  if (!rel.draft) return json({ ok: false, exists: false, uploadedParts: [] }, 200, request, env);
  const prefix = String(rec?.assetPrefix || '');
  const uploadedParts = [];
  for (const a of rel.assets || []) {
    const m = String(a.name || '').match(/\.apk\.part(\d+)$/i);
    if (m && (!prefix || String(a.name || '').startsWith(prefix)) && Number(a.size || 0) > 0) {
      uploadedParts.push({ index: Number(m[1]), size: Number(a.size || 0) });
    }
  }
  return json({
    ok: true,
    exists: true,
    releaseId,
    releaseTag: rec?.releaseTag || rel.tag_name || '',
    assetPrefix: prefix,
    uploadedParts,
  }, 200, request, env);
}

async function handleUploadApkChunk(request, env) {
  const pkg = String(request.headers.get('X-Pkg') || '').trim().toLowerCase();
  const releaseId = Number(request.headers.get('X-Release-Id') || 0);
  const partIndex = Number(request.headers.get('X-Part-Index') || -1);
  const assetPrefix = String(request.headers.get('X-Asset-Prefix') || '').trim();
  const chunkSize = Number(request.headers.get('X-File-Size') || request.headers.get('Content-Length') || 0);

  const user = await requireValidUploader(request, env, pkg);
  if (!env.GITHUB_PAT) return json({ error: 'GITHUB_PAT secret is missing on Worker.' }, 500, request, env);
  if (!Number.isInteger(releaseId) || releaseId <= 0) return json({ error: 'Invalid releaseId.' }, 400, request, env);
  if (!Number.isInteger(partIndex) || partIndex < 0 || partIndex > 11) return json({ error: 'Invalid part index.' }, 400, request, env);
  if (!/^[a-z0-9._-]+\.apk$/i.test(assetPrefix)) return json({ error: 'Invalid asset prefix.' }, 400, request, env);
  if (!chunkSize || chunkSize <= 0 || chunkSize > MAX_SINGLE_CHUNK_BYTES) {
    return json({ error: 'Invalid chunk size.' }, 400, request, env);
  }
  if (!request.body) return json({ error: 'Empty chunk body.' }, 400, request, env);

  const rec = await verifyReleaseOwnership(env, releaseId, pkg, user);
  if (rec?.assetPrefix && rec.assetPrefix !== assetPrefix) {
    return json({ error: 'Asset prefix mismatch.' }, 403, request, env);
  }

  const repo = env.GITHUB_REPO || 'muhammedomor-studio/appstore';
  const relInfoRes = await fetch(`https://api.github.com/repos/${repo}/releases/${releaseId}`, {
    headers: ghHeaders(env),
  });
  if (!relInfoRes.ok) return json({ error: `Release lookup failed (HTTP ${relInfoRes.status}).` }, 404, request, env);
  const rel = await relInfoRes.json();
  if (!rel.draft) return json({ error: 'Cannot upload chunks to a published release.' }, 409, request, env);

  const assetName = `${assetPrefix}.part${partIndex}`;
  // Delete existing asset with same name if this is a retry of a failed chunk
  const existingAsset = (rel.assets || []).find((a) => a.name === assetName);
  if (existingAsset?.id) {
    await fetch(`https://api.github.com/repos/${repo}/releases/assets/${existingAsset.id}`, {
      method: 'DELETE',
      headers: ghHeaders(env),
    }).catch(() => {});
  }

  const reader = request.body.getReader();
  const firstRead = await reader.read();
  if (firstRead.done || !firstRead.value || firstRead.value.byteLength < 4) {
    return json({ error: 'Empty APK chunk.' }, 400, request, env);
  }
  const firstChunk = firstRead.value;
  if (partIndex === 0 && (firstChunk[0] !== 0x50 || firstChunk[1] !== 0x4b || firstChunk[2] !== 0x03 || firstChunk[3] !== 0x04)) {
    reader.cancel().catch(() => {});
    return json({ error: 'File is not a valid Android APK (invalid archive header).' }, 400, request, env);
  }

  let received = firstChunk.byteLength;
  const { readable, writable } = typeof FixedLengthStream === 'function'
    ? new FixedLengthStream(chunkSize)
    : new TransformStream();

  const pumpPromise = (async () => {
    const writer = writable.getWriter();
    try {
      await writer.write(firstChunk);
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        received += value.byteLength;
        if (received > MAX_SINGLE_CHUNK_BYTES) {
          await writer.abort(new Error('Chunk exceeded limit.'));
          return;
        }
        await writer.write(value);
      }
      await writer.close();
    } catch (err) {
      await writer.abort(err).catch(() => {});
    }
  })();

  const uploadUrl = String(rel.upload_url || '').replace(/\{.*$/, '') + `?name=${encodeURIComponent(assetName)}`;
  const upHeaders = ghHeaders(env, 'application/octet-stream');
  upHeaders['Content-Length'] = String(chunkSize);

  const [upRes] = await Promise.all([
    fetch(uploadUrl, {
      method: 'POST',
      headers: upHeaders,
      body: readable,
      duplex: 'half',
    }),
    pumpPromise,
  ]);

  if (!upRes.ok) {
    return json({ error: `Chunk ${partIndex + 1} upload failed (HTTP ${upRes.status}).` }, 502, request, env);
  }
  const asset = await upRes.json();
  return json({
    ok: true,
    partIndex,
    assetName,
    byteSize: Number(asset.size || chunkSize),
  }, 200, request, env);
}

async function handleUploadApkComplete(request, env) {
  const body = await request.json().catch(() => ({}));
  const pkg = String(body.packageName || '').trim().toLowerCase();
  const releaseId = Number(body.releaseId || 0);
  const releaseTag = String(body.releaseTag || '').trim();
  const assetPrefix = String(body.assetPrefix || '').trim();
  const partCount = Number(body.partCount || 0);
  const sha256 = /^[a-f0-9]{64}$/i.test(String(body.sha256 || '')) ? String(body.sha256).toLowerCase() : '';

  const user = await requireValidUploader(request, env, pkg);
  if (!releaseId || !partCount || !/^[a-z0-9._-]+\.apk$/i.test(assetPrefix)) {
    return json({ error: 'Invalid completion payload.' }, 400, request, env);
  }
  const rec = await verifyReleaseOwnership(env, releaseId, pkg, user);
  if (rec?.assetPrefix && rec.assetPrefix !== assetPrefix) {
    return json({ error: 'Asset prefix mismatch.' }, 403, request, env);
  }

  const repo = env.GITHUB_REPO || 'muhammedomor-studio/appstore';
  const relRes = await fetch(`https://api.github.com/repos/${repo}/releases/${releaseId}`, {
    headers: ghHeaders(env),
  });
  if (!relRes.ok) return json({ error: `Release lookup failed (HTTP ${relRes.status}).` }, 404, request, env);
  const rel = await relRes.json();
  const assets = rel.assets || [];

  let totalBytes = 0;
  let part0 = null;
  for (let i = 0; i < partCount; i++) {
    const a = assets.find((x) => x.name === `${assetPrefix}.part${i}`);
    if (!a) {
      return json({ error: `Missing chunk ${i + 1}/${partCount}. Please retry.` }, 409, request, env);
    }
    if (i === 0) part0 = a;
    totalBytes += Number(a.size || 0);
  }
  if (!part0?.browser_download_url) {
    return json({ error: 'Primary APK part URL missing.' }, 502, request, env);
  }
  return json({
    ok: true,
    downloadUrl: part0.browser_download_url,
    releaseTag: releaseTag || rec?.releaseTag || rel.tag_name || '',
    releaseId,
    sha256,
    size: formatBytes(totalBytes),
    byteSize: totalBytes,
    parts: partCount,
  }, 200, request, env);
}

async function handleUploadApkAbort(request, env) {
  const body = await request.json().catch(() => ({}));
  const pkg = String(body.packageName || '').trim().toLowerCase();
  const releaseId = Number(body.releaseId || 0);
  const releaseTag = String(body.releaseTag || '').trim();
  const user = await requireValidUploader(request, env, pkg);
  if (releaseId > 0) {
    await verifyReleaseOwnership(env, releaseId, pkg, user);
    const repo = env.GITHUB_REPO || 'muhammedomor-studio/appstore';
    const relRes = await fetch(`https://api.github.com/repos/${repo}/releases/${releaseId}`, {
      headers: ghHeaders(env),
    }).catch(() => null);
    if (relRes?.ok) {
      const rel = await relRes.json().catch(() => null);
      if (rel?.draft) await deleteReleaseAndTag(env, releaseId, releaseTag || rel.tag_name || '', pkg);
    }
  }
  return json({ ok: true }, 200, request, env);
}

// ============================================================
// Endpoint: GET /download/:pkg (100%-completed download counter!)
// ============================================================
function safeVersionId(ver) {
  return String(ver || '1.0.0').trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'v1';
}

async function handleDownloadApk(request, env, ctx, pkg) {
  if (!PKG_REGEX.test(pkg)) return json({ error: 'Invalid package name.' }, 400, request, env);
  const app = await fsGet(env, `apps/${pkg}`);
  if (!app || app.status !== 'published') {
    return json({ error: 'App or APK not available.' }, 404, request, env);
  }
  const reqUrl = new URL(request.url);
  const requestedVer = String(reqUrl.searchParams.get('ver') || '').trim();
  let targetUrl = app.downloadUrl || '';
  let targetVer = app.version || '1.0.0';
  if (requestedVer && requestedVer !== app.version) {
    const verDoc = await fsGet(env, `apps/${pkg}/versions/${safeVersionId(requestedVer)}`).catch(() => null);
    if (verDoc?.downloadUrl) {
      targetUrl = verDoc.downloadUrl;
      targetVer = verDoc.version || requestedVer;
    } else if (app.previousVersion === requestedVer && app.previousDownloadUrl) {
      targetUrl = app.previousDownloadUrl;
      targetVer = app.previousVersion;
    } else {
      return json({ error: 'Requested version is not available.' }, 404, request, env);
    }
  }
  if (!targetUrl || !isSafeHttpsUrl(targetUrl)) {
    return json({ error: 'Unsafe or missing download target.' }, 400, request, env);
  }

  const filename = `${pkg}-v${String(targetVer).replace(/[^a-zA-Z0-9._-]/g, '')}.apk`;
  const respHeaders = new Headers(corsHeaders(request, env));
  const ip = request.headers.get('CF-Connecting-IP') || '0.0.0.0';
  const ua = request.headers.get('User-Agent') || '';
  const day = new Date().toISOString().slice(0, 10);
  const rangeHdr = request.headers.get('Range');

  // Check if this is a multi-part split APK (90-520 MB uploaded in <=45 MB parts)
  const partMatch = targetUrl.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\/download\/([^/]+)\/([^/]+\.apk)\.part0$/i);
  if (partMatch) {
    const [, ghRepo, ghTag, baseName] = partMatch;
    const headers = env.GITHUB_PAT
      ? ghHeaders(env)
      : { Accept: 'application/vnd.github+json', 'User-Agent': 'MiniAppStoreBD-Worker/1.0' };

    // Resolve release robustly: releaseId (works for untagged drafts!) -> app.releaseTag -> URL tag
    let rel = null;
    const tryUrls = [];
    const relId = Number(requestedVer ? 0 : (app.releaseId || 0));
    if (relId > 0) tryUrls.push(`https://api.github.com/repos/${ghRepo}/releases/${relId}`);
    if (!requestedVer && app.releaseTag) tryUrls.push(`https://api.github.com/repos/${ghRepo}/releases/tags/${encodeURIComponent(app.releaseTag)}`);
    if (ghTag && !ghTag.startsWith('untagged-')) tryUrls.push(`https://api.github.com/repos/${ghRepo}/releases/tags/${encodeURIComponent(ghTag)}`);

    for (const u of tryUrls) {
      const r = await fetch(u, { headers }).catch(() => null);
      if (r?.ok) {
        rel = await r.json().catch(() => null);
        if (rel?.assets?.length) break;
      }
    }
    if (!rel) return json({ error: 'Upstream APK release unavailable.' }, 502, request, env);

    // Self-heal: if app is already published in Firestore but release stayed draft, publish it now!
    if (rel.draft && env.GITHUB_PAT && rel.id) {
      const pubRes = await fetch(`https://api.github.com/repos/${ghRepo}/releases/${rel.id}`, {
        method: 'PATCH',
        headers: ghHeaders(env),
        body: JSON.stringify({ draft: false, body: `Published release for ${pkg} v${targetVer}` }),
      }).catch(() => null);
      if (pubRes?.ok) {
        const pubRel = await pubRes.json().catch(() => null);
        if (pubRel?.assets?.length) {
          rel = pubRel;
          const p0 = pubRel.assets.find((a) => /\.apk\.part0$/i.test(a.name));
          if (p0?.browser_download_url && !requestedVer) {
            ctx.waitUntil(fsPatch(env, `apps/${pkg}`, { downloadUrl: p0.browser_download_url, releaseTag: pubRel.tag_name || app.releaseTag || '', updatedAt: new Date() }).catch(() => {}));
          }
        }
      }
    }

    const escBase = baseName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`^${escBase}\\.part(\\d+)$`, 'i');
    const parts = (rel.assets || [])
      .map((a) => {
        const m = String(a.name || '').match(re);
        return m ? { idx: Number(m[1]), url: a.browser_download_url, apiUrl: a.url, size: Number(a.size || 0) } : null;
      })
      .filter((x) => x && (x.url || x.apiUrl) && x.size > 0)
      .sort((a, b) => a.idx - b.idx);
    if (!parts.length) return json({ error: 'APK parts missing from release.' }, 502, request, env);

    const totalLen = parts.reduce((acc, p) => acc + p.size, 0);
    if (totalLen <= 0) return json({ error: 'Upstream APK is empty (0 bytes).' }, 502, request, env);
    const etag = `"${pkg}-${String(targetVer).replace(/[^a-zA-Z0-9._-]/g, '')}-${totalLen}"`;
    const ifRangeHdr = String(request.headers.get('If-Range') || '').trim();
    const effectiveRange = (rangeHdr && (!ifRangeHdr || ifRangeHdr === etag || ifRangeHdr === `W/${etag}`)) ? rangeHdr : null;

    respHeaders.set('Content-Type', 'application/vnd.android.package-archive');
    respHeaders.set('Content-Disposition', `attachment; filename="${filename}"`);
    respHeaders.set('Accept-Ranges', 'bytes');
    respHeaders.set('ETag', etag);
    respHeaders.set('Cache-Control', 'no-store');

    let start = 0;
    let end = totalLen - 1;
    let status = 200;
    if (effectiveRange) {
      const m = String(effectiveRange).match(/^bytes=(\d*)-(\d*)$/i);
      if (m) {
        if (m[1]) start = Number(m[1]);
        if (m[2]) end = Number(m[2]);
        else end = totalLen - 1;
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= totalLen) {
          respHeaders.set('Content-Range', `bytes */${totalLen}`);
          return new Response(null, { status: 416, headers: respHeaders });
        }
        end = Math.min(end, totalLen - 1);
        status = 206;
        respHeaders.set('Content-Range', `bytes ${start}-${end}/${totalLen}`);
      }
    }
    const respLen = end - start + 1;
    respHeaders.set('Content-Length', String(respLen));
    if (request.method === 'HEAD') return new Response(null, { status, headers: respHeaders });

    // Helper to fetch a single part (edge-cached public CDN if published, authenticated GitHub API asset endpoint if still draft)
    const fetchPart = async (p, sliceStart, sliceEnd) => {
      const useRange = sliceStart > 0 || sliceEnd < p.size - 1;
      const rangeVal = `bytes=${sliceStart}-${sliceEnd}`;
      const pubHeaders = { 'User-Agent': 'MiniAppStoreBD-Worker/1.0' };
      if (useRange) pubHeaders.Range = rangeVal;
      if (!rel.draft && p.url) {
        const res = await fetch(p.url, {
          headers: pubHeaders,
          redirect: 'follow',
          ...(useRange ? {} : { cf: { cacheTtl: 3600, cacheEverything: true } }),
        });
        if ((res.ok || res.status === 206) && res.body) return res;
      }
      if (env.GITHUB_PAT && p.apiUrl) {
        const apiHeaders = {
          Authorization: `Bearer ${env.GITHUB_PAT}`,
          Accept: 'application/octet-stream',
          'User-Agent': 'MiniAppStoreBD-Worker/1.0',
        };
        if (useRange) apiHeaders.Range = rangeVal;
        return await fetch(p.apiUrl, { headers: apiHeaders, redirect: 'follow' });
      }
      return await fetch(p.url, { headers: pubHeaders, redirect: 'follow' });
    };

    // Determine exact overlapping parts and PRE-FLIGHT the first part before sending HTTP 200!
    const selected = [];
    let cursor = 0;
    for (const p of parts) {
      const pStart = cursor;
      const pEnd = cursor + p.size - 1;
      cursor += p.size;
      if (pEnd < start) continue;
      if (pStart > end) break;
      selected.push({ p, sliceStart: Math.max(0, start - pStart), sliceEnd: Math.min(p.size - 1, end - pStart) });
    }
    if (!selected.length) return json({ error: 'Requested byte range is empty.' }, 416, request, env);

    const firstRes = await fetchPart(selected[0].p, selected[0].sliceStart, selected[0].sliceEnd);
    if ((!firstRes.ok && firstRes.status !== 206) || !firstRes.body) {
      return json({ error: `Upstream APK part 0 unavailable (HTTP ${firstRes.status}).` }, 502, request, env);
    }

    const { readable, writable } = typeof FixedLengthStream === 'function'
      ? new FixedLengthStream(respLen)
      : new TransformStream();
    const shouldTrack = status === 200 || (status === 206 && end >= totalLen - 1);

    ctx.waitUntil((async () => {
      const writer = writable.getWriter();
      let bytesSent = 0;
      try {
        for (let i = 0; i < selected.length; i++) {
          const partRes = i === 0
            ? firstRes
            : await fetchPart(selected[i].p, selected[i].sliceStart, selected[i].sliceEnd);
          if ((!partRes.ok && partRes.status !== 206) || !partRes.body) {
            throw new Error(`Part ${selected[i].p.idx} HTTP ${partRes.status}`);
          }
          const r = partRes.body.getReader();
          while (true) {
            const { done, value } = await r.read();
            if (done) break;
            bytesSent += value.byteLength;
            await writer.write(value);
          }
        }
        await writer.close();
        if (shouldTrack && bytesSent >= respLen) {
          await recordVerifiedDownload(env, pkg, targetVer, ip, ua, day).catch((err) => {
            console.error('recordVerifiedDownload failed (multipart):', pkg, err?.message || err);
          });
        }
      } catch (err) {
        await writer.abort(err).catch(() => {});
      }
    })());

    return new Response(readable, { status, headers: respHeaders });
  }

  const ifRangeHdr = String(request.headers.get('If-Range') || '').trim();
  const isRange = Boolean(rangeHdr);
  const upstreamHeaders = { 'User-Agent': 'MiniAppStoreBD-Worker/1.0' };
  if (isRange) upstreamHeaders.Range = rangeHdr;
  if (ifRangeHdr) upstreamHeaders['If-Range'] = ifRangeHdr;

  const upstream = await fetch(targetUrl, {
    method: request.method === 'HEAD' ? 'HEAD' : 'GET',
    headers: upstreamHeaders,
    redirect: 'follow',
  });
  if (!upstream.ok && upstream.status !== 206) {
    return json({ error: `Upstream APK unavailable (HTTP ${upstream.status}).` }, 502, request, env);
  }

  const contentLenHdr = upstream.headers.get('Content-Length');
  const contentLen = contentLenHdr !== null ? Number(contentLenHdr) : 0;
  if (contentLenHdr !== null && contentLen === 0 && request.method !== 'HEAD') {
    return json({ error: 'Upstream APK is empty (0 bytes).' }, 502, request, env);
  }
  if (contentLen > 0) respHeaders.set('Content-Length', String(contentLen));
  const contentRange = upstream.headers.get('Content-Range');
  if (contentRange) respHeaders.set('Content-Range', contentRange);
  const upstreamEtag = upstream.headers.get('ETag') || (contentLen > 0 && upstream.status === 200 ? `"${pkg}-${String(targetVer).replace(/[^a-zA-Z0-9._-]/g, '')}-${contentLen}"` : '');
  if (upstreamEtag) respHeaders.set('ETag', upstreamEtag);
  respHeaders.set('Content-Type', 'application/vnd.android.package-archive');
  respHeaders.set('Content-Disposition', `attachment; filename="${filename}"`);
  respHeaders.set('Accept-Ranges', 'bytes');
  respHeaders.set('Cache-Control', 'no-store');

  if (request.method === 'HEAD' || !upstream.body) {
    return new Response(null, { status: upstream.status, headers: respHeaders });
  }

  // Count full 200 GET transfers AND Range/206 transfers that reach the final byte (deduped per device/IP per day).
  const crMatch = contentRange ? String(contentRange).match(/bytes\s+(\d+)-(\d+)\/(\d+)/i) : null;
  const rangeHitsEnd = crMatch ? (Number(crMatch[2]) + 1 >= Number(crMatch[3])) : false;
  const shouldTrack = (upstream.status === 200 && !isRange) || (upstream.status === 206 && rangeHitsEnd);
  const expectedLen = contentLen > 0 ? contentLen : (crMatch ? Number(crMatch[2]) - Number(crMatch[1]) + 1 : 0);
  let bytesSent = 0;

  const { readable, writable } = new TransformStream({
    transform(chunk, controller) {
      bytesSent += chunk.byteLength;
      controller.enqueue(chunk);
    },
  });

  // Track inside top-level ctx.waitUntil so Workers never drops the Firestore increment after stream close.
  ctx.waitUntil((async () => {
    try {
      await upstream.body.pipeTo(writable);
      if (shouldTrack && bytesSent > 0 && (expectedLen === 0 || bytesSent >= expectedLen)) {
        await recordVerifiedDownload(env, pkg, targetVer, ip, ua, day).catch((err) => {
          console.error('recordVerifiedDownload failed (single):', pkg, err?.message || err);
        });
      }
    } catch {
      // Aborted mid-download -> never counted
    }
  })());

  return new Response(readable, { status: upstream.status, headers: respHeaders });
}

async function recordVerifiedDownload(env, pkg, version, ip, ua, day) {
  const hash = (await sha256Hex(`${ip}|${ua}|${day}`)).slice(0, 20);
  const eventId = `${pkg}__dl_${hash}`;
  const existing = await fsGet(env, `download_events/${eventId}`);
  if (existing) return;

  await fsPatch(env, `download_events/${eventId}`, {
    packageName: pkg,
    deviceId: `dl_${hash}`,
    version: String(version || '1.0.0').slice(0, 32),
    completed: true,
    createdAt: new Date(),
  });
  await fsIncrement(env, `apps/${pkg}`, 'downloadCount', 1);
  await fsPatch(env, `apps/${pkg}/daily_downloads/${day}`, { date: day, updatedAt: new Date() }).catch(() => {});
  await fsIncrement(env, `apps/${pkg}/daily_downloads/${day}`, 'count', 1).catch(() => {});
  await fsPatch(env, `daily_stats/${day}`, { date: day, updatedAt: new Date() }).catch(() => {});
  await fsIncrement(env, `daily_stats/${day}`, 'completedDownloads', 1);
}

async function handleDevStats(request, env) {
  const user = await verifyFirebaseIdToken(request, env);
  const allApps = await fsList(env, 'apps', 300);
  const mine = user.isAdmin ? allApps : allApps.filter((a) => a.ownerId === user.uid);

  const dayKeys = [];
  for (let i = 6; i >= 0; i--) {
    dayKeys.push(new Date(Date.now() - i * 86400000).toISOString().slice(0, 10));
  }
  const dayMap = Object.fromEntries(dayKeys.map((d) => [d, 0]));

  if (user.isAdmin) {
    const snaps = await Promise.all(dayKeys.map((d) => fsGet(env, `daily_stats/${d}`).catch(() => null)));
    snaps.forEach((s, idx) => { dayMap[dayKeys[idx]] = Number(s?.completedDownloads || 0); });
  } else {
    const activeApps = mine.filter((a) => Number(a.downloadCount || 0) > 0).slice(0, 20);
    await Promise.all(activeApps.map(async (a) => {
      const snaps = await Promise.all(dayKeys.map((d) => fsGet(env, `apps/${a.packageName}/daily_downloads/${d}`).catch(() => null)));
      snaps.forEach((s, idx) => { dayMap[dayKeys[idx]] += Number(s?.count || 0); });
    }));
  }

  const topApps = [...mine]
    .sort((a, b) => Number(b.downloadCount || 0) - Number(a.downloadCount || 0))
    .slice(0, 6)
    .map((a) => ({
      packageName: a.packageName,
      title: a.title || a.packageName,
      version: a.version || '1.0.0',
      downloadCount: Number(a.downloadCount || 0),
      ratingAvg: Number(a.ratingAvg || 0),
      ratingCount: Number(a.ratingCount || 0),
      status: a.status || 'published',
    }));

  const totalDownloads = mine.reduce((s, a) => s + Number(a.downloadCount || 0), 0);
  const rated = mine.filter((a) => Number(a.ratingCount || 0) > 0);
  const avgRating = rated.length
    ? rated.reduce((s, a) => s + Number(a.ratingAvg || 0), 0) / rated.length
    : 0;

  return json({
    ok: true,
    totalApps: mine.length,
    publishedApps: mine.filter((a) => a.status === 'published').length,
    totalDownloads,
    avgRating: Number(avgRating.toFixed(2)),
    days: dayKeys.map((date) => ({ date, downloads: dayMap[date] || 0 })),
    topApps,
  }, 200, request, env);
}

// ============================================================
// Public HTTPS Media, Dynamic OG/SEO & Exact Stats Endpoints
// ============================================================
function decodeDataUrlBytes(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/i.exec(String(dataUrl || ''));
  if (!m) return null;
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, contentType: m[1].toLowerCase() };
}

function imageResponse(decoded, maxAge = 3600) {
  return new Response(decoded.bytes, {
    status: 200,
    headers: {
      'Content-Type': decoded.contentType,
      'Cache-Control': `public, max-age=${maxAge}, s-maxage=${maxAge * 2}`,
      'Access-Control-Allow-Origin': '*',
    },
  });
}

async function handleAppStats(request, env, pkg) {
  if (!PKG_REGEX.test(pkg)) return json({ error: 'Invalid packageName' }, 400, request, env);
  const app = await fsGet(env, `apps/${pkg}`);
  if (!app) return json({ error: 'Not found' }, 404, request, env);
  return json({ packageName: pkg, downloadCount: Number(app.downloadCount || 0) }, 200, request, env, {
    'Cache-Control': 'no-store',
  });
}

function ogVersionToken(raw, fallback = '1') {
  if (!raw) return fallback;
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(Math.floor(raw / 1000));
  if (typeof raw === 'string') {
    const ms = Date.parse(raw);
    if (Number.isFinite(ms)) return String(Math.floor(ms / 1000));
    return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || fallback;
  }
  return fallback;
}

async function handleStoreMedia(request, env, pathname) {
  const storeUrl = (env.STORE_PUBLIC_URL || 'https://omor.is-a.dev/appstore').replace(/\/+$/, '');
  const file = String(pathname.slice('/media/store/'.length)).toLowerCase();
  const wantLogo = file.startsWith('logo');
  try {
    const asset = await fsGet(env, wantLogo ? 'store_assets/logo' : 'store_assets/default_og');
    if (asset?.dataUrl) {
      const dec = decodeDataUrlBytes(asset.dataUrl);
      if (dec) return imageResponse(dec, 300);
    }
  } catch (err) {
    console.warn('Store media fallback:', err?.message);
  }
  return Response.redirect(wantLogo ? `${storeUrl}/assets/logo.png` : `${storeUrl}/assets/default-og.jpg`, 302);
}

async function handleAppMedia(request, env, pathname) {
  const storeUrl = (env.STORE_PUBLIC_URL || 'https://omor.is-a.dev/appstore').replace(/\/+$/, '');
  const parts = pathname.slice('/media/app/'.length).split('/');
  const pkg = decodeURIComponent(parts[0] || '').trim().toLowerCase();
  const file = String(parts[1] || '').toLowerCase();
  const wantIcon = file.startsWith('icon');
  if (!PKG_REGEX.test(pkg)) return Response.redirect(`${storeUrl}/assets/default-og.jpg`, 302);

  try {
    const media = await fsList(env, `apps/${pkg}/media`, 20);
    const ogItem = media.find((m) => m.kind === 'og' && m.dataUrl);
    const iconItem = media.find((m) => m.kind === 'icon' && m.dataUrl);
    const shotItem = media.find((m) => m.kind === 'screenshot' && m.dataUrl);
    const chosen = wantIcon ? (iconItem || ogItem) : (ogItem || iconItem || shotItem);
    if (chosen?.dataUrl) {
      const dec = decodeDataUrlBytes(chosen.dataUrl);
      if (dec) return imageResponse(dec, 300);
    }

    const app = await fsGet(env, `apps/${pkg}`);
    const remote = wantIcon ? (app?.iconUrl || app?.ogImageUrl) : (app?.ogImageUrl || app?.iconUrl);
    if (remote && /^https:\/\//i.test(remote)) return Response.redirect(remote, 302);

    const storeAsset = await fsGet(env, wantIcon ? 'store_assets/logo' : 'store_assets/default_og');
    if (storeAsset?.dataUrl) {
      const dec = decodeDataUrlBytes(storeAsset.dataUrl);
      if (dec) return imageResponse(dec, 300);
    }
  } catch (err) {
    console.warn('Media serve fallback:', err?.message);
  }
  return Response.redirect(wantIcon ? `${storeUrl}/assets/logo.png` : `${storeUrl}/assets/default-og.jpg`, 302);
}

async function handleDevMedia(request, env, pathname) {
  const storeUrl = (env.STORE_PUBLIC_URL || 'https://omor.is-a.dev/appstore').replace(/\/+$/, '');
  const parts = pathname.slice('/media/dev/'.length).split('/');
  const devId = decodeURIComponent(parts[0] || '').trim().toLowerCase();
  const file = String(parts[1] || 'avatar.jpg').toLowerCase();
  const wantCover = file.startsWith('cover');
  if (!/^[a-z0-9][a-z0-9_-]{2,39}$/.test(devId)) {
    return Response.redirect(wantCover ? `${storeUrl}/assets/default-og.jpg` : `${storeUrl}/assets/logo.png`, 302);
  }
  try {
    const devs = await fsList(env, 'developers', 300);
    const dev = devs.find((d) => String(d.developerId || '').toLowerCase() === devId);
    if (wantCover) {
      if (dev?.coverDataUrl) {
        const dec = decodeDataUrlBytes(dev.coverDataUrl);
        if (dec) return imageResponse(dec, 300);
      }
      if (dev?.avatarDataUrl) {
        const dec = decodeDataUrlBytes(dev.avatarDataUrl);
        if (dec) return imageResponse(dec, 300);
      }
      const storeAsset = await fsGet(env, 'store_assets/default_og');
      if (storeAsset?.dataUrl) {
        const dec = decodeDataUrlBytes(storeAsset.dataUrl);
        if (dec) return imageResponse(dec, 300);
      }
      return Response.redirect(`${storeUrl}/assets/default-og.jpg`, 302);
    }
    if (dev?.avatarDataUrl) {
      const dec = decodeDataUrlBytes(dev.avatarDataUrl);
      if (dec) return imageResponse(dec, 300);
    }
    if (dev?.photoUrl && /^https:\/\//i.test(dev.photoUrl)) return Response.redirect(dev.photoUrl, 302);
  } catch (err) {
    console.warn('Dev media fallback:', err?.message);
  }
  return Response.redirect(`${storeUrl}/assets/logo.png`, 302);
}

function buildDynamicOgHtml({ title, desc, ogUrl, imageUrl, ogWidth = 1200, ogHeight = 630, jsonLd, redirectUrl }) {
  const e = escapeHtml;
  const ogType = /\.png(\?|$)/i.test(imageUrl) ? 'image/png' : 'image/jpeg';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${e(title)}</title>
  <meta name="description" content="${e(desc)}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="App Store — MiniAppStoreBD" />
  <meta property="og:title" content="${e(title)}" />
  <meta property="og:description" content="${e(desc)}" />
  <meta property="og:url" content="${e(ogUrl)}" />
  <meta property="og:image" content="${e(imageUrl)}" />
  <meta property="og:image:secure_url" content="${e(imageUrl)}" />
  <meta property="og:image:type" content="${ogType}" />
  <meta property="og:image:width" content="${ogWidth}" />
  <meta property="og:image:height" content="${ogHeight}" />
  <meta property="og:image:alt" content="${e(title)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${e(title)}" />
  <meta name="twitter:description" content="${e(desc)}" />
  <meta name="twitter:image" content="${e(imageUrl)}" />
  ${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
  <meta http-equiv="refresh" content="0;url=${e(redirectUrl)}" />
</head>
<body style="font-family:system-ui,sans-serif;padding:24px;text-align:center;">
  <p>Opening <a href="${e(redirectUrl)}">${e(title)}</a>...</p>
  <script>location.replace(${JSON.stringify(redirectUrl)});</script>
</body>
</html>`;
}

async function handleDynamicStoreOg(request, env, workerOrigin, workerOgUrl) {
  const storeUrl = (env.STORE_PUBLIC_URL || 'https://omor.is-a.dev/appstore').replace(/\/+$/, '');
  const [cfg, ogDoc] = await Promise.all([
    fsGet(env, 'store_config/main').catch(() => null),
    fsGet(env, 'store_assets/default_og').catch(() => null),
  ]);
  const name = cfg?.name || 'App Store';
  const account = cfg?.accountName || 'MiniAppStoreBD';
  const title = `${name} — ${account}`;
  const desc = String(cfg?.taglineEn || 'Download verified Android APK apps directly with no login required.').slice(0, 180);
  const ver = ogVersionToken(ogDoc?.updatedAt || cfg?.updatedAt, '1');
  const imgUrl = `${workerOrigin}/media/store/og.jpg?v=${encodeURIComponent(ver)}`;
  const redirectUrl = `${storeUrl}/`;
  const html = buildDynamicOgHtml({ title, desc, ogUrl: workerOgUrl, imageUrl: imgUrl, redirectUrl });
  return new Response(request.method === 'HEAD' ? null : html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
  });
}

async function handleDynamicAppOg(request, env, workerOrigin, workerOgUrl, pkg) {
  const storeUrl = (env.STORE_PUBLIC_URL || 'https://omor.is-a.dev/appstore').replace(/\/+$/, '');
  const app = PKG_REGEX.test(pkg) ? await fsGet(env, `apps/${pkg}`) : null;
  if (!app || app.status !== 'published') return Response.redirect(`${storeUrl}/`, 302);
  const pageUrl = `${storeUrl}/apk/${encodeURIComponent(pkg)}`;
  const ver = ogVersionToken(app.updatedAt || app.version, '1');
  const imgUrl = `${workerOrigin}/media/app/${encodeURIComponent(pkg)}/og.jpg?v=${encodeURIComponent(ver)}`;
  const title = `${app.title} APK v${app.version || '1.0.0'} — App Store`;
  const desc = String(app.shortDesc || `Download ${app.title} verified Android APK on App Store (MiniAppStoreBD).`).slice(0, 180);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: app.title,
    operatingSystem: 'ANDROID',
    applicationCategory: app.category || 'UtilitiesApplication',
    softwareVersion: app.version || '1.0.0',
    fileSize: app.size || undefined,
    url: pageUrl,
    image: imgUrl,
    description: desc,
    author: { '@type': 'Person', name: app.developerName || 'MiniAppStoreBD' },
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    ...(Number(app.ratingCount || 0) > 0
      ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: Number(app.ratingAvg || 0).toFixed(1), ratingCount: Number(app.ratingCount) } }
      : {}),
  };
  const html = buildDynamicOgHtml({ title, desc, ogUrl: workerOgUrl, imageUrl: imgUrl, jsonLd, redirectUrl: pageUrl });
  return new Response(request.method === 'HEAD' ? null : html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
  });
}

async function handleDynamicDevOg(request, env, workerOrigin, workerOgUrl, devId) {
  const storeUrl = (env.STORE_PUBLIC_URL || 'https://omor.is-a.dev/appstore').replace(/\/+$/, '');
  const devs = await fsList(env, 'developers', 300);
  const dev = devs.find((d) => String(d.developerId || '').toLowerCase() === devId);
  if (!dev) return Response.redirect(`${storeUrl}/`, 302);
  const pageUrl = `${storeUrl}/dev/${encodeURIComponent(devId)}`;
  const ver = ogVersionToken(dev.updatedAt, '1');
  const imgUrl = `${workerOrigin}/media/dev/${encodeURIComponent(devId)}/cover.jpg?v=${encodeURIComponent(ver)}`;
  const title = `${dev.displayName || devId} (@${devId}) — App Store`;
  const desc = String(dev.bio || `Android apps published by ${dev.displayName || devId} on App Store (MiniAppStoreBD).`).slice(0, 180);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    mainEntity: { '@type': 'Person', name: dev.displayName || devId, alternateName: `@${devId}`, description: desc, image: imgUrl, url: pageUrl },
  };
  const html = buildDynamicOgHtml({ title, desc, ogUrl: workerOgUrl, imageUrl: imgUrl, ogWidth: 1200, ogHeight: 630, jsonLd, redirectUrl: pageUrl });
  return new Response(request.method === 'HEAD' ? null : html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
  });
}

// ============================================================
// Endpoint: POST /notify (instant Telegram alerts for events)
// ============================================================
async function handleNotify(request, env) {
  const user = await verifyFirebaseIdToken(request, env);
  const body = await request.json().catch(() => ({}));
  const type = String(body.type || '');

  if (type === 'submission' && body.submissionId) {
    const sub = await fsGet(env, `submissions/${body.submissionId}`);
    if (sub && (sub.ownerId === user.uid || user.isAdmin)) {
      await notifyAdminSubmission(env, sub);
    }
  } else if (type === 'feedback' && body.feedbackId) {
    const fb = await fsGet(env, `feedback/${body.feedbackId}`);
    if (fb && (fb.ownerId === user.uid || user.isAdmin)) {
      await tgSend(env, env.ADMIN_TELEGRAM_ID,
        `💬 <b>New Developer Feedback</b>\nFrom: <b>${escapeHtml(fb.developerName)}</b> (@${escapeHtml(fb.developerId)})\nType: ${escapeHtml(fb.category)}\n\n${escapeHtml(fb.message)}`
      );
    }
  } else if (type === 'review' && body.packageName) {
    const app = await fsGet(env, `apps/${String(body.packageName).toLowerCase()}`);
    if (app?.ownerId) {
      const priv = await fsGet(env, `developers_private/${app.ownerId}`);
      if (priv?.telegramUserId) {
        await tgSend(env, priv.telegramUserId,
          `⭐ <b>New Review on ${escapeHtml(app.title)}</b>\nRating: ${'★'.repeat(Number(body.rating || 5))}\n${escapeHtml(body.comment || '(Star rating)')}\n\nOpen console to reply: ${env.STORE_PUBLIC_URL || 'https://omor.is-a.dev/appstore'}/apk/${encodeURIComponent(app.packageName)}`
        );
      }
    }
  } else if (type === 'publish_release' && user.isAdmin && body.packageName) {
    const pkg = String(body.packageName).trim().toLowerCase();
    const app = await fsGet(env, `apps/${pkg}`).catch(() => null);
    if (app?.releaseId > 0) {
      const pubUrl = await publishDraftRelease(env, Number(app.releaseId), pkg, app.version || '1.0.0', app.ownerId || '');
      if (pubUrl) {
        await fsPatch(env, `apps/${pkg}`, { downloadUrl: pubUrl, updatedAt: new Date() }).catch(() => {});
      }
    }
    await triggerPagesRebuild(env, true);
  } else if (type === 'seo_rebuild') {
    const allowed = user.isAdmin || Boolean(await fsGet(env, `developers/${user.uid}`).catch(() => null));
    if (allowed) await triggerPagesRebuild(env);
  }
  return json({ ok: true }, 200, request, env);
}

let lastPagesRebuildMs = 0;
async function triggerPagesRebuild(env, force = false) {
  const token = env.GITHUB_PAT || env.GITHUB_TOKEN;
  if (!token) return false;
  const now = Date.now();
  if (!force && now - lastPagesRebuildMs < 45000) return false;
  lastPagesRebuildMs = now;
  const repo = env.GITHUB_REPO || 'muhammedomor-studio/appstore';
  try {
    await fetch(`https://api.github.com/repos/${repo}/actions/workflows/deploy.yml/dispatches`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'MiniAppStoreBD-Worker/1.0',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ref: 'main' }),
    });
    return true;
  } catch {
    return false;
  }
}

// ============================================================
// Telegram Bot API Helpers & Full Developer/Admin Bot
// ============================================================
async function tgCall(env, method, payload) {
  if (!env.TELEGRAM_BOT_TOKEN) return null;
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.json().catch(() => null);
}

async function tgSend(env, chatId, text, replyMarkup = null) {
  if (!chatId || !env.TELEGRAM_BOT_TOKEN) return null;
  const payload = { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true };
  if (replyMarkup) payload.reply_markup = replyMarkup;
  return tgCall(env, 'sendMessage', payload);
}

async function notifyAdminSubmission(env, sub) {
  if (!env.ADMIN_TELEGRAM_ID) return;
  const icon = sub.status === 'flagged' ? '🚨 FLAGGED' : '🆕 PENDING';
  const lines = [
    `<b>${icon} Submission</b>`,
    `App: <b>${escapeHtml(sub.title)}</b> (v${escapeHtml(sub.version)})`,
    `Package: <code>${escapeHtml(sub.packageName)}</code>`,
    `Dev: ${escapeHtml(sub.developerName)} (@${escapeHtml(sub.developerId)})`,
    sub.size ? `Size: ${escapeHtml(sub.size)}` : '',
    sub.flaggedReason ? `⚠️ ${escapeHtml(sub.flaggedReason)}` : '',
    sub.shortDesc ? `\n${escapeHtml(sub.shortDesc)}` : '',
  ].filter(Boolean).join('\n');

  await tgSend(env, env.ADMIN_TELEGRAM_ID, lines, {
    inline_keyboard: [
      [
        { text: '✅ Approve Now', callback_data: `adm_approve:${sub.submissionId}` },
        { text: '⏸ Hold', callback_data: `adm_hold:${sub.submissionId}` },
      ],
      [
        { text: '❌ Reject', callback_data: `adm_reject:${sub.submissionId}` },
        { text: '🚫 Ban Pkg', callback_data: `adm_ban:${sub.submissionId}` },
      ],
    ],
  });
}

async function tgSendPhoto(env, chatId, photoUrl, caption, replyMarkup = null) {
  if (!chatId || !env.TELEGRAM_BOT_TOKEN || !photoUrl) return null;
  const payload = { chat_id: chatId, photo: photoUrl, caption: String(caption || '').slice(0, 1020), parse_mode: 'HTML' };
  if (replyMarkup) payload.reply_markup = replyMarkup;
  return tgCall(env, 'sendPhoto', payload);
}

async function registerBotCommands(env) {
  const cmds = [
    { command: 'menu', description: 'Open control menu' },
    { command: 'apps', description: 'My apps, stats & rollback' },
    { command: 'pending', description: 'Pending review queue' },
    { command: 'stats', description: 'Store analytics & top apps' },
    { command: 'feedback', description: 'Send developer feedback' },
    { command: 'unlink', description: 'Disconnect Telegram account' },
  ];
  return tgCall(env, 'setMyCommands', { commands: cmds });
}

async function broadcastApprovedApp(env, app, { isUpdate = false } = {}) {
  const cfg = await fsGet(env, 'store_config/main');
  const channel = env.TELEGRAM_CHANNEL_ID || cfg?.telegramChannelId || '';
  if (!channel || cfg?.autoBroadcastEnabled === false) return;
  const storeUrl = (env.STORE_PUBLIC_URL || 'https://omor.is-a.dev/appstore').replace(/\/+$/, '');
  const workerBase = String(env.WORKER_PUBLIC_URL || cfg?.workerBaseUrl || '').replace(/\/+$/, '');
  const badge = isUpdate ? '🔄 <b>APP UPDATED</b>' : '🆕 <b>NEW APP ON APP STORE</b>';
  const catTag = String(app.category || 'Apps').replace(/[^a-zA-Z0-9]/g, '');
  const caption = [
    badge,
    '',
    `📱 <b>${escapeHtml(app.title)}</b> · <code>v${escapeHtml(app.version || '1.0.0')}</code>`,
    `👤 Developer: ${escapeHtml(app.developerName || 'MiniAppStoreBD')}`,
    `📂 ${escapeHtml(app.category || 'Utilities')}${app.size ? ` · 📦 ${escapeHtml(app.size)}` : ''}${app.noAds ? ' · ✨ No Ads' : ''}${app.offline ? ' · 📴 Offline' : ''}`,
    '',
    escapeHtml(String(app.shortDesc || '').slice(0, 240)),
    isUpdate && app.changelog ? `\n<b>What's new:</b> ${escapeHtml(String(app.changelog).slice(0, 220))}` : '',
    '',
    `#MiniAppStoreBD #Android #APK #${catTag || 'Apps'}`,
  ].filter((l, i, arr) => l !== '' || arr[i - 1] !== '').join('\n');

  const buttons = [
    [{ text: '⬇️ Download APK', url: `${storeUrl}/apk/${encodeURIComponent(app.packageName)}` }],
  ];
  if (app.developerId) {
    buttons.push([{ text: `👨💻 ${app.developerName || app.developerId}`, url: `${storeUrl}/dev/${encodeURIComponent(app.developerId)}` }]);
  }
  const kb = { inline_keyboard: buttons };

  // Notify developer's Telegram-linked followers (bounded to 50 to protect Worker subrequest budget)
  if (app.ownerId) {
    try {
      const followers = await fsList(env, `developers/${app.ownerId}/followers`, 50);
      const alertText = `${isUpdate ? '🔄' : '🆕'} <b>${escapeHtml(app.developerName || app.developerId)}</b> ${isUpdate ? 'updated' : 'published'} <b>${escapeHtml(app.title)}</b> (v${escapeHtml(app.version || '1.0.0')})\n${storeUrl}/apk/${encodeURIComponent(app.packageName)}`;
      for (const f of followers) {
        const fUid = f.followerUid || f.id;
        if (!fUid || fUid === app.ownerId) continue;
        const fPriv = await fsGet(env, `developers_private/${fUid}`).catch(() => null);
        if (fPriv?.telegramUserId) {
          await tgSend(env, fPriv.telegramUserId, alertText, kb).catch(() => {});
        }
      }
    } catch (err) {
      console.warn('Follower TG notify skip:', err?.message);
    }
  }

  if (workerBase) {
    const photoUrl = `${workerBase}/media/app/${encodeURIComponent(app.packageName)}/og.jpg?v=${encodeURIComponent(app.version || '1')}`;
    const res = await tgSendPhoto(env, channel, photoUrl, caption, kb);
    if (res?.ok) return res;
  } else if (app.ogImageUrl && /^https:\/\//i.test(app.ogImageUrl)) {
    const res = await tgSendPhoto(env, channel, app.ogImageUrl, caption, kb);
    if (res?.ok) return res;
  }
  return tgSend(env, channel, caption, kb);
}

async function findDevByTelegramId(env, tgId) {
  const allPriv = await fsList(env, 'developers_private', 300);
  const match = allPriv.find((p) => String(p.telegramUserId || '') === String(tgId));
  if (!match) return null;
  const pub = await fsGet(env, `developers/${match.uid}`);
  return pub ? { priv: match, pub } : null;
}

async function handleTelegramWebhook(request, env, ctx) {
  if (env.TELEGRAM_WEBHOOK_SECRET) {
    const sig = request.headers.get('X-Telegram-Bot-Api-Secret-Token') || '';
    if (sig !== env.TELEGRAM_WEBHOOK_SECRET) return new Response('Forbidden', { status: 403 });
  }
  const update = await request.json().catch(() => ({}));
  ctx.waitUntil(processTelegramUpdate(env, update));
  return new Response('OK', { status: 200 });
}

async function processTelegramUpdate(env, update) {
  const storeUrl = (env.STORE_PUBLIC_URL || 'https://omor.is-a.dev/appstore').replace(/\/+$/, '');

  if (update.callback_query) {
    const cb = update.callback_query;
    const fromId = String(cb.from?.id || '');
    const data = String(cb.data || '');
    const chatId = cb.message?.chat?.id;
    const isAdminTg = env.ADMIN_TELEGRAM_ID && fromId === String(env.ADMIN_TELEGRAM_ID);

    if (data.startsWith('adm_')) {
      if (!isAdminTg) {
        await tgCall(env, 'answerCallbackQuery', { callback_query_id: cb.id, text: 'Admin only.', show_alert: true });
        return;
      }
      const [action, id] = data.split(':');
      if (action === 'adm_approve' && id) {
        const sub = await fsGet(env, `submissions/${id}`);
        if (sub) {
          await approveSubmissionServer(env, sub, 'Approved via Telegram Admin');
          await tgSend(env, chatId, `✅ Approved & published <b>${escapeHtml(sub.title)}</b>!`);
        }
      } else if (action === 'adm_hold' && id) {
        await fsPatch(env, `submissions/${id}`, { status: 'flagged', adminNote: 'Held via Telegram', updatedAt: new Date() });
        await tgSend(env, chatId, `⏸ Held submission <code>${escapeHtml(id)}</code>.`);
      } else if (action === 'adm_reject' && id) {
        const sub = await fsGet(env, `submissions/${id}`);
        await fsPatch(env, `submissions/${id}`, { status: 'rejected', adminNote: 'Rejected via Telegram review', updatedAt: new Date() });
        if (sub?.releaseId || sub?.releaseTag) {
          await deleteReleaseAndTag(env, Number(sub.releaseId || 0), sub.releaseTag || '');
          await fsPatch(env, `submissions/${id}`, { releaseDeleted: true, updatedAt: new Date() });
        }
        await tgSend(env, chatId, `❌ Rejected & removed release for <code>${escapeHtml(id)}</code>.`);
      } else if (action === 'adm_ban' && id) {
        const sub = await fsGet(env, `submissions/${id}`);
        if (sub) {
          await fsPatch(env, `banned_packages/${sub.packageName}`, {
            packageName: sub.packageName, reason: 'Banned via Telegram Admin', createdAt: new Date(),
          });
          await fsPatch(env, `submissions/${id}`, { status: 'rejected', adminNote: 'Package banned', updatedAt: new Date() });
          if (sub.releaseId || sub.releaseTag) {
            await deleteReleaseAndTag(env, Number(sub.releaseId || 0), sub.releaseTag || '');
          }
          await tgSend(env, chatId, `🚫 Permanently banned <code>${escapeHtml(sub.packageName)}</code>.`);
        }
      } else if (action === 'adm_stats') {
        await sendAdminStats(env, chatId);
      } else if (action === 'adm_pending') {
        await sendAdminPendingQueue(env, chatId);
      } else if (action === 'adm_reports') {
        await sendAdminReports(env, chatId);
      } else if (action === 'adm_feedback') {
        await sendAdminFeedback(env, chatId);
      } else if (action === 'adm_controls') {
        await sendAdminControls(env, chatId);
      } else if (action === 'adm_sync_cmds') {
        await registerBotCommands(env);
        await tgSend(env, chatId, '✅ Bot slash menu commands refreshed!');
      } else if (action === 'adm_broadcast_list') {
        await sendBroadcastPicker(env, chatId);
      } else if (action === 'adm_broadcast' && id) {
        const app = await fsGet(env, `apps/${id}`);
        if (app) {
          await broadcastApprovedApp(env, app, { isUpdate: false });
          await tgSend(env, chatId, `📢 Broadcasted <b>${escapeHtml(app.title)}</b> with photo to channel!`);
        }
      } else if (action === 'adm_rep_resolve' && id) {
        await fsPatch(env, `reports/${id}`, { status: 'resolved' });
        await tgSend(env, chatId, `✅ Report marked resolved.`);
      } else if (action === 'adm_fb_plan' && id) {
        await fsPatch(env, `feedback/${id}`, { status: 'planned', updatedAt: new Date() });
        await tgSend(env, chatId, `🗓 Feedback marked <b>planned</b>.`);
      } else if (action === 'adm_fb_done' && id) {
        await fsPatch(env, `feedback/${id}`, { status: 'resolved', updatedAt: new Date() });
        await tgSend(env, chatId, `✅ Feedback marked <b>resolved</b>.`);
      } else if (action === 'adm_maint_on' || action === 'adm_maint_off') {
        await fsPatch(env, 'store_config/main', { maintenanceMode: action === 'adm_maint_on', updatedAt: new Date() });
        await tgSend(env, chatId, `🛠 Maintenance mode: <b>${action === 'adm_maint_on' ? 'ON' : 'OFF'}</b>`);
      } else if (action === 'adm_auto_toggle') {
        const cfg = await fsGet(env, 'store_config/main');
        const next = cfg?.autoApproveEnabled !== true;
        await fsPatch(env, 'store_config/main', { autoApproveEnabled: next, updatedAt: new Date() });
        await tgSend(env, chatId, `⚡ Auto-Approve: <b>${next ? 'ON' : 'OFF'}</b>`);
      } else if (action === 'adm_beta_toggle') {
        const cfg = await fsGet(env, 'store_config/main');
        const next = cfg?.betaLabel === false;
        await fsPatch(env, 'store_config/main', { betaLabel: next, updatedAt: new Date() });
        await tgSend(env, chatId, `🏷 Beta Badge: <b>${next ? 'ON' : 'OFF'}</b>`);
      } else if (action === 'adm_bcast_toggle') {
        const cfg = await fsGet(env, 'store_config/main');
        const next = cfg?.autoBroadcastEnabled === false;
        await fsPatch(env, 'store_config/main', { autoBroadcastEnabled: next, updatedAt: new Date() });
        await tgSend(env, chatId, `📢 Auto-Broadcast: <b>${next ? 'ON' : 'OFF'}</b>`);
      } else if (action === 'adm_menu') {
        await sendMainMenu(env, chatId, fromId, isAdminTg, storeUrl);
      }
      await tgCall(env, 'answerCallbackQuery', { callback_query_id: cb.id });
      return;
    }

    if (data.startsWith('dev_rollback:')) {
      const pkg = data.slice('dev_rollback:'.length);
      const dev = await findDevByTelegramId(env, fromId);
      const app = await fsGet(env, `apps/${pkg}`);
      if (!dev || !app || (app.ownerId !== dev.pub.uid && !isAdminTg)) {
        await tgCall(env, 'answerCallbackQuery', { callback_query_id: cb.id, text: 'Not authorized.', show_alert: true });
        return;
      }
      if (!app.previousVersion || !app.previousDownloadUrl) {
        await tgCall(env, 'answerCallbackQuery', { callback_query_id: cb.id, text: 'No previous version saved.', show_alert: true });
        return;
      }
      await fsPatch(env, `apps/${pkg}`, {
        version: app.previousVersion,
        downloadUrl: app.previousDownloadUrl,
        releaseTag: app.previousReleaseTag || '',
        size: app.previousSize || app.size || '',
        sha256: app.previousSha256 || app.sha256 || '',
        previousVersion: '',
        previousDownloadUrl: '',
        previousReleaseTag: '',
        updatedAt: new Date(),
      });
      await tgSend(env, chatId, `↩️ Rolled back <b>${escapeHtml(app.title)}</b> to <b>v${escapeHtml(app.previousVersion)}</b>!`);
      await tgCall(env, 'answerCallbackQuery', { callback_query_id: cb.id });
      return;
    }

    if (data.startsWith('dev_toggle:')) {
      const pkg = data.slice('dev_toggle:'.length);
      const dev = await findDevByTelegramId(env, fromId);
      const app = await fsGet(env, `apps/${pkg}`);
      if (!dev || !app || (app.ownerId !== dev.pub.uid && !isAdminTg)) {
        await tgCall(env, 'answerCallbackQuery', { callback_query_id: cb.id, text: 'Not authorized.', show_alert: true });
        return;
      }
      if (app.status === 'banned') {
        await tgCall(env, 'answerCallbackQuery', { callback_query_id: cb.id, text: 'Banned app cannot be unhidden.', show_alert: true });
        return;
      }
      const next = app.status === 'published' ? 'hidden' : 'published';
      await fsPatch(env, `apps/${pkg}`, { status: next, updatedAt: new Date() });
      await tgSend(env, chatId, `👁 <b>${escapeHtml(app.title)}</b> is now <b>${next.toUpperCase()}</b>.`);
      await tgCall(env, 'answerCallbackQuery', { callback_query_id: cb.id });
      return;
    }

    if (data === 'dev_apps') {
      await sendDeveloperApps(env, chatId, fromId, storeUrl);
    } else if (data === 'dev_pending') {
      await sendDeveloperPending(env, chatId, fromId);
    } else if (data === 'dev_submit') {
      await tgSend(env, chatId,
        `📦 <b>Submit or Update APK</b>\n\n• <b>≤ 20 MB APK:</b> Send the <code>.apk</code> file directly in this chat with caption:\n<code>com.author.app 1.2.0</code>\n• <b>&gt; 20 MB APK:</b> Upload straight from your Developer Console:\n${storeUrl}/console/#submit\n\n✏️ <b>Quick Edit Commands:</b>\n<code>/editdesc com.app Short summary here</code>\n<code>/whatsnew com.app Bug fixes &amp; speed boost</code>`
      );
    } else if (data === 'dev_feedback') {
      await sendDeveloperFeedbackHistory(env, chatId, fromId);
    } else if (data === 'dev_menu') {
      await sendMainMenu(env, chatId, fromId, isAdminTg, storeUrl);
    }
    await tgCall(env, 'answerCallbackQuery', { callback_query_id: cb.id });
    return;
  }

  const msg = update.message;
  if (!msg) return;
  const chatId = msg.chat.id;
  const fromId = String(msg.from?.id || '');
  const username = msg.from?.username ? `@${msg.from.username}` : '';
  const text = String(msg.text || '').trim();
  const isAdminTg = env.ADMIN_TELEGRAM_ID && fromId === String(env.ADMIN_TELEGRAM_ID);

  // /start CODE (one-time safe linking)
  if (text.startsWith('/start')) {
    const code = text.split(/\s+/)[1]?.trim();
    if (code && /^[a-zA-Z0-9_-]{6,32}$/.test(code)) {
      const linkDoc = await fsGet(env, `telegram_links/${code}`);
      if (!linkDoc || linkDoc.used || Number(linkDoc.expiresAtMs || 0) < Date.now()) {
        await tgSend(env, chatId, '⚠️ Invalid or expired link code. Please generate a fresh link inside your Developer Console.');
        return;
      }
      await fsPatch(env, `developers_private/${linkDoc.uid}`, {
        telegramUserId: fromId,
        telegramUsername: username,
        telegramLinkedAt: new Date(),
        updatedAt: new Date(),
      });
      await fsPatch(env, `developers/${linkDoc.uid}`, {
        telegramLinked: true,
        telegramUsername: username,
        updatedAt: new Date(),
      });
      await fsDelete(env, `telegram_links/${code}`);
      await tgSend(env, chatId, `✅ <b>Connected!</b> Your Telegram account (${escapeHtml(username || fromId)}) is now linked to <b>@${escapeHtml(linkDoc.developerId)}</b>.\n\nUse /menu to manage your apps, stats, reviews & feedback.`);
      return;
    }
    return sendMainMenu(env, chatId, fromId, isAdminTg, storeUrl);
  }

  if (text === '/menu') return sendMainMenu(env, chatId, fromId, isAdminTg, storeUrl);
  if (text === '/apps') return sendDeveloperApps(env, chatId, fromId, storeUrl);
  if (text === '/pending') return isAdminTg ? sendAdminPendingQueue(env, chatId) : sendDeveloperPending(env, chatId, fromId);
  if (text === '/stats' && isAdminTg) return sendAdminStats(env, chatId);
  if (text.startsWith('/maintenance ') && isAdminTg) {
    const mode = text.split(/\s+/)[1]?.toLowerCase() === 'on';
    await fsPatch(env, 'store_config/main', { maintenanceMode: mode, updatedAt: new Date() });
    return tgSend(env, chatId, `🛠 Maintenance mode set to <b>${mode ? 'ON' : 'OFF'}</b>.`);
  }
  if (text.startsWith('/feature ') && isAdminTg) {
    return tgSend(env, chatId, 'ℹ️ Featured apps now update automatically to the 3 most recently published apps.');
  }
  if (text.startsWith('/broadcast ') && isAdminTg) {
    const pkg = text.split(/\s+/)[1]?.trim().toLowerCase() || '';
    const app = await fsGet(env, `apps/${pkg}`);
    if (!app) return tgSend(env, chatId, 'App not found.');
    await broadcastApprovedApp(env, app, { isUpdate: false });
    return tgSend(env, chatId, `📢 Broadcasted <b>${escapeHtml(app.title)}</b> to channel!`);
  }
  if (text.startsWith('/announce ') && isAdminTg) {
    const body = text.replace(/^\/announce\s+/i, '').trim();
    const cfg = await fsGet(env, 'store_config/main');
    const channel = env.TELEGRAM_CHANNEL_ID || cfg?.telegramChannelId || '';
    if (!channel || !body) return tgSend(env, chatId, 'Channel not configured or empty message.');
    await tgSend(env, channel, `📢 <b>Announcement</b>\n\n${escapeHtml(body)}`);
    return tgSend(env, chatId, '✅ Announcement posted to channel.');
  }
  if (text.startsWith('/replyfb ') && isAdminTg) {
    const rest = text.replace(/^\/replyfb\s+/i, '').trim();
    const sp = rest.indexOf(' ');
    if (sp < 2) return tgSend(env, chatId, 'Usage: <code>/replyfb fb_id Your reply here</code>');
    const fbId = rest.slice(0, sp).trim();
    const reply = rest.slice(sp + 1).trim().slice(0, 1000);
    const fb = await fsGet(env, `feedback/${fbId}`);
    if (!fb) return tgSend(env, chatId, 'Feedback not found.');
    await fsPatch(env, `feedback/${fbId}`, { adminReply: reply, status: 'resolved', updatedAt: new Date() });
    const priv = await fsGet(env, `developers_private/${fb.ownerId}`);
    if (priv?.telegramUserId) {
      await tgSend(env, priv.telegramUserId, `💬 <b>Admin replied to your feedback:</b>\n\n${escapeHtml(reply)}`);
    }
    return tgSend(env, chatId, '✅ Reply saved and sent to developer!');
  }
  if (text.startsWith('/editdesc ')) {
    const dev = await findDevByTelegramId(env, fromId);
    if (!dev && !isAdminTg) return tgSend(env, chatId, 'Link your developer account first.');
    const rest = text.replace(/^\/editdesc\s+/i, '').trim();
    const sp = rest.indexOf(' ');
    if (sp < 3) return tgSend(env, chatId, 'Usage: <code>/editdesc com.author.app Short description</code>');
    const pkg = rest.slice(0, sp).trim().toLowerCase();
    const desc = rest.slice(sp + 1).trim().slice(0, 160);
    const app = await fsGet(env, `apps/${pkg}`);
    if (!app || (!isAdminTg && app.ownerId !== dev?.pub.uid)) return tgSend(env, chatId, 'Not authorized or app not found.');
    await fsPatch(env, `apps/${pkg}`, { shortDesc: desc, updatedAt: new Date() });
    return tgSend(env, chatId, `✅ Updated description for <b>${escapeHtml(app.title)}</b>!`);
  }
  if (text.startsWith('/whatsnew ')) {
    const dev = await findDevByTelegramId(env, fromId);
    if (!dev && !isAdminTg) return tgSend(env, chatId, 'Link your developer account first.');
    const rest = text.replace(/^\/whatsnew\s+/i, '').trim();
    const sp = rest.indexOf(' ');
    if (sp < 3) return tgSend(env, chatId, 'Usage: <code>/whatsnew com.author.app Changelog notes</code>');
    const pkg = rest.slice(0, sp).trim().toLowerCase();
    const log = rest.slice(sp + 1).trim().slice(0, 1500);
    const app = await fsGet(env, `apps/${pkg}`);
    if (!app || (!isAdminTg && app.ownerId !== dev?.pub.uid)) return tgSend(env, chatId, 'Not authorized or app not found.');
    await fsPatch(env, `apps/${pkg}`, { changelog: log, updatedAt: new Date() });
    return tgSend(env, chatId, `✅ Updated changelog for <b>${escapeHtml(app.title)}</b>!`);
  }
  if (text === '/unlink') {
    const dev = await findDevByTelegramId(env, fromId);
    if (!dev) return tgSend(env, chatId, 'No developer account is linked.');
    await fsPatch(env, `developers_private/${dev.pub.uid}`, { telegramUserId: '', updatedAt: new Date() });
    await fsPatch(env, `developers/${dev.pub.uid}`, { telegramLinked: false, updatedAt: new Date() });
    return tgSend(env, chatId, '🔓 Telegram disconnected from your developer account.');
  }
  if (text.startsWith('/feedback')) {
    const dev = await findDevByTelegramId(env, fromId);
    if (!dev) {
      return tgSend(env, chatId, `Please link your Developer Account first at:\n${storeUrl}/console/#profile`);
    }
    const content = text.replace(/^\/feedback\s*/i, '').trim();
    if (content.length < 5) {
      return tgSend(env, chatId, 'Usage: <code>/feedback Your message (min 5 chars)</code>');
    }
    const fbId = `fb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    await fsPatch(env, `feedback/${fbId}`, {
      feedbackId: fbId,
      ownerId: dev.pub.uid,
      developerId: dev.pub.developerId,
      developerName: dev.pub.displayName,
      category: 'improvement',
      message: content.slice(0, 1500),
      adminReply: '',
      status: 'open',
      source: 'telegram',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    if (env.ADMIN_TELEGRAM_ID) {
      await tgSend(env, env.ADMIN_TELEGRAM_ID,
        `💬 <b>Feedback via Telegram</b>\nFrom: <b>${escapeHtml(dev.pub.displayName)}</b> (@${escapeHtml(dev.pub.developerId)})\n\n${escapeHtml(content.slice(0, 1200))}`
      );
    }
    return tgSend(env, chatId, '✅ Feedback sent! Thank you for helping improve App Store.');
  }

  // Direct APK upload inside Telegram (<= 20 MB)
  if (msg.document && /\.apk$/i.test(msg.document.file_name || '')) {
    const dev = await findDevByTelegramId(env, fromId);
    if (!dev) {
      return tgSend(env, chatId, `Please link your Developer Account first at:\n${storeUrl}/console/#profile`);
    }
    if (dev.pub.banned) return tgSend(env, chatId, 'Your developer account is suspended.');
    const size = Number(msg.document.file_size || 0);
    if (size > MAX_TG_FILE_BYTES) {
      return tgSend(env, chatId, `⚠️ This APK is ${formatBytes(size)}. Telegram allows bots to read files up to 20 MB.\nUpload directly via Developer Console:\n${storeUrl}/console/#submit`);
    }
    const caption = String(msg.caption || '').trim();
    const parts = caption.split(/\s+/);
    const pkg = String(parts[0] || '').toLowerCase();
    const version = String(parts[1] || '1.0.0').slice(0, 32);
    if (!PKG_REGEX.test(pkg)) {
      return tgSend(env, chatId, `To upload via Telegram, send the <code>.apk</code> with caption:\n<code>com.author.app 1.2.0</code>`);
    }
    await tgSend(env, chatId, `⏳ Uploading <b>${escapeHtml(pkg)} v${escapeHtml(version)}</b>...`);
    const fileInfo = await tgCall(env, 'getFile', { file_id: msg.document.file_id });
    const fPath = fileInfo?.result?.file_path;
    if (!fPath) return tgSend(env, chatId, '❌ Could not fetch APK from Telegram.');
    const binRes = await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${fPath}`);
    const apkBuf = await binRes.arrayBuffer();
    if (!isValidApkMagic(apkBuf)) return tgSend(env, chatId, '❌ Invalid APK file.');

    const existingApp = await fsGet(env, `apps/${pkg}`);
    if (existingApp?.ownerId && existingApp.ownerId !== dev.pub.uid) {
      return tgSend(env, chatId, '❌ This package name already belongs to another developer.');
    }
    const sha = await sha256Hex(apkBuf);
    const up = await createReleaseAndUploadApk(env, {
      pkg,
      version,
      ownerId: dev.pub.uid,
      apkStream: new Response(apkBuf).body,
      contentLength: apkBuf.byteLength,
      draft: true,
    });
    const subId = `sub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    await fsPatch(env, `submissions/${subId}`, {
      submissionId: subId,
      ownerId: dev.pub.uid,
      developerId: dev.pub.developerId,
      developerName: dev.pub.displayName,
      submissionType: existingApp && existingApp.ownerId === dev.pub.uid ? 'update' : 'new',
      packageName: pkg,
      title: existingApp?.title || pkg.split('.').pop(),
      shortDesc: existingApp?.shortDesc || `Android APK uploaded via Telegram (${pkg})`,
      fullDesc: existingApp?.fullDesc || '',
      category: existingApp?.category || 'Utilities',
      version,
      minAndroid: existingApp?.minAndroid || 'Android 7.0+',
      size: formatBytes(apkBuf.byteLength),
      sha256: sha,
      downloadUrl: up.downloadUrl,
      releaseTag: up.releaseTag,
      releaseId: up.releaseId,
      releaseDeleted: false,
      changelog: parts.slice(2).join(' ') || '',
      status: 'pending',
      flaggedReason: '',
      termsAccepted: true,
      publishAfterMs: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await notifyAdminSubmission(env, {
      submissionId: subId, packageName: pkg, version,
      title: existingApp?.title || pkg.split('.').pop(),
      developerId: dev.pub.developerId, developerName: dev.pub.displayName,
      size: formatBytes(apkBuf.byteLength), status: 'pending',
      shortDesc: existingApp?.shortDesc || '',
    });
    return tgSend(env, chatId, `✅ Received <b>${escapeHtml(pkg)} v${escapeHtml(version)}</b> (${formatBytes(apkBuf.byteLength)}).\nUnder review (typically 5–7 minutes).`);
  }

  return sendMainMenu(env, chatId, fromId, isAdminTg, storeUrl);
}

async function sendMainMenu(env, chatId, fromId, isAdminTg, storeUrl) {
  const dev = await findDevByTelegramId(env, fromId);
  const rows = [];
  if (dev) {
    rows.push([
      { text: '📱 My Apps', callback_data: 'dev_apps' },
      { text: '⏳ Pending', callback_data: 'dev_pending' },
    ]);
    rows.push([
      { text: '📦 Submit APK', callback_data: 'dev_submit' },
      { text: '💬 Feedback', callback_data: 'dev_feedback' },
    ]);
  }
  if (isAdminTg) {
    rows.push([
      { text: '📥 Pending Queue', callback_data: 'adm_pending' },
      { text: '📊 KPIs & Top 5', callback_data: 'adm_stats' },
    ]);
    rows.push([
      { text: '🚩 Reports', callback_data: 'adm_reports' },
      { text: '💬 Feedback Inbox', callback_data: 'adm_feedback' },
    ]);
    rows.push([
      { text: '📢 Broadcast App', callback_data: 'adm_broadcast_list' },
      { text: '⚙️ Store Controls', callback_data: 'adm_controls' },
    ]);
  }
  rows.push([
    { text: '🌐 Open Store', url: `${storeUrl}/` },
    { text: '🛠 Console', url: `${storeUrl}/console/` },
  ]);
  const greeting = dev
    ? `✨ <b>App Store · Beta</b>\nWelcome back, <b>${escapeHtml(dev.pub.displayName)}</b> (<code>@${escapeHtml(dev.pub.developerId)}</code>)\n\nChoose an action below:`
    : `✨ <b>App Store · Beta Bot</b>\nManage apps, analytics, updates &amp; feedback right from Telegram.\n\nLink your Developer Account at:\n${storeUrl}/console/#profile`;
  return tgSend(env, chatId, greeting, { inline_keyboard: rows });
}

async function sendDeveloperApps(env, chatId, fromId, storeUrl = 'https://omor.is-a.dev/appstore') {
  const dev = await findDevByTelegramId(env, fromId);
  if (!dev) return tgSend(env, chatId, 'No linked developer account found.');
  const apps = (await fsList(env, 'apps', 300)).filter((a) => a.ownerId === dev.pub.uid);
  if (!apps.length) {
    return tgSend(env, chatId, 'You have no published apps yet. Send an APK (≤20 MB) or use Developer Console!');
  }
  for (const a of apps.slice(0, 8)) {
    const statusIcon = a.status === 'published' ? '🟢' : a.status === 'hidden' ? '👁‍🗨' : '🚫';
    const text = [
      `${statusIcon} <b>${escapeHtml(a.title)}</b> · <code>v${escapeHtml(a.version)}</code>`,
      `Package: <code>${escapeHtml(a.packageName)}</code>`,
      `Downloads: <b>${Number(a.downloadCount || 0)}</b> · Rating: <b>${Number(a.ratingAvg || 0).toFixed(1)}</b> (${Number(a.ratingCount || 0)})`,
      a.lastHealthCheckOk === false ? '⚠️ <i>Download link needs attention!</i>' : '',
    ].filter(Boolean).join('\n');
    const kb = [
      [
        { text: '🔗 Share Page', url: `${storeUrl}/apk/${encodeURIComponent(a.packageName)}` },
        a.status !== 'banned' ? { text: a.status === 'published' ? '🙈 Hide' : '👁 Unhide', callback_data: `dev_toggle:${a.packageName}` } : null,
      ].filter(Boolean),
    ];
    if (a.previousVersion && a.previousDownloadUrl) {
      kb.push([{ text: `↩️ Rollback → v${a.previousVersion}`, callback_data: `dev_rollback:${a.packageName}` }]);
    }
    await tgSend(env, chatId, text, { inline_keyboard: kb });
  }
}

async function sendDeveloperPending(env, chatId, fromId) {
  const dev = await findDevByTelegramId(env, fromId);
  if (!dev) return tgSend(env, chatId, 'No linked developer account found.');
  const subs = (await fsList(env, 'submissions', 300)).filter((s) => s.ownerId === dev.pub.uid && s.status !== 'approved').slice(0, 8);
  if (!subs.length) return tgSend(env, chatId, '✅ No pending or rejected submissions right now.');
  const lines = subs.map((s) => `• <b>[${escapeHtml(s.status.toUpperCase())}]</b> ${escapeHtml(s.title)} v${escapeHtml(s.version)}${s.adminNote ? `\n  <i>${escapeHtml(s.adminNote)}</i>` : ''}`);
  return tgSend(env, chatId, `⏳ <b>Your Submissions</b>\n\n${lines.join('\n')}`);
}

async function sendDeveloperFeedbackHistory(env, chatId, fromId) {
  const dev = await findDevByTelegramId(env, fromId);
  if (!dev) return tgSend(env, chatId, 'No linked developer account found.');
  const items = (await fsList(env, 'feedback', 200)).filter((f) => f.ownerId === dev.pub.uid).slice(0, 5);
  const lines = items.length
    ? items.map((f) => `• <b>[${escapeHtml(f.status)}]</b> ${escapeHtml(String(f.message).slice(0, 120))}${f.adminReply ? `\n  ↪ <i>${escapeHtml(f.adminReply)}</i>` : ''}`)
    : ['No feedback sent yet.'];
  return tgSend(env, chatId, `💬 <b>Your Feedback</b>\n\n${lines.join('\n\n')}\n\nSend new:\n<code>/feedback Your idea or bug report</code>`);
}

async function sendAdminPendingQueue(env, chatId) {
  const subs = (await fsList(env, 'submissions', 200)).filter((s) => s.status === 'pending' || s.status === 'flagged').slice(0, 6);
  if (!subs.length) return tgSend(env, chatId, '✅ Pending queue is completely clear!');
  for (const s of subs) {
    await notifyAdminSubmission(env, s);
  }
}

async function sendAdminReports(env, chatId) {
  const reps = (await fsList(env, 'reports', 200)).filter((r) => r.status === 'open').slice(0, 6);
  if (!reps.length) return tgSend(env, chatId, '✅ No open reports!');
  for (const r of reps) {
    await tgSend(env, chatId,
      `🚩 <b>Report: ${escapeHtml(r.reason)}</b>\nApp: <code>${escapeHtml(r.packageName)}</code>\n${escapeHtml(r.details || '')}`,
      { inline_keyboard: [[{ text: '✅ Mark Resolved', callback_data: `adm_rep_resolve:${r._id}` }]] }
    );
  }
}

async function sendAdminFeedback(env, chatId) {
  const list = (await fsList(env, 'feedback', 200)).filter((f) => f.status !== 'resolved').slice(0, 6);
  if (!list.length) return tgSend(env, chatId, '✅ No unresolved feedback!');
  for (const f of list) {
    await tgSend(env, chatId,
      `💬 <b>${escapeHtml(f.developerName)}</b> (@${escapeHtml(f.developerId)}) · <i>${escapeHtml(f.category)}</i>\nID: <code>${escapeHtml(f._id)}</code>\n\n${escapeHtml(f.message)}\n\nReply: <code>/replyfb ${escapeHtml(f._id)} Your reply</code>`,
      { inline_keyboard: [[
        { text: '🗓 Planned', callback_data: `adm_fb_plan:${f._id}` },
        { text: '✅ Resolved', callback_data: `adm_fb_done:${f._id}` },
      ]] }
    );
  }
}

async function sendBroadcastPicker(env, chatId) {
  const apps = (await fsList(env, 'apps', 200)).filter((a) => a.status === 'published').slice(0, 10);
  if (!apps.length) return tgSend(env, chatId, 'No live apps to broadcast yet.');
  const rows = apps.map((a) => [{ text: `📢 ${a.title} v${a.version}`, callback_data: `adm_broadcast:${a.packageName}` }]);
  return tgSend(env, chatId, 'Pick an app to broadcast with photo to your channel:', { inline_keyboard: rows });
}

async function sendAdminControls(env, chatId) {
  const cfg = await fsGet(env, 'store_config/main') || {};
  const text = [
    '⚙️ <b>Store Controls</b>',
    `Maintenance: <b>${cfg.maintenanceMode ? 'ON' : 'OFF'}</b>`,
    `Auto-Approve: <b>${cfg.autoApproveEnabled === true ? 'ON' : 'OFF'}</b>`,
    `Beta Badge: <b>${cfg.betaLabel !== false ? 'ON' : 'OFF'}</b>`,
    `Auto-Broadcast: <b>${cfg.autoBroadcastEnabled !== false ? 'ON' : 'OFF'}</b>`,
    `Featured: <b>Auto (latest 3 published)</b>`,
    '',
    'Commands: <code>/announce text</code> · <code>/broadcast pkg</code>',
  ].join('\n');
  return tgSend(env, chatId, text, {
    inline_keyboard: [
      [
        { text: cfg.maintenanceMode ? '🟢 Maint OFF' : '🛠 Maint ON', callback_data: cfg.maintenanceMode ? 'adm_maint_off' : 'adm_maint_on' },
        { text: '⚡ Toggle Auto-Approve', callback_data: 'adm_auto_toggle' },
      ],
      [
        { text: '🏷 Toggle Beta Badge', callback_data: 'adm_beta_toggle' },
        { text: '📢 Toggle Broadcast', callback_data: 'adm_bcast_toggle' },
      ],
      [
        { text: '📋 Refresh Bot Menu (/)', callback_data: 'adm_sync_cmds' },
        { text: '◀️ Back', callback_data: 'adm_menu' },
      ],
    ],
  });
}

async function sendAdminStats(env, chatId) {
  const day = new Date().toISOString().slice(0, 10);
  const [apps, subs, devs, reports, feedbacks, todayDoc] = await Promise.all([
    fsList(env, 'apps', 500),
    fsList(env, 'submissions', 500),
    fsList(env, 'developers', 500),
    fsList(env, 'reports', 300),
    fsList(env, 'feedback', 300),
    fsGet(env, `daily_stats/${day}`).catch(() => null),
  ]);
  const live = apps.filter((a) => a.status === 'published');
  const dl = apps.reduce((sum, a) => sum + Number(a.downloadCount || 0), 0);
  const todayDl = Number(todayDoc?.completedDownloads || 0);
  const top5 = [...live].sort((a, b) => Number(b.downloadCount || 0) - Number(a.downloadCount || 0)).slice(0, 5);
  const pending = subs.filter((s) => s.status === 'pending' || s.status === 'flagged').length;
  const openRep = reports.filter((r) => r.status === 'open').length;
  const openFb = feedbacks.filter((f) => f.status === 'open').length;
  return tgSend(env, chatId, [
    '📊 <b>App Store Admin KPIs</b>',
    `Live Apps: <b>${live.length}</b>`,
    `Today Downloads: <b>${todayDl}</b>`,
    `Total Verified Downloads: <b>${dl}</b>`,
    `Developers: <b>${devs.length}</b>`,
    `Pending/Flagged: <b>${pending}</b> · Reports: <b>${openRep}</b> · Feedback: <b>${openFb}</b>`,
    top5.length ? `\n<b>Top Apps:</b>\n${top5.map((a, i) => `${i + 1}. ${escapeHtml(a.title)} — ${Number(a.downloadCount || 0)}`).join('\n')}` : '',
  ].filter(Boolean).join('\n'), {
    inline_keyboard: [[{ text: '◀️ Back to Menu', callback_data: 'adm_menu' }]],
  });
}

// ============================================================
// Cron Automation (every 2 minutes)
// ============================================================
async function approveSubmissionServer(env, sub, note = 'Approved after review') {
  const pkg = String(sub.packageName).toLowerCase();
  const existing = await fsGet(env, `apps/${pkg}`);
  // P0: Prevent app takeover — an update cannot overwrite another developer's app!
  if (existing && existing.ownerId && sub.ownerId && existing.ownerId !== sub.ownerId) {
    await fsPatch(env, `submissions/${sub.submissionId}`, {
      status: 'rejected',
      flaggedReason: 'Ownership mismatch: package belongs to another developer',
      adminNote: 'Rejected: package ownership mismatch',
      updatedAt: new Date(),
    });
    if (Number(sub.releaseId || 0) > 0 || sub.releaseTag) {
      await deleteReleaseAndTag(env, Number(sub.releaseId || 0), sub.releaseTag || '', pkg);
    }
    return { ok: false, error: 'Package already belongs to another developer.' };
  }
  let finalUrl = sub.downloadUrl || '';
  if (Number(sub.releaseId || 0) > 0) {
    const pubUrl = await publishDraftRelease(env, Number(sub.releaseId), pkg, sub.version, sub.ownerId || '');
    if (pubUrl) finalUrl = pubUrl;
  }

  // Copy pending media to live app media collection
  const subMedia = await fsList(env, `submissions/${sub.submissionId}/media`, 20);
  for (const m of subMedia) {
    await fsPatch(env, `apps/${pkg}/media/${m._id}`, {
      packageName: pkg,
      kind: m.kind,
      order: Number(m.order || 0),
      dataUrl: m.dataUrl,
      mimeType: m.mimeType || 'image/jpeg',
      byteSize: Number(m.byteSize || 1),
      createdAt: new Date(),
    });
  }

  // Archive previous version for 1-tap rollback & public Version History if updating
  if (existing && existing.version && existing.version !== sub.version) {
    await fsPatch(env, `apps/${pkg}/versions/${safeVersionId(existing.version)}`, {
      packageName: pkg,
      version: String(existing.version || '1.0.0').slice(0, 32),
      changelog: String(existing.changelog || '').slice(0, 1500),
      size: String(existing.size || '').slice(0, 32),
      sha256: String(existing.sha256 || '').slice(0, 128),
      downloadUrl: String(existing.downloadUrl || '').slice(0, 600),
      releaseTag: String(existing.releaseTag || '').slice(0, 160),
      publishedAt: existing.updatedAt || new Date(),
      createdAt: new Date(),
    }).catch((err) => console.warn('Archive version skip:', err?.message));
  }
  const prevFields = existing && existing.downloadUrl && existing.version !== sub.version
    ? {
        previousVersion: existing.version || '',
        previousDownloadUrl: existing.downloadUrl || '',
        previousReleaseTag: existing.releaseTag || '',
        previousSize: existing.size || '',
        previousSha256: existing.sha256 || '',
      }
    : {
        previousVersion: existing?.previousVersion || '',
        previousDownloadUrl: existing?.previousDownloadUrl || '',
        previousReleaseTag: existing?.previousReleaseTag || '',
        previousSize: existing?.previousSize || '',
        previousSha256: existing?.previousSha256 || '',
      };

  const savedApp = await fsPatch(env, `apps/${pkg}`, {
    packageName: pkg,
    ownerId: sub.ownerId || '',
    developerId: sub.developerId || '',
    developerName: sub.developerName || '',
    title: sub.title || pkg,
    shortDesc: sub.shortDesc || '',
    fullDesc: sub.fullDesc || '',
    category: sub.category || 'Utilities',
    version: sub.version || '1.0.0',
    minAndroid: sub.minAndroid || 'Android 7.0+',
    size: sub.size || '',
    sha256: sub.sha256 || '',
    downloadUrl: finalUrl,
    releaseTag: sub.releaseTag || '',
    releaseId: Number(sub.releaseId || 0),
    changelog: sub.changelog || '',
    ...prevFields,
    iconUrl: sub.iconUrl || existing?.iconUrl || '',
    ogImageUrl: sub.ogImageUrl || existing?.ogImageUrl || '',
    screenshotUrls: Array.isArray(sub.screenshotUrls) ? sub.screenshotUrls : (existing?.screenshotUrls || []),
    offline: Boolean(sub.offline),
    noAds: Boolean(sub.noAds),
    editorsPick: Boolean(existing?.editorsPick),
    status: 'published',
    downloadCount: Number(existing?.downloadCount || 0),
    ratingAvg: Number(existing?.ratingAvg || 0),
    ratingCount: Number(existing?.ratingCount || 0),
    publishedAt: existing?.publishedAt || existing?.createdAt || new Date(),
    createdAt: existing?.createdAt || new Date(),
    updatedAt: new Date(),
  });

  await fsPatch(env, `submissions/${sub.submissionId}`, {
    status: 'approved',
    adminNote: note,
    updatedAt: new Date(),
  });

  // Notify developer on Telegram & auto-broadcast to Channel
  const priv = await fsGet(env, `developers_private/${sub.ownerId}`);
  const storeUrl = (env.STORE_PUBLIC_URL || 'https://omor.is-a.dev/appstore').replace(/\/+$/, '');
  if (priv?.telegramUserId) {
    await tgSend(env, priv.telegramUserId,
      `🎉 <b>${escapeHtml(sub.title)} v${escapeHtml(sub.version)}</b> is now LIVE!\n${storeUrl}/apk/${encodeURIComponent(pkg)}`
    );
  }
  await broadcastApprovedApp(env, savedApp || { ...sub, downloadUrl: finalUrl }, { isUpdate: Boolean(existing) });
  await triggerPagesRebuild(env, true);
}

async function runCronTasks(env) {
  const cfg = await fsGet(env, 'store_config/main');
  // P0: Auto-approve is OFF by default until explicitly enabled by Admin
  const autoApprove = cfg?.autoApproveEnabled === true;
  const minDelayMs = Math.max(1, Number(cfg?.minDelayMin || 5)) * 60 * 1000;
  const blockedKw = Array.isArray(cfg?.blockedKeywords) && cfg.blockedKeywords.length ? cfg.blockedKeywords : DEFAULT_BLOCKED_KEYWORDS;
  const now = Date.now();
  const subs = await fsList(env, 'submissions', 300);

  for (const sub of subs) {
    // 1) Auto-approve clean pending apps ONLY when explicitly enabled & server-side checks pass
    const createdMs = typeof sub.createdAt === 'number' ? sub.createdAt : Date.parse(String(sub.createdAt || ''));
    const delayPassed = Number.isFinite(createdMs) && createdMs > 0 && (now - createdMs) >= minDelayMs;
    if (autoApprove && sub.status === 'pending' && delayPassed) {
      const banned = await fsGet(env, `banned_packages/${sub.packageName}`);
      if (banned) {
        await fsPatch(env, `submissions/${sub.submissionId}`, { status: 'rejected', adminNote: 'Banned package', updatedAt: new Date() });
        if (sub.releaseId || sub.releaseTag) {
          await deleteReleaseAndTag(env, Number(sub.releaseId || 0), sub.releaseTag || '', sub.packageName);
          await fsPatch(env, `submissions/${sub.submissionId}`, { releaseDeleted: true, updatedAt: new Date() });
        }
        continue;
      }
      // Server-side keyword re-check (never trust client status/flaggedReason)
      const matchedKw = detectBlockedKeyword([sub.packageName, sub.title, sub.shortDesc, sub.fullDesc, sub.changelog, sub.category], blockedKw);
      if (matchedKw) {
        await fsPatch(env, `submissions/${sub.submissionId}`, {
          status: 'flagged',
          flaggedReason: `Auto-flagged keyword: "${matchedKw}"`,
          updatedAt: new Date(),
        });
        if (env.ADMIN_TELEGRAM_ID) {
          await tgSend(env, env.ADMIN_TELEGRAM_ID, `⚠️ <b>Submission Held</b>\n${escapeHtml(sub.title)} (<code>${escapeHtml(sub.packageName)}</code>)\nMatched keyword: <code>${escapeHtml(matchedKw)}</code>`).catch(() => {});
        }
        continue;
      }
      await approveSubmissionServer(env, sub, 'Auto-approved after server review window');
    }

    // 2) Delete GitHub Release & tag for any rejected submission
    if (sub.status === 'rejected' && !sub.releaseDeleted && (Number(sub.releaseId || 0) > 0 || sub.releaseTag)) {
      await deleteReleaseAndTag(env, Number(sub.releaseId || 0), sub.releaseTag || '', sub.packageName);
      await fsPatch(env, `submissions/${sub.submissionId}`, { releaseDeleted: true, updatedAt: new Date() });
    }
  }

  // 3) Lightweight health check on up to 3 published apps
  const allApps = await fsList(env, 'apps', 300);
  const apps = allApps.filter((a) => a.status === 'published' && isSafeHttpsUrl(a.downloadUrl));
  apps.sort((a, b) => String(a.lastHealthCheckAt || '').localeCompare(String(b.lastHealthCheckAt || '')));
  for (const app of apps.slice(0, 3)) {
    let ok = false;
    try {
      const res = await fetch(app.downloadUrl, { method: 'HEAD', redirect: 'follow' });
      ok = res.ok;
    } catch { ok = false; }
    await fsPatch(env, `apps/${app.packageName}`, { lastHealthCheckOk: ok, lastHealthCheckAt: new Date(), updatedAt: new Date() });
    if (!ok && env.ADMIN_TELEGRAM_ID) {
      await tgSend(env, env.ADMIN_TELEGRAM_ID, `⚠️ <b>Broken APK Link Detected</b>\nApp: ${escapeHtml(app.title)} (<code>${escapeHtml(app.packageName)}</code>)`);
    }
  }

  // 4) Auto-verify developers 24 hours after their first published app
  const VERIFY_AFTER_MS = 24 * 60 * 60 * 1000;
  const publishedApps = allApps.filter((a) => a.status === 'published');
  const allDevs = await fsList(env, 'developers', 300);
  const storeUrl = (env.STORE_PUBLIC_URL || 'https://omor.is-a.dev/appstore').replace(/\/+$/, '');
  for (const dev of allDevs) {
    if (dev.verified || dev.banned) continue;
    const uid = String(dev.uid || dev._id || '');
    const devId = String(dev.developerId || '').toLowerCase();
    const devApps = publishedApps.filter((a) => (uid && a.ownerId === uid) || (devId && String(a.developerId || '').toLowerCase() === devId));
    if (!devApps.length) continue;

    let earliestMs = Infinity;
    for (const a of devApps) {
      const ms = typeof a.createdAt === 'number' ? a.createdAt : Date.parse(String(a.createdAt || ''));
      if (Number.isFinite(ms) && ms > 0 && ms < earliestMs) earliestMs = ms;
    }
    if (!Number.isFinite(earliestMs) || now - earliestMs < VERIFY_AFTER_MS) continue;

    // Only patch existing schema fields so client Firestore hasOnly rules stay 100% intact
    await fsPatch(env, `developers/${dev._id}`, {
      verified: true,
      updatedAt: new Date(),
    });
    const priv = await fsGet(env, `developers_private/${dev._id}`).catch(() => null);
    if (priv?.telegramUserId) {
      await tgSend(env, priv.telegramUserId,
        `🎉 <b>Congratulations!</b> Your developer profile (<b>@${escapeHtml(devId)}</b>) is now <b>Verified</b> with the blue badge!\n${storeUrl}/dev/${encodeURIComponent(devId)}`
      ).catch(() => {});
    }
    if (env.ADMIN_TELEGRAM_ID) {
      await tgSend(env, env.ADMIN_TELEGRAM_ID,
        `✅ Auto-verified developer <b>${escapeHtml(dev.displayName || devId)}</b> (<code>@${escapeHtml(devId)}</code>) — 24h after first published app.`
      ).catch(() => {});
    }
  }
}
