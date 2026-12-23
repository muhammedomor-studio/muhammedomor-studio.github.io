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
const MAX_APK_BYTES = 100 * 1024 * 1024; // 100 MB upload limit
const MAX_TG_FILE_BYTES = 20 * 1024 * 1024; // Telegram Bot API download cap

let cachedSaToken = { token: '', exp: 0 };

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    try {
      if (url.pathname === '/health' || url.pathname === '/') {
        return json({ ok: true, service: 'miniappstorebd-worker', version: '1.0.0' }, 200, request, env);
      }
      if (url.pathname === '/upload-apk' && request.method === 'POST') {
        return await handleUploadApk(request, env, ctx);
      }
      if (url.pathname.startsWith('/download/') && (request.method === 'GET' || request.method === 'HEAD')) {
        const pkg = decodeURIComponent(url.pathname.slice('/download/'.length)).trim().toLowerCase();
        return await handleDownloadApk(request, env, ctx, pkg);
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
      return json({ error: err?.message || 'Internal worker error' }, 500, request, env);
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
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Pkg, X-Version, X-File-Size',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Disposition, Accept-Ranges',
    'Vary': 'Origin',
  };
}

function json(data, status = 200, request = null, env = {}) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8' };
  if (request) Object.assign(headers, corsHeaders(request, env));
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

async function createReleaseAndUploadApk(env, { pkg, version, apkBytes, draft = true }) {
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
      body: draft ? 'Pending review — will publish automatically or be deleted if rejected.' : `Verified release ${pkg} v${version}`,
      draft,
      prerelease: false,
    }),
  });
  if (!relRes.ok) throw new Error(`Release create failed (HTTP ${relRes.status}): ${await relRes.text()}`);
  const rel = await relRes.json();

  const uploadUrl = String(rel.upload_url || '').replace(/\{.*$/, '') + `?name=${encodeURIComponent(assetName)}`;
  const upRes = await fetch(uploadUrl, {
    method: 'POST',
    headers: ghHeaders(env, 'application/vnd.android.package-archive'),
    body: apkBytes,
  });
  if (!upRes.ok) {
    // Clean up empty release on failed upload
    await deleteReleaseAndTag(env, rel.id, tag).catch(() => {});
    throw new Error(`APK asset upload failed (HTTP ${upRes.status})`);
  }
  const asset = await upRes.json();
  return {
    releaseId: Number(rel.id || 0),
    releaseTag: tag,
    downloadUrl: asset.browser_download_url || '',
    assetName,
  };
}

async function publishDraftRelease(env, releaseId, pkg, version) {
  if (!releaseId || !env.GITHUB_PAT) return null;
  const repo = env.GITHUB_REPO || 'muhammedomor-studio/appstore';
  const res = await fetch(`https://api.github.com/repos/${repo}/releases/${releaseId}`, {
    method: 'PATCH',
    headers: ghHeaders(env),
    body: JSON.stringify({ draft: false, body: `Published release for ${pkg} v${version}` }),
  });
  if (!res.ok) return null;
  const rel = await res.json();
  const apk = (rel.assets || []).find((a) => /\.apk$/i.test(a.name));
  return apk?.browser_download_url || null;
}

