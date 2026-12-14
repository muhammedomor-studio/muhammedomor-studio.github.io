export type GaDatePreset = '24h' | '3d' | '7d' | '30d' | '365d' | 'all' | 'custom';

export interface GaOverviewMetrics {
  activeUsers: number;
  totalUsers: number;
  newUsers: number;
  sessions: number;
  screenPageViews: number;
  userEngagementDurationSec: number;
  averageSessionDurationSec: number;
  engagementRate: number;
  bounceRate: number;
}

export interface GaDailyPoint {
  date: string; // YYYY-MM-DD
  activeUsers: number;
  sessions: number;
  screenPageViews: number;
  engagementDurationSec: number;
}

export interface GaPageRow {
  pagePath: string;
  pageTitle: string;
  hostName: string;
  screenPageViews: number;
  activeUsers: number;
  userEngagementDurationSec: number;
  avgEngagementPerViewSec: number;
  engagementRate: number;
  bounceRate: number;
}

export interface GaSourceRow {
  sourceMedium: string;
  pageReferrer: string;
  activeUsers: number;
  sessions: number;
  screenPageViews: number;
  engagementRate: number;
}

export interface GaGeoRow {
  country: string;
  city: string;
  activeUsers: number;
  sessions: number;
  screenPageViews: number;
  userEngagementDurationSec: number;
}

export interface GaTechRow {
  deviceCategory: string;
  operatingSystem: string;
  browser: string;
  activeUsers: number;
  sessions: number;
  screenPageViews: number;
}

export interface GaHostRow {
  hostName: string;
  activeUsers: number;
  sessions: number;
  screenPageViews: number;
  userEngagementDurationSec: number;
}

export interface GaEventRow {
  eventName: string;
  eventCount: number;
  activeUsers: number;
}

export interface GaRealtimeSnapshot {
  activeUsers: number;
  topPages: Array<{ screenName: string; activeUsers: number }>;
  topCountries: Array<{ country: string; activeUsers: number }>;
  devices: Array<{ deviceCategory: string; activeUsers: number }>;
}

export interface GaDashboardSnapshot {
  fetchedAt: string;
  propertyId: string;
  hostFilter: string;
  startDate: string;
  endDate: string;
  overview: GaOverviewMetrics;
  daily: GaDailyPoint[];
  pages: GaPageRow[];
  sources: GaSourceRow[];
  geo: GaGeoRow[];
  tech: GaTechRow[];
  hosts: GaHostRow[];
  events: GaEventRow[];
  realtime: GaRealtimeSnapshot | null;
}

export interface GaDrilldownTarget {
  kind: 'section' | 'page';
  title: string;
  subtitle?: string;
  pathOrPrefix: string;
}

export interface GaDrilldownReport {
  fetchedAt: string;
  kind: 'section' | 'page';
  title: string;
  pathOrPrefix: string;
  totalViews: number;
  totalUsers: number;
  totalSessions: number;
  totalEngagementSec: number;
  avgEngagementPerViewSec: number;
  engagementRate: number;
  bounceRate: number;
  countries: GaGeoRow[];
  sources: GaSourceRow[];
  tech: GaTechRow[];
  subPages: GaPageRow[];
}

interface TokenClientLike {
  requestAccessToken: (opts?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: {
              access_token?: string;
              expires_in?: number;
              error?: string;
              error_description?: string;
            }) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => TokenClientLike;
          revoke?: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

const GA_READONLY_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';

let gsiScriptPromise: Promise<void> | null = null;

export function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Browser environment required.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gsiScriptPromise) return gsiScriptPromise;

  gsiScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In script.')), {
        once: true,
      });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiScriptPromise = null;
      reject(new Error('Google Identity script could not load. Check network or ad-blocker.'));
    };
    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}

