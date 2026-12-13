import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Folder,
  FolderKanban,
  FolderPlus,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  Link2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  Settings,
  ShoppingBag,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { AdminCustomizeSection } from '../components/AdminCustomizeSection';
import { AdminImageField } from '../components/AdminImageField';
import { AdminLinksTab } from '../components/AdminLinksTab';
import {
  ExtraPageFolder,
  ExtraPageItem,
  Lang,
  PortfolioBundle,
  ProductStatus,
  ProjectItem,
  PublishStatus,
  StoreProduct,
  WritingCategory,
  WritingItem,
} from '../types/portfolio';
import {
  buildExtraHtmlSrcDoc,
  extractHtmlTitle,
  readUploadedHtmlFile,
  STARTER_EXTRA_HTML,
  stripHtmlExtension,
} from '../utils/extraHtml';
import {
  AdminSessionConfig,
  clearAdminSession,
  commitBundleAtomically,
  ensurePagesWorkflowMode,
  getGateQuestion,
  getRepoSettings,
  getStoredAdminSession,
  loadBundleFromGitHub,
  PagesBuildType,
  RepoShas,
  sanitizeSlug,
  saveRepoSettings,
  storeAdminSession,
  verifyGateAnswer,
  verifyRepoWriteAccess,
} from '../utils/githubApi';
import { estimateReadingTime } from '../utils/i18n';
import { appHref, fullShareUrl } from '../utils/paths';

type AdminTab =
  | 'overview'
  | 'projects'
  | 'writings'
  | 'store'
  | 'pages'
  | 'links'
  | 'about'
  | 'settings';

interface AdminPageProps {
  initialBundle: PortfolioBundle;
  lang: Lang;
  onToggleLang: () => void;
  onBundleUpdated: (next: PortfolioBundle) => void;
}

const ADMIN_COPY = {
  en: {
    gateTag: 'Security Verification',
    gateBtn: 'Continue',
    gatePlaceholder: 'Enter your answer...',
    gateWrong: 'Incorrect answer.',
    loginTitle: 'Admin Studio',
    loginSub: 'Enter your Classic GitHub Token. It stays strictly in your browser.',
    tokenLabel: 'Classic GitHub Token',
    rememberLabel: 'Remember token in this browser (do not use on shared devices)',
    loginBtn: 'Sign In with Token',
    verifying: 'Verifying...',
    studioTitle: 'Admin Control Studio',
    unsaved: 'Unsaved changes',
    savedGh: 'Saved to GitHub',
    loadedGh: 'Loaded from GitHub',
    backup: 'Backup JSON',
    reload: 'Reload',
    saveBtn: 'Publish to Live',
    saving: 'Publishing...',
    publishInline: 'Save & Go Live',
    viewLiveSite: 'Open Live Site',
    logout: 'Sign Out',
    tabs: {
      overview: 'Overview',
      projects: 'Projects',
      writings: 'Writings',
      store: 'Store',
      pages: 'Extra Pages',
      links: 'Links & Share',
      about: 'About',
      settings: 'Customize & Settings',
    },
    edit: 'Edit',
    closeEditor: 'Done',
    delete: 'Delete',
    confirmDelete: 'Confirm?',
    cancel: 'No',
    newFolder: 'New Folder',
    newItem: 'Add New',
    emptyFolder: 'No items in this folder yet.',
    copyUrl: 'Copy URL',
    copied: 'Copied',
    openPage: 'Open',
  },
  bn: {
    gateTag: 'নিরাপত্তা যাচাই',
    gateBtn: 'চালিয়ে যান',
    gatePlaceholder: 'উত্তর লিখুন...',
    gateWrong: 'উত্তরটি সঠিক নয়।',
    loginTitle: 'অ্যাডমিন স্টুডিও',
    loginSub: 'শুধুমাত্র আপনার ক্লাসিক GitHub টোকেন দিন। টোকেন শুধু ব্রাউজারেই সুরক্ষিত থাকবে।',
    tokenLabel: 'ক্লাসিক GitHub টোকেন',
    rememberLabel: 'এই ব্রাউজারে মনে রাখুন (শেয়ার করা কম্পিউটারে করবেন না)',
    loginBtn: 'টোকেন দিয়ে প্রবেশ করুন',
    verifying: 'যাচাই হচ্ছে...',
    studioTitle: 'অ্যাডমিন কন্ট্রোল স্টুডিও',
    unsaved: 'অসেভ পরিবর্তন আছে',
    savedGh: 'GitHub-এ সেভ হয়েছে',
    loadedGh: 'GitHub থেকে লোড হয়েছে',
    backup: 'ব্যাকআপ JSON',
    reload: 'রিলোড',
    saveBtn: 'কমিট ও লাইভ করুন',
    saving: 'লাইভ হচ্ছে...',
    publishInline: 'সেভ ও লাইভ করুন',
    viewLiveSite: 'লাইভ সাইট দেখুন',
    logout: 'লগআউট',
    tabs: {
      overview: 'ওভারভিউ',
      projects: 'প্রজেক্ট',
      writings: 'গল্প ও কবিতা',
      store: 'স্টোর ও বিক্রয়',
      pages: 'এক্সট্রা পেজ',
      links: 'লিংক ও শেয়ার',
      about: 'পরিচিতি',
      settings: 'কাস্টমাইজ ও সেটিংস',
    },
    edit: 'এডিট',
    closeEditor: 'সম্পন্ন',
    delete: 'মুছুন',
    confirmDelete: 'নিশ্চিত?',
    cancel: 'না',
    newFolder: 'নতুন ফোল্ডার',
    newItem: 'নতুন যোগ করুন',
    emptyFolder: 'এই ফোল্ডারে এখনো কিছু নেই।',
    copyUrl: 'লিংক কপি',
    copied: 'কপি হয়েছে',
    openPage: 'খুলুন',
  },
} as const;

