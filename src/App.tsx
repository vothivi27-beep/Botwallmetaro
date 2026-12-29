import { useCallback, useEffect, useState } from 'react';
import { InfraSetupPanel } from './components/InfraSetupPanel';
import { MintInspector } from './components/MintInspector';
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

type TabKey = 'signals' | 'inspector' | 'watcher' | 'infra';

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
    } catch {
      // keep existing discover list on transient errors
    } finally {
      setDiscoverLoading(false);
    }
  }, []);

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
  };

  const openInspectorForMint = (mint: string) => {
    setInspectTargetMint(mint);
    setTab('inspector');
  };

  const locked = Boolean(overview?.integrations.authProtected && !overview.integrations.authenticated);
  const credits = overview?.credits;
  const creditPct =
    credits && credits.dailyBudget > 0
      ? Math.min(100, Math.round((credits.today / credits.dailyBudget) * 100))
      : 0;
  const signalCount = overview?.signals.filter((s) => s.status === 'SIGNAL').length ?? 0;
  const watchCount = overview?.signals.filter((s) => s.status === 'WATCH').length ?? 0;

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col">
      {/* Top Bar: 3-zone contract */}
      <header className="border-b border-slate-800/80 bg-[#090d16]/95 sticky top-0 z-30 backdrop-blur-xs">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setTab('signals')}
            className="text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Meteora Wall Radar
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                ['signals', 'Bảng tín hiệu'],
                ['inspector', 'Kiểm tra CA'],
                ['watcher', 'Theo dõi & Nhật ký'],
                ['infra', 'Hạ tầng & Bộ lọc'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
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

          <div className="flex items-center gap-3 shrink-0">
            {locked ? (
              <button
                type="button"
                onClick={() => setTab('signals')}
                className="px-4 py-2 text-xs font-medium bg-amber-600 hover:bg-amber-500 text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Nhập CHECK_KEY
              </button>
            ) : (
              <button
                type="button"
                disabled={scanning}
                onClick={handleTriggerScan}
                className="px-4 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {scanning ? 'Đang quét...' : 'Quét vòng mới'}
              </button>
            )}
          </div>
        </div>

        {/* Mobile navigation row */}
        <div className="md:hidden border-t border-slate-800/70 px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs">
          {(
            [
              ['signals', 'Tín hiệu'],
              ['inspector', 'Kiểm tra CA'],
              ['watcher', 'Theo dõi'],
              ['infra', 'Hạ tầng'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`whitespace-nowrap shrink-0 py-1 font-medium cursor-pointer ${
                tab === key ? 'text-emerald-400' : 'text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Unlock Console Form if CHECK_KEY is enabled on server */}
        {locked && (
          <section className="border border-amber-500/40 bg-slate-900/90 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Server đang bật bảo vệ bằng CHECK_KEY
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Nhập CHECK_KEY để xem dữ liệu tín hiệu, kiểm tra CA và tinh chỉnh ngưỡng lọc.
              </p>
              {authError && <p className="text-xs text-rose-400 mt-1">{authError}</p>}
            </div>
            <form onSubmit={handleUnlock} className="flex items-center gap-2 shrink-0">
              <input
                type="password"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="Nhập CHECK_KEY..."
                className="px-3 py-2 text-xs font-mono bg-slate-950 border border-slate-800 rounded-md text-slate-100 focus:outline-none focus:border-emerald-500 w-48"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                Mở khóa
              </button>
            </form>
          </section>
        )}

        {/* Operational KPI Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-800/80 bg-slate-900/60 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-800/80">
          <div className="p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Quota Helius hôm nay</span>
              <span
                className={`font-mono ${
                  credits?.exhausted
                    ? 'text-rose-400'
                    : credits?.throttled
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                }`}
              >
                {credits?.exhausted
                  ? 'Hết hạn mức'
                  : credits?.throttled
                    ? 'Giảm tốc 75%'
                    : 'Bình thường'}
              </span>
            </div>
            <div className="text-xl font-mono font-semibold text-slate-50 mt-1.5 tabular-nums">
              {credits ? `${credits.today.toLocaleString()} / ${credits.dailyBudget.toLocaleString()}` : '—'}
            </div>
            <div className="w-full h-1.5 bg-slate-800 rounded-full mt-2.5 overflow-hidden">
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

          <div className="p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Bộ quét nền & Theo dõi</span>
              {overview?.integrations.heliusRpc && !locked && (
                <button
                  type="button"
                  onClick={handleTogglePause}
                  className="text-xs text-slate-300 hover:text-emerald-400 underline underline-offset-2 cursor-pointer"
                >
                  {overview.scannerPaused ? 'Tiếp tục' : 'Tạm dừng'}
                </button>
              )}
            </div>
            <div className="text-xl font-mono font-semibold text-slate-50 mt-1.5 tabular-nums">
              {overview ? `${overview.watching.length} / 15 kèo` : '—'}
            </div>
            <div className="text-xs text-slate-400 mt-2 font-mono">
              {!overview?.integrations.heliusRpc
                ? 'Chờ HELIUS_RPC_URL'
                : overview.scannerPaused
                  ? 'Đã tạm dừng quét'
                  : `Quét lần cuối: ${fmtRelativeTime(overview.lastScan)}`}
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-400">Tín hiệu trong bộ nhớ</div>
            <div className="text-xl font-mono font-semibold text-slate-50 mt-1.5 tabular-nums">
              {signalCount} SIGNAL · {watchCount} WATCH
            </div>
            <div className="text-xs text-slate-400 mt-2 font-mono tabular-nums">
              {overview ? `${overview.stats.scans} vòng · ${overview.stats.lookups} lượt tra` : '—'}
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-400">Kết nối hạ tầng Free</div>
            <div className="text-sm font-mono font-semibold text-slate-100 mt-2 space-x-2">
              <span className={overview?.integrations.heliusRpc ? 'text-emerald-400' : 'text-amber-400'}>
                Helius {overview?.integrations.heliusRpc ? 'OK' : 'Thiếu'}
              </span>
              <span className="text-slate-600">·</span>
              <span className={overview?.integrations.supabase ? 'text-emerald-400' : 'text-amber-400'}>
                Supabase {overview?.integrations.supabase ? 'OK' : 'Chưa nối'}
              </span>
              <span className="text-slate-600">·</span>
              <span className={overview?.integrations.telegram ? 'text-emerald-400' : 'text-slate-500'}>
                TG {overview?.integrations.telegram ? 'Bật' : 'Tắt'}
              </span>
            </div>
            <div className="text-xs text-slate-400 mt-2 font-mono tabular-nums">
              Uptime {overview ? `${overview.uptimeSec}s` : '—'} · Tháng {credits ? credits.month.toLocaleString() : 0} cr
            </div>
          </div>
        </section>

        {(bannerMessage || overviewError) && (
          <div className="px-4 py-3 border border-slate-800 bg-slate-900 rounded-lg text-xs text-slate-200 flex items-center justify-between gap-4">
            <span>{overviewError || bannerMessage}</span>
            <button
              type="button"
              onClick={() => {
                setBannerMessage(null);
                setOverviewError(null);
              }}
              className="text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              Ẩn
            </button>
          </div>
        )}

        {/* Active Tab Workspace */}
        {loadingOverview && !overview ? (
          <div className="border border-slate-800/80 bg-slate-900/60 rounded-lg p-6 space-y-3">
            <div className="h-6 w-56 bg-slate-800 rounded animate-pulse" />
            <div className="h-40 w-full bg-slate-800/50 rounded animate-pulse" />
          </div>
        ) : (
          <>
            {tab === 'signals' && overview && (
              <SignalsTable
                signals={overview.signals}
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
                onInspectMint={openInspectorForMint}
              />
            )}

            {tab === 'infra' && overview && (
              <InfraSetupPanel overview={overview} onSaveConfig={handleSaveConfig} />
            )}
          </>
        )}
      </main>

      <footer className="border-t border-slate-800/80 py-4 px-4 sm:px-6 text-xs text-slate-500">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <span>Meteora Wall Radar · Chỉ đọc dữ liệu on-chain công khai, không giữ private key.</span>
          <span>Điểm số và kế hoạch TP/SL dùng để paper-trade và hiệu chỉnh, không phải lời khuyên đầu tư.</span>
        </div>
      </footer>

      <SignalDetailModal
        signal={selectedSignal}
        onClose={() => setSelectedSignal(null)}
        onReevaluate={overview?.integrations.heliusRpc && !locked ? handleReevaluateModal : undefined}
        reloading={reloadingDetail}
      />
    </div>
  );
}