export async function requestGa4AccessToken(
  oauthClientId: string,
  promptMode: '' | 'consent' | 'select_account' = ''
): Promise<{ accessToken: string; expiresAt: number }> {
  const cleanId = oauthClientId.trim();
  if (!cleanId) {
    throw new Error('OAuth Client ID is not configured yet.');
  }
  await loadGoogleIdentityScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google OAuth client failed to initialize.');
  }

  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: cleanId,
      scope: GA_READONLY_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(
            new Error(resp.error_description || resp.error || 'Google sign-in did not return an access token.')
          );
          return;
        }
        const ttlSec = Math.max(60, Number(resp.expires_in) || 3500);
        resolve({
          accessToken: resp.access_token,
          expiresAt: Date.now() + ttlSec * 1000,
        });
      },
      error_callback: (err) => {
        reject(new Error(err.message || err.type || 'Google Sign-In popup was closed or blocked.'));
      },
    });
    client.requestAccessToken({ prompt: promptMode });
  });
}

export function resolveGaDateRange(
  preset: GaDatePreset,
  customStart?: string,
  customEnd?: string
): { startDate: string; endDate: string } {
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const now = new Date();
  switch (preset) {
    case '24h':
      return { startDate: 'yesterday', endDate: 'today' };
    case '3d':
      return { startDate: '3daysAgo', endDate: 'today' };
    case '7d':
      return { startDate: '7daysAgo', endDate: 'today' };
    case '30d':
      return { startDate: '30daysAgo', endDate: 'today' };
    case '365d':
      return { startDate: '365daysAgo', endDate: 'today' };
    case 'all':
      return { startDate: '2020-01-01', endDate: 'today' };
    case 'custom': {
      const fallbackStart = new Date(now.getTime() - 30 * 86400_000);
      return {
        startDate: customStart && /^\d{4}-\d{2}-\d{2}$/.test(customStart) ? customStart : fmt(fallbackStart),
        endDate: customEnd && /^\d{4}-\d{2}-\d{2}$/.test(customEnd) ? customEnd : fmt(now),
      };
    }
  }
}

interface GaApiRow {
  dimensionValues?: Array<{ value?: string }>;
  metricValues?: Array<{ value?: string }>;
}

interface GaApiReportResponse {
  rows?: GaApiRow[];
  error?: { message?: string; code?: number; status?: string };
}

function numVal(row: GaApiRow | undefined, idx: number): number {
  const raw = row?.metricValues?.[idx]?.value;
  const parsed = raw ? Number(raw) : 0;
  return Number.isFinite(parsed) ? parsed : 0;
}

function dimVal(row: GaApiRow | undefined, idx: number): string {
  return row?.dimensionValues?.[idx]?.value || '';
}

function normalizeGaDate(yyyymmdd: string): string {
  if (/^\d{8}$/.test(yyyymmdd)) {
    return `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`;
  }
  return yyyymmdd;
}

function buildHostFilter(hostFilter: string) {
  const clean = hostFilter.trim();
  if (!clean) return undefined;
  return {
    filter: {
      fieldName: 'hostName',
      stringFilter: {
        matchType: 'EXACT',
        value: clean,
        caseSensitive: false,
      },
    },
  };
}

