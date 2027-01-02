import { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, Eye, Flame, Radar, Search, SlidersHorizontal } from 'lucide-react';
import { CaptureStatsPanel } from './components/CaptureStatsPanel';
import { InfraSetupPanel } from './components/InfraSetupPanel';
import { MintInspector } from './components/MintInspector';
import { RevivalPanel } from './components/RevivalPanel';
import { SignalDetailModal } from './components/SignalDetailModal';
import { SignalsTable } from './components/SignalsTable';
import { WatcherTimeline } from './components/WatcherTimeline';
import type {
  DiscoverCandidate,
  OverviewResponse,
  RuntimeFilterConfig,
  WallSignalRecord,
} from './types/wall';
import { fmtRelativeTime } from './utils/format';

type TabKey = 'signals' | 'revival' | 'stats' | 'inspector' | 'watcher' | 'infra';

const SMART_WALLETS_STORAGE_KEY = 'mwr_smart_wallets_v1';

interface SavedSmartWallet {
  address: string;
  label: string;
}

function readSavedWallets(): SavedSmartWallet[] {
  try {
    const raw = window.localStorage.getItem(SMART_WALLETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x.address === 'string' && x.address.trim().length >= 32)
      .slice(0, 30)
      .map((x) => ({
        address: String(x.address).trim(),
        label: typeof x.label === 'string' ? x.label.trim() : '',
      }));
  } catch {
    return [];
  }
}

function writeSavedWallets(list: SavedSmartWallet[]): void {
  try {
    window.localStorage.setItem(SMART_WALLETS_STORAGE_KEY, JSON.stringify(list.slice(0, 30)));
  } catch {
    // ignore storage quota errors
  }
}