async function deleteReleaseAndTag(env, releaseId, releaseTag) {
  if (!env.GITHUB_PAT) return false;
  const repo = env.GITHUB_REPO || 'muhammedomor-studio/appstore';
  if (releaseId > 0) {
    await fetch(`https://api.github.com/repos/${repo}/releases/${releaseId}`, {
      method: 'DELETE',
      headers: ghHeaders(env),
    }).catch(() => {});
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
// Endpoint: POST /upload-apk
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

  const declaredSize = Number(request.headers.get('X-File-Size') || request.headers.get('Content-Length') || 0);
  if (declaredSize > MAX_APK_BYTES) return json({ error: 'APK exceeds 100 MB limit.' }, 413, request, env);

  const apkBuf = await request.arrayBuffer();
  if (!apkBuf.byteLength || apkBuf.byteLength > MAX_APK_BYTES) {
    return json({ error: 'Invalid APK file size (max 100 MB).' }, 400, request, env);
  }
  if (!isValidApkMagic(apkBuf)) {
    return json({ error: 'File is not a valid Android APK (invalid archive header).' }, 400, request, env);
  }

  const sha256 = await sha256Hex(apkBuf);
  const uploaded = await createReleaseAndUploadApk(env, { pkg, version, apkBytes: apkBuf, draft: true });

  return json({
    ok: true,
    downloadUrl: uploaded.downloadUrl,
    releaseTag: uploaded.releaseTag,
    releaseId: uploaded.releaseId,
    sha256,
    size: formatBytes(apkBuf.byteLength),
    byteSize: apkBuf.byteLength,
  }, 200, request, env);
}

// ============================================================
// Endpoint: GET /download/:pkg (100%-completed download counter!)
// ============================================================
async function handleDownloadApk(request, env, ctx, pkg) {
  if (!PKG_REGEX.test(pkg)) return json({ error: 'Invalid package name.' }, 400, request, env);
  const app = await fsGet(env, `apps/${pkg}`);
  if (!app || app.status !== 'published' || !app.downloadUrl) {
    return json({ error: 'App or APK not available.' }, 404, request, env);
  }
  if (!isSafeHttpsUrl(app.downloadUrl)) {
    return json({ error: 'Unsafe download target.' }, 400, request, env);
  }

  const isRange = Boolean(request.headers.get('Range'));
  const upstreamHeaders = { 'User-Agent': 'MiniAppStoreBD-Worker/1.0' };
  if (isRange) upstreamHeaders.Range = request.headers.get('Range');

  const upstream = await fetch(app.downloadUrl, {
    method: request.method === 'HEAD' ? 'HEAD' : 'GET',
    headers: upstreamHeaders,
    redirect: 'follow',
  });
  if (!upstream.ok && upstream.status !== 206) {
    return json({ error: `Upstream APK unavailable (HTTP ${upstream.status}).` }, 502, request, env);
  }

  const filename = `${pkg}-v${String(app.version || '1.0.0').replace(/[^a-zA-Z0-9._-]/g, '')}.apk`;
  const respHeaders = new Headers(corsHeaders(request, env));
  const contentLen = Number(upstream.headers.get('Content-Length') || 0);
  if (contentLen > 0) respHeaders.set('Content-Length', String(contentLen));
  respHeaders.set('Content-Type', 'application/vnd.android.package-archive');
  respHeaders.set('Content-Disposition', `attachment; filename="${filename}"`);
  respHeaders.set('Accept-Ranges', 'bytes');
  respHeaders.set('Cache-Control', 'no-store');

  if (request.method === 'HEAD' || !upstream.body) {
    return new Response(null, { status: upstream.status, headers: respHeaders });
  }

  // Only count non-range full GET transfers once 100% of bytes flush cleanly!
  const shouldTrack = !isRange && upstream.status === 200;
  let bytesSent = 0;
  const ip = request.headers.get('CF-Connecting-IP') || '0.0.0.0';
  const ua = request.headers.get('User-Agent') || '';
  const day = new Date().toISOString().slice(0, 10);

  const { readable, writable } = new TransformStream({
    transform(chunk, controller) {
      bytesSent += chunk.byteLength;
      controller.enqueue(chunk);
    },
    flush() {
      if (shouldTrack && bytesSent > 0 && (contentLen === 0 || bytesSent >= contentLen)) {
        ctx.waitUntil(recordVerifiedDownload(env, pkg, app.version || '1.0.0', ip, ua, day));
      }
    },
  });

  upstream.body.pipeTo(writable).catch(() => {
    // Aborted mid-download -> flush() does NOT fire, so partial downloads are NEVER counted!
  });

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
  await fsPatch(env, `daily_stats/${day}`, { date: day, updatedAt: new Date() }).catch(() => {});
  await fsIncrement(env, `daily_stats/${day}`, 'completedDownloads', 1);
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
  }
  return json({ ok: true }, 200, request, env);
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

async function broadcastApprovedApp(env, app) {
  const cfg = await fsGet(env, 'store_config/main');
  const channel = env.TELEGRAM_CHANNEL_ID || cfg?.telegramChannelId || '';
  if (!channel || cfg?.autoBroadcastEnabled === false) return;
  const storeUrl = (env.STORE_PUBLIC_URL || 'https://omor.is-a.dev/appstore').replace(/\/+$/, '');
  const text = [
    `📱 <b>${escapeHtml(app.title)}</b> v${escapeHtml(app.version)}`,
    `By: ${escapeHtml(app.developerName || 'MiniAppStoreBD')}`,
    app.size ? `Size: ${escapeHtml(app.size)} · ${escapeHtml(app.category || 'App')}` : escapeHtml(app.category || 'App'),
    '',
    escapeHtml(app.shortDesc || ''),
  ].join('\n');
  await tgSend(env, channel, text, {
    inline_keyboard: [[{ text: '⬇️ Download APK', url: `${storeUrl}/apk/${encodeURIComponent(app.packageName)}` }]],
  });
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
      } else if (action === 'adm_maint_on' || action === 'adm_maint_off') {
        await fsPatch(env, 'store_config/main', { maintenanceMode: action === 'adm_maint_on', updatedAt: new Date() });
        await tgSend(env, chatId, `🛠 Maintenance mode: <b>${action === 'adm_maint_on' ? 'ON' : 'OFF'}</b>`);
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

    if (data === 'dev_apps') {
      await sendDeveloperApps(env, chatId, fromId);
    } else if (data === 'dev_submit') {
      await tgSend(env, chatId,
        `📦 <b>Submit or Update APK</b>\n\n• <b>≤ 20 MB APK:</b> Send the <code>.apk</code> file directly in this chat!\n• <b>&gt; 20 MB APK:</b> Upload straight from your Developer Console:\n${storeUrl}/console/#submit`
      );
    } else if (data === 'dev_feedback') {
      await tgSend(env, chatId, `💬 Send your feedback anytime using:\n<code>/feedback Your message here</code>`);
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
  if (text === '/apps') return sendDeveloperApps(env, chatId, fromId);
  if (text === '/stats' && isAdminTg) return sendAdminStats(env, chatId);
  if (text.startsWith('/maintenance ') && isAdminTg) {
    const mode = text.split(/\s+/)[1]?.toLowerCase() === 'on';
    await fsPatch(env, 'store_config/main', { maintenanceMode: mode, updatedAt: new Date() });
    return tgSend(env, chatId, `🛠 Maintenance mode set to <b>${mode ? 'ON' : 'OFF'}</b>.`);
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

    const sha = await sha256Hex(apkBuf);
    const up = await createReleaseAndUploadApk(env, { pkg, version, apkBytes: apkBuf, draft: true });
    const existingApp = await fsGet(env, `apps/${pkg}`);
    const subId = `sub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const now = Date.now();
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
      termsAccepted: true,
      publishAfterMs: now + 6 * 60 * 1000,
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
    rows.push([{ text: '📱 My Apps & Stats', callback_data: 'dev_apps' }]);
    rows.push([{ text: '📦 Submit / Update APK', callback_data: 'dev_submit' }]);
    rows.push([{ text: '💬 Send Feedback', callback_data: 'dev_feedback' }]);
  }
  if (isAdminTg) {
    rows.push([{ text: '📊 Admin KPIs', callback_data: 'adm_stats' }]);
    rows.push([
      { text: '🛠 Maint ON', callback_data: 'adm_maint_on' },
      { text: '🟢 Maint OFF', callback_data: 'adm_maint_off' },
    ]);
  }
  rows.push([{ text: '🌐 Open Console', url: `${storeUrl}/console/` }]);
  const greeting = dev
    ? `👋 Welcome <b>${escapeHtml(dev.pub.displayName)}</b> (@${escapeHtml(dev.pub.developerId)})`
    : `👋 Welcome to <b>App Store (Beta)</b> Bot!\nLink your account from:\n${storeUrl}/console/#profile`;
  return tgSend(env, chatId, greeting, { inline_keyboard: rows });
}

async function sendDeveloperApps(env, chatId, fromId) {
  const dev = await findDevByTelegramId(env, fromId);
  if (!dev) return tgSend(env, chatId, 'No linked developer account found.');
  const [apps, subs] = await Promise.all([
    fsList(env, 'apps', 300),
    fsList(env, 'submissions', 300),
  ]);
  const myApps = apps.filter((a) => a.ownerId === dev.pub.uid);
  const mySubs = subs.filter((s) => s.ownerId === dev.pub.uid && s.status !== 'approved').slice(0, 5);
  if (!myApps.length && !mySubs.length) {
    return tgSend(env, chatId, 'You have no apps or pending submissions yet.');
  }
  const lines = [];
  const kb = [];
  for (const a of myApps.slice(0, 10)) {
    lines.push(`• <b>${escapeHtml(a.title)}</b> v${escapeHtml(a.version)} — ${a.downloadCount || 0} downloads (${escapeHtml(a.status)})`);
    if (a.previousVersion && a.previousDownloadUrl) {
      kb.push([{ text: `↩️ Rollback ${a.title} → v${a.previousVersion}`, callback_data: `dev_rollback:${a.packageName}` }]);
    }
  }
  for (const s of mySubs) {
    lines.push(`• [${escapeHtml(s.status.toUpperCase())}] <b>${escapeHtml(s.title)}</b> v${escapeHtml(s.version)}${s.adminNote ? ` — ${escapeHtml(s.adminNote)}` : ''}`);
  }
  return tgSend(env, chatId, `<b>Your Apps & Submissions</b>\n\n${lines.join('\n')}`, kb.length ? { inline_keyboard: kb } : null);
}

async function sendAdminStats(env, chatId) {
  const [apps, subs, devs, reports, feedbacks] = await Promise.all([
    fsList(env, 'apps', 500),
    fsList(env, 'submissions', 500),
    fsList(env, 'developers', 500),
    fsList(env, 'reports', 300),
    fsList(env, 'feedback', 300),
  ]);
  const dl = apps.reduce((sum, a) => sum + Number(a.downloadCount || 0), 0);
  const pending = subs.filter((s) => s.status === 'pending' || s.status === 'flagged').length;
  const openRep = reports.filter((r) => r.status === 'open').length;
  const openFb = feedbacks.filter((f) => f.status === 'open').length;
  return tgSend(env, chatId, [
    '📊 <b>App Store Admin KPIs</b>',
    `Live Apps: <b>${apps.filter((a) => a.status === 'published').length}</b>`,
    `Verified Downloads: <b>${dl}</b>`,
    `Pending/Flagged: <b>${pending}</b>`,
    `Developers: <b>${devs.length}</b>`,
    `Open Reports: <b>${openRep}</b>`,
    `Open Feedback: <b>${openFb}</b>`,
  ].join('\n'));
}

// ============================================================
// Cron Automation (every 2 minutes)
// ============================================================
async function approveSubmissionServer(env, sub, note = 'Auto-approved after review window') {
  const pkg = String(sub.packageName).toLowerCase();
  const existing = await fsGet(env, `apps/${pkg}`);
  let finalUrl = sub.downloadUrl || '';
  if (sub.releaseId > 0) {
    const pubUrl = await publishDraftRelease(env, Number(sub.releaseId), pkg, sub.version);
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

  // Archive previous version for 1-tap rollback if updating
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
    featured: Boolean(existing?.featured),
    editorsPick: Boolean(existing?.editorsPick),
    status: 'published',
    downloadCount: Number(existing?.downloadCount || 0),
    ratingAvg: Number(existing?.ratingAvg || 0),
    ratingCount: Number(existing?.ratingCount || 0),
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
  await broadcastApprovedApp(env, savedApp || { ...sub, downloadUrl: finalUrl });
}

async function runCronTasks(env) {
  const cfg = await fsGet(env, 'store_config/main');
  const autoApprove = cfg?.autoApproveEnabled !== false;
  const now = Date.now();
  const subs = await fsList(env, 'submissions', 300);

  for (const sub of subs) {
    // 1) Auto-approve clean pending apps after 5–7 min window
    if (autoApprove && sub.status === 'pending' && Number(sub.publishAfterMs || 0) > 0 && Number(sub.publishAfterMs) <= now) {
      const banned = await fsGet(env, `banned_packages/${sub.packageName}`);
      if (banned) {
        await fsPatch(env, `submissions/${sub.submissionId}`, { status: 'rejected', adminNote: 'Banned package', updatedAt: new Date() });
        if (sub.releaseId || sub.releaseTag) {
          await deleteReleaseAndTag(env, Number(sub.releaseId || 0), sub.releaseTag || '');
          await fsPatch(env, `submissions/${sub.submissionId}`, { releaseDeleted: true, updatedAt: new Date() });
        }
      } else {
        await approveSubmissionServer(env, sub);
      }
    }

    // 2) Delete GitHub Release & tag for any rejected submission
    if (sub.status === 'rejected' && !sub.releaseDeleted && (Number(sub.releaseId || 0) > 0 || sub.releaseTag)) {
      await deleteReleaseAndTag(env, Number(sub.releaseId || 0), sub.releaseTag || '');
      await fsPatch(env, `submissions/${sub.submissionId}`, { releaseDeleted: true, updatedAt: new Date() });
    }
  }

  // 3) Lightweight health check on up to 3 published apps
  const apps = (await fsList(env, 'apps', 200)).filter((a) => a.status === 'published' && isSafeHttpsUrl(a.downloadUrl));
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
}
