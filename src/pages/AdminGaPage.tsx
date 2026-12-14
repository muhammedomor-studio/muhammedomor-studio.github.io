import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Check,
  Copy,
  Download,
  FolderKanban,
  Globe,
  LayoutGrid,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { DelayedDeleteButton } from '../components/DelayedDeleteButton';
import {
  AnalyticsConfig,
  AnalyticsDomainProfile,
  Lang,
  PortfolioBundle,
} from '../types/portfolio';
import { DEFAULT_ANALYTICS_CONFIG } from '../utils/dataLoader';
import {
  downloadCsvContent,
  fetchGa4DashboardSnapshot,
  fetchGa4PageDrilldown,
  formatDurationCompact,
  formatPercent,
  GaDashboardSnapshot,
  GaDatePreset,
  GaDrilldownReport,
  GaDrilldownTarget,
  GaPageRow,
  requestGa4AccessToken,
  resolveGaDateRange,
  rowsToCsv,
} from '../utils/ga4Api';
import {
  AdminSessionConfig,
  commitBundleAtomically,
  getStoredAdminSession,
  grantAdminGaPortalAccess,
  hasAdminGaPortalGrant,
  loadBundleFromGitHub,
  verifyRepoWriteAccess,
} from '../utils/githubApi';
import { appHref } from '../utils/paths';
import { findProjectBySlug, findStoreProductBySlug, findWritingBySlug } from '../utils/seo';

interface AdminGaPageProps {
  initialBundle: PortfolioBundle;
  lang: Lang;
  onToggleLang: () => void;
  onBundleUpdated: (next: PortfolioBundle) => void;
}

type GaTab =
  | 'overview'
  | 'sections'
  | 'projects'
  | 'writings'
  | 'store'
  | 'audience'
  | 'pages'
  | 'settings';

const PRESET_OPTIONS: Array<{ id: GaDatePreset; en: string; bn: string }> = [
  { id: '24h', en: '24 Hours', bn: '২৪ ঘণ্টা' },
  { id: '3d', en: '3 Days', bn: '৩ দিন' },
  { id: '7d', en: '7 Days', bn: '৭ দিন' },
  { id: '30d', en: '30 Days', bn: '৩০ দিন' },
  { id: '365d', en: '1 Year', bn: '১ বছর' },
  { id: 'all', en: 'All Time', bn: 'অল-টাইম' },
  { id: 'custom', en: 'Custom', bn: 'কাস্টম' },
];