function escapeRegexForGa(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildPathAndHostFilter(
  matchType: 'EXACT' | 'SECTION',
  pathOrPrefix: string,
  hostFilter: string
) {
  let pathExpr: Record<string, unknown>;
  if (matchType === 'SECTION') {
    const cleanSeg = (pathOrPrefix || '/')
      .split('?')[0]
      .split('#')[0]
      .replace(/^\/+|\/+$/g, '')
      .toLowerCase();

    let regexPattern = '^/(bn/?)?$';
    if (cleanSeg === 'apps' || cleanSeg === 'projects') {
      regexPattern = '^/(bn/)?(apps|projects)(/|$)';
    } else if (cleanSeg) {
      regexPattern = `^/(bn/)?${escapeRegexForGa(cleanSeg)}(/|$)`;
    }

    pathExpr = {
      filter: {
        fieldName: 'pagePath',
        stringFilter: {
          matchType: 'FULL_REGEXP',
          value: regexPattern,
          caseSensitive: false,
        },
      },
    };
  } else {
    pathExpr = {
      filter: {
        fieldName: 'pagePath',
        stringFilter: {
          matchType: 'EXACT',
          value: pathOrPrefix || '/',
          caseSensitive: true,
        },
      },
    };
  }

  const hostExpr = buildHostFilter(hostFilter);
  if (!hostExpr) return pathExpr;
  return {
    andGroup: {
      expressions: [pathExpr, hostExpr],
    },
  };
}

async function callRunReport(
  propertyId: string,
  accessToken: string,
  body: Record<string, unknown>
): Promise<GaApiReportResponse> {
  const cleanProp = propertyId.trim().replace(/^properties\//, '');
  const res = await fetch(
    `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(cleanProp)}:runReport`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );
  const json = (await res.json()) as GaApiReportResponse;
  if (!res.ok) {
    throw new Error(json.error?.message || `GA4 Data API failed (${res.status})`);
  }
  return json;
}

async function callRealtimeReport(
  propertyId: string,
  accessToken: string,
  body: Record<string, unknown>
): Promise<GaApiReportResponse> {
  const cleanProp = propertyId.trim().replace(/^properties\//, '');
  const res = await fetch(
    `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(cleanProp)}:runRealtimeReport`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );
  const json = (await res.json()) as GaApiReportResponse;
  if (!res.ok) {
    throw new Error(json.error?.message || `GA4 Realtime API failed (${res.status})`);
  }
  return json;
}

export async function fetchGa4DashboardSnapshot(options: {
  propertyId: string;
  accessToken: string;
  startDate: string;
  endDate: string;
  hostFilter?: string;
}): Promise<GaDashboardSnapshot> {
  const { propertyId, accessToken, startDate, endDate, hostFilter = '' } = options;
  const dateRanges = [{ startDate, endDate }];
  const dimensionFilter = buildHostFilter(hostFilter);

  const overviewPromise = callRunReport(propertyId, accessToken, {
    dateRanges,
    ...(dimensionFilter ? { dimensionFilter } : {}),
    metrics: [
      { name: 'activeUsers' },
      { name: 'totalUsers' },
      { name: 'newUsers' },
      { name: 'sessions' },
      { name: 'screenPageViews' },
      { name: 'userEngagementDuration' },
      { name: 'averageSessionDuration' },
      { name: 'engagementRate' },
      { name: 'bounceRate' },
    ],
  });

  const dailyPromise = callRunReport(propertyId, accessToken, {
    dateRanges,
    ...(dimensionFilter ? { dimensionFilter } : {}),
    dimensions: [{ name: 'date' }],
    metrics: [
      { name: 'activeUsers' },
      { name: 'sessions' },
      { name: 'screenPageViews' },
      { name: 'userEngagementDuration' },
    ],
    orderBys: [{ dimension: { dimensionName: 'date' }, desc: false }],
    limit: 400,
  });

  const pagesPromise = callRunReport(propertyId, accessToken, {
    dateRanges,
    ...(dimensionFilter ? { dimensionFilter } : {}),
    dimensions: [{ name: 'pagePath' }, { name: 'pageTitle' }, { name: 'hostName' }],
    metrics: [
      { name: 'screenPageViews' },
      { name: 'activeUsers' },
      { name: 'userEngagementDuration' },
      { name: 'averageSessionDuration' },
      { name: 'engagementRate' },
      { name: 'bounceRate' },
    ],
    orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
    limit: 250,
  });

  const sourcesPromise = callRunReport(propertyId, accessToken, {
    dateRanges,
    ...(dimensionFilter ? { dimensionFilter } : {}),
    dimensions: [{ name: 'sessionSourceMedium' }, { name: 'pageReferrer' }],
    metrics: [
      { name: 'activeUsers' },
      { name: 'sessions' },
      { name: 'screenPageViews' },
      { name: 'engagementRate' },
    ],
    orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
    limit: 100,
  });

  const geoPromise = callRunReport(propertyId, accessToken, {
    dateRanges,
    ...(dimensionFilter ? { dimensionFilter } : {}),
    dimensions: [{ name: 'country' }, { name: 'city' }],
    metrics: [
      { name: 'activeUsers' },
      { name: 'sessions' },
      { name: 'screenPageViews' },
      { name: 'userEngagementDuration' },
    ],
    orderBys: [{ metric: { metricName: 'activeUsers' }, desc: true }],
    limit: 120,
  });

  const techPromise = callRunReport(propertyId, accessToken, {
    dateRanges,
    ...(dimensionFilter ? { dimensionFilter } : {}),
    dimensions: [{ name: 'deviceCategory' }, { name: 'operatingSystem' }, { name: 'browser' }],
    metrics: [{ name: 'activeUsers' }, { name: 'sessions' }, { name: 'screenPageViews' }],
    orderBys: [{ metric: { metricName: 'activeUsers' }, desc: true }],
    limit: 80,
  });

  const hostsPromise = callRunReport(propertyId, accessToken, {
    dateRanges,
    dimensions: [{ name: 'hostName' }],
    metrics: [
      { name: 'activeUsers' },
      { name: 'sessions' },
      { name: 'screenPageViews' },
      { name: 'userEngagementDuration' },
    ],
    orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
    limit: 40,
  });

  const eventsPromise = callRunReport(propertyId, accessToken, {
    dateRanges,
    ...(dimensionFilter ? { dimensionFilter } : {}),
    dimensions: [{ name: 'eventName' }],
    metrics: [{ name: 'eventCount' }, { name: 'activeUsers' }],
    orderBys: [{ metric: { metricName: 'eventCount' }, desc: true }],
    limit: 40,
  }).catch(() => ({ rows: [] } as GaApiReportResponse));

  const realtimePromise = Promise.all([
    callRealtimeReport(propertyId, accessToken, {
      dimensions: [{ name: 'unifiedScreenName' }],
      metrics: [{ name: 'activeUsers' }],
      limit: 10,
    }),
    callRealtimeReport(propertyId, accessToken, {
      dimensions: [{ name: 'country' }],
      metrics: [{ name: 'activeUsers' }],
      limit: 10,
    }),
    callRealtimeReport(propertyId, accessToken, {
      dimensions: [{ name: 'deviceCategory' }],
      metrics: [{ name: 'activeUsers' }],
      limit: 5,
    }),
  ]).catch(() => null);

  const [
    overviewRes,
    dailyRes,
    pagesRes,
    sourcesRes,
    geoRes,
    techRes,
    hostsRes,
    eventsRes,
    realtimeTuple,
  ] = await Promise.all([
    overviewPromise,
    dailyPromise,
    pagesPromise,
    sourcesPromise,
    geoPromise,
    techPromise,
    hostsPromise,
    eventsPromise,
    realtimePromise,
  ]);

  const ovRow = overviewRes.rows?.[0];
  const overview: GaOverviewMetrics = {
    activeUsers: numVal(ovRow, 0),
    totalUsers: numVal(ovRow, 1),
    newUsers: numVal(ovRow, 2),
    sessions: numVal(ovRow, 3),
    screenPageViews: numVal(ovRow, 4),
    userEngagementDurationSec: numVal(ovRow, 5),
    averageSessionDurationSec: numVal(ovRow, 6),
    engagementRate: numVal(ovRow, 7),
    bounceRate: numVal(ovRow, 8),
  };

  const daily: GaDailyPoint[] = (dailyRes.rows || []).map((row) => ({
    date: normalizeGaDate(dimVal(row, 0)),
    activeUsers: numVal(row, 0),
    sessions: numVal(row, 1),
    screenPageViews: numVal(row, 2),
    engagementDurationSec: numVal(row, 3),
  }));

  const pages: GaPageRow[] = (pagesRes.rows || []).map((row) => {
    const views = numVal(row, 0);
    const totalDur = numVal(row, 2);
    return {
      pagePath: dimVal(row, 0) || '/',
      pageTitle: dimVal(row, 1) || '(untitled)',
      hostName: dimVal(row, 2) || '',
      screenPageViews: views,
      activeUsers: numVal(row, 1),
      userEngagementDurationSec: totalDur,
      avgEngagementPerViewSec: views > 0 ? totalDur / views : numVal(row, 3),
      engagementRate: numVal(row, 4),
      bounceRate: numVal(row, 5),
    };
  });

  const sources: GaSourceRow[] = (sourcesRes.rows || []).map((row) => ({
    sourceMedium: dimVal(row, 0) || '(direct) / (none)',
    pageReferrer: dimVal(row, 1) || '(none)',
    activeUsers: numVal(row, 0),
    sessions: numVal(row, 1),
    screenPageViews: numVal(row, 2),
    engagementRate: numVal(row, 3),
  }));

  const geo: GaGeoRow[] = (geoRes.rows || []).map((row) => ({
    country: dimVal(row, 0) || '(not set)',
    city: dimVal(row, 1) || '(not set)',
    activeUsers: numVal(row, 0),
    sessions: numVal(row, 1),
    screenPageViews: numVal(row, 2),
    userEngagementDurationSec: numVal(row, 3),
  }));

  const tech: GaTechRow[] = (techRes.rows || []).map((row) => ({
    deviceCategory: dimVal(row, 0) || 'unknown',
    operatingSystem: dimVal(row, 1) || 'unknown',
    browser: dimVal(row, 2) || 'unknown',
    activeUsers: numVal(row, 0),
    sessions: numVal(row, 1),
    screenPageViews: numVal(row, 2),
  }));

  const hosts: GaHostRow[] = (hostsRes.rows || []).map((row) => ({
    hostName: dimVal(row, 0) || '(not set)',
    activeUsers: numVal(row, 0),
    sessions: numVal(row, 1),
    screenPageViews: numVal(row, 2),
    userEngagementDurationSec: numVal(row, 3),
  }));

  const events: GaEventRow[] = (eventsRes.rows || []).map((row) => ({
    eventName: dimVal(row, 0),
    eventCount: numVal(row, 0),
    activeUsers: numVal(row, 1),
  }));

  let realtime: GaRealtimeSnapshot | null = null;
  if (realtimeTuple) {
    const [rtScreens, rtCountries, rtDevices] = realtimeTuple;
    const devList = (rtDevices.rows || []).map((r) => ({
      deviceCategory: dimVal(r, 0),
      activeUsers: numVal(r, 0),
    }));
    const activeTotal = devList.reduce((acc, d) => acc + d.activeUsers, 0);
    realtime = {
      activeUsers: activeTotal,
      topPages: (rtScreens.rows || []).map((r) => ({
        screenName: dimVal(r, 0),
        activeUsers: numVal(r, 0),
      })),
      topCountries: (rtCountries.rows || []).map((r) => ({
        country: dimVal(r, 0),
        activeUsers: numVal(r, 0),
      })),
      devices: devList,
    };
  }

  return {
    fetchedAt: new Date().toISOString(),
    propertyId,
    hostFilter,
    startDate,
    endDate,
    overview,
    daily,
    pages,
    sources,
    geo,
    tech,
    hosts,
    events,
    realtime,
  };
}

export async function fetchGa4PageDrilldown(options: {
  propertyId: string;
  accessToken: string;
  startDate: string;
  endDate: string;
  hostFilter?: string;
  matchType: 'EXACT' | 'SECTION';
  pathOrPrefix: string;
  title: string;
}): Promise<GaDrilldownReport> {
  const {
    propertyId,
    accessToken,
    startDate,
    endDate,
    hostFilter = '',
    matchType,
    pathOrPrefix,
    title,
  } = options;
  const dateRanges = [{ startDate, endDate }];
  const dimensionFilter = buildPathAndHostFilter(matchType, pathOrPrefix, hostFilter);

  const summaryPromise = callRunReport(propertyId, accessToken, {
    dateRanges,
    dimensionFilter,
    metrics: [
      { name: 'screenPageViews' },
      { name: 'activeUsers' },
      { name: 'sessions' },
      { name: 'userEngagementDuration' },
      { name: 'averageSessionDuration' },
      { name: 'engagementRate' },
      { name: 'bounceRate' },
    ],
  });

  const countriesPromise = callRunReport(propertyId, accessToken, {
    dateRanges,
    dimensionFilter,
    dimensions: [{ name: 'country' }, { name: 'city' }],
    metrics: [
      { name: 'activeUsers' },
      { name: 'sessions' },
      { name: 'screenPageViews' },
      { name: 'userEngagementDuration' },
    ],
    orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
    limit: 80,
  });

  const sourcesPromise = callRunReport(propertyId, accessToken, {
    dateRanges,
    dimensionFilter,
    dimensions: [{ name: 'sessionSourceMedium' }, { name: 'pageReferrer' }],
    metrics: [
      { name: 'activeUsers' },
      { name: 'sessions' },
      { name: 'screenPageViews' },
      { name: 'engagementRate' },
    ],
    orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
    limit: 50,
  });

  const techPromise = callRunReport(propertyId, accessToken, {
    dateRanges,
    dimensionFilter,
    dimensions: [{ name: 'deviceCategory' }, { name: 'operatingSystem' }, { name: 'browser' }],
    metrics: [{ name: 'activeUsers' }, { name: 'sessions' }, { name: 'screenPageViews' }],
    orderBys: [{ metric: { metricName: 'activeUsers' }, desc: true }],
    limit: 50,
  });

  const subPagesPromise = callRunReport(propertyId, accessToken, {
    dateRanges,
    dimensionFilter,
    dimensions: [{ name: 'pagePath' }, { name: 'pageTitle' }, { name: 'hostName' }],
    metrics: [
      { name: 'screenPageViews' },
      { name: 'activeUsers' },
      { name: 'userEngagementDuration' },
      { name: 'averageSessionDuration' },
      { name: 'engagementRate' },
      { name: 'bounceRate' },
    ],
    orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
    limit: 80,
  });

  const [summaryRes, countriesRes, sourcesRes, techRes, subPagesRes] = await Promise.all([
    summaryPromise,
    countriesPromise,
    sourcesPromise,
    techPromise,
    subPagesPromise,
  ]);

  const ovRow = summaryRes.rows?.[0];
  const totalViews = numVal(ovRow, 0);
  const totalEngagementSec = numVal(ovRow, 3);

  const countries: GaGeoRow[] = (countriesRes.rows || []).map((row) => ({
    country: dimVal(row, 0) || '(not set)',
    city: dimVal(row, 1) || '(not set)',
    activeUsers: numVal(row, 0),
    sessions: numVal(row, 1),
    screenPageViews: numVal(row, 2),
    userEngagementDurationSec: numVal(row, 3),
  }));

  const sources: GaSourceRow[] = (sourcesRes.rows || []).map((row) => ({
    sourceMedium: dimVal(row, 0) || '(direct) / (none)',
    pageReferrer: dimVal(row, 1) || '(none)',
    activeUsers: numVal(row, 0),
    sessions: numVal(row, 1),
    screenPageViews: numVal(row, 2),
    engagementRate: numVal(row, 3),
  }));

  const tech: GaTechRow[] = (techRes.rows || []).map((row) => ({
    deviceCategory: dimVal(row, 0) || 'unknown',
    operatingSystem: dimVal(row, 1) || 'unknown',
    browser: dimVal(row, 2) || 'unknown',
    activeUsers: numVal(row, 0),
    sessions: numVal(row, 1),
    screenPageViews: numVal(row, 2),
  }));

  const subPages: GaPageRow[] = (subPagesRes.rows || []).map((row) => {
    const views = numVal(row, 0);
    const totalDur = numVal(row, 2);
    return {
      pagePath: dimVal(row, 0) || '/',
      pageTitle: dimVal(row, 1) || '(untitled)',
      hostName: dimVal(row, 2) || '',
      screenPageViews: views,
      activeUsers: numVal(row, 1),
      userEngagementDurationSec: totalDur,
      avgEngagementPerViewSec: views > 0 ? totalDur / views : numVal(row, 3),
      engagementRate: numVal(row, 4),
      bounceRate: numVal(row, 5),
    };
  });

  return {
    fetchedAt: new Date().toISOString(),
    kind: matchType === 'SECTION' ? 'section' : 'page',
    title,
    pathOrPrefix,
    totalViews,
    totalUsers: numVal(ovRow, 1),
    totalSessions: numVal(ovRow, 2),
    totalEngagementSec,
    avgEngagementPerViewSec: totalViews > 0 ? totalEngagementSec / totalViews : numVal(ovRow, 4),
    engagementRate: numVal(ovRow, 5),
    bounceRate: numVal(ovRow, 6),
    countries,
    sources,
    tech,
    subPages,
  };
}

export function formatDurationCompact(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds));
  if (sec < 60) return `${sec}s`;
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remSec = sec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${remSec}s`;
  return `${mins}m ${remSec}s`;
}

export function formatPercent(ratio: number): string {
  if (!Number.isFinite(ratio)) return '0%';
  return `${(ratio * 100).toFixed(1)}%`;
}

function escapeCsvCell(val: string | number | boolean | null | undefined): string {
  const s = val == null ? '' : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function rowsToCsv(headers: string[], rows: Array<Array<string | number>>): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function downloadCsvContent(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