export default function App() {
  const [tab, setTab] = useState<TabKey>('signals');
  const [accessKey, setAccessKey] = useState<string>('');
  const [keyInput, setKeyInput] = useState<string>('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [discoverItems, setDiscoverItems] = useState<DiscoverCandidate[]>([]);
  const [discoverLoading, setDiscoverLoading] = useState(false);

  const [scanning, setScanning] = useState(false);
  const [checkingWallets, setCheckingWallets] = useState(false);
  const walletSyncAttemptAtRef = useRef(0);
  const [inspectTargetMint, setInspectTargetMint] = useState<string>('');
  const [selectedSignal, setSelectedSignal] = useState<WallSignalRecord | null>(null);
  const [reloadingDetail, setReloadingDetail] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const authHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = {};
    if (accessKey) headers['x-key'] = accessKey;
    return headers;
  }, [accessKey]);

  const fetchOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/overview', { headers: authHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as OverviewResponse;
      setOverview(data);
      setOverviewError(null);
    } catch (e: unknown) {
      setOverviewError((e as Error).message);
    } finally {
      setLoadingOverview(false);
    }
  }, [authHeaders]);

  const fetchDiscover = useCallback(async (force = false) => {
    setDiscoverLoading(true);
    try {
      const res = await fetch(`/api/discover${force ? '?refresh=1' : ''}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { items?: DiscoverCandidate[] };
      setDiscoverItems(Array.isArray(data.items) ? data.items : []);
      void fetchOverview();
    } catch {
      // keep existing discover list on transient errors
    } finally {
      setDiscoverLoading(false);
    }
  }, [fetchOverview]);

  useEffect(() => {
    void fetchOverview();
    void fetchDiscover(false);
    const id = window.setInterval(() => {
      void fetchOverview();
    }, 15000);
    return () => window.clearInterval(id);
  }, [fetchOverview, fetchDiscover]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ key: keyInput.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setAuthError(data.error || 'Khóa không hợp lệ');
        return;
      }
      setAccessKey(keyInput.trim());
      setKeyInput('');
    } catch (err: unknown) {
      setAuthError((err as Error).message);
    }
  };

  useEffect(() => {
    if (accessKey) {
      void fetchOverview();
    }
  }, [accessKey, fetchOverview]);

  const handleTriggerScan = async () => {
    if (!overview?.integrations.heliusRpc) {
      setTab('infra');
      setBannerMessage('Cần thêm HELIUS_RPC_URL trên server để chạy vòng quét DLMM.');
      return;
    }
    setScanning(true);
    setBannerMessage(null);
    try {
      const res = await fetch('/api/scan', {
        method: 'POST',
        headers: { ...authHeaders(), 'content-type': 'application/json' },
      });
      const data = (await res.json()) as {
        error?: string;
        scanned?: number;
        candidates?: number;
        overview?: OverviewResponse;
      };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (data.overview) setOverview(data.overview);
      setBannerMessage(`Đã quét ${data.scanned ?? 0} token từ ${data.candidates ?? 0} ứng viên.`);
    } catch (e: unknown) {
      setBannerMessage((e as Error).message);
    } finally {
      setScanning(false);
    }
  };

  const handleTogglePause = async () => {
    if (!overview) return;
    try {
      const res = await fetch('/api/scanner/toggle', {
        method: 'POST',
        headers: { ...authHeaders(), 'content-type': 'application/json' },
        body: JSON.stringify({ paused: !overview.scannerPaused }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await fetchOverview();
    } catch (e: unknown) {
      setBannerMessage((e as Error).message);
    }
  };

  const handleCheckMint = async (mint: string): Promise<WallSignalRecord> => {
    const res = await fetch(`/api/check?mint=${encodeURIComponent(mint)}`, {
      headers: authHeaders(),
    });
    const data = (await res.json()) as WallSignalRecord & { error?: string };
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    void fetchOverview();
    return data;
  };

  const handleReevaluateModal = async (mint: string) => {
    setReloadingDetail(true);
    try {
      const updated = await handleCheckMint(mint);
      setSelectedSignal(updated);
    } catch (e: unknown) {
      setBannerMessage((e as Error).message);
    } finally {
      setReloadingDetail(false);
    }
  };

  const handleSaveConfig = async (patch: Partial<RuntimeFilterConfig>) => {
    const res = await fetch('/api/config', {
      method: 'PATCH',
      headers: { ...authHeaders(), 'content-type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await fetchOverview();
    void fetchDiscover(true);
  };

  const handleAddWallet = async (address: string, label?: string) => {
    const res = await fetch('/api/smart-wallets', {
      method: 'POST',
      headers: { ...authHeaders(), 'content-type': 'application/json' },
      body: JSON.stringify({ address, label }),
    });
    const data = (await res.json()) as {
      error?: string;
      wallets?: Array<{ address: string; label: string }>;
    };
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    if (Array.isArray(data.wallets)) {
      writeSavedWallets(data.wallets.map((w) => ({ address: w.address, label: w.label })));
    }
    await fetchOverview();
  };

  const handleRemoveWallet = async (address: string) => {
    const res = await fetch(`/api/smart-wallets/${encodeURIComponent(address)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = (await res.json()) as {
      error?: string;
      wallets?: Array<{ address: string; label: string }>;
    };
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    if (Array.isArray(data.wallets)) {
      writeSavedWallets(data.wallets.map((w) => ({ address: w.address, label: w.label })));
    } else {
      writeSavedWallets(readSavedWallets().filter((w) => w.address !== address));
    }
    await fetchOverview();
  };

  const handleCheckWallets = async () => {
    setCheckingWallets(true);
    setBannerMessage(null);
    try {
      const res = await fetch('/api/smart-wallets/check', {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = (await res.json()) as {
        error?: string;
        checked?: number;
        newBuys?: number;
        newSells?: number;
        skippedReason?: string;
      };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (data.skippedReason) {
        setBannerMessage(`Quét ví tạm bỏ qua: ${data.skippedReason}`);
      } else {
        setBannerMessage(
          `Đã quét ${data.checked ?? 0} ví: ${data.newBuys ?? 0} mua mới, ${data.newSells ?? 0} bán/chuyển.`
        );
      }
      await fetchOverview();
    } catch (e: unknown) {
      setBannerMessage((e as Error).message);
    } finally {
      setCheckingWallets(false);
    }
  };

  const handleVerifyPositions = async () => {
    setCheckingWallets(true);
    setBannerMessage(null);
    try {
      const res = await fetch('/api/smart-wallets/verify', {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = (await res.json()) as {
        error?: string;
        checked?: number;
        droppedBelow50?: number;
        confirmedSideway?: number;
      };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setBannerMessage(
        `Đã xác minh on-chain ${data.checked ?? 0} vị thế (1 credit/50): ${data.droppedBelow50 ?? 0} vị thế tụt dưới 50%, ${data.confirmedSideway ?? 0} ca Sideway xác nhận.`
      );
      await fetchOverview();
    } catch (e: unknown) {
      setBannerMessage((e as Error).message);
    } finally {
      setCheckingWallets(false);
    }
  };

  const handleSyncWebhook = async () => {
    setCheckingWallets(true);
    setBannerMessage(null);
    try {
      const res = await fetch('/api/smart-wallets/webhook/sync', {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = (await res.json()) as {
        error?: string;
        addressCount?: number;
        webhookId?: string;
      };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setBannerMessage(
        `Đã đồng bộ Helius Raw Webhook cho ${data.addressCount ?? 0} ví (ID: ${data.webhookId || 'ok'}).`
      );
      await fetchOverview();
    } catch (e: unknown) {
      setBannerMessage((e as Error).message);
    } finally {
      setCheckingWallets(false);
    }
  };

  const openInspectorForMint = (mint: string) => {
    setInspectTargetMint(mint);
    setTab('inspector');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const switchTab = (next: TabKey) => {
    setTab(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const locked = Boolean(overview?.integrations.authProtected && !overview.integrations.authenticated);

  // Auto-restore smart wallets from browser localStorage after Render restart (even without page reload)
  useEffect(() => {
    if (!overview || locked) return;
    const serverWallets = overview.smartWallets ?? [];
    if (serverWallets.length > 0) {
      writeSavedWallets(serverWallets.map((w) => ({ address: w.address, label: w.label })));
      return;
    }
    const saved = readSavedWallets();
    if (saved.length === 0) return;
    const now = Date.now();
    if (now - walletSyncAttemptAtRef.current < 60_000) return;
    walletSyncAttemptAtRef.current = now;
    void (async () => {
      for (const w of saved) {
        try {
          await fetch('/api/smart-wallets', {
            method: 'POST',
            headers: { ...authHeaders(), 'content-type': 'application/json' },
            body: JSON.stringify({ address: w.address, label: w.label || undefined }),
          });
        } catch {
          // ignore single restore errors
        }
      }
      await fetchOverview();
    })();
  }, [overview, locked, authHeaders, fetchOverview]);
  const credits = overview?.credits;
  const creditPct =
    credits && credits.dailyBudget > 0
      ? Math.min(100, Math.round((credits.today / credits.dailyBudget) * 100))
      : 0;
  const signalCount = overview?.signals.filter((s) => s.status === 'SIGNAL').length ?? 0;
  const watchCount = overview?.signals.filter((s) => s.status === 'WATCH').length ?? 0;

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col">
      {/* Compact single-row Top Bar (48px mobile, 64px desktop) */}
      <header className="border-b border-slate-800/80 bg-[#090d16]/95 sticky top-0 z-30 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-12 md:h-16 flex items-center justify-between gap-4 md:gap-8">
          <button
            type="button"
            onClick={() => switchTab('signals')}
            className="text-base md:text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Meteora Wall Radar
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                ['signals', 'Bảng tín hiệu'],
                ['revival', `Hồi sinh${overview?.revivals?.length ? ` (${overview.revivals.length})` : ''}`],
                ['stats', 'Thống kê đẩy'],
                ['inspector', 'Kiểm tra CA'],
                ['watcher', 'Theo dõi & Nhật ký'],
                ['infra', 'Hạ tầng & Bộ lọc'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => switchTab(key)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === key
                    ? 'border-emerald-500 text-slate-50'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="flex items-center shrink-0">
            {locked ? (
              <button
                type="button"
                onClick={() => switchTab('signals')}
                className="px-3.5 py-1.5 md:px-4 md:py-2 text-xs font-medium bg-amber-600 hover:bg-amber-500 text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Mở khóa
              </button>
            ) : (
              <button
                type="button"
                disabled={scanning}
                onClick={handleTriggerScan}
                className="px-3.5 py-1.5 md:px-4 md:py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {scanning ? 'Đang quét...' : 'Quét ngay'}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 pt-4 pb-24 md:py-6 space-y-4 md:space-y-6">
        {/* Unlock Console Form if CHECK_KEY is enabled on server */}
        {locked && (
          <section className="border border-amber-500/40 bg-slate-900/90 rounded-lg p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Server đang bật bảo vệ bằng CHECK_KEY
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Nhập khóa để mở tra cứu CA và chỉnh bộ lọc.
              </p>
              {authError && <p className="text-xs text-rose-400 mt-1">{authError}</p>}
            </div>
            <form onSubmit={handleUnlock} className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
              <input
                type="password"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="Nhập CHECK_KEY..."
                className="flex-1 sm:w-48 px-3 py-2 text-base sm:text-xs font-mono bg-slate-950 border border-slate-800 rounded-md text-slate-100 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                className="min-h-[40px] px-4 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                Mở khóa
              </button>
            </form>
          </section>
        )}

        {/* Operational KPI Strip: visible on desktop always, on mobile only on main Signals tab so Inspector/Settings open straight to the controls */}
        <section
          className={`${
            tab === 'signals' ? 'grid' : 'hidden md:grid'
          } grid-cols-2 lg:grid-cols-4 border border-slate-800/80 bg-slate-900/60 rounded-lg overflow-hidden`}
        >
          <div className="p-3 sm:p-4 lg:p-5 border-b border-r border-slate-800/80 lg:border-b-0">
            <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-400">
              <span className="truncate">Quota Helius</span>
              <span
                className={`font-mono whitespace-nowrap shrink-0 ${
                  credits?.exhausted
                    ? 'text-rose-400'
                    : credits?.throttled
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                }`}
              >
                {credits?.exhausted
                  ? 'Hết'
                  : credits?.throttled
                    ? 'Chậm'
                    : `${creditPct}%`}
              </span>
            </div>
            <div className="text-sm sm:text-xl font-mono font-semibold text-slate-50 mt-1 tabular-nums truncate">
              {credits ? `${credits.today.toLocaleString()} / ${(credits.dailyBudget / 1000).toFixed(0)}K` : '—'}
            </div>
            <div className="w-full h-1 bg-slate-800 rounded-full mt-2 overflow-hidden">
              <div
                className={`h-full transition-all ${
                  credits?.exhausted
                    ? 'bg-rose-500'
                    : credits?.throttled
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                }`}
                style={{ width: `${creditPct}%` }}
              />
            </div>
          </div>

          <div className="p-3 sm:p-4 lg:p-5 border-b border-slate-800/80 lg:border-b-0 lg:border-r">
            <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-400">
              <span className="truncate">Quét nền</span>
              {overview?.integrations.heliusRpc && !locked && (
                <button
                  type="button"
                  onClick={handleTogglePause}
                  className="text-[11px] sm:text-xs text-slate-300 hover:text-emerald-400 underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {overview.scannerPaused ? 'Chạy tiếp' : 'Tạm dừng'}
                </button>
              )}
            </div>
            <div className="text-sm sm:text-xl font-mono font-semibold text-slate-50 mt-1 tabular-nums">
              {overview ? `${overview.watching.length}/15 theo dõi` : '—'}
            </div>
            <div className="text-[11px] sm:text-xs text-slate-400 mt-1 font-mono truncate">
              {!overview?.integrations.heliusRpc
                ? 'Chờ Helius RPC'
                : overview.scannerPaused
                  ? 'Đang tạm dừng'
                  : `Quét: ${fmtRelativeTime(overview.lastScan)}`}
            </div>
          </div>

          <div className="p-3 sm:p-4 lg:p-5 border-r border-slate-800/80">
            <div className="text-[11px] sm:text-xs text-slate-400">Tín hiệu hôm nay</div>
            <div className="text-sm sm:text-xl font-mono font-semibold text-slate-50 mt-1 tabular-nums">
              {signalCount} SIGNAL · {watchCount} WATCH
            </div>
            <div className="text-[11px] sm:text-xs text-slate-400 mt-1 font-mono tabular-nums truncate">
              {overview ? `${overview.stats.scans} vòng · ${overview.stats.lookups} tra` : '—'}
            </div>
          </div>

          <div className="p-3 sm:p-4 lg:p-5">
            <div className="text-[11px] sm:text-xs text-slate-400">Kết nối Free</div>
            <div className="text-xs sm:text-sm font-mono font-semibold text-slate-100 mt-1.5 flex items-center gap-1.5 flex-wrap">
              <span className={overview?.integrations.heliusRpc ? 'text-emerald-400' : 'text-amber-400'}>
                Helius {overview?.integrations.heliusRpc ? 'OK' : 'Thiếu'}
              </span>
              <span className="text-slate-600">·</span>
              <span className={overview?.integrations.supabase ? 'text-emerald-400' : 'text-amber-400'}>
                SB {overview?.integrations.supabase ? 'OK' : 'Off'}
              </span>
              <span className="text-slate-600">·</span>
              <span className={overview?.integrations.telegram ? 'text-emerald-400' : 'text-slate-500'}>
                TG {overview?.integrations.telegram ? 'On' : 'Off'}
              </span>
            </div>
            <div className="text-[11px] sm:text-xs text-slate-400 mt-1 font-mono tabular-nums truncate">
              Up {overview ? `${overview.uptimeSec}s` : '—'} · Tháng {credits ? credits.month.toLocaleString() : 0}
            </div>
          </div>
        </section>

        {(bannerMessage || overviewError) && (
          <div className="px-3.5 py-2.5 border border-slate-800 bg-slate-900 rounded-lg text-xs text-slate-200 flex items-center justify-between gap-3">
            <span className="min-w-0 break-words">{overviewError || bannerMessage}</span>
            <button
              type="button"
              onClick={() => {
                setBannerMessage(null);
                setOverviewError(null);
              }}
              className="min-h-[36px] px-2 text-slate-400 hover:text-slate-200 shrink-0 cursor-pointer"
            >
              Ẩn
            </button>
          </div>
        )}

        {/* Active Tab Workspace */}
        {loadingOverview && !overview ? (
          <div className="border border-slate-800/80 bg-slate-900/60 rounded-lg p-5 space-y-3">
            <div className="h-6 w-48 bg-slate-800 rounded animate-pulse" />
            <div className="h-36 w-full bg-slate-800/50 rounded animate-pulse" />
          </div>
        ) : (
          <>
            {tab === 'signals' && overview && (
              <SignalsTable
                signals={overview.signals}
                gapSaved={overview.gapSaved ?? []}
                recentEvaluations={overview.recentEvaluations ?? []}
                discoverItems={discoverItems}
                discoverLoading={discoverLoading}
                heliusReady={overview.integrations.heliusRpc}
                onSelectSignal={(sig) => setSelectedSignal(sig)}
                onInspectMint={openInspectorForMint}
                onRefreshDiscover={() => void fetchDiscover(true)}
                onTriggerScan={() => void handleTriggerScan()}
                scanning={scanning}
              />
            )}

            {tab === 'revival' && overview && (
              <RevivalPanel
                revivals={overview.revivals ?? []}
                loading={discoverLoading}
                onRefresh={() => void fetchDiscover(true)}
                onInspectMint={openInspectorForMint}
              />
            )}

            {tab === 'stats' && overview && (
              <CaptureStatsPanel
                stats={overview.captureStats}
                onInspectMint={openInspectorForMint}
                onRefresh={() => void fetchDiscover(true)}
                refreshing={discoverLoading}
              />
            )}

            {tab === 'inspector' && overview && (
              <MintInspector
                initialMint={inspectTargetMint}
                heliusReady={overview.integrations.heliusRpc}
                discoverItems={discoverItems}
                onCheckMint={handleCheckMint}
              />
            )}

            {tab === 'watcher' && overview && (
              <WatcherTimeline
                watching={overview.watching}
                events={overview.events}
                paperSummary={overview.paperSummary}
                smartWallets={overview.smartWallets ?? []}
                smartWalletHits={overview.smartWalletHits ?? []}
                smartWalletsLastScan={overview.smartWalletsLastScan ?? null}
                sidewaySignals={overview.sidewaySignals ?? []}
                smartWebhookStatus={overview.smartWebhookStatus}
                heliusReady={overview.integrations.heliusRpc}
                locked={locked}
                checkingWallets={checkingWallets}
                onAddWallet={handleAddWallet}
                onRemoveWallet={handleRemoveWallet}
                onCheckWallets={handleCheckWallets}
                onVerifyPositions={handleVerifyPositions}
                onSyncWebhook={handleSyncWebhook}
                onInspectMint={openInspectorForMint}
              />
            )}

            {tab === 'infra' && overview && (
              <InfraSetupPanel overview={overview} onSaveConfig={handleSaveConfig} />
            )}
          </>
        )}
      </main>

      <footer className="hidden md:block border-t border-slate-800/80 py-4 px-6 text-xs text-slate-500">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-2">
          <span>Meteora Wall Radar · Chỉ đọc dữ liệu on-chain công khai, không giữ private key.</span>
          <span>Điểm số và kế hoạch TP/SL dùng để paper-trade và hiệu chỉnh, không phải lời khuyên đầu tư.</span>
        </div>
      </footer>

      {/* Mobile Fixed Thumb Bottom Navigation Bar */}
      <nav
        aria-label="Điều hướng chính"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#090d16]/95 backdrop-blur-md border-t border-slate-800/90 pb-safe"
      >
        <div className="grid grid-cols-6 h-14 items-center">
          {(
            [
              ['signals', 'Tín hiệu', Radar],
              ['revival', 'Hồi sinh', Flame],
              ['stats', 'Thống kê', BarChart3],
              ['inspector', 'Kiểm tra', Search],
              ['watcher', 'Theo dõi', Eye],
              ['infra', 'Cài đặt', SlidersHorizontal],
            ] as const
          ).map(([key, label, Icon]) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => switchTab(key)}
                className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.25 : 1.75} />
                <span className="text-[11px] font-medium leading-none whitespace-nowrap">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <SignalDetailModal
        signal={selectedSignal}
        onClose={() => setSelectedSignal(null)}
        onReevaluate={overview?.integrations.heliusRpc && !locked ? handleReevaluateModal : undefined}
        reloading={reloadingDetail}
      />
    </div>
  );
}