export const AdminGaPage: React.FC<AdminGaPageProps> = ({
  initialBundle,
  lang,
  onToggleLang,
  onBundleUpdated,
}) => {
  const isBn = lang === 'bn';

  // Strict Admin Portal Verification
  const [guardState, setGuardState] = useState<'checking' | 'denied' | 'allowed'>('checking');
  const [sessionCfg, setSessionCfg] = useState<AdminSessionConfig | null>(null);
  const [bundle, setBundle] = useState<PortfolioBundle>(() => structuredClone(initialBundle));

  // Settings form state
  const [analyticsDraft, setAnalyticsDraft] = useState<AnalyticsConfig>(
    () => initialBundle.site.analytics || DEFAULT_ANALYTICS_CONFIG
  );
  const [saveBusy, setSaveBusy] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [copiedOrigin, setCopiedOrigin] = useState(false);

  // Google OAuth access token strictly in memory (never persisted)
  const [googleToken, setGoogleToken] = useState<string>('');
  const [googleTokenExpiry, setGoogleTokenExpiry] = useState<number>(0);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  // Report controls
  const [activeTab, setActiveTab] = useState<GaTab>('overview');
  const [selectedProfileId, setSelectedProfileId] = useState<string>('primary');
  const [hostFilter, setHostFilter] = useState<string>('');
  const [datePreset, setDatePreset] = useState<GaDatePreset>('30d');
  const [customStart, setCustomStart] = useState<string>(() =>
    new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10)
  );
  const [customEnd, setCustomEnd] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [searchQuery, setSearchQuery] = useState('');

  // Fetched Data
  const [reportBusy, setReportBusy] = useState(false);
  const [reportError, setReportError] = useState('');
  const [snapshot, setSnapshot] = useState<GaDashboardSnapshot | null>(null);

  // Per-Section / Per-Link Drill-Down Modal
  const [drilldownTarget, setDrilldownTarget] = useState<GaDrilldownTarget | null>(null);
  const [drilldownBusy, setDrilldownBusy] = useState(false);
  const [drilldownError, setDrilldownError] = useState('');
  const [drilldownReport, setDrilldownReport] = useState<GaDrilldownReport | null>(null);

  useEffect(() => {
    let active = true;
    const verifyPortalAccess = async () => {
      const hasGrant = hasAdminGaPortalGrant();
      const stored = getStoredAdminSession();
      if (!hasGrant || !stored?.token) {
        if (active) setGuardState('denied');
        return;
      }
      try {
        await verifyRepoWriteAccess(stored);
        if (!active) return;
        setSessionCfg(stored);
        grantAdminGaPortalAccess(stored.repo);
        setGuardState('allowed');

        // Load latest bundle + SHAs from GitHub so saving settings here commits atomically
        const loaded = await loadBundleFromGitHub(stored);
        if (!active) return;
        setBundle(loaded.bundle);
        setAnalyticsDraft(loaded.bundle.site.analytics || DEFAULT_ANALYTICS_CONFIG);
      } catch {
        if (active) setGuardState('denied');
      }
    };
    void verifyPortalAccess();
    return () => {
      active = false;
    };
  }, []);

  const activeProfile = useMemo(() => {
    if (selectedProfileId === 'primary') {
      return {
        label: isBn ? 'প্রধান প্রপার্টি' : 'Primary Property',
        propertyId: (analyticsDraft.propertyId || '').trim(),
        measurementId: (analyticsDraft.measurementId || '').trim(),
        hostname: '',
      };
    }
    const found = analyticsDraft.profiles.find((p) => p.id === selectedProfileId);
    if (!found) {
      return {
        label: isBn ? 'প্রধান প্রপার্টি' : 'Primary Property',
        propertyId: (analyticsDraft.propertyId || '').trim(),
        measurementId: (analyticsDraft.measurementId || '').trim(),
        hostname: '',
      };
    }
    return {
      label: found.label || found.hostname || 'Custom Domain',
      propertyId: (found.propertyId || analyticsDraft.propertyId || '').trim(),
      measurementId: (found.measurementId || analyticsDraft.measurementId || '').trim(),
      hostname: found.hostname.trim(),
    };
  }, [analyticsDraft, selectedProfileId, isBn]);

  const activePropertyId = activeProfile.propertyId;
  const isGoogleConnected = Boolean(googleToken && Date.now() < googleTokenExpiry - 15_000);

  const loadReports = useCallback(
    async (tokenOverride?: string) => {
      const token = tokenOverride || googleToken;
      if (!token || Date.now() >= googleTokenExpiry - 10_000) {
        if (!tokenOverride) return;
      }
      if (!activePropertyId || !/^\d{4,}$/.test(activePropertyId)) {
        setReportError(
          isBn
            ? 'সঠিক GA4 Numeric Property ID (যেমন 481234567) সেটিংসে দিন।'
            : 'Please enter a valid numeric GA4 Property ID (e.g. 481234567) in GA4 Settings.'
        );
        return;
      }

      const { startDate, endDate } = resolveGaDateRange(datePreset, customStart, customEnd);
      setReportBusy(true);
      setReportError('');
      try {
        const data = await fetchGa4DashboardSnapshot({
          propertyId: activePropertyId,
          accessToken: token,
          startDate,
          endDate,
          hostFilter,
        });
        setSnapshot(data);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (/401|UNAUTHENTICATED|invalid_token/i.test(msg)) {
          setGoogleToken('');
          setGoogleTokenExpiry(0);
        }
        setReportError(msg);
      } finally {
        setReportBusy(false);
      }
    },
    [activePropertyId, customEnd, customStart, datePreset, googleToken, googleTokenExpiry, hostFilter, isBn]
  );

  useEffect(() => {
    if (guardState === 'allowed' && isGoogleConnected && activePropertyId) {
      void loadReports();
    }
  }, [guardState, isGoogleConnected, activePropertyId, datePreset, customStart, customEnd, hostFilter, loadReports]);

  const handleGoogleSignIn = async (promptMode: '' | 'select_account' = '') => {
    setAuthError('');
    if (!analyticsDraft.oauthClientId.trim()) {
      setActiveTab('settings');
      setAuthError(
        isBn
          ? 'প্রথমে নিচের GA4 Settings থেকে আপনার Google OAuth Client ID দিন এবং সেভ করুন।'
          : 'Please enter your Google OAuth Client ID in GA4 Settings first.'
      );
      return;
    }
    setAuthBusy(true);
    try {
      const res = await requestGa4AccessToken(analyticsDraft.oauthClientId, promptMode);
      setGoogleToken(res.accessToken);
      setGoogleTokenExpiry(res.expiresAt);
      if (activePropertyId) {
        await loadReports(res.accessToken);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : String(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignOut = () => {
    if (googleToken && window.google?.accounts?.oauth2?.revoke) {
      window.google.accounts.oauth2.revoke(googleToken);
    }
    setGoogleToken('');
    setGoogleTokenExpiry(0);
    setSnapshot(null);
    setDrilldownTarget(null);
    setDrilldownReport(null);
  };

  const openDrilldown = useCallback(
    async (target: GaDrilldownTarget) => {
      setDrilldownTarget(target);
      setDrilldownError('');
      setDrilldownReport(null);

      if (!googleToken || Date.now() >= googleTokenExpiry - 10_000) {
        setDrilldownError(
          isBn
            ? 'বিস্তারিত রিপোর্ট দেখতে অনুগ্রহ করে Google অ্যাকাউন্ট দিয়ে পুনরায় সাইন ইন করুন।'
            : 'Please sign in with Google again to inspect this detailed report.'
        );
        return;
      }
      if (!activePropertyId || !/^\d{4,}$/.test(activePropertyId)) {
        setDrilldownError(
          isBn ? 'সঠিক GA4 Numeric Property ID কনফিগার করা নেই।' : 'Valid numeric GA4 Property ID is required.'
        );
        return;
      }

      const { startDate, endDate } = resolveGaDateRange(datePreset, customStart, customEnd);
      setDrilldownBusy(true);
      try {
        const res = await fetchGa4PageDrilldown({
          propertyId: activePropertyId,
          accessToken: googleToken,
          startDate,
          endDate,
          hostFilter,
          matchType: target.kind === 'section' ? 'SECTION' : 'EXACT',
          pathOrPrefix: target.pathOrPrefix,
          title: target.title,
        });
        setDrilldownReport(res);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (/401|UNAUTHENTICATED|invalid_token/i.test(msg)) {
          setGoogleToken('');
          setGoogleTokenExpiry(0);
        }
        setDrilldownError(msg);
      } finally {
        setDrilldownBusy(false);
      }
    },
    [activePropertyId, customEnd, customStart, datePreset, googleToken, googleTokenExpiry, hostFilter, isBn]
  );

  const handleSaveAnalyticsSettings = async () => {
    if (!sessionCfg) return;
    setSaveBusy(true);
    setStatusBanner(null);
    try {
      const nextBundle: PortfolioBundle = {
        ...structuredClone(bundle),
        site: {
          ...bundle.site,
          analytics: {
            ...analyticsDraft,
            measurementId: analyticsDraft.measurementId.trim(),
            propertyId: analyticsDraft.propertyId.trim(),
            oauthClientId: analyticsDraft.oauthClientId.trim(),
            profiles: analyticsDraft.profiles.map((p) => ({
              ...p,
              label: p.label.trim() || p.hostname.trim() || 'Custom Domain',
              hostname: p.hostname.trim().toLowerCase(),
              measurementId: p.measurementId.trim(),
              propertyId: p.propertyId.trim(),
            })),
          },
        },
      };

      await commitBundleAtomically(
        sessionCfg,
        nextBundle,
        'Update GA4 analytics and custom domain profiles via /admin/ga'
      );
      setBundle(nextBundle);
      onBundleUpdated(nextBundle);
      setStatusBanner({
        type: 'ok',
        text: isBn
          ? 'GA4 সেটিংস GitHub-এ সেভ ও লাইভ হয়েছে। ১ মিনিটের মধ্যে সব পাবলিক পেজে কার্যকর হবে।'
          : 'GA4 analytics settings committed and live rebuild triggered.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'err',
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSaveBusy(false);
    }
  };

  const handleAddDomainProfile = () => {
    const newProfile: AnalyticsDomainProfile = {
      id: `domain-${Date.now().toString(36)}`,
      label: '',
      hostname: '',
      measurementId: analyticsDraft.measurementId,
      propertyId: analyticsDraft.propertyId,
    };
    setAnalyticsDraft((prev) => ({
      ...prev,
      profiles: [...prev.profiles, newProfile],
    }));
  };

  // Match GA4 page rows against portfolio Projects & Writings
  const projectRows = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.pages
      .filter((row) => /^\/(bn\/)?(apps|projects)\/[^/]+/i.test(row.pagePath))
      .map((row) => {
        const isBnPath = row.pagePath.startsWith('/bn/');
        const seg = row.pagePath.replace(/^\/(bn\/)?(apps|projects)\//i, '').split('/')[0] || '';
        const matched = findProjectBySlug(bundle.projects, seg);
        return {
          ...row,
          slug: seg,
          matchedTitle: matched?.title || row.pageTitle,
          langLabel: isBnPath ? 'BN' : 'EN',
        };
      })
      .filter((row) =>
        !q
          ? true
          : row.matchedTitle.toLowerCase().includes(q) ||
            row.pagePath.toLowerCase().includes(q)
      );
  }, [snapshot, bundle.projects, searchQuery]);

  const writingRows = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.pages
      .filter((row) => /^\/(bn\/)?writings\/[^/]+/i.test(row.pagePath))
      .map((row) => {
        const isBnPath = row.pagePath.startsWith('/bn/');
        const seg = row.pagePath.replace(/^\/(bn\/)?writings\//i, '').split('/')[0] || '';
        const matched = findWritingBySlug(bundle.writings, seg);
        const title = matched
          ? isBnPath
            ? matched.title.bn || matched.title.en
            : matched.title.en || matched.title.bn
          : row.pageTitle;
        return {
          ...row,
          slug: seg,
          matchedTitle: title,
          category: matched?.category || 'writing',
          langLabel: isBnPath ? 'BN' : 'EN',
        };
      })
      .filter((row) =>
        !q
          ? true
          : row.matchedTitle.toLowerCase().includes(q) ||
            row.pagePath.toLowerCase().includes(q)
      );
  }, [snapshot, bundle.writings, searchQuery]);

  const storeRows = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.pages
      .filter((row) => /^\/(bn\/)?store(\/|$)/i.test(row.pagePath))
      .map((row) => {
        const isBnPath = row.pagePath.startsWith('/bn/');
        const sub = row.pagePath.replace(/^\/(bn\/)?store\/?/i, '').replace(/\/+$/, '');
        const seg = sub.split('/')[0] || '';
        const matched = seg ? findStoreProductBySlug(bundle.store, seg) : undefined;
        const isCatalog = !seg;
        const title = isCatalog
          ? isBnPath
            ? 'স্টোর ক্যাটালগ (মূল পেজ)'
            : 'Store Catalog (Main Page)'
          : matched
            ? isBnPath
              ? matched.title.bn || matched.title.en
              : matched.title.en || matched.title.bn
            : row.pageTitle || seg;
        return {
          ...row,
          slug: seg || 'store-index',
          isCatalog,
          category: matched?.category || (isCatalog ? 'Catalog' : 'Product'),
          matchedTitle: title,
          langLabel: isBnPath ? 'BN' : 'EN',
        };
      })
      .filter((row) =>
        !q
          ? true
          : row.matchedTitle.toLowerCase().includes(q) ||
            row.pagePath.toLowerCase().includes(q) ||
            row.category.toLowerCase().includes(q)
      );
  }, [snapshot, bundle.store, searchQuery]);

  const sectionRows = useMemo(() => {
    type SectionSeed = {
      key: string;
      labelEn: string;
      labelBn: string;
      pathPrefix: string;
      enabled: boolean;
      targetTab: GaTab;
      order: number;
      isCustomSection?: boolean;
      itemCount: number;
      customSlug?: string;
    };
    const secFlags = bundle.site.sections;
    const seeds: SectionSeed[] = [
      {
        key: 'home',
        labelEn: 'Home',
        labelBn: 'হোম পেজ',
        pathPrefix: '/',
        enabled: true,
        targetTab: 'pages',
        order: 1,
        itemCount: 1,
      },
      {
        key: 'projects',
        labelEn: 'Projects & Apps',
        labelBn: 'প্রজেক্ট ও অ্যাপ',
        pathPrefix: '/apps',
        enabled: Boolean(secFlags.projectsEnabled),
        targetTab: 'projects',
        order: 2,
        itemCount: bundle.projects.length,
      },
      {
        key: 'writings',
        labelEn: 'Writings & Poetry',
        labelBn: 'গল্প ও কবিতা',
        pathPrefix: '/writings',
        enabled: Boolean(secFlags.writingsEnabled),
        targetTab: 'writings',
        order: 3,
        itemCount: bundle.writings.length,
      },
      {
        key: 'store',
        labelEn: 'Store & Products',
        labelBn: 'স্টোর ও পণ্য',
        pathPrefix: '/store',
        enabled: Boolean(secFlags.storeEnabled),
        targetTab: 'store',
        order: 4,
        itemCount: bundle.store.length,
      },
      {
        key: 'about',
        labelEn: 'About',
        labelBn: 'পরিচিতি',
        pathPrefix: '/about',
        enabled: Boolean(secFlags.aboutEnabled),
        targetTab: 'pages',
        order: 5,
        itemCount: 1,
      },
      {
        key: 'contact',
        labelEn: 'Contact',
        labelBn: 'যোগাযোগ',
        pathPrefix: '/contact',
        enabled: Boolean(secFlags.contactEnabled),
        targetTab: 'pages',
        order: 6,
        itemCount: 1,
      },
      {
        key: 'extra-pages',
        labelEn: 'Extra Pages (/p/...)',
        labelBn: 'এক্সট্রা পেজ (/p/...)',
        pathPrefix: '/p/',
        enabled: bundle.extraPages.pages.some((p) => p.status === 'published'),
        targetTab: 'pages',
        order: 7,
        itemCount: bundle.extraPages.pages.length,
      },
    ];

    const customSlugToKey = new Map<string, string>();
    const customSections = bundle.customSections?.sections || [];
    const customItems = bundle.customSections?.items || [];
    customSections.forEach((csec, idx) => {
      const cleanSlug = (csec.slug || '').replace(/^\/+|\/+$/g, '').toLowerCase();
      if (!cleanSlug) return;
      const key = `csec:${csec.id}`;
      customSlugToKey.set(cleanSlug, key);
      seeds.push({
        key,
        labelEn: csec.title.en || cleanSlug,
        labelBn: csec.title.bn || csec.title.en || cleanSlug,
        pathPrefix: `/${cleanSlug}`,
        enabled: Boolean(csec.enabled),
        targetTab: 'pages',
        order: 10 + idx,
        isCustomSection: true,
        itemCount: customItems.filter((it) => it.sectionId === csec.id).length,
        customSlug: cleanSlug,
      });
    });

    const map = new Map<
      string,
      {
        key: string;
        labelEn: string;
        labelBn: string;
        pathPrefix: string;
        enabled: boolean;
        targetTab: GaTab;
        order: number;
        isCustomSection: boolean;
        isCustomDiscovered: boolean;
        itemCount: number;
        views: number;
        users: number;
        totalSec: number;
        weightedEng: number;
        pageCount: number;
      }
    >();

    for (const s of seeds) {
      map.set(s.key, {
        ...s,
        isCustomSection: Boolean(s.isCustomSection),
        isCustomDiscovered: false,
        views: 0,
        users: 0,
        totalSec: 0,
        weightedEng: 0,
        pageCount: 0,
      });
    }

    if (snapshot) {
      for (const row of snapshot.pages) {
        const cleanPath = (row.pagePath || '/').split('?')[0].split('#')[0];
        const withoutBn = cleanPath.replace(/^\/bn(?=\/|$)/i, '') || '/';
        const firstSeg = withoutBn.replace(/^\/+/, '').split('/')[0]?.toLowerCase() || '';

        let secKey = 'home';
        if (!firstSeg) secKey = 'home';
        else if (firstSeg === 'apps' || firstSeg === 'projects') secKey = 'projects';
        else if (firstSeg === 'writings') secKey = 'writings';
        else if (firstSeg === 'store') secKey = 'store';
        else if (firstSeg === 'about') secKey = 'about';
        else if (firstSeg === 'contact') secKey = 'contact';
        else if (firstSeg === 'p') secKey = 'extra-pages';
        else if (customSlugToKey.has(firstSeg)) secKey = customSlugToKey.get(firstSeg)!;
        else secKey = `route:${firstSeg}`;

        if (!map.has(secKey)) {
          const pretty = firstSeg
            .split(/[-_]+/)
            .filter(Boolean)
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(' ');
          map.set(secKey, {
            key: secKey,
            labelEn: pretty || firstSeg,
            labelBn: `${pretty || firstSeg} (কাস্টম সেকশন)`,
            pathPrefix: `/${firstSeg}`,
            enabled: true,
            targetTab: 'pages',
            order: 50,
            isCustomSection: false,
            isCustomDiscovered: true,
            itemCount: 0,
            views: 0,
            users: 0,
            totalSec: 0,
            weightedEng: 0,
            pageCount: 0,
          });
        }

        const bucket = map.get(secKey)!;
        bucket.views += row.screenPageViews;
        bucket.users += row.activeUsers;
        bucket.totalSec += row.userEngagementDurationSec;
        bucket.weightedEng += row.engagementRate * Math.max(1, row.screenPageViews);
        bucket.pageCount += 1;
      }
    }

    const q = searchQuery.trim().toLowerCase();
    return Array.from(map.values())
      .map((b) => ({
        ...b,
        avgSec: b.views > 0 ? b.totalSec / b.views : 0,
        engagementRate: b.views > 0 ? b.weightedEng / b.views : 0,
      }))
      .filter((b) =>
        !q
          ? true
          : b.labelEn.toLowerCase().includes(q) ||
            b.labelBn.toLowerCase().includes(q) ||
            b.pathPrefix.toLowerCase().includes(q)
      )
      .sort((a, b) => (b.views !== a.views ? b.views - a.views : a.order - b.order));
  }, [
    snapshot,
    bundle.site.sections,
    bundle.projects.length,
    bundle.writings.length,
    bundle.store.length,
    bundle.extraPages.pages,
    bundle.customSections,
    searchQuery,
  ]);

  const filteredAllPages = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return snapshot.pages;
    return snapshot.pages.filter(
      (r) =>
        r.pagePath.toLowerCase().includes(q) ||
        r.pageTitle.toLowerCase().includes(q) ||
        r.hostName.toLowerCase().includes(q)
    );
  }, [snapshot, searchQuery]);

  // CSV Download Handlers
  const dateStamp = snapshot ? `${snapshot.startDate}_to_${snapshot.endDate}` : 'report';

  const exportPagesLikeCsv = (
    name: string,
    rows: Array<GaPageRow & { matchedTitle?: string; langLabel?: string }>
  ) => {
    const csv = rowsToCsv(
      [
        'Title',
        'Path',
        'Domain (Host)',
        'Language',
        'Page Views',
        'Active Users',
        'Total Time (sec)',
        'Avg Time / View (sec)',
        'Engagement Rate',
        'Bounce Rate',
      ],
      rows.map((r) => [
        r.matchedTitle || r.pageTitle,
        r.pagePath,
        r.hostName,
        r.langLabel || (r.pagePath.startsWith('/bn/') ? 'BN' : 'EN'),
        r.screenPageViews,
        r.activeUsers,
        Math.round(r.userEngagementDurationSec),
        Math.round(r.avgEngagementPerViewSec),
        formatPercent(r.engagementRate),
        formatPercent(r.bounceRate),
      ])
    );
    downloadCsvContent(`${name}-${dateStamp}.csv`, csv);
  };

  const exportDrilldownCsv = () => {
    if (!drilldownReport) return;
    const rows: Array<Array<string | number>> = [];
    rows.push([
      'Summary',
      drilldownReport.title,
      drilldownReport.pathOrPrefix,
      drilldownReport.totalViews,
      drilldownReport.totalUsers,
      drilldownReport.totalSessions,
      Math.round(drilldownReport.avgEngagementPerViewSec),
      formatPercent(drilldownReport.engagementRate),
    ]);
    for (const c of drilldownReport.countries) {
      rows.push([
        'Country & City',
        c.country,
        c.city,
        c.screenPageViews,
        c.activeUsers,
        c.sessions,
        Math.round(c.userEngagementDurationSec),
        '',
      ]);
    }
    for (const s of drilldownReport.sources) {
      rows.push([
        'Source & Referrer',
        s.sourceMedium,
        s.pageReferrer,
        s.screenPageViews,
        s.activeUsers,
        s.sessions,
        '',
        formatPercent(s.engagementRate),
      ]);
    }
    for (const t of drilldownReport.tech) {
      rows.push([
        'Device & Tech',
        `${t.deviceCategory} / ${t.operatingSystem}`,
        t.browser,
        t.screenPageViews,
        t.activeUsers,
        t.sessions,
        '',
        '',
      ]);
    }
    for (const p of drilldownReport.subPages) {
      rows.push([
        'Matching Link',
        p.pageTitle,
        p.pagePath,
        p.screenPageViews,
        p.activeUsers,
        '',
        Math.round(p.avgEngagementPerViewSec),
        formatPercent(p.engagementRate),
      ]);
    }
    const safeSlug = drilldownReport.pathOrPrefix.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home';
    const csv = rowsToCsv(
      ['Type', 'Label', 'Detail / URL / City', 'Views', 'Users', 'Sessions', 'Time (sec)', 'Eng Rate'],
      rows
    );
    downloadCsvContent(`drilldown-${safeSlug}-${dateStamp}.csv`, csv);
  };

  const exportFullReportCsv = () => {
    if (!snapshot) return;
    const rows: Array<Array<string | number>> = [];
    rows.push([
      'Overview',
      'Period Summary',
      `${snapshot.startDate} to ${snapshot.endDate}`,
      snapshot.hostFilter || 'All Hosts',
      snapshot.overview.screenPageViews,
      snapshot.overview.activeUsers,
      snapshot.overview.sessions,
      Math.round(snapshot.overview.averageSessionDurationSec),
      formatPercent(snapshot.overview.engagementRate),
    ]);
    for (const d of snapshot.daily) {
      rows.push(['Daily Trend', d.date, d.date, snapshot.hostFilter || 'All', d.screenPageViews, d.activeUsers, d.sessions, Math.round(d.engagementDurationSec), '']);
    }
    for (const sec of sectionRows) {
      rows.push(['Section Summary', sec.labelEn, sec.pathPrefix, snapshot.hostFilter || 'All', sec.views, sec.users, sec.pageCount, Math.round(sec.avgSec), formatPercent(sec.engagementRate)]);
    }
    for (const p of projectRows) {
      rows.push(['Project', p.matchedTitle, p.pagePath, p.hostName, p.screenPageViews, p.activeUsers, '', Math.round(p.avgEngagementPerViewSec), formatPercent(p.engagementRate)]);
    }
    for (const w of writingRows) {
      rows.push(['Writing', w.matchedTitle, w.pagePath, w.hostName, w.screenPageViews, w.activeUsers, '', Math.round(w.avgEngagementPerViewSec), formatPercent(w.engagementRate)]);
    }
    for (const st of storeRows) {
      rows.push(['Store', st.matchedTitle, st.pagePath, st.hostName, st.screenPageViews, st.activeUsers, '', Math.round(st.avgEngagementPerViewSec), formatPercent(st.engagementRate)]);
    }
    for (const s of snapshot.sources) {
      rows.push(['Traffic Source', s.sourceMedium, s.pageReferrer, '', s.screenPageViews, s.activeUsers, s.sessions, '', formatPercent(s.engagementRate)]);
    }
    for (const g of snapshot.geo) {
      rows.push(['Location', g.country, g.city, '', g.screenPageViews, g.activeUsers, g.sessions, Math.round(g.userEngagementDurationSec), '']);
    }
    for (const t of snapshot.tech) {
      rows.push(['Device/Tech', `${t.deviceCategory} / ${t.operatingSystem}`, t.browser, '', t.screenPageViews, t.activeUsers, t.sessions, '', '']);
    }
    for (const h of snapshot.hosts) {
      rows.push(['Domain Host', h.hostName, h.hostName, h.hostName, h.screenPageViews, h.activeUsers, h.sessions, Math.round(h.userEngagementDurationSec), '']);
    }
    const csv = rowsToCsv(
      ['Section', 'Label', 'Detail / Path', 'Domain', 'Page Views', 'Users', 'Sessions', 'Time (sec)', 'Rate'],
      rows
    );
    downloadCsvContent(`portfolio-full-analytics-${dateStamp}.csv`, csv);
  };

  // Checking Guard State
  if (guardState === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#040C24] text-[#F4F6FB]">
        <div className="text-center">
          <RefreshCw className="mx-auto h-6 w-6 animate-spin text-[#F5B614]" />
          <p className="mt-3 text-sm text-[#A9B7D6]">
            {isBn ? 'অ্যাডমিন অনুমোদন যাচাই হচ্ছে...' : 'Verifying Admin portal access...'}
          </p>
        </div>
      </div>
    );
  }

  // Strictly Blocked Outside Entry
  if (guardState === 'denied') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#040C24] px-4 text-[#F4F6FB]">
        <div className="w-full max-w-md rounded-2xl border border-red-400/35 bg-[#071A4A] p-7 text-center shadow-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-red-400/30 bg-red-950/50 text-red-300">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="font-display mt-4 text-2xl font-bold text-[#F4F6FB]">
            {isBn ? 'সরাসরি প্রবেশ অনুমোদিত নয়' : 'Direct Access Restricted'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#A9B7D6]">
            {isBn
              ? 'এই Analytics ড্যাশবোর্ডে শুধুমাত্র মূল অ্যাডমিন প্যানেলে লগইন করার পর ভেতর থেকেই প্রবেশ করা যায়।'
              : 'This Analytics workspace can only be opened after signing in through the main Admin Studio.'}
          </p>
          <a
            href={appHref('/admin/')}
            className="mt-6 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#F5B614] px-5 py-2.5 text-sm font-semibold text-[#040C24] hover:bg-[#FFE08A]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{isBn ? 'মূল অ্যাডমিন প্যানেলে যান' : 'Open Main Admin Studio'}</span>
          </a>
        </div>
      </div>
    );
  }

  const maxDailyViews = Math.max(
    1,
    ...(snapshot?.daily.map((d) => d.screenPageViews) || [1])
  );

  const tabs: Array<{ id: GaTab; en: string; bn: string; icon: React.ReactNode }> = [
    { id: 'overview', en: 'Overview', bn: 'ওভারভিউ', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'sections', en: 'All Sections', bn: 'সব সেকশন', icon: <LayoutGrid className="h-4 w-4" /> },
    { id: 'projects', en: 'Projects', bn: 'প্রজেক্ট', icon: <FolderKanban className="h-4 w-4" /> },
    { id: 'writings', en: 'Writings', bn: 'গল্প ও লেখা', icon: <BookOpen className="h-4 w-4" /> },
    { id: 'store', en: 'Store', bn: 'স্টোর', icon: <ShoppingBag className="h-4 w-4" /> },
    { id: 'audience', en: 'Sources & Geo', bn: 'উৎস ও দেশ', icon: <Users className="h-4 w-4" /> },
    { id: 'pages', en: 'All Pages', bn: 'সব পেজ', icon: <Globe className="h-4 w-4" /> },
    { id: 'settings', en: 'GA4 & Domains', bn: 'সেটিংস ও ডোমেইন', icon: <Settings className="h-4 w-4" /> },
  ];

  const inputCls =
    'mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#040C24] px-3.5 py-2 text-sm text-[#F4F6FB] focus:border-[#F5B614] focus:outline-none';

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#040C24] pb-10 text-[#F4F6FB]">
      {/* Sticky Top Header Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#051030]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 px-3 py-3 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
            <a
              href={appHref('/admin/')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#040C24] px-2.5 py-1.5 text-xs font-medium text-[#FFE08A] hover:border-[#F5B614] whitespace-nowrap shrink-0 sm:px-3"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{isBn ? 'মূল অ্যাডমিন' : 'Admin'}</span>
            </a>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] text-[#A9B7D6]">
                <span className="truncate">{bundle.site.name}</span>
                <span className="shrink-0">/</span>
                <span className="shrink-0 text-[#FFE08A] font-medium">GA4 API</span>
              </div>
              <h1 className="font-display truncate text-sm font-bold text-[#F4F6FB] sm:text-lg">
                {activeProfile.label}
                {activePropertyId ? (
                  <span className="ml-1.5 font-mono text-[11px] font-normal text-[#A9B7D6]">
                    #{activePropertyId}
                  </span>
                ) : null}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLang}
              className="min-h-[38px] rounded-xl border border-white/15 bg-[#040C24] px-2.5 text-xs font-semibold text-[#FFE08A] hover:border-[#F5B614] cursor-pointer whitespace-nowrap sm:px-3"
            >
              {isBn ? 'EN' : 'বাংলা'}
            </button>
            {snapshot && (
              <button
                type="button"
                onClick={exportFullReportCsv}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#F5B614]/45 bg-[#071A4A] px-2.5 text-xs font-semibold text-[#FFE08A] hover:bg-[#F5B614] hover:text-[#040C24] cursor-pointer whitespace-nowrap sm:px-3.5"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden xs:inline">{isBn ? 'সম্পূর্ণ CSV' : 'Full CSV'}</span>
                <span className="xs:hidden">CSV</span>
              </button>
            )}
            {isGoogleConnected && (
              <button
                type="button"
                disabled={reportBusy}
                onClick={() => void loadReports()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#F5B614] px-3 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] disabled:opacity-50 cursor-pointer whitespace-nowrap sm:px-3.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${reportBusy ? 'animate-spin' : ''}`} />
                <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6 space-y-5">
        {statusBanner && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-medium break-words ${
              statusBanner.type === 'ok'
                ? 'border-emerald-400/40 bg-emerald-950/50 text-emerald-200'
                : 'border-red-400/40 bg-red-950/50 text-red-200'
            }`}
          >
            {statusBanner.text}
          </div>
        )}

        {/* Controls Bar: Domain / Property Selector + Date Range + Google Connection */}
        <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-3.5 sm:p-4 space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Tab Strip — wraps neatly without horizontal scroll overflow */}
            <div className="flex flex-wrap items-center gap-1.5">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer sm:px-3.5 ${
                    activeTab === tab.id
                      ? 'bg-[#F5B614] text-[#040C24]'
                      : 'border border-white/10 bg-[#040C24]/70 text-[#A9B7D6] hover:text-[#FFE08A]'
                  }`}
                >
                  {tab.icon}
                  <span>{isBn ? tab.bn : tab.en}</span>
                </button>
              ))}
            </div>

            {/* Google OAuth Status / Connect */}
            <div className="flex flex-wrap items-center gap-2">
              {isGoogleConnected ? (
                <>
                  <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
                    <Check className="h-3.5 w-3.5 shrink-0" />
                    <span>{isBn ? 'Google Data API সংযুক্ত' : 'Google Connected'}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleGoogleSignIn('select_account')}
                    className="min-h-[36px] rounded-xl border border-white/15 bg-[#040C24] px-3 text-xs text-[#A9B7D6] hover:border-[#F5B614] hover:text-[#FFE08A] cursor-pointer whitespace-nowrap"
                  >
                    {isBn ? 'অ্যাকাউন্ট বদলান' : 'Switch Account'}
                  </button>
                  <button
                    type="button"
                    onClick={handleGoogleSignOut}
                    className="min-h-[36px] rounded-xl border border-red-400/35 px-3 text-xs text-red-200 hover:bg-red-950/40 cursor-pointer whitespace-nowrap"
                  >
                    {isBn ? 'ডিসকানেক্ট' : 'Disconnect'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleGoogleSignIn('')}
                  className="inline-flex w-full sm:w-auto min-h-[42px] items-center justify-center gap-2.5 rounded-xl border border-white/20 bg-white px-4 py-2 text-xs font-semibold text-slate-900 shadow-sm hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                  </svg>
                  <span>
                    {authBusy
                      ? isBn
                        ? 'সংযুক্ত হচ্ছে...'
                        : 'Connecting...'
                      : isBn
                        ? 'Sign in with Google (রিপোর্ট দেখুন)'
                        : 'Sign in with Google'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Date Range + Domain Filter Row */}
          {activeTab !== 'settings' && (
            <div className="flex flex-col gap-3 border-t border-white/10 pt-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                {PRESET_OPTIONS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setDatePreset(p.id)}
                    className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer whitespace-nowrap ${
                      datePreset === p.id
                        ? 'bg-[#FFE08A] text-[#040C24]'
                        : 'border border-white/15 bg-[#040C24] text-[#A9B7D6] hover:text-white'
                    }`}
                  >
                    {isBn ? p.bn : p.en}
                  </button>
                ))}
                {datePreset === 'custom' && (
                  <div className="mt-1 flex w-full flex-wrap items-center gap-1.5 sm:mt-0 sm:w-auto">
                    <input
                      type="date"
                      value={customStart}
                      onChange={(e) => setCustomStart(e.target.value)}
                      className="min-h-[36px] min-w-0 flex-1 sm:flex-none rounded-lg border border-white/15 bg-[#040C24] px-2 text-xs text-[#F4F6FB]"
                    />
                    <span className="text-xs text-[#A9B7D6]">—</span>
                    <input
                      type="date"
                      value={customEnd}
                      onChange={(e) => setCustomEnd(e.target.value)}
                      className="min-h-[36px] min-w-0 flex-1 sm:flex-none rounded-lg border border-white/15 bg-[#040C24] px-2 text-xs text-[#F4F6FB]"
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                {analyticsDraft.profiles.length > 0 && (
                  <select
                    value={selectedProfileId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedProfileId(nextId);
                      const prof = analyticsDraft.profiles.find((p) => p.id === nextId);
                      setHostFilter(prof?.hostname || '');
                    }}
                    className="min-h-[36px] w-full sm:w-auto max-w-full rounded-lg border border-white/15 bg-[#040C24] px-2.5 text-xs text-[#F4F6FB]"
                    aria-label="Property Profile"
                  >
                    <option value="primary">
                      {isBn ? 'প্রধান প্রপার্টি (সব ডোমেইন)' : 'Primary Property (All Domains)'}
                    </option>
                    {analyticsDraft.profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label || p.hostname} {p.hostname ? `(${p.hostname})` : ''}
                      </option>
                    ))}
                  </select>
                )}

                {snapshot && snapshot.hosts.length > 0 && (
                  <select
                    value={hostFilter}
                    onChange={(e) => setHostFilter(e.target.value)}
                    className="min-h-[36px] w-full sm:w-auto max-w-full rounded-lg border border-white/15 bg-[#040C24] px-2.5 text-xs text-[#F4F6FB]"
                    aria-label="Filter by Hostname"
                  >
                    <option value="">{isBn ? 'সব ডোমেইন (All Hosts)' : 'All Domains (Hosts)'}</option>
                    {snapshot.hosts.map((h) => (
                      <option key={h.hostName} value={h.hostName}>
                        {h.hostName} ({h.screenPageViews})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          )}
        </div>

        {(authError || reportError) && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-400/40 bg-red-950/50 px-4 py-3 text-xs text-red-200">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{authError || reportError}</span>
          </div>
        )}

        {/* Prompt to Setup / Connect when not yet viewing live data */}
        {activeTab !== 'settings' && !isGoogleConnected && (
          <div className="rounded-2xl border border-[#F5B614]/30 bg-[#071A4A] p-6 sm:p-8">
            <h2 className="font-display text-xl font-bold text-[#FFE08A]">
              {isBn
                ? 'Google Analytics 4 Data API সংযোগ করুন'
                : 'Connect Google Analytics 4 Data API'}
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-[#D8E1F5]">
              {!analyticsDraft.oauthClientId || !analyticsDraft.propertyId
                ? isBn
                  ? 'লাইভ রিপোর্ট দেখতে প্রথমে «সেটিংস ও ডোমেইন» ট্যাবে আপনার GA4 Measurement ID, Property ID এবং OAuth Client ID বসিয়ে সেভ করুন, তারপর উপরের Google বাটনে সাইন ইন করুন।'
                  : 'First configure your GA4 Measurement ID, Property ID, and OAuth Client ID in the GA4 & Domains tab, then click Sign in with Google above.'
                : isBn
                  ? 'সেটিংস কনফিগার করা আছে। আপনার সব ভিজিট, প্রজেক্ট, গল্প পঠন সময়, দেশ-শহর ও CSV রিপোর্ট দেখতে উপরের «Sign in with Google» বাটনে ক্লিক করুন।'
                  : 'Your GA4 configuration is ready. Click Sign in with Google above to load live reports and CSV exports.'}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              {analyticsDraft.oauthClientId && analyticsDraft.propertyId ? (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleGoogleSignIn('')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#F5B614] px-5 py-2.5 text-sm font-semibold text-[#040C24] hover:bg-[#FFE08A] cursor-pointer"
                >
                  <span>{isBn ? 'Google দিয়ে রিপোর্ট লোড করুন' : 'Connect Google Analytics'}</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/20 px-4 py-2 text-sm font-medium text-[#FFE08A] hover:border-[#F5B614] cursor-pointer"
              >
                <Settings className="h-4 w-4" />
                <span>{isBn ? 'GA4 ও কাস্টম ডোমেইন সেটিংস' : 'Open GA4 & Domain Settings'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Loading skeleton when fetching */}
        {activeTab !== 'settings' && isGoogleConnected && reportBusy && !snapshot && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <div
                key={n}
                className="h-24 animate-pulse rounded-xl border border-white/10 bg-[#071A4A]"
              />
            ))}
          </div>
        )}

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && snapshot && (
          <div className="space-y-6">
            {/* 8 KPI Cards (tabular-nums) */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                {
                  label: isBn ? 'মোট পেজ ভিউ' : 'Total Page Views',
                  val: snapshot.overview.screenPageViews.toLocaleString(),
                },
                {
                  label: isBn ? 'সক্রিয় ভিজিটর (Users)' : 'Active Users',
                  val: snapshot.overview.activeUsers.toLocaleString(),
                },
                {
                  label: isBn ? 'নতুন ভিজিটর' : 'New Users',
                  val: snapshot.overview.newUsers.toLocaleString(),
                },
                {
                  label: isBn ? 'মোট সেশন' : 'Sessions',
                  val: snapshot.overview.sessions.toLocaleString(),
                },
                {
                  label: isBn ? 'গড় থাকার সময়' : 'Avg Session Time',
                  val: formatDurationCompact(snapshot.overview.averageSessionDurationSec),
                },
                {
                  label: isBn ? 'মোট ব্যয়িত সময়' : 'Total Engagement Time',
                  val: formatDurationCompact(snapshot.overview.userEngagementDurationSec),
                },
                {
                  label: isBn ? 'এনগেজমেন্ট রেট' : 'Engagement Rate',
                  val: formatPercent(snapshot.overview.engagementRate),
                },
                {
                  label: isBn ? 'বাউন্স রেট' : 'Bounce Rate',
                  val: formatPercent(snapshot.overview.bounceRate),
                },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-xl border border-white/10 bg-[#071A4A] p-4"
                >
                  <p className="text-xs text-[#A9B7D6]">{kpi.label}</p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-[#FFE08A] tabular-nums">
                    {kpi.val}
                  </p>
                </div>
              ))}
            </div>

            {/* Daily Trend Chart + Realtime Active Visitors */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-5 lg:col-span-8">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-[#F4F6FB]">
                    {isBn ? 'দৈনিক ভিজিটর ও পেজ ভিউ ট্রেন্ড' : 'Daily Views & Visitors Trend'}
                  </h2>
                  <span className="font-mono text-xs text-[#A9B7D6] tabular-nums">
                    {snapshot.startDate} → {snapshot.endDate}
                  </span>
                </div>

                {snapshot.daily.length === 0 ? (
                  <p className="py-12 text-center text-sm text-[#A9B7D6]">
                    {isBn ? 'এই সময়সীমায় কোনো ডেটা পাওয়া যায়নি।' : 'No traffic recorded for this period yet.'}
                  </p>
                ) : (
                  <div className="mt-4">
                    <div className="flex h-44 items-end gap-1 border-b border-white/10 pb-2">
                      {snapshot.daily.slice(-60).map((pt) => {
                        const pct = Math.max(4, Math.round((pt.screenPageViews / maxDailyViews) * 100));
                        return (
                          <div
                            key={pt.date}
                            title={`${pt.date}: ${pt.screenPageViews} views, ${pt.activeUsers} users`}
                            className="group relative flex flex-1 flex-col items-center justify-end h-full"
                          >
                            <div
                              style={{ height: `${pct}%` }}
                              className="w-full min-w-[3px] rounded-t bg-[#F5B614]/80 transition-opacity group-hover:bg-[#FFE08A]"
                            />
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-2 flex justify-between text-[11px] font-mono text-[#A9B7D6] tabular-nums">
                      <span>{snapshot.daily[0]?.date}</span>
                      <span>{snapshot.daily[snapshot.daily.length - 1]?.date}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Realtime Last 30 Minutes */}
              <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-5 lg:col-span-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-[#F4F6FB]">
                    {isBn ? 'লাইভ (গত ৩০ মিনিট)' : 'Realtime (Last 30m)'}
                  </h2>
                  <span className="font-mono text-2xl font-bold text-emerald-300 tabular-nums">
                    {snapshot.realtime ? snapshot.realtime.activeUsers : 0}
                  </span>
                </div>
                <div className="mt-4 space-y-3 text-xs">
                  <div>
                    <p className="text-[#A9B7D6]">{isBn ? 'সক্রিয় পেজসমূহ' : 'Active Screens / Pages'}</p>
                    <div className="mt-1.5 space-y-1">
                      {snapshot.realtime?.topPages.length ? (
                        snapshot.realtime.topPages.slice(0, 5).map((p) => (
                          <div key={p.screenName} className="flex items-center justify-between gap-2 text-[#F4F6FB]">
                            <span className="truncate">{p.screenName}</span>
                            <span className="font-mono text-[#FFE08A] tabular-nums">{p.activeUsers}</span>
                          </div>
                        ))
                      ) : (
                        <p className="text-[#A9B7D6]/75">
                          {isBn ? 'বর্তমানে কোনো সক্রিয় ভিজিটর নেই' : 'No active visitors right now'}
                        </p>
                      )}
                    </div>
                  </div>
                  {snapshot.realtime?.topCountries.length ? (
                    <div className="border-t border-white/10 pt-2.5">
                      <p className="text-[#A9B7D6]">{isBn ? 'দেশ' : 'Active Countries'}</p>
                      <div className="mt-1 space-y-1">
                        {snapshot.realtime.topCountries.slice(0, 4).map((c) => (
                          <div key={c.country} className="flex items-center justify-between">
                            <span>{c.country}</span>
                            <span className="font-mono text-[#FFE08A] tabular-nums">{c.activeUsers}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Domain / Hostname Breakdown + Custom Events */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="min-w-0 rounded-2xl border border-white/10 bg-[#071A4A] p-4 sm:p-5">
                <h3 className="font-display text-base font-bold text-[#F4F6FB]">
                  {isBn ? 'ডোমেইন অনুযায়ী ভিজিট (Domains / Hosts)' : 'Traffic by Domain (Hostname)'}
                </h3>
                {/* Mobile Cards */}
                <div className="mt-3 space-y-2 md:hidden">
                  {snapshot.hosts.map((h) => (
                    <div
                      key={h.hostName}
                      className="rounded-xl border border-white/10 bg-[#040C24]/70 p-3 text-xs"
                    >
                      <p className="font-mono font-semibold text-[#FFE08A] break-all">{h.hostName}</p>
                      <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                        <div>
                          <span className="text-[#A9B7D6]">{isBn ? 'ভিউ' : 'Views'}</span>
                          <p className="font-mono font-bold text-[#F4F6FB] tabular-nums">{h.screenPageViews}</p>
                        </div>
                        <div>
                          <span className="text-[#A9B7D6]">{isBn ? 'ভিজিটর' : 'Users'}</span>
                          <p className="font-mono font-bold text-[#F4F6FB] tabular-nums">{h.activeUsers}</p>
                        </div>
                        <div>
                          <span className="text-[#A9B7D6]">{isBn ? 'সময়' : 'Time'}</span>
                          <p className="font-mono font-bold text-[#F4F6FB] tabular-nums">
                            {formatDurationCompact(h.userEngagementDurationSec)}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                {/* Desktop Table */}
                <div className="mt-3 hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 text-[#A9B7D6]">
                      <tr>
                        <th className="py-2 pr-3">Host</th>
                        <th className="py-2 px-2 text-right">Views</th>
                        <th className="py-2 px-2 text-right">Users</th>
                        <th className="py-2 pl-2 text-right">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {snapshot.hosts.map((h) => (
                        <tr key={h.hostName} className="hover:bg-white/5">
                          <td className="py-2 pr-3 font-mono text-[#FFE08A] break-all">{h.hostName}</td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums">{h.screenPageViews}</td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums">{h.activeUsers}</td>
                          <td className="py-2 pl-2 text-right font-mono tabular-nums">
                            {formatDurationCompact(h.userEngagementDurationSec)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="min-w-0 rounded-2xl border border-white/10 bg-[#071A4A] p-4 sm:p-5">
                <h3 className="font-display text-base font-bold text-[#F4F6FB]">
                  {isBn ? 'ইভেন্ট ও পাঠক কার্যক্রম' : 'Tracked Events & Reading Signals'}
                </h3>
                {/* Mobile Cards */}
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 md:hidden">
                  {snapshot.events.slice(0, 12).map((ev) => (
                    <div
                      key={ev.eventName}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#040C24]/70 px-3 py-2 text-xs"
                    >
                      <span className="font-mono text-[#F4F6FB] truncate">{ev.eventName}</span>
                      <span className="font-mono font-bold text-[#FFE08A] tabular-nums shrink-0">
                        {ev.eventCount} ({ev.activeUsers}u)
                      </span>
                    </div>
                  ))}
                </div>
                {/* Desktop Table */}
                <div className="mt-3 hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 text-[#A9B7D6]">
                      <tr>
                        <th className="py-2 pr-3">Event Name</th>
                        <th className="py-2 px-2 text-right">Count</th>
                        <th className="py-2 pl-2 text-right">Users</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {snapshot.events.slice(0, 12).map((ev) => (
                        <tr key={ev.eventName} className="hover:bg-white/5">
                          <td className="py-2 pr-3 font-mono text-[#F4F6FB]">{ev.eventName}</td>
                          <td className="py-2 px-2 text-right font-mono text-[#FFE08A] tabular-nums">
                            {ev.eventCount}
                          </td>
                          <td className="py-2 pl-2 text-right font-mono tabular-nums">{ev.activeUsers}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Dynamic Portfolio Sections Snapshot */}
            <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-[#F4F6FB]">
                    {isBn
                      ? 'সব সেকশন অনুযায়ী ভিজিট (বিল্ট-ইন ও আপনার তৈরি নতুন সেকশন)'
                      : 'Performance by Section (Built-in & Custom Sections)'}
                  </h3>
                  <p className="text-xs text-[#A9B7D6]">
                    {isBn
                      ? 'প্রতিটি সেকশনে ক্লিক করে দেশ-শহর, সোর্স ও আলাদা লিংকের রিপোর্ট দেখুন।'
                      : 'Tap "Country & Links" on any built-in or custom section to inspect country, referrer & sub-link breakdowns.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('sections')}
                  className="min-h-[36px] rounded-xl border border-[#F5B614]/40 px-3 text-xs font-semibold text-[#FFE08A] hover:bg-[#F5B614] hover:text-[#040C24] cursor-pointer"
                >
                  {isBn ? 'বিস্তারিত সেকশন রিপোর্ট' : 'Full Sections Report'}
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 xs:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
                {sectionRows.map((sec) => (
                  <div
                    key={sec.key}
                    className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#040C24]/70 p-3.5 hover:border-[#F5B614]/50 transition-colors"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-[#F4F6FB] leading-snug">
                          {isBn ? sec.labelBn : sec.labelEn}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold shrink-0 ${
                            sec.enabled
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-white/10 text-[#A9B7D6]'
                          }`}
                        >
                          {sec.enabled ? (isBn ? 'চালু' : 'On') : isBn ? 'বন্ধ' : 'Off'}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[10px] text-[#A9B7D6] break-all">
                        {sec.pathPrefix}
                        {sec.isCustomSection && (
                          <span className="ml-1.5 rounded bg-[#F5B614]/20 px-1 py-0.5 text-[9px] text-[#FFE08A]">
                            {isBn ? 'কাস্টম' : 'Custom'}
                          </span>
                        )}
                      </p>
                      <p className="mt-2 font-mono text-xl font-bold text-[#FFE08A] tabular-nums">
                        {sec.views.toLocaleString()}
                        <span className="ml-1.5 text-[11px] font-sans font-normal text-[#A9B7D6]">
                          {isBn ? 'ভিউ' : 'views'}
                        </span>
                      </p>
                      <p className="mt-1 text-[11px] text-[#A9B7D6] font-mono tabular-nums">
                        {sec.users} {isBn ? 'ভিজিটর' : 'users'} · {formatDurationCompact(sec.avgSec)}
                      </p>
                    </div>
                    <div className="mt-3 flex items-center gap-1.5 pt-2 border-t border-white/10">
                      <button
                        type="button"
                        onClick={() =>
                          void openDrilldown({
                            kind: 'section',
                            title: isBn ? sec.labelBn : sec.labelEn,
                            subtitle: sec.pathPrefix,
                            pathOrPrefix: sec.pathPrefix,
                          })
                        }
                        className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-lg bg-[#F5B614]/15 px-2 text-[11px] font-semibold text-[#FFE08A] hover:bg-[#F5B614] hover:text-[#040C24] cursor-pointer"
                      >
                        <MapPin className="h-3 w-3 shrink-0" />
                        <span>{isBn ? 'দেশ ও লিংক' : 'Country & Links'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (sec.targetTab === 'pages') {
                            setSearchQuery(sec.pathPrefix === '/' ? '' : sec.pathPrefix);
                          } else {
                            setSearchQuery('');
                          }
                          setActiveTab(sec.targetTab);
                        }}
                        className="min-h-[34px] rounded-lg border border-white/15 px-2.5 text-[11px] text-[#A9B7D6] hover:text-white cursor-pointer"
                      >
                        {isBn ? 'ট্যাব' : 'Open'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* SECTIONS TAB (BUILT-IN + USER CUSTOM + AUTO-DISCOVERED) */}
        {activeTab === 'sections' && snapshot && (
          <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold text-[#F4F6FB]">
                  {isBn
                    ? 'সেকশন-ভিত্তিক সম্পূর্ণ পরিসংখ্যান'
                    : 'All Sections & Custom Sections Analytics'}
                </h2>
                <p className="text-xs text-[#A9B7D6]">
                  {isBn
                    ? 'আপনার তৈরি করা যেকোনো কাস্টম সেকশন, স্টোর, লেখালেখি বা প্রজেক্টের দেশ-ভিত্তিক ও লিংক রিপোর্ট দেখতে Inspect চাপুন।'
                    : 'Includes built-in sections, all Custom Sections created in Admin, and auto-discovered paths. Inspect any section for country & link breakdown.'}
                </p>
              </div>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isBn ? 'সেকশন খুঁজুন...' : 'Filter sections...'}
                  className="min-h-[38px] w-full sm:w-56 min-w-0 rounded-xl border border-white/15 bg-[#040C24] px-3 text-xs text-[#F4F6FB]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const csv = rowsToCsv(
                      [
                        'Section',
                        'URL Prefix',
                        'Public Status',
                        'Type',
                        'Pages Count',
                        'Page Views',
                        'Active Users',
                        'Total Time (sec)',
                        'Avg Time / View (sec)',
                        'Engagement Rate',
                      ],
                      sectionRows.map((s) => [
                        isBn ? s.labelBn : s.labelEn,
                        s.pathPrefix,
                        s.enabled ? 'Enabled' : 'Disabled',
                        s.isCustomSection ? 'Custom Section' : s.isCustomDiscovered ? 'Auto' : 'Built-in',
                        s.pageCount,
                        s.views,
                        s.users,
                        Math.round(s.totalSec),
                        Math.round(s.avgSec),
                        formatPercent(s.engagementRate),
                      ])
                    );
                    downloadCsvContent(`sections-analytics-${dateStamp}.csv`, csv);
                  }}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#F5B614] px-3 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="space-y-3 md:hidden">
              {sectionRows.map((sec) => (
                <div
                  key={sec.key}
                  className="rounded-xl border border-white/10 bg-[#040C24]/75 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-[#F4F6FB]">
                          {isBn ? sec.labelBn : sec.labelEn}
                        </span>
                        {sec.isCustomSection && (
                          <span className="rounded bg-[#F5B614]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#FFE08A]">
                            {isBn ? 'কাস্টম' : 'Custom'}
                          </span>
                        )}
                        {sec.isCustomDiscovered && (
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-[#FFE08A]">
                            {isBn ? 'অটো' : 'Auto'}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-[#A9B7D6] break-all">
                        {sec.pathPrefix}
                      </p>
                    </div>
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold shrink-0 ${
                        sec.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-[#A9B7D6]'
                      }`}
                    >
                      {sec.enabled ? (isBn ? 'চালু' : 'Active') : isBn ? 'বন্ধ' : 'Hidden'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-lg border border-white/10 bg-[#071A4A]/50 p-2.5 text-xs sm:grid-cols-4">
                    <div>
                      <p className="text-[10px] text-[#A9B7D6]">{isBn ? 'ভিউ' : 'Views'}</p>
                      <p className="font-mono font-bold text-[#FFE08A] tabular-nums">{sec.views}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#A9B7D6]">{isBn ? 'ভিজিটর' : 'Users'}</p>
                      <p className="font-mono font-bold text-[#F4F6FB] tabular-nums">{sec.users}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#A9B7D6]">{isBn ? 'গড় সময়' : 'Avg Time'}</p>
                      <p className="font-mono text-[#F4F6FB] tabular-nums">
                        {formatDurationCompact(sec.avgSec)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#A9B7D6]">{isBn ? 'মোট সময়' : 'Total Time'}</p>
                      <p className="font-mono text-[#F4F6FB] tabular-nums">
                        {formatDurationCompact(sec.totalSec)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void openDrilldown({
                          kind: 'section',
                          title: isBn ? sec.labelBn : sec.labelEn,
                          subtitle: sec.pathPrefix,
                          pathOrPrefix: sec.pathPrefix,
                        })
                      }
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#F5B614] px-3 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] cursor-pointer"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      <span>{isBn ? 'দেশ ও লিংক রিপোর্ট' : 'Country & Link Report'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (sec.targetTab === 'pages') {
                          setSearchQuery(sec.pathPrefix === '/' ? '' : sec.pathPrefix);
                        } else {
                          setSearchQuery('');
                        }
                        setActiveTab(sec.targetTab);
                      }}
                      className="min-h-[38px] rounded-lg border border-white/15 px-3 text-xs text-[#FFE08A] hover:border-[#F5B614] cursor-pointer"
                    >
                      {isBn ? 'লিংক দেখুন' : 'View Links'}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[#A9B7D6]">
                  <tr>
                    <th className="py-2.5 pr-3">{isBn ? 'সেকশন' : 'Section'}</th>
                    <th className="py-2.5 px-2">{isBn ? 'পাথ' : 'Path'}</th>
                    <th className="py-2.5 px-2">{isBn ? 'অবস্থা' : 'Status'}</th>
                    <th className="py-2.5 px-2 text-right">{isBn ? 'পেজ' : 'Pages'}</th>
                    <th className="py-2.5 px-2 text-right">{isBn ? 'ভিউ' : 'Views'}</th>
                    <th className="py-2.5 px-2 text-right">{isBn ? 'ভিজিটর' : 'Users'}</th>
                    <th className="py-2.5 px-2 text-right">{isBn ? 'গড় সময়' : 'Avg Time'}</th>
                    <th className="py-2.5 px-2 text-right">{isBn ? 'মোট সময়' : 'Total Time'}</th>
                    <th className="py-2.5 pl-2 text-right">{isBn ? 'বিস্তারিত রিপোর্ট' : 'Inspect'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {sectionRows.map((sec) => (
                    <tr key={sec.key} className="hover:bg-white/5">
                      <td className="py-2.5 pr-3 font-medium text-[#F4F6FB]">
                        <span>{isBn ? sec.labelBn : sec.labelEn}</span>
                        {sec.isCustomSection && (
                          <span className="ml-2 rounded bg-[#F5B614]/20 px-1.5 py-0.5 text-[10px] text-[#FFE08A]">
                            {isBn ? 'কাস্টম' : 'Custom'}
                          </span>
                        )}
                        {sec.isCustomDiscovered && (
                          <span className="ml-2 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-[#FFE08A]">
                            {isBn ? 'অটো' : 'Auto'}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-[#A9B7D6]">{sec.pathPrefix}</td>
                      <td className="py-2.5 px-2">
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                            sec.enabled
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-white/10 text-[#A9B7D6]'
                          }`}
                        >
                          {sec.enabled ? (isBn ? 'চালু' : 'Active') : isBn ? 'বন্ধ' : 'Hidden'}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">{sec.pageCount}</td>
                      <td className="py-2.5 px-2 text-right font-mono text-[#FFE08A] tabular-nums">
                        {sec.views}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">{sec.users}</td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                        {formatDurationCompact(sec.avgSec)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                        {formatDurationCompact(sec.totalSec)}
                      </td>
                      <td className="py-2.5 pl-2 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void openDrilldown({
                                kind: 'section',
                                title: isBn ? sec.labelBn : sec.labelEn,
                                subtitle: sec.pathPrefix,
                                pathOrPrefix: sec.pathPrefix,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[#F5B614] px-2.5 py-1 text-[11px] font-semibold text-[#040C24] hover:bg-[#FFE08A] cursor-pointer whitespace-nowrap"
                          >
                            <MapPin className="h-3 w-3" />
                            <span>{isBn ? 'দেশ ও লিংক' : 'Country'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (sec.targetTab === 'pages') {
                                setSearchQuery(sec.pathPrefix === '/' ? '' : sec.pathPrefix);
                              } else {
                                setSearchQuery('');
                              }
                              setActiveTab(sec.targetTab);
                            }}
                            className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-[#FFE08A] hover:border-[#F5B614] cursor-pointer"
                          >
                            {isBn ? 'দেখুন' : 'Open'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* PROJECTS TAB */}
        {activeTab === 'projects' && snapshot && (
          <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold text-[#F4F6FB]">
                  {isBn ? 'প্রজেক্ট ও অ্যাপ পরিসংখ্যান' : 'Project & App Engagement'}
                </h2>
                <p className="text-xs text-[#A9B7D6]">
                  {isBn
                    ? 'কোন প্রজেক্ট কতবার দেখা হয়েছে, কোন দেশ থেকে এসেছে ও গড় সময় দেখুন'
                    : 'Views, active users, country drill-down, and average engagement duration per project'}
                </p>
              </div>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isBn ? 'প্রজেক্ট খুঁজুন...' : 'Filter projects...'}
                  className="min-h-[38px] w-full sm:w-52 min-w-0 rounded-xl border border-white/15 bg-[#040C24] px-3 text-xs text-[#F4F6FB]"
                />
                <button
                  type="button"
                  onClick={() => exportPagesLikeCsv('projects-analytics', projectRows)}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#F5B614] px-3 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            {/* Mobile Cards */}
            <div className="space-y-2.5 md:hidden">
              {projectRows.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#A9B7D6]">
                  {isBn ? 'কোনো প্রজেক্ট ভিউ ডেটা এখনো পাওয়া যায়নি।' : 'No project page views recorded in this range.'}
                </p>
              ) : (
                projectRows.map((row, idx) => (
                  <div
                    key={`${row.pagePath}-${row.hostName}-${idx}`}
                    className="rounded-xl border border-white/10 bg-[#040C24]/75 p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-[#F4F6FB]">{row.matchedTitle}</p>
                      <span className="rounded bg-[#F5B614]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#FFE08A] shrink-0">
                        {row.langLabel}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-[#A9B7D6] break-all">{row.pagePath}</p>
                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#071A4A]/60 p-2.5 text-xs sm:grid-cols-4">
                      <div>
                        <span className="text-[10px] text-[#A9B7D6]">{isBn ? 'ভিউ' : 'Views'}</span>
                        <p className="font-mono font-bold text-[#FFE08A] tabular-nums">{row.screenPageViews}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#A9B7D6]">{isBn ? 'ভিজিটর' : 'Users'}</span>
                        <p className="font-mono font-bold text-[#F4F6FB] tabular-nums">{row.activeUsers}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#A9B7D6]">{isBn ? 'গড় সময়' : 'Avg Time'}</span>
                        <p className="font-mono tabular-nums">{formatDurationCompact(row.avgEngagementPerViewSec)}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#A9B7D6]">Eng.</span>
                        <p className="font-mono tabular-nums">{formatPercent(row.engagementRate)}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void openDrilldown({
                          kind: 'page',
                          title: row.matchedTitle,
                          subtitle: row.langLabel,
                          pathOrPrefix: row.pagePath,
                        })
                      }
                      className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#F5B614]/40 bg-[#F5B614]/15 text-xs font-semibold text-[#FFE08A] hover:bg-[#F5B614] hover:text-[#040C24] cursor-pointer"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      <span>{isBn ? 'দেশ ও সোর্স রিপোর্ট' : 'Country & Source Report'}</span>
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[#A9B7D6]">
                  <tr>
                    <th className="py-2.5 pr-3">Project</th>
                    <th className="py-2.5 px-2">Lang</th>
                    <th className="py-2.5 px-2">Path</th>
                    <th className="py-2.5 px-2 text-right">Views</th>
                    <th className="py-2.5 px-2 text-right">Users</th>
                    <th className="py-2.5 px-2 text-right">Avg Time</th>
                    <th className="py-2.5 px-2 text-right">Total Time</th>
                    <th className="py-2.5 px-2 text-right">Eng. Rate</th>
                    <th className="py-2.5 pl-2 text-right">Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {projectRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-[#A9B7D6]">
                        {isBn ? 'কোনো প্রজেক্ট ভিউ ডেটা এখনো পাওয়া যায়নি।' : 'No project page views recorded in this range.'}
                      </td>
                    </tr>
                  ) : (
                    projectRows.map((row, idx) => (
                      <tr key={`${row.pagePath}-${row.hostName}-${idx}`} className="hover:bg-white/5">
                        <td className="py-2.5 pr-3 font-medium text-[#F4F6FB]">{row.matchedTitle}</td>
                        <td className="py-2.5 px-2 text-[#FFE08A]">{row.langLabel}</td>
                        <td className="py-2.5 px-2 font-mono text-[#A9B7D6] break-all">{row.pagePath}</td>
                        <td className="py-2.5 px-2 text-right font-mono text-[#FFE08A] tabular-nums">
                          {row.screenPageViews}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">{row.activeUsers}</td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          {formatDurationCompact(row.avgEngagementPerViewSec)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          {formatDurationCompact(row.userEngagementDurationSec)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          {formatPercent(row.engagementRate)}
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void openDrilldown({
                                kind: 'page',
                                title: row.matchedTitle,
                                subtitle: row.langLabel,
                                pathOrPrefix: row.pagePath,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[#F5B614]/20 px-2.5 py-1 text-[11px] font-semibold text-[#FFE08A] hover:bg-[#F5B614] hover:text-[#040C24] cursor-pointer whitespace-nowrap"
                          >
                            <MapPin className="h-3 w-3" />
                            <span>{isBn ? 'দেশ ও সোর্স' : 'Inspect'}</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* WRITINGS TAB */}
        {activeTab === 'writings' && snapshot && (
          <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold text-[#F4F6FB]">
                  {isBn ? 'গল্প, কবিতা ও প্রবন্ধ পাঠের হিসাব' : 'Writings & Stories Readership'}
                </h2>
                <p className="text-xs text-[#A9B7D6]">
                  {isBn
                    ? 'কোন লেখা কতজন পড়েছে, কোন দেশ থেকে ও গড়ে কতক্ষণ পড়েছে'
                    : 'Readers, language split (EN vs BN), country drill-down, and reading duration per writing'}
                </p>
              </div>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isBn ? 'গল্প বা লেখা খুঁজুন...' : 'Filter writings...'}
                  className="min-h-[38px] w-full sm:w-52 min-w-0 rounded-xl border border-white/15 bg-[#040C24] px-3 text-xs text-[#F4F6FB]"
                />
                <button
                  type="button"
                  onClick={() => exportPagesLikeCsv('writings-analytics', writingRows)}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#F5B614] px-3 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            {/* Mobile Cards */}
            <div className="space-y-2.5 md:hidden">
              {writingRows.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#A9B7D6]">
                  {isBn ? 'কোনো লেখা পড়ার ডেটা এখনো পাওয়া যায়নি।' : 'No writing reads recorded in this range.'}
                </p>
              ) : (
                writingRows.map((row, idx) => (
                  <div
                    key={`${row.pagePath}-${row.hostName}-${idx}`}
                    className="rounded-xl border border-white/10 bg-[#040C24]/75 p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-[#F4F6FB]">{row.matchedTitle}</p>
                      <span className="rounded bg-[#F5B614]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#FFE08A] shrink-0">
                        {row.langLabel}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-[#A9B7D6] break-all">{row.pagePath}</p>
                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#071A4A]/60 p-2.5 text-xs sm:grid-cols-4">
                      <div>
                        <span className="text-[10px] text-[#A9B7D6]">{isBn ? 'পড়া হয়েছে' : 'Reads'}</span>
                        <p className="font-mono font-bold text-[#FFE08A] tabular-nums">{row.screenPageViews}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#A9B7D6]">{isBn ? 'পাঠক' : 'Readers'}</span>
                        <p className="font-mono font-bold text-[#F4F6FB] tabular-nums">{row.activeUsers}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#A9B7D6]">{isBn ? 'গড় সময়' : 'Avg Read'}</span>
                        <p className="font-mono tabular-nums">{formatDurationCompact(row.avgEngagementPerViewSec)}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#A9B7D6]">Eng.</span>
                        <p className="font-mono tabular-nums">{formatPercent(row.engagementRate)}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void openDrilldown({
                          kind: 'page',
                          title: row.matchedTitle,
                          subtitle: row.langLabel,
                          pathOrPrefix: row.pagePath,
                        })
                      }
                      className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#F5B614]/40 bg-[#F5B614]/15 text-xs font-semibold text-[#FFE08A] hover:bg-[#F5B614] hover:text-[#040C24] cursor-pointer"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      <span>{isBn ? 'দেশ ও সোর্স রিপোর্ট' : 'Country & Source Report'}</span>
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[#A9B7D6]">
                  <tr>
                    <th className="py-2.5 pr-3">Writing Title</th>
                    <th className="py-2.5 px-2">Lang</th>
                    <th className="py-2.5 px-2">Path</th>
                    <th className="py-2.5 px-2 text-right">Reads / Views</th>
                    <th className="py-2.5 px-2 text-right">Readers</th>
                    <th className="py-2.5 px-2 text-right">Avg Read Time</th>
                    <th className="py-2.5 px-2 text-right">Total Time</th>
                    <th className="py-2.5 px-2 text-right">Eng. Rate</th>
                    <th className="py-2.5 pl-2 text-right">Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {writingRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-[#A9B7D6]">
                        {isBn ? 'কোনো লেখা পড়ার ডেটা এখনো পাওয়া যায়নি।' : 'No writing reads recorded in this range.'}
                      </td>
                    </tr>
                  ) : (
                    writingRows.map((row, idx) => (
                      <tr key={`${row.pagePath}-${row.hostName}-${idx}`} className="hover:bg-white/5">
                        <td className="py-2.5 pr-3 font-medium text-[#F4F6FB]">{row.matchedTitle}</td>
                        <td className="py-2.5 px-2 text-[#FFE08A]">{row.langLabel}</td>
                        <td className="py-2.5 px-2 font-mono text-[#A9B7D6] break-all">{row.pagePath}</td>
                        <td className="py-2.5 px-2 text-right font-mono text-[#FFE08A] tabular-nums">
                          {row.screenPageViews}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">{row.activeUsers}</td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          {formatDurationCompact(row.avgEngagementPerViewSec)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          {formatDurationCompact(row.userEngagementDurationSec)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          {formatPercent(row.engagementRate)}
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void openDrilldown({
                                kind: 'page',
                                title: row.matchedTitle,
                                subtitle: row.langLabel,
                                pathOrPrefix: row.pagePath,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[#F5B614]/20 px-2.5 py-1 text-[11px] font-semibold text-[#FFE08A] hover:bg-[#F5B614] hover:text-[#040C24] cursor-pointer whitespace-nowrap"
                          >
                            <MapPin className="h-3 w-3" />
                            <span>{isBn ? 'দেশ ও সোর্স' : 'Inspect'}</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* STORE TAB */}
        {activeTab === 'store' && snapshot && (
          <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-lg font-bold text-[#F4F6FB]">
                    {isBn ? 'স্টোর ও পণ্য পরিসংখ্যান' : 'Store & Product Analytics'}
                  </h2>
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                      bundle.site.sections.storeEnabled
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-amber-500/20 text-amber-200'
                    }`}
                  >
                    {bundle.site.sections.storeEnabled
                      ? isBn
                        ? 'পাবলিক সাইটে চালু'
                        : 'Store Live'
                      : isBn
                        ? 'পাবলিক সাইটে বন্ধ (অ্যাডমিন থেকে চালু ও Save করুন)'
                        : 'Hidden on Public (Enable & Publish in Admin)'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#A9B7D6]">
                  {isBn
                    ? 'স্টোর ক্যাটালগ ও প্রতিটি পণ্য কতবার দেখা হয়েছে, ভিজিটর ও দেশ-ভিত্তিক রিপোর্ট'
                    : 'Views, active visitors, country drill-down, and average dwell time for Store catalog and products'}
                </p>
              </div>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isBn ? 'পণ্য খুঁজুন...' : 'Filter products...'}
                  className="min-h-[38px] w-full sm:w-52 min-w-0 rounded-xl border border-white/15 bg-[#040C24] px-3 text-xs text-[#F4F6FB]"
                />
                <button
                  type="button"
                  onClick={() => exportPagesLikeCsv('store-analytics', storeRows)}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#F5B614] px-3 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="min-w-0 rounded-xl border border-white/10 bg-[#040C24]/70 p-3.5">
                <p className="text-[11px] text-[#A9B7D6]">{isBn ? 'মোট স্টোর ভিউ' : 'Total Store Views'}</p>
                <p className="mt-1 font-mono text-xl font-bold text-[#FFE08A] tabular-nums">
                  {storeRows.reduce((s, r) => s + r.screenPageViews, 0)}
                </p>
              </div>
              <div className="min-w-0 rounded-xl border border-white/10 bg-[#040C24]/70 p-3.5">
                <p className="text-[11px] text-[#A9B7D6]">{isBn ? 'পণ্য পেজ ভিউ' : 'Product Detail Views'}</p>
                <p className="mt-1 font-mono text-xl font-bold text-[#FFE08A] tabular-nums">
                  {storeRows.filter((r) => !r.isCatalog).reduce((s, r) => s + r.screenPageViews, 0)}
                </p>
              </div>
              <div className="min-w-0 rounded-xl border border-white/10 bg-[#040C24]/70 p-3.5">
                <p className="text-[11px] text-[#A9B7D6]">{isBn ? 'স্টোর ভিজিটর' : 'Store Visitors'}</p>
                <p className="mt-1 font-mono text-xl font-bold text-[#FFE08A] tabular-nums">
                  {storeRows.reduce((s, r) => s + r.activeUsers, 0)}
                </p>
              </div>
              <div className="min-w-0 rounded-xl border border-white/10 bg-[#040C24]/70 p-3.5">
                <p className="text-[11px] text-[#A9B7D6]">{isBn ? 'মোট প্রকাশিত পণ্য' : 'Catalog Items'}</p>
                <p className="mt-1 font-mono text-xl font-bold text-[#F4F6FB] tabular-nums">
                  {bundle.store.filter((item) => item.status !== 'hidden').length}
                </p>
              </div>
            </div>

            {/* Mobile Cards */}
            <div className="space-y-2.5 md:hidden">
              {storeRows.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#A9B7D6]">
                  {isBn
                    ? 'এই সময়সীমায় স্টোর পেজে এখনো কোনো ভিজিট রেকর্ড হয়নি।'
                    : 'No Store visits recorded in this date range yet.'}
                </p>
              ) : (
                storeRows.map((row, idx) => (
                  <div
                    key={`${row.pagePath}-${row.hostName}-${idx}`}
                    className="rounded-xl border border-white/10 bg-[#040C24]/75 p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-[#F4F6FB]">{row.matchedTitle}</p>
                      <span className="rounded bg-[#F5B614]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#FFE08A] shrink-0">
                        {row.langLabel}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-[#A9B7D6] break-all">{row.pagePath}</p>
                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#071A4A]/60 p-2.5 text-xs sm:grid-cols-4">
                      <div>
                        <span className="text-[10px] text-[#A9B7D6]">{isBn ? 'ভিউ' : 'Views'}</span>
                        <p className="font-mono font-bold text-[#FFE08A] tabular-nums">{row.screenPageViews}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#A9B7D6]">{isBn ? 'ভিজিটর' : 'Users'}</span>
                        <p className="font-mono font-bold text-[#F4F6FB] tabular-nums">{row.activeUsers}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#A9B7D6]">{isBn ? 'গড় সময়' : 'Avg Time'}</span>
                        <p className="font-mono tabular-nums">{formatDurationCompact(row.avgEngagementPerViewSec)}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#A9B7D6]">Eng.</span>
                        <p className="font-mono tabular-nums">{formatPercent(row.engagementRate)}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void openDrilldown({
                          kind: 'page',
                          title: row.matchedTitle,
                          subtitle: row.langLabel,
                          pathOrPrefix: row.pagePath,
                        })
                      }
                      className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#F5B614]/40 bg-[#F5B614]/15 text-xs font-semibold text-[#FFE08A] hover:bg-[#F5B614] hover:text-[#040C24] cursor-pointer"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      <span>{isBn ? 'দেশ ও সোর্স রিপোর্ট' : 'Country & Source Report'}</span>
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[#A9B7D6]">
                  <tr>
                    <th className="py-2.5 pr-3">{isBn ? 'পণ্য / পেজ' : 'Product / Page'}</th>
                    <th className="py-2.5 px-2">Lang</th>
                    <th className="py-2.5 px-2">Path</th>
                    <th className="py-2.5 px-2 text-right">Views</th>
                    <th className="py-2.5 px-2 text-right">Users</th>
                    <th className="py-2.5 px-2 text-right">Avg Time</th>
                    <th className="py-2.5 px-2 text-right">Total Time</th>
                    <th className="py-2.5 px-2 text-right">Eng. Rate</th>
                    <th className="py-2.5 pl-2 text-right">Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {storeRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-[#A9B7D6]">
                        {isBn
                          ? 'এই সময়সীমায় স্টোর পেজে এখনো কোনো ভিজিট রেকর্ড হয়নি। স্টোর চালু করে Save & Publish করার পর ভিজিট এলে প্রথমে «লাইভ (গত ৩০ মিনিট)»-এ এবং কয়েক ঘণ্টার মধ্যে এখানে সব পণ্যের রিপোর্ট দেখা যাবে।'
                          : 'No Store visits recorded in this date range yet. Once visitors open /store/ after publishing, visits appear first in Realtime (30m) and then populate in standard reports.'}
                      </td>
                    </tr>
                  ) : (
                    storeRows.map((row, idx) => (
                      <tr key={`${row.pagePath}-${row.hostName}-${idx}`} className="hover:bg-white/5">
                        <td className="py-2.5 pr-3 font-medium text-[#F4F6FB]">{row.matchedTitle}</td>
                        <td className="py-2.5 px-2 text-[#FFE08A]">{row.langLabel}</td>
                        <td className="py-2.5 px-2 font-mono text-[#A9B7D6] break-all">{row.pagePath}</td>
                        <td className="py-2.5 px-2 text-right font-mono text-[#FFE08A] tabular-nums">
                          {row.screenPageViews}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">{row.activeUsers}</td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          {formatDurationCompact(row.avgEngagementPerViewSec)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          {formatDurationCompact(row.userEngagementDurationSec)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          {formatPercent(row.engagementRate)}
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void openDrilldown({
                                kind: 'page',
                                title: row.matchedTitle,
                                subtitle: row.langLabel,
                                pathOrPrefix: row.pagePath,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[#F5B614]/20 px-2.5 py-1 text-[11px] font-semibold text-[#FFE08A] hover:bg-[#F5B614] hover:text-[#040C24] cursor-pointer whitespace-nowrap"
                          >
                            <MapPin className="h-3 w-3" />
                            <span>{isBn ? 'দেশ ও সোর্স' : 'Inspect'}</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* AUDIENCE / SOURCES / GEO / DEVICES TAB */}
        {activeTab === 'audience' && snapshot && (
          <div className="space-y-5">
            {/* Traffic Sources & Referrers */}
            <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-lg font-bold text-[#F4F6FB]">
                  {isBn ? 'কোথা থেকে ভিজিটর এসেছে (Sources & Referrers)' : 'Traffic Sources & Referrers'}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    const csv = rowsToCsv(
                      ['Source / Medium', 'Referrer URL', 'Users', 'Sessions', 'Views', 'Engagement Rate'],
                      snapshot.sources.map((s) => [
                        s.sourceMedium,
                        s.pageReferrer,
                        s.activeUsers,
                        s.sessions,
                        s.screenPageViews,
                        formatPercent(s.engagementRate),
                      ])
                    );
                    downloadCsvContent(`traffic-sources-${dateStamp}.csv`, csv);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#F5B614] px-3 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV</span>
                </button>
              </div>
              {/* Mobile Cards */}
              <div className="mt-3 space-y-2 md:hidden">
                {snapshot.sources.map((s, idx) => (
                  <div
                    key={`${s.sourceMedium}-${idx}`}
                    className="rounded-xl border border-white/10 bg-[#040C24]/75 p-3 text-xs space-y-1.5"
                  >
                    <p className="font-semibold text-[#FFE08A] break-words">{s.sourceMedium}</p>
                    <p className="font-mono text-[11px] text-[#A9B7D6] break-all">{s.pageReferrer}</p>
                    <div className="grid grid-cols-4 gap-2 pt-1 text-[11px]">
                      <div>
                        <span className="text-[#A9B7D6]">Users</span>
                        <p className="font-mono font-bold text-[#F4F6FB] tabular-nums">{s.activeUsers}</p>
                      </div>
                      <div>
                        <span className="text-[#A9B7D6]">Sess.</span>
                        <p className="font-mono tabular-nums">{s.sessions}</p>
                      </div>
                      <div>
                        <span className="text-[#A9B7D6]">Views</span>
                        <p className="font-mono tabular-nums">{s.screenPageViews}</p>
                      </div>
                      <div>
                        <span className="text-[#A9B7D6]">Eng.</span>
                        <p className="font-mono tabular-nums">{formatPercent(s.engagementRate)}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              {/* Desktop Table */}
              <div className="mt-3 hidden overflow-x-auto md:block">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-[#A9B7D6]">
                    <tr>
                      <th className="py-2 pr-3">Source / Medium</th>
                      <th className="py-2 px-2">Referrer</th>
                      <th className="py-2 px-2 text-right">Users</th>
                      <th className="py-2 px-2 text-right">Sessions</th>
                      <th className="py-2 px-2 text-right">Views</th>
                      <th className="py-2 pl-2 text-right">Eng. Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {snapshot.sources.map((s, idx) => (
                      <tr key={`${s.sourceMedium}-${idx}`} className="hover:bg-white/5">
                        <td className="py-2 pr-3 font-medium text-[#FFE08A]">{s.sourceMedium}</td>
                        <td className="py-2 px-2 font-mono text-[#A9B7D6] max-w-xs break-all">
                          {s.pageReferrer}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">{s.activeUsers}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">{s.sessions}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">{s.screenPageViews}</td>
                        <td className="py-2 pl-2 text-right font-mono tabular-nums">
                          {formatPercent(s.engagementRate)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {/* Geo Location */}
              <div className="min-w-0 rounded-2xl border border-white/10 bg-[#071A4A] p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-[#F4F6FB]">
                    {isBn ? 'দেশ ও শহর (Countries & Cities)' : 'Countries & Cities'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      const csv = rowsToCsv(
                        ['Country', 'City', 'Users', 'Sessions', 'Views', 'Engagement Time (sec)'],
                        snapshot.geo.map((g) => [
                          g.country,
                          g.city,
                          g.activeUsers,
                          g.sessions,
                          g.screenPageViews,
                          Math.round(g.userEngagementDurationSec),
                        ])
                      );
                      downloadCsvContent(`geo-locations-${dateStamp}.csv`, csv);
                    }}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#F5B614]/40 px-2.5 text-xs text-[#FFE08A] hover:bg-[#F5B614] hover:text-[#040C24] cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                    <span>CSV</span>
                  </button>
                </div>
                {/* Mobile Cards */}
                <div className="mt-3 max-h-96 space-y-2 overflow-y-auto md:hidden">
                  {snapshot.geo.map((g, idx) => (
                    <div
                      key={`${g.country}-${g.city}-${idx}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#040C24]/75 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[#F4F6FB] truncate">{g.country}</p>
                        <p className="text-[11px] text-[#A9B7D6] truncate">{g.city}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono font-bold text-[#FFE08A] tabular-nums">{g.activeUsers} users</p>
                        <p className="font-mono text-[11px] text-[#A9B7D6] tabular-nums">{g.screenPageViews} views</p>
                      </div>
                    </div>
                  ))}
                </div>
                {/* Desktop Table */}
                <div className="mt-3 hidden overflow-x-auto max-h-96 md:block">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 text-[#A9B7D6]">
                      <tr>
                        <th className="py-2 pr-2">Country</th>
                        <th className="py-2 px-2">City</th>
                        <th className="py-2 px-2 text-right">Users</th>
                        <th className="py-2 pl-2 text-right">Views</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {snapshot.geo.map((g, idx) => (
                        <tr key={`${g.country}-${g.city}-${idx}`} className="hover:bg-white/5">
                          <td className="py-2 pr-2 text-[#F4F6FB]">{g.country}</td>
                          <td className="py-2 px-2 text-[#A9B7D6]">{g.city}</td>
                          <td className="py-2 px-2 text-right font-mono text-[#FFE08A] tabular-nums">
                            {g.activeUsers}
                          </td>
                          <td className="py-2 pl-2 text-right font-mono tabular-nums">{g.screenPageViews}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Devices / OS / Browsers */}
              <div className="min-w-0 rounded-2xl border border-white/10 bg-[#071A4A] p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-[#F4F6FB]">
                    {isBn ? 'ডিভাইস, অপারেটিং সিস্টেম ও ব্রাউজার' : 'Devices, OS & Browsers'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      const csv = rowsToCsv(
                        ['Device', 'OS', 'Browser', 'Users', 'Sessions', 'Views'],
                        snapshot.tech.map((t) => [
                          t.deviceCategory,
                          t.operatingSystem,
                          t.browser,
                          t.activeUsers,
                          t.sessions,
                          t.screenPageViews,
                        ])
                      );
                      downloadCsvContent(`devices-tech-${dateStamp}.csv`, csv);
                    }}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#F5B614]/40 px-2.5 text-xs text-[#FFE08A] hover:bg-[#F5B614] hover:text-[#040C24] cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                    <span>CSV</span>
                  </button>
                </div>
                {/* Mobile Cards */}
                <div className="mt-3 max-h-96 space-y-2 overflow-y-auto md:hidden">
                  {snapshot.tech.map((t, idx) => (
                    <div
                      key={`${t.deviceCategory}-${t.operatingSystem}-${t.browser}-${idx}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#040C24]/75 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium capitalize text-[#F4F6FB] truncate">
                          {t.deviceCategory} · {t.operatingSystem}
                        </p>
                        <p className="text-[11px] text-[#A9B7D6] truncate">{t.browser}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono font-bold text-[#FFE08A] tabular-nums">{t.activeUsers} users</p>
                        <p className="font-mono text-[11px] text-[#A9B7D6] tabular-nums">{t.screenPageViews} views</p>
                      </div>
                    </div>
                  ))}
                </div>
                {/* Desktop Table */}
                <div className="mt-3 hidden overflow-x-auto max-h-96 md:block">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 text-[#A9B7D6]">
                      <tr>
                        <th className="py-2 pr-2">Device</th>
                        <th className="py-2 px-2">OS</th>
                        <th className="py-2 px-2">Browser</th>
                        <th className="py-2 px-2 text-right">Users</th>
                        <th className="py-2 pl-2 text-right">Views</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {snapshot.tech.map((t, idx) => (
                        <tr key={`${t.deviceCategory}-${t.operatingSystem}-${t.browser}-${idx}`} className="hover:bg-white/5">
                          <td className="py-2 pr-2 capitalize text-[#F4F6FB]">{t.deviceCategory}</td>
                          <td className="py-2 px-2 text-[#A9B7D6]">{t.operatingSystem}</td>
                          <td className="py-2 px-2 text-[#A9B7D6]">{t.browser}</td>
                          <td className="py-2 px-2 text-right font-mono text-[#FFE08A] tabular-nums">
                            {t.activeUsers}
                          </td>
                          <td className="py-2 pl-2 text-right font-mono tabular-nums">{t.screenPageViews}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ALL PAGES TAB */}
        {activeTab === 'pages' && snapshot && (
          <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold text-[#F4F6FB]">
                  {isBn ? 'সব পেজের ভিজিট, সময় ও দেশভিত্তিক রিপোর্ট' : 'All Pages Performance'}
                </h2>
                <p className="text-xs text-[#A9B7D6]">
                  {isBn
                    ? 'যেকোনো লিংকের Inspect বাটনে ক্লিক করে দেশ-শহর ও সোর্স দেখুন'
                    : 'Inspect any individual URL for country, referrer, and device breakdown'}
                </p>
              </div>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isBn ? 'পাথ বা টাইটেল খুঁজুন...' : 'Search path or title...'}
                  className="min-h-[38px] w-full sm:w-56 min-w-0 rounded-xl border border-white/15 bg-[#040C24] px-3 text-xs text-[#F4F6FB]"
                />
                <button
                  type="button"
                  onClick={() => exportPagesLikeCsv('all-pages-analytics', filteredAllPages)}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#F5B614] px-3 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            {/* Mobile Cards */}
            <div className="space-y-2.5 md:hidden">
              {filteredAllPages.map((row, idx) => (
                <div
                  key={`${row.pagePath}-${row.hostName}-${idx}`}
                  className="rounded-xl border border-white/10 bg-[#040C24]/75 p-3.5 space-y-2"
                >
                  <p className="text-sm font-semibold text-[#F4F6FB] leading-snug">{row.pageTitle}</p>
                  <p className="font-mono text-[11px] text-[#FFE08A] break-all">{row.pagePath}</p>
                  {row.hostName && (
                    <p className="font-mono text-[10px] text-[#A9B7D6] break-all">{row.hostName}</p>
                  )}
                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#071A4A]/60 p-2.5 text-xs sm:grid-cols-4">
                    <div>
                      <span className="text-[10px] text-[#A9B7D6]">{isBn ? 'ভিউ' : 'Views'}</span>
                      <p className="font-mono font-bold text-[#FFE08A] tabular-nums">{row.screenPageViews}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#A9B7D6]">{isBn ? 'ভিজিটর' : 'Users'}</span>
                      <p className="font-mono font-bold text-[#F4F6FB] tabular-nums">{row.activeUsers}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#A9B7D6]">{isBn ? 'গড় সময়' : 'Avg Time'}</span>
                      <p className="font-mono tabular-nums">{formatDurationCompact(row.avgEngagementPerViewSec)}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#A9B7D6]">Bounce</span>
                      <p className="font-mono tabular-nums">{formatPercent(row.bounceRate)}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void openDrilldown({
                        kind: 'page',
                        title: row.pageTitle,
                        subtitle: row.hostName,
                        pathOrPrefix: row.pagePath,
                      })
                    }
                    className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#F5B614]/40 bg-[#F5B614]/15 text-xs font-semibold text-[#FFE08A] hover:bg-[#F5B614] hover:text-[#040C24] cursor-pointer"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    <span>{isBn ? 'দেশ ও সোর্স রিপোর্ট' : 'Country & Source Report'}</span>
                  </button>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[#A9B7D6]">
                  <tr>
                    <th className="py-2.5 pr-3">Page Title</th>
                    <th className="py-2.5 px-2">Path</th>
                    <th className="py-2.5 px-2">Host</th>
                    <th className="py-2.5 px-2 text-right">Views</th>
                    <th className="py-2.5 px-2 text-right">Users</th>
                    <th className="py-2.5 px-2 text-right">Avg Time</th>
                    <th className="py-2.5 px-2 text-right">Bounce</th>
                    <th className="py-2.5 pl-2 text-right">Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filteredAllPages.map((row, idx) => (
                    <tr key={`${row.pagePath}-${row.hostName}-${idx}`} className="hover:bg-white/5">
                      <td className="py-2 pr-3 font-medium text-[#F4F6FB] max-w-xs truncate">
                        {row.pageTitle}
                      </td>
                      <td className="py-2 px-2 font-mono text-[#FFE08A] break-all">{row.pagePath}</td>
                      <td className="py-2 px-2 font-mono text-[#A9B7D6] break-all">{row.hostName}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">{row.screenPageViews}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">{row.activeUsers}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {formatDurationCompact(row.avgEngagementPerViewSec)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {formatPercent(row.bounceRate)}
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            void openDrilldown({
                              kind: 'page',
                              title: row.pageTitle,
                              subtitle: row.hostName,
                              pathOrPrefix: row.pagePath,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-[#F5B614]/20 px-2.5 py-1 text-[11px] font-semibold text-[#FFE08A] hover:bg-[#F5B614] hover:text-[#040C24] cursor-pointer whitespace-nowrap"
                        >
                          <MapPin className="h-3 w-3" />
                          <span>{isBn ? 'দেশ ও সোর্স' : 'Inspect'}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SETTINGS & MULTI-DOMAIN PROFILES TAB */}
        {activeTab === 'settings' && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-[#F5B614]/35 bg-[#071A4A] p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#F4F6FB]">
                    {isBn ? 'Google Analytics 4 কনফিগারেশন' : 'Google Analytics 4 Configuration'}
                  </h2>
                  <p className="mt-1 text-xs text-[#A9B7D6]">
                    {isBn
                      ? 'এখান থেকেই GA4 ট্র্যাকিং চালু/বন্ধ করুন এবং কাস্টম ডোমেইনের জন্য প্রপার্টি যুক্ত করুন।'
                      : 'Toggle site-wide GA4 tracking and configure your Data API credentials and domain profiles.'}
                  </p>
                </div>
                <label className="inline-flex items-center gap-2.5 rounded-xl border border-white/15 bg-[#040C24] px-4 py-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={analyticsDraft.enabled}
                    onChange={(e) =>
                      setAnalyticsDraft((prev) => ({ ...prev, enabled: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#F5B614]"
                  />
                  <span className={analyticsDraft.enabled ? 'text-emerald-300' : 'text-[#A9B7D6]'}>
                    {analyticsDraft.enabled
                      ? isBn
                        ? 'GA4 ট্র্যাকিং চালু আছে'
                        : 'GA4 Tracking Enabled'
                      : isBn
                        ? 'GA4 ট্র্যাকিং বন্ধ আছে'
                        : 'GA4 Tracking Disabled'}
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-[#A9B7D6]">
                    {isBn ? 'GA4 Measurement ID (ট্র্যাকিংয়ের জন্য)' : 'GA4 Measurement ID'}
                  </label>
                  <input
                    type="text"
                    value={analyticsDraft.measurementId}
                    onChange={(e) =>
                      setAnalyticsDraft((prev) => ({ ...prev, measurementId: e.target.value }))
                    }
                    placeholder="G-XXXXXXXXXX"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#A9B7D6]">
                    {isBn ? 'GA4 Property ID (সংখ্যা, Data API-এর জন্য)' : 'GA4 Numeric Property ID'}
                  </label>
                  <input
                    type="text"
                    value={analyticsDraft.propertyId}
                    onChange={(e) =>
                      setAnalyticsDraft((prev) => ({ ...prev, propertyId: e.target.value }))
                    }
                    placeholder="481234567"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#A9B7D6]">
                    {isBn ? 'Google OAuth Web Client ID' : 'Google OAuth Web Client ID'}
                  </label>
                  <input
                    type="text"
                    value={analyticsDraft.oauthClientId}
                    onChange={(e) =>
                      setAnalyticsDraft((prev) => ({ ...prev, oauthClientId: e.target.value }))
                    }
                    placeholder="12345-abc.apps.googleusercontent.com"
                    className={inputCls}
                  />
                </div>
              </div>

              {/* Current Origin Helper for OAuth Allowlist */}
              <div className="rounded-xl border border-white/10 bg-[#040C24]/80 p-3.5 text-xs">
                <p className="text-[#FFE08A] font-medium">
                  {isBn
                    ? 'Google Cloud Console → Authorized JavaScript origins-এ যে ঠিকানা যুক্ত থাকবে:'
                    : 'Authorized JavaScript Origin to allowlist in Google Cloud Console:'}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <code className="max-w-full rounded-lg bg-[#071A4A] px-2.5 py-1 font-mono text-[11px] text-[#F4F6FB] break-all">
                    {typeof window !== 'undefined' ? window.location.origin : 'https://muhammedomor-studio.github.io'}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      const orig = typeof window !== 'undefined' ? window.location.origin : '';
                      if (orig && navigator.clipboard) {
                        void navigator.clipboard.writeText(orig);
                        setCopiedOrigin(true);
                        window.setTimeout(() => setCopiedOrigin(false), 1800);
                      }
                    }}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/15 px-2.5 text-xs text-[#FFE08A] hover:border-[#F5B614] cursor-pointer"
                  >
                    {copiedOrigin ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedOrigin ? (isBn ? 'কপি হয়েছে' : 'Copied') : isBn ? 'কপি' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              {/* Multi-Domain / Custom Domain Profiles */}
              <div className="border-t border-white/10 pt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#F4F6FB]">
                      {isBn
                        ? 'কাস্টম ডোমেইন প্রোফাইলসমূহ (ভবিষ্যতের ডোমেইনের জন্য)'
                        : 'Custom Domain Profiles (Multi-Domain Support)'}
                    </h3>
                    <p className="text-xs text-[#A9B7D6]">
                      {isBn
                        ? 'ভবিষ্যতে নতুন ডোমেইন যুক্ত করলে এখানে ডোমেইন নাম ও চাইলে আলাদা GA4 আইডি যোগ করতে পারবেন।'
                        : 'Add hostnames like example.com to filter traffic or assign a dedicated GA4 property per domain.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddDomainProfile}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#F5B614]/45 px-3 text-xs font-semibold text-[#FFE08A] hover:bg-[#F5B614] hover:text-[#040C24] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isBn ? 'নতুন ডোমেইন যোগ করুন' : 'Add Domain Profile'}</span>
                  </button>
                </div>

                {analyticsDraft.profiles.map((prof, idx) => (
                  <div
                    key={prof.id}
                    className="grid grid-cols-1 gap-2.5 rounded-xl border border-white/10 bg-[#040C24]/70 p-3 sm:grid-cols-12 sm:items-end"
                  >
                    <div className="min-w-0 sm:col-span-3">
                      <label className="block text-[11px] text-[#A9B7D6]">Label</label>
                      <input
                        type="text"
                        value={prof.label}
                        onChange={(e) =>
                          setAnalyticsDraft((prev) => {
                            const profiles = [...prev.profiles];
                            profiles[idx] = { ...profiles[idx], label: e.target.value };
                            return { ...prev, profiles };
                          })
                        }
                        placeholder="Main Custom Domain"
                        className={inputCls}
                      />
                    </div>
                    <div className="min-w-0 sm:col-span-3">
                      <label className="block text-[11px] text-[#A9B7D6]">Hostname</label>
                      <input
                        type="text"
                        value={prof.hostname}
                        onChange={(e) =>
                          setAnalyticsDraft((prev) => {
                            const profiles = [...prev.profiles];
                            profiles[idx] = { ...profiles[idx], hostname: e.target.value };
                            return { ...prev, profiles };
                          })
                        }
                        placeholder="example.com"
                        className={inputCls}
                      />
                    </div>
                    <div className="min-w-0 sm:col-span-3">
                      <label className="block text-[11px] text-[#A9B7D6]">Measurement ID</label>
                      <input
                        type="text"
                        value={prof.measurementId}
                        onChange={(e) =>
                          setAnalyticsDraft((prev) => {
                            const profiles = [...prev.profiles];
                            profiles[idx] = { ...profiles[idx], measurementId: e.target.value };
                            return { ...prev, profiles };
                          })
                        }
                        placeholder="G-XXXXXXXXXX"
                        className={inputCls}
                      />
                    </div>
                    <div className="min-w-0 sm:col-span-2">
                      <label className="block text-[11px] text-[#A9B7D6]">Property ID</label>
                      <input
                        type="text"
                        value={prof.propertyId}
                        onChange={(e) =>
                          setAnalyticsDraft((prev) => {
                            const profiles = [...prev.profiles];
                            profiles[idx] = { ...profiles[idx], propertyId: e.target.value };
                            return { ...prev, profiles };
                          })
                        }
                        placeholder="481234567"
                        className={inputCls}
                      />
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      <DelayedDeleteButton
                        lang={lang}
                        delaySeconds={10}
                        targetTitle={prof.label || prof.hostname || prof.id}
                        importanceLabel={{ en: 'GA4 Domain Profile', bn: 'GA4 ডোমেইন প্রোফাইল' }}
                        iconOnly
                        ariaLabel="Remove domain profile"
                        className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center rounded-xl border border-red-400/35 px-3 text-red-200 hover:bg-red-950/50 cursor-pointer"
                        onConfirm={() =>
                          setAnalyticsDraft((prev) => ({
                            ...prev,
                            profiles: prev.profiles.filter((item) => item.id !== prof.id),
                          }))
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/10 pt-4">
                <button
                  type="button"
                  disabled={saveBusy}
                  onClick={() => void handleSaveAnalyticsSettings()}
                  className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#F5B614] px-5 py-2.5 text-sm font-semibold text-[#040C24] hover:bg-[#FFE08A] disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>
                    {saveBusy
                      ? isBn
                        ? 'সেভ হচ্ছে...'
                        : 'Publishing...'
                      : isBn
                        ? 'GA4 সেটিংস সেভ ও লাইভ করুন'
                        : 'Save & Publish GA4 Settings'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* PER-SECTION & PER-LINK DRILL-DOWN REPORT MODAL */}
      {drilldownTarget && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-[#040C24]/90 p-3 backdrop-blur-md sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          <div className="mx-auto max-w-4xl overflow-x-hidden rounded-2xl border border-[#F5B614]/40 bg-[#071A4A] p-4 shadow-2xl sm:p-6 space-y-5">
            {/* Modal Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F5B614]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#FFE08A]">
                    {drilldownTarget.kind === 'section' ? (
                      <>
                        <Sparkles className="h-3 w-3" />
                        <span>{isBn ? 'সেকশন রিপোর্ট' : 'Section Report'}</span>
                      </>
                    ) : (
                      <>
                        <Search className="h-3 w-3" />
                        <span>{isBn ? 'একক লিংক রিপোর্ট' : 'Single Link Report'}</span>
                      </>
                    )}
                  </span>
                  {drilldownTarget.subtitle && (
                    <span className="text-xs text-[#A9B7D6] break-all">{drilldownTarget.subtitle}</span>
                  )}
                </div>
                <h2 className="font-display mt-1.5 text-lg font-bold text-[#F4F6FB] sm:text-xl">
                  {drilldownTarget.title}
                </h2>
                <p className="mt-0.5 font-mono text-xs text-[#FFE08A] break-all">
                  {drilldownTarget.pathOrPrefix}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {drilldownReport && (
                  <button
                    type="button"
                    onClick={exportDrilldownCsv}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#F5B614] px-3 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>CSV</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDrilldownTarget(null)}
                  className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-white/15 bg-[#040C24] text-[#A9B7D6] hover:border-[#F5B614] hover:text-white cursor-pointer"
                  aria-label="Close drilldown report"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {drilldownBusy && (
              <div className="space-y-3 py-6">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="h-20 animate-pulse rounded-xl bg-[#040C24]/70" />
                  ))}
                </div>
                <p className="text-center text-xs text-[#A9B7D6]">
                  {isBn
                    ? 'দেশ, শহর, ট্রাফিক সোর্স ও ডিভাইস ডেটা লোড হচ্ছে...'
                    : 'Fetching countries, referrers, devices & matching links...'}
                </p>
              </div>
            )}

            {drilldownError && !drilldownBusy && (
              <div className="rounded-xl border border-red-400/40 bg-red-950/50 p-4 text-xs text-red-200">
                {drilldownError}
              </div>
            )}

            {drilldownReport && !drilldownBusy && (
              <div className="space-y-5">
                {/* Summary KPI Strip */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-white/10 bg-[#040C24]/80 p-3">
                    <p className="text-[11px] text-[#A9B7D6]">{isBn ? 'মোট ভিউ' : 'Total Views'}</p>
                    <p className="mt-1 font-mono text-xl font-bold text-[#FFE08A] tabular-nums">
                      {drilldownReport.totalViews.toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#040C24]/80 p-3">
                    <p className="text-[11px] text-[#A9B7D6]">{isBn ? 'সক্রিয় ভিজিটর' : 'Active Users'}</p>
                    <p className="mt-1 font-mono text-xl font-bold text-[#FFE08A] tabular-nums">
                      {drilldownReport.totalUsers.toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#040C24]/80 p-3">
                    <p className="text-[11px] text-[#A9B7D6]">{isBn ? 'গড় সময় / ভিউ' : 'Avg Time / View'}</p>
                    <p className="mt-1 font-mono text-xl font-bold text-[#F4F6FB] tabular-nums">
                      {formatDurationCompact(drilldownReport.avgEngagementPerViewSec)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#040C24]/80 p-3">
                    <p className="text-[11px] text-[#A9B7D6]">
                      {isBn ? 'মোট সময় / Eng.' : 'Total Time / Eng.'}
                    </p>
                    <p className="mt-1 font-mono text-sm font-bold text-[#F4F6FB] tabular-nums">
                      {formatDurationCompact(drilldownReport.totalEngagementSec)} ·{' '}
                      {formatPercent(drilldownReport.engagementRate)}
                    </p>
                  </div>
                </div>

                {/* Countries & Cities Breakdown */}
                <div className="rounded-xl border border-white/10 bg-[#040C24]/70 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-[#FFE08A]">
                      {isBn ? 'কোন কোন দেশ ও শহর থেকে ভিজিট হয়েছে' : 'Visits by Country & City'}
                    </h3>
                    <span className="text-[11px] text-[#A9B7D6] font-mono">
                      {drilldownReport.countries.length} {isBn ? 'লোকেশন' : 'locations'}
                    </span>
                  </div>
                  {drilldownReport.countries.length === 0 ? (
                    <p className="text-xs text-[#A9B7D6]">
                      {isBn ? 'এই সময়সীমায় দেশভিত্তিক ডেটা নেই।' : 'No country breakdown available in this range.'}
                    </p>
                  ) : (
                    <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                      {drilldownReport.countries.map((g, idx) => {
                        const pct =
                          drilldownReport.totalViews > 0
                            ? Math.min(100, Math.round((g.screenPageViews / drilldownReport.totalViews) * 100))
                            : 0;
                        return (
                          <div
                            key={`${g.country}-${g.city}-${idx}`}
                            className="rounded-lg border border-white/10 bg-[#071A4A]/50 p-2.5 text-xs space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-[#F4F6FB] truncate">
                                {g.country} {g.city && g.city !== '(not set)' ? `· ${g.city}` : ''}
                              </span>
                              <span className="font-mono text-[#FFE08A] tabular-nums shrink-0">
                                {g.screenPageViews} views ({g.activeUsers}u) · {pct}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                              <div
                                style={{ width: `${Math.max(4, pct)}%` }}
                                className="h-full rounded-full bg-[#F5B614]"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Sources + Devices Grid */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="min-w-0 rounded-xl border border-white/10 bg-[#040C24]/70 p-4 space-y-2.5">
                    <h3 className="font-display text-sm font-bold text-[#FFE08A]">
                      {isBn ? 'ট্রাফিক সোর্স ও রেফারার' : 'Sources & Referrers'}
                    </h3>
                    {drilldownReport.sources.length === 0 ? (
                      <p className="text-xs text-[#A9B7D6]">
                        {isBn ? 'সোর্স ডেটা পাওয়া যায়নি।' : 'No source data found.'}
                      </p>
                    ) : (
                      <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                        {drilldownReport.sources.map((s, idx) => (
                          <div
                            key={`${s.sourceMedium}-${idx}`}
                            className="rounded-lg border border-white/10 bg-[#071A4A]/50 p-2.5 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#F4F6FB] break-words">{s.sourceMedium}</span>
                              <span className="font-mono text-[#FFE08A] tabular-nums shrink-0">
                                {s.screenPageViews} views · {s.activeUsers}u
                              </span>
                            </div>
                            {s.pageReferrer && s.pageReferrer !== '(none)' && (
                              <p className="font-mono text-[10px] text-[#A9B7D6] break-all">{s.pageReferrer}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 rounded-xl border border-white/10 bg-[#040C24]/70 p-4 space-y-2.5">
                    <h3 className="font-display text-sm font-bold text-[#FFE08A]">
                      {isBn ? 'ডিভাইস, OS ও ব্রাউজার' : 'Devices, OS & Browsers'}
                    </h3>
                    {drilldownReport.tech.length === 0 ? (
                      <p className="text-xs text-[#A9B7D6]">
                        {isBn ? 'ডিভাইস ডেটা পাওয়া যায়নি।' : 'No device data found.'}
                      </p>
                    ) : (
                      <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                        {drilldownReport.tech.map((t, idx) => (
                          <div
                            key={`${t.deviceCategory}-${t.operatingSystem}-${t.browser}-${idx}`}
                            className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#071A4A]/50 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-medium capitalize text-[#F4F6FB] truncate">
                                {t.deviceCategory} · {t.operatingSystem}
                              </p>
                              <p className="text-[11px] text-[#A9B7D6] truncate">{t.browser}</p>
                            </div>
                            <span className="font-mono text-[#FFE08A] tabular-nums shrink-0">
                              {t.screenPageViews}v ({t.activeUsers}u)
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Sub-Links Breakdown (for Sections or multi-host pages) */}
                {drilldownReport.subPages.length > 0 && (
                  <div className="rounded-xl border border-white/10 bg-[#040C24]/70 p-4 space-y-2.5">
                    <h3 className="font-display text-sm font-bold text-[#FFE08A]">
                      {isBn
                        ? 'এই সেকশনের অন্তর্গত আলাদা লিংকসমূহ (যেকোনোটিতে ক্লিক করুন)'
                        : 'Matching Links Inside This Section (Tap Any Link to Inspect)'}
                    </h3>
                    <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                      {drilldownReport.subPages.map((p, idx) => (
                        <div
                          key={`${p.pagePath}-${p.hostName}-${idx}`}
                          className="flex flex-col gap-2 rounded-lg border border-white/10 bg-[#071A4A]/50 p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-[#F4F6FB] truncate">{p.pageTitle}</p>
                            <p className="font-mono text-[11px] text-[#FFE08A] break-all">{p.pagePath}</p>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end shrink-0">
                            <span className="font-mono text-[#A9B7D6] tabular-nums">
                              {p.screenPageViews} views · {p.activeUsers}u ·{' '}
                              {formatDurationCompact(p.avgEngagementPerViewSec)}
                            </span>
                            {drilldownTarget.kind === 'section' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void openDrilldown({
                                    kind: 'page',
                                    title: p.pageTitle,
                                    subtitle: p.hostName,
                                    pathOrPrefix: p.pagePath,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-[#F5B614]/20 px-2.5 py-1 text-[11px] font-semibold text-[#FFE08A] hover:bg-[#F5B614] hover:text-[#040C24] cursor-pointer"
                              >
                                <MapPin className="h-3 w-3" />
                                <span>{isBn ? 'এই লিংকের দেশ' : 'Inspect Link'}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