export const AdminPage: React.FC<AdminPageProps> = ({
  initialBundle,
  lang,
  onToggleLang,
  onBundleUpdated,
}) => {
  const txt = ADMIN_COPY[lang];

  // Gate & Auth
  const [gatePassed, setGatePassed] = useState(false);
  const [gateAnswer, setGateAnswer] = useState('');
  const [gateError, setGateError] = useState('');

  const [authenticated, setAuthenticated] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [rememberToken, setRememberToken] = useState(false);
  const [sessionCfg, setSessionCfg] = useState<AdminSessionConfig>(() => ({
    ...getRepoSettings(),
    token: '',
    remember: false,
  }));
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Settings Tab Token Update
  const [newTokenDraft, setNewTokenDraft] = useState('');
  const [tokenUpdateBusy, setTokenUpdateBusy] = useState(false);

  // Content Data
  const [draft, setDraft] = useState<PortfolioBundle>(() => structuredClone(initialBundle));
  const [, setShas] = useState<RepoShas>({});
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [bannerMsg, setBannerMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pagesMode, setPagesMode] = useState<PagesBuildType>('unknown');
  const [pagesCname, setPagesCname] = useState<string | null>(null);
  const [pagesHtmlUrl, setPagesHtmlUrl] = useState<string>('');
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [studioMenuOpen, setStudioMenuOpen] = useState(false);

  // Folder collapse & single-item focused editors
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({});
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [editingWritingId, setEditingWritingId] = useState<string | null>(null);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editingExtraPageId, setEditingExtraPageId] = useState<string | null>(null);
  const [htmlPreviewOpen, setHtmlPreviewOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newRootParentId, setNewRootParentId] = useState<string>('');
  const [inlineSubfolderParentId, setInlineSubfolderParentId] = useState<string | null>(null);
  const [inlineSubfolderName, setInlineSubfolderName] = useState('');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const mutateDraft = (updater: (prev: PortfolioBundle) => PortfolioBundle) => {
    setDraft((prev) => {
      const next = updater(structuredClone(prev));
      try {
        localStorage.setItem('omorAdminDraftBackup', JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
    setDirty(true);
    setStatusText(txt.unsaved);
  };

  const toggleFolder = (key: string) => {
    setOpenFolders((prev) => ({ ...prev, [key]: !(prev[key] ?? true) }));
  };

  const isFolderOpen = (key: string) => openFolders[key] ?? true;

  // ---------- Gate & Token-Only Login ----------
  const handleGateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGateError('');
    const ok = await verifyGateAnswer(gateAnswer);
    if (!ok) {
      setGateError(txt.gateWrong);
      return;
    }
    setGatePassed(true);

    const saved = getStoredAdminSession();
    if (saved) {
      setSessionCfg(saved);
      setLoginBusy(true);
      try {
        await verifyRepoWriteAccess(saved);
        const [loaded, pagesStatus] = await Promise.all([
          loadBundleFromGitHub(saved),
          ensurePagesWorkflowMode(saved),
        ]);
        setDraft(loaded.bundle);
        setShas(loaded.shas);
        setPagesMode(pagesStatus.buildType);
        setPagesCname(pagesStatus.cname);
        setPagesHtmlUrl(pagesStatus.htmlUrl);
        if (pagesStatus.switched) {
          setBannerMsg({
            type: 'ok',
            text:
              lang === 'bn'
                ? 'GitHub Pages স্বয়ংক্রিয়ভাবে Actions মোডে সেট করা হয়েছে—এখন আপডেট করলে মূল সাইট আর হারাবে না!'
                : 'GitHub Pages Source automatically switched to GitHub Actions so live updates never break the site!',
          });
        }
        setAuthenticated(true);
        setDirty(false);
        setStatusText(txt.loadedGh);
      } catch (err) {
        clearAdminSession();
        setLoginError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoginBusy(false);
      }
    }
  };

  const handleTokenLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginBusy(true);
    const repoDefaults = getRepoSettings();
    const nextCfg: AdminSessionConfig = {
      ...repoDefaults,
      token: tokenInput.trim(),
      remember: rememberToken,
    };

    try {
      await verifyRepoWriteAccess(nextCfg);
      storeAdminSession(nextCfg);
      setSessionCfg(nextCfg);
      const [loaded, pagesStatus] = await Promise.all([
        loadBundleFromGitHub(nextCfg),
        ensurePagesWorkflowMode(nextCfg),
      ]);
      setDraft(loaded.bundle);
      setShas(loaded.shas);
      setPagesMode(pagesStatus.buildType);
      setPagesCname(pagesStatus.cname);
      setPagesHtmlUrl(pagesStatus.htmlUrl);
      if (pagesStatus.switched) {
        setBannerMsg({
          type: 'ok',
          text:
            lang === 'bn'
              ? 'GitHub Pages স্বয়ংক্রিয়ভাবে Actions মোডে সেট করা হয়েছে—এখন আপডেট করলে মূল সাইট আর হারাবে না!'
              : 'GitHub Pages Source automatically switched to GitHub Actions so live updates never break the site!',
        });
      }
      setAuthenticated(true);
      setDirty(false);
      setStatusText(txt.loadedGh);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoginBusy(false);
    }
  };

  const handleUpdateTokenInSettings = async () => {
    if (!newTokenDraft.trim()) return;
    setTokenUpdateBusy(true);
    setBannerMsg(null);
    const updatedCfg: AdminSessionConfig = {
      ...sessionCfg,
      token: newTokenDraft.trim(),
    };
    try {
      await verifyRepoWriteAccess(updatedCfg);
      storeAdminSession(updatedCfg);
      setSessionCfg(updatedCfg);
      setNewTokenDraft('');
      setBannerMsg({
        type: 'ok',
        text:
          lang === 'bn'
            ? 'নতুন ক্লাসিক টোকেন যাচাই করে ব্রাউজারে সংরক্ষণ করা হয়েছে।'
            : 'New Classic GitHub Token verified and saved in browser.',
      });
    } catch (err) {
      setBannerMsg({
        type: 'err',
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setTokenUpdateBusy(false);
    }
  };

  const handleSaveRepoSettings = () => {
    const clean = {
      username: sessionCfg.username.trim(),
      email: sessionCfg.email.trim(),
      repo: sessionCfg.repo.trim(),
      branch: sessionCfg.branch.trim() || 'main',
    };
    saveRepoSettings(clean);
    const updated = { ...sessionCfg, ...clean };
    setSessionCfg(updated);
    storeAdminSession(updated);
    setBannerMsg({
      type: 'ok',
      text:
        lang === 'bn'
          ? 'রিপোজিটরি এবং ইউজার সেটিংস ব্রাউজারে সংরক্ষিত হয়েছে।'
          : 'Repository and user settings saved to browser.',
    });
  };

  const handleReload = async () => {
    setBannerMsg(null);
    setBusy(true);
    try {
      const loaded = await loadBundleFromGitHub(sessionCfg);
      setDraft(loaded.bundle);
      setShas(loaded.shas);
      try {
        localStorage.removeItem('omorAdminDraftBackup');
      } catch {
        // ignore
      }
      setDirty(false);
      setStatusText(txt.loadedGh);
    } catch (err) {
      setBannerMsg({
        type: 'err',
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAll = async (customMessage?: string) => {
    setBannerMsg(null);
    setBusy(true);
    try {
      if (pagesMode !== 'workflow') {
        const pagesStatus = await ensurePagesWorkflowMode(sessionCfg);
        setPagesMode(pagesStatus.buildType);
      }
      const commitSha = await commitBundleAtomically(
        sessionCfg,
        draft,
        customMessage || 'Publish portfolio updates from Admin Studio'
      );
      onBundleUpdated(draft);
      try {
        localStorage.removeItem('omorAdminDraftBackup');
      } catch {
        // ignore
      }
      setDirty(false);
      setStatusText(`${txt.savedGh} (${commitSha.slice(0, 7)})`);
      setBannerMsg({
        type: 'ok',
        text:
          lang === 'bn'
            ? `সব পরিবর্তন ১টি কমিটে (${commitSha.slice(0, 7)}) সফলভাবে লাইভ হয়েছে!`
            : `All changes committed (${commitSha.slice(0, 7)}) and published live!`,
      });
    } catch (err) {
      setBannerMsg({
        type: 'err',
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    clearAdminSession();
    setAuthenticated(false);
    setTokenInput('');
    setDirty(false);
    setBannerMsg(null);
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `omor-studio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const moveItem = <T,>(arr: T[], idx: number, dir: -1 | 1): T[] => {
    const target = idx + dir;
    if (target < 0 || target >= arr.length) return arr;
    const next = [...arr];
    [next[idx], next[target]] = [next[target], next[idx]];
    return next;
  };

  // Groupings for Folder Organization
  const projectFolders = useMemo(() => {
    const map = new Map<string, ProjectItem[]>();
    draft.projects.forEach((p) => {
      const folder = p.category || 'general';
      map.set(folder, [...(map.get(folder) || []), p]);
    });
    return Array.from(map.entries());
  }, [draft.projects]);

  const writingFolders = useMemo(() => {
    const map = new Map<string, WritingItem[]>();
    draft.writings.forEach((w) => {
      const folder =
        w.folder?.trim() ||
        (w.status === 'draft'
          ? lang === 'bn'
            ? 'খসড়া (Drafts)'
            : 'Drafts'
          : w.category === 'story'
            ? lang === 'bn'
              ? 'গল্প (Stories)'
              : 'Stories'
            : w.category === 'poem'
              ? lang === 'bn'
                ? 'কবিতা (Poems)'
                : 'Poems'
              : lang === 'bn'
                ? 'প্রবন্ধ (Articles)'
                : 'Articles');
      map.set(folder, [...(map.get(folder) || []), w]);
    });
    return Array.from(map.entries());
  }, [draft.writings, lang]);

  const storeFolders = useMemo(() => {
    const map = new Map<string, StoreProduct[]>();
    draft.store.forEach((item) => {
      const folder = item.category || 'General';
      map.set(folder, [...(map.get(folder) || []), item]);
    });
    return Array.from(map.entries());
  }, [draft.store]);

  const renderDeleteButton = (key: string, onConfirm: () => void) => {
    if (confirmDeleteKey === key) {
      return (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onConfirm();
              setConfirmDeleteKey(null);
            }}
            className="rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
          >
            {txt.confirmDelete}
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteKey(null)}
            className="rounded border border-white/20 px-2 py-1 text-xs text-[#A9B7D6] cursor-pointer"
          >
            {txt.cancel}
          </button>
        </div>
      );
    }
    return (
      <button
        type="button"
        onClick={() => setConfirmDeleteKey(key)}
        className="inline-flex items-center gap-1 rounded border border-red-400/35 px-2.5 py-1 text-xs text-red-300 hover:bg-red-950/60 cursor-pointer"
      >
        <Trash2 className="h-3.5 w-3.5" />
        <span>{txt.delete}</span>
      </button>
    );
  };

  // ==================== GATE SCREEN ====================
  if (!gatePassed) {
    return (
      <div className="min-h-screen bg-[#040C24] px-4 py-12 text-[#F4F6FB]">
        <div className="mx-auto flex max-w-md justify-end pb-6">
          <button
            type="button"
            onClick={onToggleLang}
            className="rounded-lg border border-[#F5B614]/45 bg-[#071A4A] px-4 py-1.5 text-xs font-semibold text-[#FFE08A] cursor-pointer"
          >
            {lang === 'bn' ? 'English' : 'বাংলা'}
          </button>
        </div>
        <div className="mx-auto w-full max-w-md rounded-2xl border border-[#F5B614]/35 bg-[#071A4A] p-7 shadow-2xl">
          <div className="mb-4 flex items-center gap-2 text-[#F5B614]">
            <Lock className="h-5 w-5" />
            <span className="text-xs font-semibold">{txt.gateTag}</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-[#F4F6FB]">{getGateQuestion()}</h1>
          <form onSubmit={handleGateSubmit} autoComplete="off" className="mt-5 space-y-4">
            <input
              type="text"
              required
              value={gateAnswer}
              onChange={(e) => setGateAnswer(e.target.value)}
              placeholder={txt.gatePlaceholder}
              className="w-full rounded-lg border border-white/15 bg-[#040C24] px-4 py-2.5 text-sm text-[#F4F6FB] focus:border-[#F5B614] focus:outline-none"
            />
            <button
              type="submit"
              disabled={loginBusy}
              className="w-full rounded-lg bg-[#F5B614] px-4 py-2.5 text-sm font-semibold text-[#040C24] hover:bg-[#FFE08A] disabled:opacity-50 cursor-pointer"
            >
              {loginBusy ? txt.verifying : txt.gateBtn}
            </button>
          </form>
          {gateError && (
            <p className="mt-3 rounded-lg bg-red-950/70 px-3 py-2 text-xs text-red-200">{gateError}</p>
          )}
        </div>
      </div>
    );
  }

  // ==================== CLASSIC TOKEN-ONLY LOGIN ====================
  if (!authenticated) {
    return (
      <div className="min-h-screen bg-[#040C24] px-4 py-12 text-[#F4F6FB]">
        <div className="mx-auto flex max-w-md justify-end pb-6">
          <button
            type="button"
            onClick={onToggleLang}
            className="rounded-lg border border-[#F5B614]/45 bg-[#071A4A] px-4 py-1.5 text-xs font-semibold text-[#FFE08A] cursor-pointer"
          >
            {lang === 'bn' ? 'English' : 'বাংলা'}
          </button>
        </div>
        <div className="mx-auto w-full max-w-md rounded-2xl border border-[#F5B614]/35 bg-[#071A4A] p-7 shadow-2xl">
          <div className="mb-3 flex items-center gap-2 text-[#F5B614]">
            <KeyRound className="h-5 w-5" />
            <span className="text-xs font-semibold">Classic Token Auth</span>
          </div>
          <h1 className="font-display text-3xl font-bold text-[#F4F6FB]">{txt.loginTitle}</h1>
          <p className="mt-1.5 text-xs text-[#A9B7D6]">{txt.loginSub}</p>

          <form onSubmit={handleTokenLogin} autoComplete="off" className="mt-6 space-y-4">
            <div>
              <label className="block text-xs text-[#A9B7D6]" htmlFor="gh-token-only">
                {txt.tokenLabel}
              </label>
              <input
                id="gh-token-only"
                type="password"
                required
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="github_pat_..."
                className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#040C24] px-3.5 py-2.5 text-sm text-[#F4F6FB] focus:border-[#F5B614] focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[#A9B7D6] cursor-pointer">
              <input
                type="checkbox"
                checked={rememberToken}
                onChange={(e) => setRememberToken(e.target.checked)}
                className="accent-[#F5B614]"
              />
              <span>{txt.rememberLabel}</span>
            </label>

            <button
              type="submit"
              disabled={loginBusy}
              className="w-full rounded-lg bg-[#F5B614] px-4 py-2.5 text-sm font-semibold text-[#040C24] hover:bg-[#FFE08A] disabled:opacity-50 cursor-pointer"
            >
              {loginBusy ? txt.verifying : txt.loginBtn}
            </button>
          </form>

          {loginError && (
            <p className="mt-3 rounded-lg bg-red-950/70 px-3 py-2 text-xs text-red-200">{loginError}</p>
          )}
        </div>
      </div>
    );
  }

  // ==================== ADMIN STUDIO WORKSPACE ====================
  const inputCls =
    'mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#040C24] px-3.5 py-2 text-sm text-[#F4F6FB] focus:border-[#F5B614] focus:outline-none';
  const labelCls = 'block text-xs font-medium text-[#A9B7D6] mt-3';

  const copyShare = async (key: string, routePath: string, targetLang?: Lang) => {
    try {
      await navigator.clipboard.writeText(fullShareUrl(routePath, targetLang));
      setCopiedSlug(key);
      window.setTimeout(() => setCopiedSlug(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: txt.tabs.overview, icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'projects', label: txt.tabs.projects, icon: <FolderKanban className="h-4 w-4" /> },
    { id: 'writings', label: txt.tabs.writings, icon: <BookOpen className="h-4 w-4" /> },
    { id: 'store', label: txt.tabs.store, icon: <ShoppingBag className="h-4 w-4" /> },
    { id: 'pages', label: txt.tabs.pages, icon: <FileText className="h-4 w-4" /> },
    { id: 'links', label: txt.tabs.links, icon: <Link2 className="h-4 w-4" /> },
    { id: 'about', label: txt.tabs.about, icon: <User className="h-4 w-4" /> },
    { id: 'settings', label: txt.tabs.settings, icon: <Settings className="h-4 w-4" /> },
  ];

  const editingProject =
    editingProjectId ? draft.projects.find((p) => p.id === editingProjectId) || null : null;
  const editingProjectIdx =
    editingProject ? draft.projects.findIndex((p) => p.id === editingProject.id) : -1;

  const editingWriting =
    editingWritingId ? draft.writings.find((w) => w.id === editingWritingId) || null : null;
  const editingWritingIdx =
    editingWriting ? draft.writings.findIndex((w) => w.id === editingWriting.id) : -1;

  const editingProduct =
    editingProductId ? draft.store.find((s) => s.id === editingProductId) || null : null;
  const editingProductIdx =
    editingProduct ? draft.store.findIndex((s) => s.id === editingProduct.id) : -1;

  const editingExtraPage =
    editingExtraPageId
      ? draft.extraPages.pages.find((p) => p.id === editingExtraPageId) || null
      : null;
  const editingExtraPageIdx =
    editingExtraPage
      ? draft.extraPages.pages.findIndex((p) => p.id === editingExtraPage.id)
      : -1;

  const hasActiveMobileEditor =
    (activeTab === 'projects' && Boolean(editingProject)) ||
    (activeTab === 'writings' && Boolean(editingWriting)) ||
    (activeTab === 'store' && Boolean(editingProduct)) ||
    (activeTab === 'pages' && Boolean(editingExtraPage));

  const closeActiveMobileEditor = () => {
    if (activeTab === 'projects') setEditingProjectId(null);
    else if (activeTab === 'writings') setEditingWritingId(null);
    else if (activeTab === 'store') setEditingProductId(null);
    else if (activeTab === 'pages') setEditingExtraPageId(null);
  };

  const activeTabLabel = tabs.find((t) => t.id === activeTab)?.label || txt.studioTitle;
  const isStudioSecondaryActive =
    activeTab === 'pages' || activeTab === 'links' || activeTab === 'about' || activeTab === 'settings';

  return (
    <div className="min-h-screen bg-[#040C24] pb-28 text-[#F4F6FB] md:px-6 md:py-6 md:pb-12">
      {/* Sticky Mobile App Top Bar (56px) */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-white/10 bg-[#051030]/95 px-3 backdrop-blur-md md:hidden">
        <div className="flex min-w-0 items-center gap-2">
          {hasActiveMobileEditor ? (
            <button
              type="button"
              onClick={closeActiveMobileEditor}
              aria-label={txt.closeEditor}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#FFE08A] hover:bg-white/5 cursor-pointer"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          ) : (
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F5B614]/15 font-display text-sm font-bold text-[#F5B614]">
              MO
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#F4F6FB]">
              {hasActiveMobileEditor ? txt.edit : activeTabLabel}
            </p>
            <p className="truncate text-[11px] text-[#A9B7D6]">
              {dirty ? txt.unsaved : statusText || sessionCfg.repo}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleLang}
            className="min-h-[44px] rounded-xl border border-white/15 bg-[#071A4A] px-2.5 text-xs font-semibold text-[#FFE08A] cursor-pointer whitespace-nowrap"
          >
            {lang === 'bn' ? 'EN' : 'বাং'}
          </button>
          <button
            type="button"
            onClick={handleReload}
            disabled={busy}
            aria-label={txt.reload}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/15 bg-[#071A4A] text-[#F4F6FB] cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => handleSaveAll()}
            disabled={busy}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold cursor-pointer whitespace-nowrap ${
              dirty
                ? 'bg-[#F5B614] text-[#040C24]'
                : 'border border-[#F5B614]/45 bg-[#071A4A] text-[#FFE08A]'
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            <span>{busy ? '...' : lang === 'bn' ? 'লাইভ' : 'Save'}</span>
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-3 pt-4 md:px-0 md:pt-0">
        {/* Desktop Top Control Bar */}
        <div className="hidden flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#F5B614]/35 bg-[#071A4A] p-5 md:flex">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#F4F6FB]">{txt.studioTitle}</h1>
            <p className="text-xs text-[#A9B7D6]">
              {sessionCfg.repo} ({sessionCfg.branch}){statusText ? ` · ${statusText}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleLang}
              className="min-h-[44px] rounded-xl border border-[#F5B614]/45 bg-[#040C24] px-3.5 py-2 text-xs font-semibold text-[#FFE08A] cursor-pointer whitespace-nowrap"
            >
              {lang === 'bn' ? 'English' : 'বাংলা'}
            </button>
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/20 px-3 py-2 text-xs font-medium text-[#A9B7D6] hover:text-[#F4F6FB] cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{txt.backup}</span>
            </button>
            <button
              type="button"
              onClick={handleReload}
              disabled={busy}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/20 px-3 py-2 text-xs font-medium text-[#F4F6FB] hover:border-[#F5B614] cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{txt.reload}</span>
            </button>
            <button
              type="button"
              onClick={() => handleSaveAll()}
              disabled={busy}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#F5B614] px-4 py-2 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{busy ? txt.saving : txt.saveBtn}</span>
            </button>
            <a
              href={appHref('/')}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/20 px-3 py-2 text-xs font-medium text-[#FFE08A] hover:border-[#F5B614] whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{txt.viewLiveSite}</span>
            </a>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/20 px-3 py-2 text-xs font-medium text-red-300 hover:bg-red-950/50 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{txt.logout}</span>
            </button>
          </div>
        </div>

        {pagesMode === 'legacy' && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/50 bg-amber-950/50 px-4 py-3 text-xs text-amber-100">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <p>
                {lang === 'bn'
                  ? 'আপনার GitHub রিপোতে Pages Source এখনো Branch মোডে আছে। একবার Settings → Pages → Source থেকে "GitHub Actions" সিলেক্ট করে দিলে আপডেটের পর মূল সাইট আর কখনো হারাবে না।'
                  : 'Your repository Pages Source is currently set to Branch deploy. Switch Source to "GitHub Actions" once so updates never overwrite the built site.'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={`https://github.com/${sessionCfg.repo}/settings/pages`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 font-semibold text-[#040C24] hover:bg-amber-300"
              >
                <span>{lang === 'bn' ? 'Pages সেটিংস খুলুন' : 'Open Pages Settings'}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
              <button
                type="button"
                onClick={async () => {
                  const res = await ensurePagesWorkflowMode(sessionCfg);
                  setPagesMode(res.buildType);
                  setPagesCname(res.cname);
                  setPagesHtmlUrl(res.htmlUrl);
                  if (res.buildType === 'workflow') {
                    setBannerMsg({
                      type: 'ok',
                      text:
                        lang === 'bn'
                          ? 'GitHub Pages এখন GitHub Actions মোডে চালু হয়েছে!'
                          : 'GitHub Pages is now running in GitHub Actions mode!',
                    });
                  }
                }}
                className="min-h-[44px] rounded-lg border border-amber-300/40 px-3 py-1.5 font-medium text-amber-100 hover:bg-amber-900/40 cursor-pointer"
              >
                {lang === 'bn' ? 'পুনরায় যাচাই করুন' : 'Re-check'}
              </button>
            </div>
          </div>
        )}

        {bannerMsg && (
          <div
            className={`mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm ${
              bannerMsg.type === 'ok'
                ? 'border-emerald-500/40 bg-emerald-950/60 text-emerald-200'
                : 'border-red-500/40 bg-red-950/60 text-red-200'
            }`}
          >
            <span>{bannerMsg.text}</span>
            {bannerMsg.type === 'ok' && (
              <a
                href={appHref('/')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold underline"
              >
                <span>{txt.viewLiveSite}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        )}

        {/* Desktop Navigation Tabs */}
        <div className="mt-6 hidden flex-wrap gap-1.5 rounded-xl border border-white/10 bg-[#071A4A] p-1.5 md:flex">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#F5B614] text-[#040C24]'
                  : 'text-[#A9B7D6] hover:bg-white/5 hover:text-[#F4F6FB]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* ==================== OVERVIEW TAB ==================== */}
        {activeTab === 'overview' && (
          <div className="mt-6 space-y-6">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-xl border border-white/10 bg-[#071A4A] p-5">
                <p className="text-xs text-[#A9B7D6]">{lang === 'bn' ? 'প্রজেক্ট' : 'Projects'}</p>
                <p className="font-display mt-1 text-3xl font-bold tabular-nums text-[#F5B614]">
                  {draft.projects.length}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#071A4A] p-5">
                <p className="text-xs text-[#A9B7D6]">{lang === 'bn' ? 'লেখালেখি' : 'Writings'}</p>
                <p className="font-display mt-1 text-3xl font-bold tabular-nums text-[#F5B614]">
                  {draft.writings.length}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#071A4A] p-5">
                <p className="text-xs text-[#A9B7D6]">{lang === 'bn' ? 'স্টোর পণ্য' : 'Store Items'}</p>
                <p className="font-display mt-1 text-3xl font-bold tabular-nums text-[#F5B614]">
                  {draft.store.length}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#071A4A] p-5">
                <p className="text-xs text-[#A9B7D6]">{lang === 'bn' ? 'এক্সট্রা পেজ' : 'Extra Pages'}</p>
                <p className="font-display mt-1 text-3xl font-bold tabular-nums text-[#F5B614]">
                  {draft.extraPages.pages.length}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-6">
              <h2 className="font-display text-2xl font-bold text-[#F4F6FB]">
                {lang === 'bn' ? 'সেকশন ও বিক্রয় মাস্টার সুইচ' : 'Master Section & Sales Switches'}
              </h2>
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  { key: 'projectsEnabled', en: 'Show Projects Section', bn: 'প্রজেক্ট সেকশন দেখান' },
                  { key: 'writingsEnabled', en: 'Show Writings Section', bn: 'গল্প ও কবিতা সেকশন দেখান' },
                  { key: 'storeEnabled', en: 'Show Store Section', bn: 'স্টোর সেকশন দেখান' },
                  { key: 'aboutEnabled', en: 'Show About Section', bn: 'পরিচিতি সেকশন দেখান' },
                  { key: 'contactEnabled', en: 'Show Contact Section', bn: 'যোগাযোগ সেকশন দেখান' },
                  { key: 'whatsappOrdersEnabled', en: 'Enable WhatsApp Ordering', bn: 'WhatsApp অর্ডার চালু রাখুন' },
                  { key: 'cartEnabled', en: 'Enable Multi-Item Bag', bn: 'মাল্টি-আইটেম অর্ডার ব্যাগ' },
                  { key: 'hireMeEnabled', en: 'Client Project Request (Hire Me)', bn: 'ক্লায়েন্ট প্রজেক্ট রিকোয়েস্ট (Hire Me)' },
                  { key: 'paymentMethodsEnabled', en: 'Show Payment Guide in Store', bn: 'স্টোরে পেমেন্ট নির্দেশিকা দেখান' },
                ].map((toggle) => {
                  const secKey = toggle.key as keyof typeof draft.site.sections;
                  const checkedValue =
                    toggle.key === 'paymentMethodsEnabled'
                      ? draft.site.sections.paymentMethodsEnabled !== false
                      : Boolean(draft.site.sections[secKey]);
                  return (
                    <label
                      key={toggle.key}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#040C24] px-4 py-3 text-sm text-[#F4F6FB] cursor-pointer"
                    >
                      <span>{toggle[lang]}</span>
                      <input
                        type="checkbox"
                        checked={checkedValue}
                        onChange={(e) =>
                          mutateDraft((prev) => {
                            prev.site.sections[secKey] = e.target.checked;
                            return prev;
                          })
                        }
                        className="h-4 w-4 accent-[#F5B614]"
                      />
                    </label>
                  );
                })}
                <label className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#040C24] px-4 py-3 text-sm text-[#F4F6FB] cursor-pointer">
                  <span>{lang === 'bn' ? 'ওপেনিং সালাম অ্যানিমেশন' : 'Opening Salam Intro'}</span>
                  <input
                    type="checkbox"
                    checked={draft.site.salam.enabled}
                    onChange={(e) =>
                      mutateDraft((prev) => {
                        prev.site.salam.enabled = e.target.checked;
                        return prev;
                      })
                    }
                    className="h-4 w-4 accent-[#F5B614]"
                  />
                </label>
              </div>
            </div>
          </div>
        )}

        {/* ==================== PROJECTS TAB (FOLDER ORGANIZED) ==================== */}
        {activeTab === 'projects' && (
          <div className="mt-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-[#F4F6FB]">
                {lang === 'bn' ? 'প্রজেক্ট ফোল্ডারসমূহ' : 'Project Folders'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  const id = `proj-${Date.now().toString(36)}`;
                  mutateDraft((p) => {
                    p.projects.unshift({
                      id,
                      title: lang === 'bn' ? 'নতুন প্রজেক্ট' : 'New Project',
                      category: 'web',
                      featured: false,
                      year: String(new Date().getFullYear()),
                      tags: [],
                      image: '',
                      link: '',
                      repoLink: '',
                      desc: { en: '', bn: '' },
                      details: { en: '', bn: '' },
                    });
                    return p;
                  });
                  setEditingProjectId(id);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5B614] px-4 py-2 text-xs font-semibold text-[#040C24] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>{txt.newItem}</span>
              </button>
            </div>

            {editingProject && editingProjectIdx >= 0 && (
              <div className="rounded-2xl border border-[#F5B614]/50 bg-[#071A4A] p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <strong className="text-base text-[#FFE08A]">
                    {editingProject.title || 'Project Editor'}
                  </strong>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void copyShare(`proj-en-${editingProject.id}`, `/projects/${editingProject.id}`, 'en')}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-white/15 px-3 py-1.5 text-xs text-[#F4F6FB] cursor-pointer"
                    >
                      {copiedSlug === `proj-en-${editingProject.id}` ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>Copy EN</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyShare(`proj-bn-${editingProject.id}`, `/projects/${editingProject.id}`, 'bn')}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#F5B614]/35 px-3 py-1.5 text-xs text-[#FFE08A] cursor-pointer"
                    >
                      {copiedSlug === `proj-bn-${editingProject.id}` ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>বাংলা (/bn/)</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSaveAll(`Update project: ${editingProject.title}`)}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#F5B614] px-3.5 py-1.5 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{busy ? txt.saving : txt.publishInline}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingProjectId(null)}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-white/20 px-3 py-1.5 text-xs text-[#F4F6FB] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>{txt.closeEditor}</span>
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className={labelCls}>{lang === 'bn' ? 'প্রজেক্ট নাম' : 'Title'}</label>
                    <input
                      className={inputCls}
                      value={editingProject.title}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.projects[editingProjectIdx].title = e.target.value;
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>{lang === 'bn' ? 'ফোল্ডার / ক্যাটাগরি' : 'Folder / Category'}</label>
                    <input
                      className={inputCls}
                      value={editingProject.category}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.projects[editingProjectIdx].category = e.target.value;
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>{lang === 'bn' ? 'বছর' : 'Year'}</label>
                    <input
                      className={inputCls}
                      value={editingProject.year || ''}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.projects[editingProjectIdx].year = e.target.value;
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>{lang === 'bn' ? 'ট্যাগ (কমা দিয়ে)' : 'Tags (comma separated)'}</label>
                    <input
                      className={inputCls}
                      value={editingProject.tags.join(', ')}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.projects[editingProjectIdx].tags = e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean);
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>{lang === 'bn' ? 'লাইভ লিংক' : 'Live URL'}</label>
                    <input
                      className={inputCls}
                      value={editingProject.link}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.projects[editingProjectIdx].link = e.target.value;
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>{lang === 'bn' ? 'সোর্স কোড লিংক' : 'Repo URL'}</label>
                    <input
                      className={inputCls}
                      value={editingProject.repoLink || ''}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.projects[editingProjectIdx].repoLink = e.target.value;
                          return p;
                        })
                      }
                    />
                  </div>
                </div>

                <label className="mt-3 flex items-center gap-2 text-xs text-[#FFE08A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingProject.featured}
                    onChange={(e) =>
                      mutateDraft((p) => {
                        p.projects[editingProjectIdx].featured = e.target.checked;
                        return p;
                      })
                    }
                    className="accent-[#F5B614]"
                  />
                  <span>{lang === 'bn' ? 'হোম পেজে হাইলাইট করুন' : 'Feature on Home Page'}</span>
                </label>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className={labelCls}>Summary (English)</label>
                    <textarea
                      rows={2}
                      className={inputCls}
                      value={editingProject.desc.en}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.projects[editingProjectIdx].desc.en = e.target.value;
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>সংক্ষিপ্ত বিবরণ (বাংলা)</label>
                    <textarea
                      rows={2}
                      className={inputCls}
                      value={editingProject.desc.bn}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.projects[editingProjectIdx].desc.bn = e.target.value;
                          return p;
                        })
                      }
                    />
                  </div>
                </div>

                <div className="mt-4">
                  <AdminImageField
                    cfg={sessionCfg}
                    lang={lang}
                    label={lang === 'bn' ? 'প্রজেক্ট ছবি' : 'Project Cover Image'}
                    currentPath={editingProject.image}
                    suggestedBaseName={`project-${sanitizeSlug(editingProject.title)}`}
                    onChangePath={(nextPath) =>
                      mutateDraft((p) => {
                        p.projects[editingProjectIdx].image = nextPath;
                        return p;
                      })
                    }
                    onError={(msg) => setBannerMsg({ type: 'err', text: msg })}
                  />
                </div>
              </div>
            )}

            {/* Collapsible Folders */}
            {projectFolders.map(([folderName, items]) => {
              const fKey = `proj-folder-${folderName}`;
              const open = isFolderOpen(fKey);
              return (
                <div key={fKey} className="overflow-hidden rounded-2xl border border-white/10 bg-[#071A4A]">
                  <button
                    type="button"
                    onClick={() => toggleFolder(fKey)}
                    className="flex w-full items-center justify-between px-5 py-3.5 text-left hover:bg-white/5 cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 text-sm font-semibold text-[#FFE08A]">
                      {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      <Folder className="h-4 w-4 text-[#F5B614]" />
                      <span>{folderName.toUpperCase()}</span>
                      <span className="text-xs font-normal text-[#A9B7D6]">({items.length})</span>
                    </span>
                  </button>

                  {open && (
                    <div className="divide-y divide-white/10 border-t border-white/10">
                      {items.map((proj) => {
                        const globalIdx = draft.projects.findIndex((p) => p.id === proj.id);
                        return (
                          <div
                            key={proj.id}
                            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-[#040C24]/45"
                          >
                            <div>
                              <p className="text-sm font-semibold text-[#F4F6FB]">{proj.title}</p>
                              <p className="text-xs text-[#A9B7D6]">
                                {proj.year || '—'} · {proj.tags.join(', ') || 'No tags'}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  mutateDraft((p) => {
                                    p.projects = moveItem(p.projects, globalIdx, -1);
                                    return p;
                                  })
                                }
                                className="rounded border border-white/15 p-1.5 text-[#A9B7D6] cursor-pointer"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  mutateDraft((p) => {
                                    p.projects = moveItem(p.projects, globalIdx, 1);
                                    return p;
                                  })
                                }
                                className="rounded border border-white/15 p-1.5 text-[#A9B7D6] cursor-pointer"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingProjectId(proj.id)}
                                className="rounded-lg bg-[#F5B614] px-3 py-1.5 text-xs font-semibold text-[#040C24] cursor-pointer"
                              >
                                {txt.edit}
                              </button>
                              {renderDeleteButton(`proj-${proj.id}`, () => {
                                if (editingProjectId === proj.id) setEditingProjectId(null);
                                mutateDraft((p) => {
                                  p.projects.splice(globalIdx, 1);
                                  return p;
                                });
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ==================== WRITINGS TAB (FOLDER ORGANIZED) ==================== */}
        {activeTab === 'writings' && (
          <div className="mt-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-[#F4F6FB]">
                {lang === 'bn' ? 'গল্প ও কবিতার ফোল্ডার' : 'Writings Folders'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  const id = `writing-${Date.now().toString(36)}`;
                  mutateDraft((p) => {
                    p.writings.unshift({
                      id,
                      title: { en: 'New Piece', bn: 'নতুন লেখা' },
                      category: 'story',
                      folder: '',
                      primaryLang: lang,
                      status: 'draft',
                      featured: false,
                      coverImage: '',
                      publishedAt: new Date().toISOString().slice(0, 10),
                      tags: [],
                      excerpt: { en: '', bn: '' },
                      content: { en: '', bn: '' },
                    });
                    return p;
                  });
                  setEditingWritingId(id);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5B614] px-4 py-2 text-xs font-semibold text-[#040C24] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>{txt.newItem}</span>
              </button>
            </div>

            {editingWriting && editingWritingIdx >= 0 && (
              <div className="rounded-2xl border border-[#F5B614]/50 bg-[#071A4A] p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <strong className="text-base text-[#FFE08A]">
                      {editingWriting.title[lang] || editingWriting.title.bn || editingWriting.title.en}
                    </strong>
                    <span className="ml-3 text-xs text-[#A9B7D6]">
                      ~{estimateReadingTime(editingWriting.content[lang] || '')} min read
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void copyShare(`writing-en-${editingWriting.id}`, `/writings/${editingWriting.id}`, 'en')}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-white/15 px-3 py-1.5 text-xs text-[#F4F6FB] cursor-pointer"
                    >
                      {copiedSlug === `writing-en-${editingWriting.id}` ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>Copy EN</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyShare(`writing-bn-${editingWriting.id}`, `/writings/${editingWriting.id}`, 'bn')}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#F5B614]/35 px-3 py-1.5 text-xs text-[#FFE08A] cursor-pointer"
                    >
                      {copiedSlug === `writing-bn-${editingWriting.id}` ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>বাংলা (/bn/)</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleSaveAll(`Update writing: ${editingWriting.title.en || editingWriting.id}`)
                      }
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#F5B614] px-3.5 py-1.5 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{busy ? txt.saving : txt.publishInline}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingWritingId(null)}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-white/20 px-3 py-1.5 text-xs text-[#F4F6FB] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>{txt.closeEditor}</span>
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <div>
                    <label className={labelCls}>Title (English)</label>
                    <input
                      className={inputCls}
                      value={editingWriting.title.en}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.writings[editingWritingIdx].title.en = e.target.value;
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>শিরোনাম (বাংলা)</label>
                    <input
                      className={inputCls}
                      value={editingWriting.title.bn}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.writings[editingWritingIdx].title.bn = e.target.value;
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>{lang === 'bn' ? 'ধরন' : 'Category'}</label>
                    <select
                      className={inputCls}
                      value={editingWriting.category}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.writings[editingWritingIdx].category = e.target.value as WritingCategory;
                          return p;
                        })
                      }
                    >
                      <option value="story">{lang === 'bn' ? 'গল্প' : 'Story'}</option>
                      <option value="poem">{lang === 'bn' ? 'কবিতা' : 'Poem'}</option>
                      <option value="article">{lang === 'bn' ? 'প্রবন্ধ' : 'Article'}</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>{lang === 'bn' ? 'অবস্থা' : 'Status'}</label>
                    <select
                      className={inputCls}
                      value={editingWriting.status}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.writings[editingWritingIdx].status = e.target.value as PublishStatus;
                          return p;
                        })
                      }
                    >
                      <option value="published">{lang === 'bn' ? 'প্রকাশিত' : 'Published'}</option>
                      <option value="draft">{lang === 'bn' ? 'খসড়া' : 'Draft'}</option>
                    </select>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className={labelCls}>{lang === 'bn' ? 'কাস্টম ফোল্ডার (ঐচ্ছিক)' : 'Custom Folder (optional)'}</label>
                    <input
                      className={inputCls}
                      value={editingWriting.folder || ''}
                      placeholder={lang === 'bn' ? 'যেমন: রমজান সিরিজ' : 'e.g. Ramadan Series'}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.writings[editingWritingIdx].folder = e.target.value;
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>{lang === 'bn' ? 'তারিখ' : 'Publish Date'}</label>
                    <input
                      type="date"
                      className={inputCls}
                      value={editingWriting.publishedAt}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.writings[editingWritingIdx].publishedAt = e.target.value;
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>{lang === 'bn' ? 'ট্যাগ (কমা দিয়ে)' : 'Tags (comma separated)'}</label>
                    <input
                      className={inputCls}
                      value={editingWriting.tags.join(', ')}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.writings[editingWritingIdx].tags = e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean);
                          return p;
                        })
                      }
                    />
                  </div>
                </div>

                <label className="mt-3 flex items-center gap-2 text-xs text-[#FFE08A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingWriting.featured}
                    onChange={(e) =>
                      mutateDraft((p) => {
                        p.writings[editingWritingIdx].featured = e.target.checked;
                        return p;
                      })
                    }
                    className="accent-[#F5B614]"
                  />
                  <span>{lang === 'bn' ? 'হোম পেজে দেখান' : 'Feature on Home Page'}</span>
                </label>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className={labelCls}>Excerpt (English)</label>
                    <textarea
                      rows={2}
                      className={inputCls}
                      value={editingWriting.excerpt.en}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.writings[editingWritingIdx].excerpt.en = e.target.value;
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>সারসংক্ষেপ (বাংলা)</label>
                    <textarea
                      rows={2}
                      className={inputCls}
                      value={editingWriting.excerpt.bn}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.writings[editingWritingIdx].excerpt.bn = e.target.value;
                          return p;
                        })
                      }
                    />
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className={labelCls}>Full Content (English)</label>
                    <textarea
                      rows={7}
                      className={inputCls}
                      value={editingWriting.content.en}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.writings[editingWritingIdx].content.en = e.target.value;
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>মূল লেখা (বাংলা)</label>
                    <textarea
                      rows={7}
                      className={inputCls}
                      value={editingWriting.content.bn}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.writings[editingWritingIdx].content.bn = e.target.value;
                          return p;
                        })
                      }
                    />
                  </div>
                </div>

                <div className="mt-4">
                  <AdminImageField
                    cfg={sessionCfg}
                    lang={lang}
                    label={lang === 'bn' ? 'লেখার কভার ছবি' : 'Writing Cover Image'}
                    currentPath={editingWriting.coverImage}
                    suggestedBaseName={`writing-${sanitizeSlug(editingWriting.title.en || editingWriting.id)}`}
                    onChangePath={(nextPath) =>
                      mutateDraft((p) => {
                        p.writings[editingWritingIdx].coverImage = nextPath;
                        return p;
                      })
                    }
                    onError={(msg) => setBannerMsg({ type: 'err', text: msg })}
                  />
                </div>
              </div>
            )}

            {/* Collapsible Writing Folders */}
            {writingFolders.map(([folderName, items]) => {
              const fKey = `writing-folder-${folderName}`;
              const open = isFolderOpen(fKey);
              return (
                <div key={fKey} className="overflow-hidden rounded-2xl border border-white/10 bg-[#071A4A]">
                  <button
                    type="button"
                    onClick={() => toggleFolder(fKey)}
                    className="flex w-full items-center justify-between px-5 py-3.5 text-left hover:bg-white/5 cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 text-sm font-semibold text-[#FFE08A]">
                      {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      <Folder className="h-4 w-4 text-[#F5B614]" />
                      <span>{folderName}</span>
                      <span className="text-xs font-normal text-[#A9B7D6]">({items.length})</span>
                    </span>
                  </button>

                  {open && (
                    <div className="divide-y divide-white/10 border-t border-white/10">
                      {items.map((w) => {
                        const globalIdx = draft.writings.findIndex((item) => item.id === w.id);
                        return (
                          <div
                            key={w.id}
                            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-[#040C24]/45"
                          >
                            <div>
                              <p className="text-sm font-semibold text-[#F4F6FB]">
                                {w.title[lang] || w.title.bn || w.title.en}
                              </p>
                              <p className="text-xs text-[#A9B7D6]">
                                {w.status} · {w.publishedAt}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingWritingId(w.id)}
                                className="rounded-lg bg-[#F5B614] px-3 py-1.5 text-xs font-semibold text-[#040C24] cursor-pointer"
                              >
                                {txt.edit}
                              </button>
                              {renderDeleteButton(`writing-${w.id}`, () => {
                                if (editingWritingId === w.id) setEditingWritingId(null);
                                mutateDraft((p) => {
                                  p.writings.splice(globalIdx, 1);
                                  return p;
                                });
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ==================== STORE TAB (FOLDER ORGANIZED) ==================== */}
        {activeTab === 'store' && (
          <div className="mt-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-[#F4F6FB]">
                {lang === 'bn' ? 'স্টোর পণ্যের ফোল্ডার' : 'Store Folders'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  const id = `item-${Date.now().toString(36)}`;
                  mutateDraft((p) => {
                    p.store.unshift({
                      id,
                      title: { en: 'New Product', bn: 'নতুন পণ্য' },
                      category: 'Digital',
                      featured: false,
                      status: 'available',
                      priceBDT: 300,
                      image: '',
                      summary: { en: '', bn: '' },
                      description: { en: '', bn: '' },
                      highlights: { en: [], bn: [] },
                      channels: {
                        whatsapp: true,
                        whatsappMessage: '',
                        directLink: false,
                        directUrl: '',
                        directLabel: { en: 'Buy Direct', bn: 'সরাসরি কিনুন' },
                        emailInquiry: true,
                      },
                    });
                    return p;
                  });
                  setEditingProductId(id);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5B614] px-4 py-2 text-xs font-semibold text-[#040C24] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>{txt.newItem}</span>
              </button>
            </div>

            {editingProduct && editingProductIdx >= 0 && (
              <div className="rounded-2xl border border-[#F5B614]/50 bg-[#071A4A] p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <strong className="text-base text-[#FFE08A]">
                    {editingProduct.title[lang] || editingProduct.title.bn || editingProduct.title.en} · ৳{editingProduct.priceBDT}
                  </strong>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void copyShare(`store-en-${editingProduct.id}`, `/store/${editingProduct.id}`, 'en')}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-white/15 px-3 py-1.5 text-xs text-[#F4F6FB] cursor-pointer"
                    >
                      {copiedSlug === `store-en-${editingProduct.id}` ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>Copy EN</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyShare(`store-bn-${editingProduct.id}`, `/store/${editingProduct.id}`, 'bn')}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#F5B614]/35 px-3 py-1.5 text-xs text-[#FFE08A] cursor-pointer"
                    >
                      {copiedSlug === `store-bn-${editingProduct.id}` ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>বাংলা (/bn/)</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleSaveAll(`Update store product: ${editingProduct.title.en || editingProduct.id}`)
                      }
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#F5B614] px-3.5 py-1.5 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{busy ? txt.saving : txt.publishInline}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingProductId(null)}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-white/20 px-3 py-1.5 text-xs text-[#F4F6FB] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>{txt.closeEditor}</span>
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className={labelCls}>Title (English)</label>
                    <input
                      className={inputCls}
                      value={editingProduct.title.en}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.store[editingProductIdx].title.en = e.target.value;
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>পণ্যের নাম (বাংলা)</label>
                    <input
                      className={inputCls}
                      value={editingProduct.title.bn}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.store[editingProductIdx].title.bn = e.target.value;
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>{lang === 'bn' ? 'ফোল্ডার / ক্যাটাগরি' : 'Folder / Category'}</label>
                    <input
                      className={inputCls}
                      value={editingProduct.category}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.store[editingProductIdx].category = e.target.value;
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>{lang === 'bn' ? 'মূল্য (৳)' : 'Price (৳ BDT)'}</label>
                    <input
                      type="number"
                      className={inputCls}
                      value={editingProduct.priceBDT}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.store[editingProductIdx].priceBDT = Number(e.target.value) || 0;
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>{lang === 'bn' ? 'পূর্বের মূল্য (৳)' : 'Original Price (৳)'}</label>
                    <input
                      type="number"
                      className={inputCls}
                      value={editingProduct.originalPriceBDT || ''}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.store[editingProductIdx].originalPriceBDT = e.target.value
                            ? Number(e.target.value)
                            : undefined;
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>{lang === 'bn' ? 'স্ট্যাটাস' : 'Status'}</label>
                    <select
                      className={inputCls}
                      value={editingProduct.status}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.store[editingProductIdx].status = e.target.value as ProductStatus;
                          return p;
                        })
                      }
                    >
                      <option value="available">Available</option>
                      <option value="coming_soon">Coming Soon</option>
                      <option value="sold_out">Sold Out</option>
                      <option value="hidden">Hidden</option>
                    </select>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className={labelCls}>Description (English)</label>
                    <textarea
                      rows={3}
                      className={inputCls}
                      value={editingProduct.description.en}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.store[editingProductIdx].description.en = e.target.value;
                          p.store[editingProductIdx].summary.en = e.target.value.slice(0, 120);
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>বিস্তারিত বিবরণ (বাংলা)</label>
                    <textarea
                      rows={3}
                      className={inputCls}
                      value={editingProduct.description.bn}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.store[editingProductIdx].description.bn = e.target.value;
                          p.store[editingProductIdx].summary.bn = e.target.value.slice(0, 120);
                          return p;
                        })
                      }
                    />
                  </div>
                </div>

                {/* Bilingual Highlights */}
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className={labelCls}>Highlights (English, comma separated)</label>
                    <input
                      className={inputCls}
                      value={
                        Array.isArray(editingProduct.highlights)
                          ? editingProduct.highlights.join(', ')
                          : editingProduct.highlights.en.join(', ')
                      }
                      onChange={(e) =>
                        mutateDraft((p) => {
                          const prev = p.store[editingProductIdx].highlights;
                          const bnArr = Array.isArray(prev) ? prev : prev.bn;
                          p.store[editingProductIdx].highlights = {
                            en: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                            bn: bnArr,
                          };
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>বিশেষত্ব (বাংলা, কমা দিয়ে)</label>
                    <input
                      className={inputCls}
                      value={
                        Array.isArray(editingProduct.highlights)
                          ? editingProduct.highlights.join(', ')
                          : editingProduct.highlights.bn.join(', ')
                      }
                      onChange={(e) =>
                        mutateDraft((p) => {
                          const prev = p.store[editingProductIdx].highlights;
                          const enArr = Array.isArray(prev) ? prev : prev.en;
                          p.store[editingProductIdx].highlights = {
                            en: enArr,
                            bn: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                          };
                          return p;
                        })
                      }
                    />
                  </div>
                </div>

                {/* Channels */}
                <div className="mt-4 rounded-xl border border-white/10 bg-[#040C24] p-4">
                  <p className="text-xs font-semibold text-[#FFE08A]">
                    {lang === 'bn' ? 'বিক্রির মাধ্যমসমূহ' : 'Selling Channels'}
                  </p>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <label className="flex items-center gap-2 text-xs text-[#F4F6FB] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingProduct.channels.whatsapp}
                        onChange={(e) =>
                          mutateDraft((p) => {
                            p.store[editingProductIdx].channels.whatsapp = e.target.checked;
                            return p;
                          })
                        }
                        className="accent-[#F5B614]"
                      />
                      <span>WhatsApp</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs text-[#F4F6FB] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingProduct.channels.directLink}
                        onChange={(e) =>
                          mutateDraft((p) => {
                            p.store[editingProductIdx].channels.directLink = e.target.checked;
                            return p;
                          })
                        }
                        className="accent-[#F5B614]"
                      />
                      <span>{lang === 'bn' ? 'ডাইরেক্ট লিংক' : 'Direct URL'}</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs text-[#F4F6FB] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingProduct.channels.emailInquiry}
                        onChange={(e) =>
                          mutateDraft((p) => {
                            p.store[editingProductIdx].channels.emailInquiry = e.target.checked;
                            return p;
                          })
                        }
                        className="accent-[#F5B614]"
                      />
                      <span>Email</span>
                    </label>
                  </div>

                  {editingProduct.channels.directLink && (
                    <input
                      className={inputCls}
                      value={editingProduct.channels.directUrl || ''}
                      placeholder="https://..."
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.store[editingProductIdx].channels.directUrl = e.target.value;
                          return p;
                        })
                      }
                    />
                  )}
                </div>

                <div className="mt-4">
                  <AdminImageField
                    cfg={sessionCfg}
                    lang={lang}
                    label={lang === 'bn' ? 'পণ্যের ছবি' : 'Product Image'}
                    currentPath={editingProduct.image}
                    suggestedBaseName={`store-${sanitizeSlug(editingProduct.title.en || editingProduct.id)}`}
                    onChangePath={(nextPath) =>
                      mutateDraft((p) => {
                        p.store[editingProductIdx].image = nextPath;
                        return p;
                      })
                    }
                    onError={(msg) => setBannerMsg({ type: 'err', text: msg })}
                  />
                </div>
              </div>
            )}

            {/* Collapsible Store Folders */}
            {storeFolders.map(([folderName, items]) => {
              const fKey = `store-folder-${folderName}`;
              const open = isFolderOpen(fKey);
              return (
                <div key={fKey} className="overflow-hidden rounded-2xl border border-white/10 bg-[#071A4A]">
                  <button
                    type="button"
                    onClick={() => toggleFolder(fKey)}
                    className="flex w-full items-center justify-between px-5 py-3.5 text-left hover:bg-white/5 cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 text-sm font-semibold text-[#FFE08A]">
                      {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      <Folder className="h-4 w-4 text-[#F5B614]" />
                      <span>{folderName}</span>
                      <span className="text-xs font-normal text-[#A9B7D6]">({items.length})</span>
                    </span>
                  </button>

                  {open && (
                    <div className="divide-y divide-white/10 border-t border-white/10">
                      {items.map((item) => {
                        const globalIdx = draft.store.findIndex((s) => s.id === item.id);
                        return (
                          <div
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-[#040C24]/45"
                          >
                            <div>
                              <p className="text-sm font-semibold text-[#F4F6FB]">
                                {item.title[lang]}
                              </p>
                              <p className="text-xs tabular-nums text-[#A9B7D6]">
                                ৳{item.priceBDT} · {item.status}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingProductId(item.id)}
                                className="rounded-lg bg-[#F5B614] px-3 py-1.5 text-xs font-semibold text-[#040C24] cursor-pointer"
                              >
                                {txt.edit}
                              </button>
                              {renderDeleteButton(`store-${item.id}`, () => {
                                if (editingProductId === item.id) setEditingProductId(null);
                                mutateDraft((p) => {
                                  p.store.splice(globalIdx, 1);
                                  return p;
                                });
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ==================== EXTRA PAGES TAB (/p/<slug>) ==================== */}
        {activeTab === 'pages' && (
          <div className="mt-6 space-y-6">
            <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-6">
              <h2 className="font-display text-2xl font-bold text-[#F4F6FB]">
                {lang === 'bn'
                  ? 'এক্সট্রা পেজ ও প্রাইভেসি পলিসি ফোল্ডার'
                  : 'Extra Pages & App Policy Folders'}
              </h2>
              <p className="mt-1 text-xs text-[#A9B7D6]">
                {lang === 'bn'
                  ? 'এই পেজগুলো মূল পোর্টফোলিওতে দেখাবে না। শুধুমাত্র /p/<slug> লিংকে আলাদাভাবে খুলবে।'
                  : 'Completely hidden from the main portfolio. Accessible strictly via /p/<slug>.'}
              </p>

              {/* Create Root or Nested Folder Bar */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder={lang === 'bn' ? 'নতুন ফোল্ডারের নাম (যেমন: MyAim App)' : 'New folder name (e.g. MyAim App)'}
                  className="min-w-[200px] flex-1 rounded-lg border border-white/15 bg-[#040C24] px-3.5 py-2 text-sm text-[#F4F6FB] focus:border-[#F5B614] focus:outline-none"
                />
                <select
                  value={newRootParentId}
                  onChange={(e) => setNewRootParentId(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[#040C24] px-3 py-2 text-xs text-[#F4F6FB] focus:border-[#F5B614] focus:outline-none"
                  aria-label="Parent folder"
                >
                  <option value="">{lang === 'bn' ? 'মূল স্তর (Root Folder)' : 'Root Level'}</option>
                  {draft.extraPages.folders.map((f) => {
                    const trail: string[] = [];
                    let cur: string | null | undefined = f.id;
                    const seen = new Set<string>();
                    while (cur && !seen.has(cur)) {
                      seen.add(cur);
                      const hit = draft.extraPages.folders.find((item) => item.id === cur);
                      if (!hit) break;
                      trail.unshift(hit.name);
                      cur = hit.parentId;
                    }
                    return (
                      <option key={f.id} value={f.id}>
                        {lang === 'bn' ? 'ভিতরে: ' : 'Inside: '}
                        {trail.join(' / ')}
                      </option>
                    );
                  })}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (!newFolderName.trim()) return;
                    const folder: ExtraPageFolder = {
                      id: `folder-${Date.now().toString(36)}`,
                      name: newFolderName.trim(),
                      parentId: newRootParentId || null,
                    };
                    mutateDraft((p) => {
                      p.extraPages.folders.push(folder);
                      return p;
                    });
                    if (newRootParentId) {
                      setOpenFolders((prev) => ({ ...prev, [`extra-folder-${newRootParentId}`]: true }));
                    }
                    setNewFolderName('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5B614] px-4 py-2 text-xs font-semibold text-[#040C24] cursor-pointer"
                >
                  <FolderPlus className="h-4 w-4" />
                  <span>{txt.newFolder}</span>
                </button>
              </div>
              {/* Quick Custom HTML Actions */}
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    const id = `page-${Date.now().toString(36)}`;
                    let targetFolderId = newRootParentId || draft.extraPages.folders[0]?.id || '';
                    const autoFolder: ExtraPageFolder | null = targetFolderId
                      ? null
                      : { id: `folder-${Date.now().toString(36)}`, name: 'Custom HTML', parentId: null };
                    if (autoFolder) targetFolderId = autoFolder.id;

                    const newPage: ExtraPageItem = {
                      id,
                      folderId: targetFolderId,
                      slug: `html-${Date.now().toString(36)}`,
                      title: 'Custom HTML Page',
                      format: 'html',
                      appName: '',
                      effectiveDate: new Date().toISOString().slice(0, 10),
                      status: 'published',
                      contactEmail: '',
                      bannerImage: '',
                      body: STARTER_EXTRA_HTML,
                    };
                    mutateDraft((p) => {
                      if (autoFolder) p.extraPages.folders.push(autoFolder);
                      p.extraPages.pages.unshift(newPage);
                      return p;
                    });
                    setOpenFolders((prev) => ({ ...prev, [`extra-folder-${targetFolderId}`]: true }));
                    setHtmlPreviewOpen(false);
                    setEditingExtraPageId(id);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#F5B614] px-3.5 py-2 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] cursor-pointer"
                >
                  <Code2 className="h-4 w-4" />
                  <span>{lang === 'bn' ? '+ নতুন .html পেজ (কোড পেস্ট)' : '+ New .html Page (Paste Code)'}</span>
                </button>

                <label className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#F5B614]/45 bg-[#040C24] px-3.5 py-2 text-xs font-semibold text-[#FFE08A] hover:border-[#F5B614] cursor-pointer">
                  <Upload className="h-4 w-4" />
                  <span>{lang === 'bn' ? '.html ফাইল আপলোড' : 'Upload .html File'}</span>
                  <input
                    type="file"
                    accept=".html,.htm,text/html"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        const { html, extractedTitle, baseName } = await readUploadedHtmlFile(file);
                        const id = `page-${Date.now().toString(36)}`;
                        let targetFolderId = newRootParentId || draft.extraPages.folders[0]?.id || '';
                        const autoFolder: ExtraPageFolder | null = targetFolderId
                          ? null
                          : { id: `folder-${Date.now().toString(36)}`, name: 'Custom HTML', parentId: null };
                        if (autoFolder) targetFolderId = autoFolder.id;

                        const newPage: ExtraPageItem = {
                          id,
                          folderId: targetFolderId,
                          slug: sanitizeSlug(baseName),
                          title: extractedTitle,
                          format: 'html',
                          appName: '',
                          effectiveDate: new Date().toISOString().slice(0, 10),
                          status: 'published',
                          contactEmail: '',
                          bannerImage: '',
                          body: html,
                        };
                        mutateDraft((p) => {
                          if (autoFolder) p.extraPages.folders.push(autoFolder);
                          p.extraPages.pages.unshift(newPage);
                          return p;
                        });
                        setOpenFolders((prev) => ({ ...prev, [`extra-folder-${targetFolderId}`]: true }));
                        setHtmlPreviewOpen(false);
                        setEditingExtraPageId(id);
                        setBannerMsg({
                          type: 'ok',
                          text:
                            lang === 'bn'
                              ? `"${file.name}" লোড হয়েছে — উপরে Save/Publish চাপলে লাইভ হবে।`
                              : `Loaded "${file.name}" — tap Publish Live to make it live.`,
                        });
                      } catch (err) {
                        setBannerMsg({
                          type: 'err',
                          text: err instanceof Error ? err.message : String(err),
                        });
                      }
                    }}
                  />
                </label>
              </div>
            </div>

            {/* Single Extra Page Focused Editor */}
            {editingExtraPage && editingExtraPageIdx >= 0 && (
              <div className="rounded-2xl border border-[#F5B614]/50 bg-[#071A4A] p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <strong className="text-base text-[#FFE08A]">{editingExtraPage.title}</strong>
                    <p className="text-xs text-[#A9B7D6]">
                      URL: {appHref(`/p/${editingExtraPage.slug}`)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void copyShare(`ep-hdr-${editingExtraPage.id}`, `/p/${editingExtraPage.slug}`)}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-white/15 px-3 py-1.5 text-xs text-[#FFE08A] cursor-pointer"
                    >
                      {copiedSlug === `ep-hdr-${editingExtraPage.id}` ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{txt.copyUrl}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleSaveAll(`Update extra page: ${editingExtraPage.slug}`)
                      }
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#F5B614] px-3.5 py-1.5 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{busy ? txt.saving : txt.publishInline}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingExtraPageId(null);
                        setHtmlPreviewOpen(false);
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-white/20 px-3 py-1.5 text-xs text-[#F4F6FB] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>{txt.closeEditor}</span>
                    </button>
                  </div>
                </div>

                {/* Page Format Switcher */}
                <div className="mt-4">
                  <label className={labelCls}>
                    {lang === 'bn' ? 'পেজের ধরন (Format)' : 'Page Format'}
                  </label>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => {
                        setHtmlPreviewOpen(false);
                        mutateDraft((p) => {
                          p.extraPages.pages[editingExtraPageIdx].format = 'markdown';
                          return p;
                        });
                      }}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                        editingExtraPage.format !== 'html'
                          ? 'border-[#F5B614] bg-[#F5B614]/15 text-[#FFE08A]'
                          : 'border-white/15 bg-[#040C24] text-[#A9B7D6] hover:text-[#F4F6FB]'
                      }`}
                    >
                      <FileText className="h-4 w-4" />
                      <span>
                        {lang === 'bn'
                          ? 'স্ট্যান্ডার্ড ডকুমেন্ট (পলিসি / নোট)'
                          : 'Structured Document (Policy / Notes)'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        mutateDraft((p) => {
                          p.extraPages.pages[editingExtraPageIdx].format = 'html';
                          if (!p.extraPages.pages[editingExtraPageIdx].body.trim()) {
                            p.extraPages.pages[editingExtraPageIdx].body = STARTER_EXTRA_HTML;
                          }
                          return p;
                        })
                      }
                      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                        editingExtraPage.format === 'html'
                          ? 'border-[#F5B614] bg-[#F5B614]/15 text-[#FFE08A]'
                          : 'border-white/15 bg-[#040C24] text-[#A9B7D6] hover:text-[#F4F6FB]'
                      }`}
                    >
                      <Code2 className="h-4 w-4" />
                      <span>
                        {lang === 'bn'
                          ? 'কাস্টম .html পেজ (কোড পেস্ট / আপলোড)'
                          : 'Custom .html Page (Paste / Upload)'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className={labelCls}>{lang === 'bn' ? 'পেজ শিরোনাম' : 'Page Title'}</label>
                    <input
                      className={inputCls}
                      value={editingExtraPage.title}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.extraPages.pages[editingExtraPageIdx].title = e.target.value;
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>URL Slug (/p/...)</label>
                    <input
                      className={inputCls}
                      value={editingExtraPage.slug}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.extraPages.pages[editingExtraPageIdx].slug = sanitizeSlug(
                            stripHtmlExtension(e.target.value)
                          );
                          return p;
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>{lang === 'bn' ? 'ফোল্ডার' : 'Folder'}</label>
                    <select
                      className={inputCls}
                      value={editingExtraPage.folderId}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.extraPages.pages[editingExtraPageIdx].folderId = e.target.value;
                          return p;
                        })
                      }
                    >
                      {draft.extraPages.folders.map((f) => {
                        const trail: string[] = [];
                        let cur: string | null | undefined = f.id;
                        const seen = new Set<string>();
                        while (cur && !seen.has(cur)) {
                          seen.add(cur);
                          const hit = draft.extraPages.folders.find((item) => item.id === cur);
                          if (!hit) break;
                          trail.unshift(hit.name);
                          cur = hit.parentId;
                        }
                        return (
                          <option key={f.id} value={f.id}>
                            {trail.join(' / ')}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>{lang === 'bn' ? 'স্ট্যাটাস' : 'Status'}</label>
                    <select
                      className={inputCls}
                      value={editingExtraPage.status}
                      onChange={(e) =>
                        mutateDraft((p) => {
                          p.extraPages.pages[editingExtraPageIdx].status = e.target.value as PublishStatus;
                          return p;
                        })
                      }
                    >
                      <option value="published">Published</option>
                      <option value="draft">Hidden / Draft</option>
                    </select>
                  </div>
                </div>

                {editingExtraPage.format === 'html' ? (
                  <div className="mt-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#040C24]/70 p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#F5B614] px-3.5 py-2 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] cursor-pointer">
                          <Upload className="h-4 w-4" />
                          <span>{lang === 'bn' ? '.html ফাইল আপলোড করুন' : 'Upload .html File'}</span>
                          <input
                            type="file"
                            accept=".html,.htm,text/html"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              try {
                                const { html, extractedTitle, baseName } = await readUploadedHtmlFile(file);
                                mutateDraft((p) => {
                                  const target = p.extraPages.pages[editingExtraPageIdx];
                                  target.format = 'html';
                                  target.body = html;
                                  if (
                                    !target.title.trim() ||
                                    target.title === 'Custom HTML Page' ||
                                    target.title === 'Untitled Page'
                                  ) {
                                    target.title = extractedTitle;
                                  }
                                  if (/^(html-|page-|item-)/i.test(target.slug)) {
                                    target.slug = sanitizeSlug(baseName);
                                  }
                                  return p;
                                });
                                setBannerMsg({
                                  type: 'ok',
                                  text:
                                    lang === 'bn'
                                      ? `"${file.name}" কোড এডিটরে লোড হয়েছে।`
                                      : `Loaded "${file.name}" into HTML editor.`,
                                });
                              } catch (err) {
                                setBannerMsg({
                                  type: 'err',
                                  text: err instanceof Error ? err.message : String(err),
                                });
                              }
                            }}
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() =>
                            mutateDraft((p) => {
                              p.extraPages.pages[editingExtraPageIdx].body = STARTER_EXTRA_HTML;
                              return p;
                            })
                          }
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#071A4A] px-3 py-2 text-xs text-[#F4F6FB] hover:border-[#F5B614] cursor-pointer"
                        >
                          <Code2 className="h-3.5 w-3.5 text-[#FFE08A]" />
                          <span>{lang === 'bn' ? 'স্টার্টার HTML বসান' : 'Insert Starter HTML'}</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setHtmlPreviewOpen((prev) => !prev)}
                        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                          htmlPreviewOpen
                            ? 'border-[#F5B614] bg-[#F5B614]/20 text-[#FFE08A]'
                            : 'border-white/15 bg-[#071A4A] text-[#F4F6FB] hover:border-[#F5B614]'
                        }`}
                      >
                        <Eye className="h-4 w-4" />
                        <span>
                          {htmlPreviewOpen
                            ? lang === 'bn'
                              ? 'কোড দেখুন'
                              : 'Edit HTML Code'
                            : lang === 'bn'
                              ? 'লাইভ প্রিভিউ দেখুন'
                              : 'Live Preview'}
                        </span>
                      </button>
                    </div>

                    {htmlPreviewOpen ? (
                      <div className="overflow-hidden rounded-xl border border-white/15 bg-white">
                        <iframe
                          title={`Preview: ${editingExtraPage.title}`}
                          srcDoc={buildExtraHtmlSrcDoc(editingExtraPage.body, editingExtraPage.title)}
                          sandbox="allow-scripts"
                          className="block h-[460px] w-full border-0 bg-white"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className={labelCls}>
                          {lang === 'bn'
                            ? 'HTML কোড এখানে পেস্ট করুন বা লিখুন (সম্পূর্ণ <!DOCTYPE html> অথবা যেকোনো HTML কোড)'
                            : 'Paste or write your .html code here (full <!DOCTYPE html> document or HTML snippet)'}
                        </label>
                        <textarea
                          rows={15}
                          spellCheck={false}
                          placeholder="<!DOCTYPE html>&#10;<html>...</html>"
                          className={`${inputCls} font-mono text-xs leading-relaxed`}
                          value={editingExtraPage.body}
                          onChange={(e) => {
                            const val = e.target.value;
                            const detectedTitle = extractHtmlTitle(val);
                            mutateDraft((p) => {
                              const target = p.extraPages.pages[editingExtraPageIdx];
                              target.body = val;
                              if (
                                detectedTitle &&
                                (!target.title.trim() || target.title === 'Custom HTML Page')
                              ) {
                                target.title = detectedTitle;
                              }
                              return p;
                            });
                          }}
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className={labelCls}>{lang === 'bn' ? 'অ্যাপের নাম' : 'App Name'}</label>
                        <input
                          className={inputCls}
                          value={editingExtraPage.appName || ''}
                          onChange={(e) =>
                            mutateDraft((p) => {
                              p.extraPages.pages[editingExtraPageIdx].appName = e.target.value;
                              return p;
                            })
                          }
                        />
                      </div>
                      <div>
                        <label className={labelCls}>{lang === 'bn' ? 'কার্যকর তারিখ' : 'Effective Date'}</label>
                        <input
                          type="date"
                          className={inputCls}
                          value={editingExtraPage.effectiveDate}
                          onChange={(e) =>
                            mutateDraft((p) => {
                              p.extraPages.pages[editingExtraPageIdx].effectiveDate = e.target.value;
                              return p;
                            })
                          }
                        />
                      </div>
                      <div>
                        <label className={labelCls}>{lang === 'bn' ? 'সাপোর্ট ইমেইল' : 'Contact Email'}</label>
                        <input
                          className={inputCls}
                          value={editingExtraPage.contactEmail || ''}
                          onChange={(e) =>
                            mutateDraft((p) => {
                              p.extraPages.pages[editingExtraPageIdx].contactEmail = e.target.value;
                              return p;
                            })
                          }
                        />
                      </div>
                    </div>

                    <div>
                      <label className={labelCls}>
                        {lang === 'bn'
                          ? 'মূল লেখা (## হেডিং, - তালিকা, **বোল্ড** ব্যবহার করতে পারেন)'
                          : 'Document Content (supports ## Headings, - bullets, **bold**)'}
                      </label>
                      <textarea
                        rows={10}
                        className={inputCls}
                        value={editingExtraPage.body}
                        onChange={(e) =>
                          mutateDraft((p) => {
                            p.extraPages.pages[editingExtraPageIdx].body = e.target.value;
                            return p;
                          })
                        }
                      />
                    </div>

                    <div className="mt-4">
                      <AdminImageField
                        cfg={sessionCfg}
                        lang={lang}
                        label={lang === 'bn' ? 'অ্যাপ ব্যানার / আইকন (ঐচ্ছিক)' : 'Optional Banner Image'}
                        currentPath={editingExtraPage.bannerImage || ''}
                        suggestedBaseName={`page-${sanitizeSlug(editingExtraPage.slug)}`}
                        onChangePath={(nextPath) =>
                          mutateDraft((p) => {
                            p.extraPages.pages[editingExtraPageIdx].bannerImage = nextPath;
                            return p;
                          })
                        }
                        onError={(msg) => setBannerMsg({ type: 'err', text: msg })}
                      />
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Recursive Unlimited-Depth Extra Page Folder Tree */}
            {(() => {
              const folderIds = new Set(draft.extraPages.folders.map((f) => f.id));
              const collectDescendantIds = (rootId: string): Set<string> => {
                const res = new Set<string>([rootId]);
                let added = true;
                while (added) {
                  added = false;
                  draft.extraPages.folders.forEach((f) => {
                    if (f.parentId && res.has(f.parentId) && !res.has(f.id)) {
                      res.add(f.id);
                      added = true;
                    }
                  });
                }
                return res;
              };

              const renderFolderNode = (folder: ExtraPageFolder, depth: number): React.ReactNode => {
                const fKey = `extra-folder-${folder.id}`;
                const open = isFolderOpen(fKey);
                const folderPages = draft.extraPages.pages.filter((pg) => pg.folderId === folder.id);
                const childFolders = draft.extraPages.folders.filter((f) => f.parentId === folder.id);
                const isAddingSub = inlineSubfolderParentId === folder.id;

                return (
                  <div
                    key={folder.id}
                    className={`overflow-hidden rounded-2xl border border-white/10 ${
                      depth === 0 ? 'bg-[#071A4A]' : 'bg-[#051238]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                      <button
                        type="button"
                        onClick={() => toggleFolder(fKey)}
                        className="flex items-center gap-2 text-sm font-semibold text-[#FFE08A] cursor-pointer"
                      >
                        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        <Folder className="h-4 w-4 text-[#F5B614]" />
                        <span>{folder.name}</span>
                        <span className="text-xs font-normal text-[#A9B7D6]">
                          ({folderPages.length}
                          {childFolders.length > 0 ? ` · ${childFolders.length} sub` : ''})
                        </span>
                      </button>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setInlineSubfolderParentId(isAddingSub ? null : folder.id);
                            setInlineSubfolderName('');
                            setOpenFolders((prev) => ({ ...prev, [fKey]: true }));
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#F5B614]/45 px-2.5 py-1.5 text-xs font-medium text-[#FFE08A] hover:bg-[#F5B614]/15 cursor-pointer"
                        >
                          <FolderPlus className="h-3.5 w-3.5" />
                          <span>{lang === 'bn' ? '+ সাব-ফোল্ডার' : '+ Subfolder'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const id = `page-${Date.now().toString(36)}`;
                            const newPage: ExtraPageItem = {
                              id,
                              folderId: folder.id,
                              slug: `${sanitizeSlug(folder.name)}-privacy-policy`,
                              title: `Privacy Policy — ${folder.name}`,
                              format: 'markdown',
                              appName: folder.name,
                              effectiveDate: new Date().toISOString().slice(0, 10),
                              status: 'published',
                              contactEmail: draft.site.email,
                              bannerImage: '',
                              body: '## 1. Overview\nDescribe how this application handles user data.\n\n## 2. Contact\nReach out if you have any questions.',
                            };
                            mutateDraft((p) => {
                              p.extraPages.pages.unshift(newPage);
                              return p;
                            });
                            setOpenFolders((prev) => ({ ...prev, [fKey]: true }));
                            setHtmlPreviewOpen(false);
                            setEditingExtraPageId(id);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#F5B614] px-3 py-1.5 text-xs font-semibold text-[#040C24] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>{lang === 'bn' ? '+ ডকুমেন্ট' : '+ Doc'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const id = `page-${Date.now().toString(36)}`;
                            const newPage: ExtraPageItem = {
                              id,
                              folderId: folder.id,
                              slug: `${sanitizeSlug(folder.name)}-html-${Date.now().toString(36).slice(-4)}`,
                              title: `${folder.name} — Custom HTML`,
                              format: 'html',
                              appName: folder.name,
                              effectiveDate: new Date().toISOString().slice(0, 10),
                              status: 'published',
                              contactEmail: '',
                              bannerImage: '',
                              body: STARTER_EXTRA_HTML,
                            };
                            mutateDraft((p) => {
                              p.extraPages.pages.unshift(newPage);
                              return p;
                            });
                            setOpenFolders((prev) => ({ ...prev, [fKey]: true }));
                            setHtmlPreviewOpen(false);
                            setEditingExtraPageId(id);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#F5B614]/45 bg-[#040C24] px-2.5 py-1.5 text-xs font-semibold text-[#FFE08A] hover:border-[#F5B614] cursor-pointer"
                        >
                          <Code2 className="h-3.5 w-3.5" />
                          <span>+ HTML</span>
                        </button>

                        <label className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#040C24] px-2.5 py-1.5 text-xs font-medium text-[#F4F6FB] hover:border-[#F5B614] cursor-pointer">
                          <Upload className="h-3.5 w-3.5 text-[#FFE08A]" />
                          <span>.html</span>
                          <input
                            type="file"
                            accept=".html,.htm,text/html"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              try {
                                const { html, extractedTitle, baseName } = await readUploadedHtmlFile(file);
                                const id = `page-${Date.now().toString(36)}`;
                                const newPage: ExtraPageItem = {
                                  id,
                                  folderId: folder.id,
                                  slug: sanitizeSlug(baseName),
                                  title: extractedTitle,
                                  format: 'html',
                                  appName: folder.name,
                                  effectiveDate: new Date().toISOString().slice(0, 10),
                                  status: 'published',
                                  contactEmail: '',
                                  bannerImage: '',
                                  body: html,
                                };
                                mutateDraft((p) => {
                                  p.extraPages.pages.unshift(newPage);
                                  return p;
                                });
                                setOpenFolders((prev) => ({ ...prev, [fKey]: true }));
                                setHtmlPreviewOpen(false);
                                setEditingExtraPageId(id);
                                setBannerMsg({
                                  type: 'ok',
                                  text:
                                    lang === 'bn'
                                      ? `"${file.name}" লোড হয়েছে — Save/Publish চাপলে লাইভ হবে।`
                                      : `Loaded "${file.name}" — tap Publish Live to go live.`,
                                });
                              } catch (err) {
                                setBannerMsg({
                                  type: 'err',
                                  text: err instanceof Error ? err.message : String(err),
                                });
                              }
                            }}
                          />
                        </label>

                        {renderDeleteButton(`extra-folder-${folder.id}`, () => {
                          const toRemove = collectDescendantIds(folder.id);
                          mutateDraft((p) => {
                            p.extraPages.folders = p.extraPages.folders.filter(
                              (f) => !toRemove.has(f.id)
                            );
                            p.extraPages.pages = p.extraPages.pages.filter(
                              (pg) => !toRemove.has(pg.folderId)
                            );
                            return p;
                          });
                        })}
                      </div>
                    </div>

                    {isAddingSub && (
                      <div className="flex flex-wrap items-center gap-2 border-t border-white/10 bg-[#040C24]/70 px-5 py-3">
                        <input
                          type="text"
                          value={inlineSubfolderName}
                          onChange={(e) => setInlineSubfolderName(e.target.value)}
                          placeholder={
                            lang === 'bn'
                              ? `${folder.name}-এর ভেতরে নতুন সাব-ফোল্ডারের নাম...`
                              : `New subfolder inside ${folder.name}...`
                          }
                          className="min-w-[200px] flex-1 rounded-lg border border-white/15 bg-[#071A4A] px-3 py-1.5 text-xs text-[#F4F6FB] focus:border-[#F5B614] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!inlineSubfolderName.trim()) return;
                            const sub: ExtraPageFolder = {
                              id: `folder-${Date.now().toString(36)}`,
                              name: inlineSubfolderName.trim(),
                              parentId: folder.id,
                            };
                            mutateDraft((p) => {
                              p.extraPages.folders.push(sub);
                              return p;
                            });
                            setInlineSubfolderName('');
                            setInlineSubfolderParentId(null);
                          }}
                          className="rounded-lg bg-[#F5B614] px-3.5 py-1.5 text-xs font-semibold text-[#040C24] cursor-pointer"
                        >
                          {lang === 'bn' ? 'তৈরি করুন' : 'Create'}
                        </button>
                      </div>
                    )}

                    {open && (
                      <div className="border-t border-white/10 bg-[#040C24]/40">
                        {folderPages.length === 0 && childFolders.length === 0 ? (
                          <p className="px-5 py-4 text-xs text-[#A9B7D6]">{txt.emptyFolder}</p>
                        ) : (
                          <>
                            {folderPages.length > 0 && (
                              <div className="divide-y divide-white/10">
                                {folderPages.map((pg) => {
                                  const pIdx = draft.extraPages.pages.findIndex((item) => item.id === pg.id);
                                  const pageRouteHref = appHref(`/p/${pg.slug}`);
                                  const liveUrl = `${window.location.origin}${pageRouteHref}`;
                                  return (
                                    <div
                                      key={pg.id}
                                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
                                    >
                                      <div>
                                        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#F4F6FB]">
                                          <span>{pg.title}</span>
                                          {pg.format === 'html' && (
                                            <span className="rounded bg-[#F5B614]/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#FFE08A]">
                                              HTML
                                            </span>
                                          )}
                                        </p>
                                        <p className="text-xs text-[#A9B7D6]">
                                          {pageRouteHref} · {pg.format === 'html' ? 'Custom HTML' : 'Doc'} · {pg.status}
                                        </p>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            await navigator.clipboard.writeText(liveUrl);
                                            setCopiedSlug(pg.id);
                                            window.setTimeout(() => setCopiedSlug(null), 1600);
                                          }}
                                          className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs text-[#A9B7D6] hover:text-[#F4F6FB] cursor-pointer"
                                        >
                                          {copiedSlug === pg.id ? (
                                            <Check className="h-3.5 w-3.5 text-[#F5B614]" />
                                          ) : (
                                            <Copy className="h-3.5 w-3.5" />
                                          )}
                                          <span>{copiedSlug === pg.id ? txt.copied : txt.copyUrl}</span>
                                        </button>

                                        <a
                                          href={pageRouteHref}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs text-[#FFE08A] hover:border-[#F5B614]"
                                        >
                                          <ExternalLink className="h-3.5 w-3.5" />
                                          <span>{txt.openPage}</span>
                                        </a>

                                        <button
                                          type="button"
                                          onClick={() => {
                                            setHtmlPreviewOpen(false);
                                            setEditingExtraPageId(pg.id);
                                          }}
                                          className="rounded-lg bg-[#F5B614] px-3 py-1.5 text-xs font-semibold text-[#040C24] cursor-pointer"
                                        >
                                          {txt.edit}
                                        </button>

                                        {renderDeleteButton(`ep-${pg.id}`, () => {
                                          if (editingExtraPageId === pg.id) setEditingExtraPageId(null);
                                          mutateDraft((p) => {
                                            p.extraPages.pages.splice(pIdx, 1);
                                            return p;
                                          });
                                        })}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {childFolders.length > 0 && (
                              <div className="space-y-3 border-t border-white/10 p-3 pl-5 sm:pl-7">
                                {childFolders.map((child) => renderFolderNode(child, depth + 1))}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              };

              const rootFolders = draft.extraPages.folders.filter(
                (f) => !f.parentId || !folderIds.has(f.parentId)
              );

              return <div className="space-y-4">{rootFolders.map((rf) => renderFolderNode(rf, 0))}</div>;
            })()}
          </div>
        )}

        {/* ==================== LINKS & SHARE DIRECTORY TAB ==================== */}
        {activeTab === 'links' && (
          <div className="mt-6">
            <AdminLinksTab draft={draft} lang={lang} pagesHtmlUrl={pagesHtmlUrl} />
          </div>
        )}

        {/* ==================== ABOUT TAB ==================== */}
        {activeTab === 'about' && (
          <div className="mt-6 space-y-6">
            <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-5 sm:p-6">
              <h2 className="font-display text-2xl font-bold text-[#F4F6FB]">
                {lang === 'bn' ? 'পরিচিতি ও দক্ষতা' : 'About & Skills'}
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>Headline (English)</label>
                  <input
                    className={inputCls}
                    value={draft.site.about.headline.en}
                    onChange={(e) =>
                      mutateDraft((p) => {
                        p.site.about.headline.en = e.target.value;
                        return p;
                      })
                    }
                  />
                </div>
                <div>
                  <label className={labelCls}>শিরোনাম (বাংলা)</label>
                  <input
                    className={inputCls}
                    value={draft.site.about.headline.bn}
                    onChange={(e) =>
                      mutateDraft((p) => {
                        p.site.about.headline.bn = e.target.value;
                        return p;
                      })
                    }
                  />
                </div>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>Location (English)</label>
                  <input
                    className={inputCls}
                    value={draft.site.about.location.en}
                    onChange={(e) =>
                      mutateDraft((p) => {
                        p.site.about.location.en = e.target.value;
                        return p;
                      })
                    }
                  />
                </div>
                <div>
                  <label className={labelCls}>অবস্থান (বাংলা)</label>
                  <input
                    className={inputCls}
                    value={draft.site.about.location.bn}
                    onChange={(e) =>
                      mutateDraft((p) => {
                        p.site.about.location.bn = e.target.value;
                        return p;
                      })
                    }
                  />
                </div>
                <div>
                  <label className={labelCls}>Focus (English)</label>
                  <input
                    className={inputCls}
                    value={draft.site.about.focus.en}
                    onChange={(e) =>
                      mutateDraft((p) => {
                        p.site.about.focus.en = e.target.value;
                        return p;
                      })
                    }
                  />
                </div>
                <div>
                  <label className={labelCls}>বর্তমান লক্ষ্য (বাংলা)</label>
                  <input
                    className={inputCls}
                    value={draft.site.about.focus.bn}
                    onChange={(e) =>
                      mutateDraft((p) => {
                        p.site.about.focus.bn = e.target.value;
                        return p;
                      })
                    }
                  />
                </div>
                <div>
                  <label className={labelCls}>Availability (English)</label>
                  <input
                    className={inputCls}
                    value={draft.site.about.availability.en}
                    onChange={(e) =>
                      mutateDraft((p) => {
                        p.site.about.availability.en = e.target.value;
                        return p;
                      })
                    }
                  />
                </div>
                <div>
                  <label className={labelCls}>কাজের প্রাপ্যতা (বাংলা)</label>
                  <input
                    className={inputCls}
                    value={draft.site.about.availability.bn}
                    onChange={(e) =>
                      mutateDraft((p) => {
                        p.site.about.availability.bn = e.target.value;
                        return p;
                      })
                    }
                  />
                </div>
              </div>

              <label className={labelCls}>
                {lang === 'bn' ? 'দক্ষতা (কমা দিয়ে)' : 'Skills (comma separated)'}
              </label>
              <textarea
                rows={2}
                className={inputCls}
                value={draft.site.skills.join(', ')}
                onChange={(e) =>
                  mutateDraft((p) => {
                    p.site.skills = e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean);
                    return p;
                  })
                }
              />
            </div>

            {/* Bio Paragraphs */}
            <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-2xl font-bold text-[#F4F6FB]">
                  {lang === 'bn' ? 'জীবনী অনুচ্ছেদসমূহ' : 'Bio Paragraphs'}
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    mutateDraft((p) => {
                      p.site.about.paragraphs.push({ en: '', bn: '' });
                      return p;
                    })
                  }
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#F5B614] px-3.5 py-2 text-xs font-semibold text-[#040C24] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{lang === 'bn' ? 'নতুন অনুচ্ছেদ' : 'Add Paragraph'}</span>
                </button>
              </div>
              <div className="mt-4 space-y-3">
                {draft.site.about.paragraphs.map((para, idx) => (
                  <div key={idx} className="rounded-xl border border-white/10 bg-[#040C24] p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#FFE08A]">#{idx + 1}</span>
                      {renderDeleteButton(`para-${idx}`, () =>
                        mutateDraft((p) => {
                          p.site.about.paragraphs.splice(idx, 1);
                          return p;
                        })
                      )}
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <textarea
                        rows={3}
                        className={inputCls}
                        value={para.en}
                        placeholder="Paragraph (English)"
                        onChange={(e) =>
                          mutateDraft((p) => {
                            p.site.about.paragraphs[idx].en = e.target.value;
                            return p;
                          })
                        }
                      />
                      <textarea
                        rows={3}
                        className={inputCls}
                        value={para.bn}
                        placeholder="অনুচ্ছেদ (বাংলা)"
                        onChange={(e) =>
                          mutateDraft((p) => {
                            p.site.about.paragraphs[idx].bn = e.target.value;
                            return p;
                          })
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#071A4A] p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-bold text-[#F4F6FB]">
                  {lang === 'bn' ? 'পথচলা ও মাইলফলক' : 'Timeline Milestones'}
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    mutateDraft((p) => {
                      p.site.timeline.unshift({
                        id: `tl-${Date.now().toString(36)}`,
                        year: String(new Date().getFullYear()),
                        title: { en: 'New Milestone', bn: 'নতুন অর্জন' },
                        description: { en: '', bn: '' },
                      });
                      return p;
                    })
                  }
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#F5B614] px-3.5 py-2 text-xs font-semibold text-[#040C24] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{txt.newItem}</span>
                </button>
              </div>
              <div className="mt-4 space-y-3">
                {draft.site.timeline.map((tl, idx) => (
                  <div key={tl.id} className="rounded-xl border border-white/10 bg-[#040C24] p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#F5B614]">{tl.year}</span>
                      {renderDeleteButton(`tl-${tl.id}`, () =>
                        mutateDraft((p) => {
                          p.site.timeline.splice(idx, 1);
                          return p;
                        })
                      )}
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <input
                        className={inputCls}
                        value={tl.year}
                        onChange={(e) =>
                          mutateDraft((p) => {
                            p.site.timeline[idx].year = e.target.value;
                            return p;
                          })
                        }
                      />
                      <input
                        className={inputCls}
                        value={tl.title.en}
                        placeholder="Title (EN)"
                        onChange={(e) =>
                          mutateDraft((p) => {
                            p.site.timeline[idx].title.en = e.target.value;
                            return p;
                          })
                        }
                      />
                      <input
                        className={inputCls}
                        value={tl.title.bn}
                        placeholder="শিরোনাম (BN)"
                        onChange={(e) =>
                          mutateDraft((p) => {
                            p.site.timeline[idx].title.bn = e.target.value;
                            return p;
                          })
                        }
                      />
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input
                        className={inputCls}
                        value={tl.description.en}
                        placeholder="Description (English)"
                        onChange={(e) =>
                          mutateDraft((p) => {
                            p.site.timeline[idx].description.en = e.target.value;
                            return p;
                          })
                        }
                      />
                      <input
                        className={inputCls}
                        value={tl.description.bn}
                        placeholder="বিবরণ (বাংলা)"
                        onChange={(e) =>
                          mutateDraft((p) => {
                            p.site.timeline[idx].description.bn = e.target.value;
                            return p;
                          })
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== SETTINGS, CUSTOMIZE & DOMAIN TAB ==================== */}
        {activeTab === 'settings' && (
          <div className="mt-6 space-y-6">
            {/* Dedicated Token & Repo Settings Box */}
            <div className="rounded-2xl border border-[#F5B614]/40 bg-[#071A4A] p-5 sm:p-6">
              <div className="flex items-center gap-2 text-[#F5B614]">
                <KeyRound className="h-5 w-5" />
                <h2 className="font-display text-2xl font-bold text-[#F4F6FB]">
                  {lang === 'bn'
                    ? 'ক্লাসিক টোকেন ও রিপোজিটরি সেটিংস'
                    : 'Classic Token & Repository Configuration'}
                </h2>
              </div>
              <p className="mt-1 text-xs text-[#A9B7D6]">
                {lang === 'bn'
                  ? 'লগইনে শুধু টোকেন চাইবে; ইউজারনেম ও রিপো এখানে সংরক্ষিত থাকে এবং এখান থেকেই টোকেন বদলানো যাবে।'
                  : 'Stored safely in your browser. Update your repository target or replace your Classic Token anytime.'}
              </p>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>{lang === 'bn' ? 'ইউজারনেম (Default)' : 'GitHub Username'}</label>
                  <input
                    className={inputCls}
                    value={sessionCfg.username}
                    onChange={(e) => setSessionCfg({ ...sessionCfg, username: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelCls}>{lang === 'bn' ? 'ইমেইল' : 'Account Email'}</label>
                  <input
                    className={inputCls}
                    value={sessionCfg.email}
                    onChange={(e) => setSessionCfg({ ...sessionCfg, email: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelCls}>{lang === 'bn' ? 'রিপোজিটরি (owner/repo)' : 'Repository (owner/repo)'}</label>
                  <input
                    className={inputCls}
                    value={sessionCfg.repo}
                    onChange={(e) => setSessionCfg({ ...sessionCfg, repo: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelCls}>{lang === 'bn' ? 'ব্রাঞ্চ' : 'Branch'}</label>
                  <input
                    className={inputCls}
                    value={sessionCfg.branch}
                    onChange={(e) => setSessionCfg({ ...sessionCfg, branch: e.target.value })}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleSaveRepoSettings}
                className="mt-4 min-h-[44px] rounded-xl border border-[#F5B614]/50 px-4 py-2 text-xs font-semibold text-[#FFE08A] hover:bg-[#F5B614] hover:text-[#040C24] cursor-pointer"
              >
                {lang === 'bn' ? 'রিপো সেটিংস সংরক্ষণ করুন' : 'Save Repository Settings'}
              </button>

              {/* Replace / Update Stored Classic Token */}
              <div className="mt-6 border-t border-white/10 pt-5">
                <p className="text-xs font-medium text-[#FFE08A]">
                  {lang === 'bn'
                    ? `বর্তমান সংরক্ষিত টোকেন: ${sessionCfg.token.slice(0, 10)}••••••••`
                    : `Active Stored Token: ${sessionCfg.token.slice(0, 10)}••••••••`}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input
                    type="password"
                    value={newTokenDraft}
                    onChange={(e) => setNewTokenDraft(e.target.value)}
                    placeholder={
                      lang === 'bn'
                        ? 'নতুন ক্লাসিক টোকেন লিখুন (github_pat_...)'
                        : 'Enter new Classic Token (github_pat_...)'
                    }
                    className="min-h-[44px] min-w-[240px] flex-1 rounded-xl border border-white/15 bg-[#040C24] px-3.5 py-2 text-sm text-[#F4F6FB] focus:border-[#F5B614] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={tokenUpdateBusy || !newTokenDraft.trim()}
                    onClick={handleUpdateTokenInSettings}
                    className="min-h-[44px] rounded-xl bg-[#F5B614] px-4 py-2 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] disabled:opacity-50 cursor-pointer"
                  >
                    {tokenUpdateBusy
                      ? txt.verifying
                      : lang === 'bn'
                        ? 'টোকেন আপডেট করুন'
                        : 'Update Token'}
                  </button>
                </div>
              </div>
            </div>

            <AdminCustomizeSection
              draft={draft}
              lang={lang}
              sessionCfg={sessionCfg}
              pagesCname={pagesCname}
              pagesHtmlUrl={pagesHtmlUrl}
              onCnameChanged={(nextCname) => setPagesCname(nextCname)}
              mutateDraft={mutateDraft}
              setBannerMsg={setBannerMsg}
            />
          </div>
        )}
      </div>

      {/* Mobile Studio Secondary Bottom Sheet */}
      {studioMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end bg-black/65 backdrop-blur-xs md:hidden"
          onClick={() => setStudioMenuOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="mb-[62px] w-full rounded-t-3xl border-t border-[#F5B614]/35 bg-[#071A4A] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25" />
            <p className="px-2 pb-2 text-xs font-semibold text-[#FFE08A]">
              {lang === 'bn' ? 'স্টুডিও টুলস ও সেটিংস' : 'Studio Tools & Customization'}
            </p>
            <div className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-[#040C24]/70">
              {(
                [
                  { id: 'links' as AdminTab, label: txt.tabs.links, icon: <Link2 className="h-4 w-4 text-[#F5B614]" /> },
                  { id: 'pages' as AdminTab, label: txt.tabs.pages, icon: <FileText className="h-4 w-4 text-[#F5B614]" /> },
                  { id: 'about' as AdminTab, label: txt.tabs.about, icon: <User className="h-4 w-4 text-[#F5B614]" /> },
                  { id: 'settings' as AdminTab, label: txt.tabs.settings, icon: <Settings className="h-4 w-4 text-[#F5B614]" /> },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setStudioMenuOpen(false);
                  }}
                  className={`flex min-h-[52px] w-full items-center justify-between px-4 text-left text-sm font-medium cursor-pointer ${
                    activeTab === item.id ? 'bg-[#F5B614]/15 text-[#FFE08A]' : 'text-[#F4F6FB]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-[#A9B7D6]" />
                </button>
              ))}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  handleExportBackup();
                  setStudioMenuOpen(false);
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#040C24] px-2 text-xs font-medium text-[#A9B7D6] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{lang === 'bn' ? 'ব্যাকআপ' : 'Backup'}</span>
              </button>
              <a
                href={appHref('/')}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setStudioMenuOpen(false)}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#F5B614]/35 bg-[#040C24] px-2 text-xs font-medium text-[#FFE08A]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{lang === 'bn' ? 'লাইভ সাইট' : 'Live'}</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  setStudioMenuOpen(false);
                  handleLogout();
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-red-400/35 bg-[#040C24] px-2 text-xs font-medium text-red-300 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{txt.logout}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fixed Mobile Bottom Navigation Bar (5 tabs, 62px) */}
      <nav
        aria-label="Mobile Admin Navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid h-[62px] grid-cols-5 border-t border-white/15 bg-[#051030]/95 backdrop-blur-md md:hidden"
      >
        {(
          [
            { id: 'overview', label: lang === 'bn' ? 'হোম' : 'Home', icon: <LayoutDashboard className="h-4 w-4" /> },
            { id: 'projects', label: lang === 'bn' ? 'প্রজেক্ট' : 'Projects', icon: <FolderKanban className="h-4 w-4" /> },
            { id: 'writings', label: lang === 'bn' ? 'লেখা' : 'Writings', icon: <BookOpen className="h-4 w-4" /> },
            { id: 'store', label: lang === 'bn' ? 'স্টোর' : 'Store', icon: <ShoppingBag className="h-4 w-4" /> },
          ] as const
        ).map((item) => {
          const isCurrent = !studioMenuOpen && activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setStudioMenuOpen(false);
                setActiveTab(item.id);
              }}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                isCurrent ? 'text-[#F5B614]' : 'text-[#A9B7D6]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setStudioMenuOpen((prev) => !prev)}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
            studioMenuOpen || isStudioSecondaryActive ? 'text-[#F5B614]' : 'text-[#A9B7D6]'
          }`}
        >
          <LayoutGrid className="h-4 w-4" />
          <span>{lang === 'bn' ? 'স্টুডিও' : 'Studio'}</span>
        </button>
      </nav>

      {/* Floating Unsaved Changes Action Bar */}
      {dirty && (
        <div className="fixed right-3 bottom-[74px] left-3 z-30 flex items-center justify-between gap-3 rounded-2xl border border-[#F5B614]/60 bg-[#071A4A]/95 px-4 py-2.5 shadow-2xl backdrop-blur-md md:bottom-5 md:left-auto md:right-5">
          <span className="text-xs font-medium text-[#FFE08A]">{txt.unsaved}</span>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleSaveAll()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#F5B614] px-4 py-2 text-xs font-semibold text-[#040C24] hover:bg-[#FFE08A] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{busy ? txt.saving : txt.saveBtn}</span>
          </button>
        </div>
      )}
    </div>
  );
};
