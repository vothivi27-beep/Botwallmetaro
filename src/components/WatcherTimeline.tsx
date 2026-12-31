import { useState } from 'react';
import { ExternalLink, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type {
  PaperBucketStats,
  PaperSummary,
  SmartWalletEntry,
  SmartWalletHit,
  WallEventRecord,
  WatchItem,
} from '../types/wall';
import {
  debotUrl,
  fmtPct,
  fmtPrice,
  fmtRelativeTime,
  paperStatusMeta,
  shortAddr,
  statusMeta,
} from '../utils/format';

interface WatcherTimelineProps {
  watching: WatchItem[];
  events: WallEventRecord[];
  paperSummary?: PaperSummary;
  smartWallets?: SmartWalletEntry[];
  smartWalletHits?: SmartWalletHit[];
  smartWalletsLastScan?: string | null;
  heliusReady?: boolean;
  locked?: boolean;
  checkingWallets?: boolean;
  onAddWallet?: (address: string, label?: string) => Promise<void>;
  onRemoveWallet?: (address: string) => Promise<void>;
  onCheckWallets?: () => Promise<void>;
  onInspectMint: (mint: string) => void;
}

function fmtSignedOrDash(val: number | null | undefined, digits = 1): string {
  if (val == null || !Number.isFinite(val)) return '—';
  return `${val > 0 ? '+' : ''}${val.toFixed(digits)}%`;
}

function BucketRow({ title, bucket }: { title: string; bucket: PaperBucketStats }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-2.5 px-3.5 sm:px-4 border-t border-slate-800/70 text-xs font-mono tabular-nums">
      <div className="min-w-[140px]">
        <span className="font-sans font-medium text-slate-200">{title}</span>
        <span className="text-slate-500 ml-2">
          {bucket.open} mở / {bucket.closed} đóng
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-300">
        <span>
          Win:{' '}
          <span className={bucket.winRatePct != null && bucket.winRatePct >= 50 ? 'text-emerald-300' : 'text-slate-200'}>
            {bucket.winRatePct != null ? `${bucket.winRatePct.toFixed(0)}%` : '—'}
          </span>{' '}
          <span className="text-slate-500">({bucket.wins}W/{bucket.losses}L/{bucket.timeStops}TS)</span>
        </span>
        <span>
          Lãi TB: <span className="text-emerald-400">{fmtSignedOrDash(bucket.avgWinPct)}</span>
        </span>
        <span>
          Lỗ TB: <span className="text-rose-400">{fmtSignedOrDash(bucket.avgLossPct)}</span>
        </span>
        <span>
          PF:{' '}
          <span className={bucket.profitFactor != null && bucket.profitFactor >= 1.2 ? 'text-emerald-300' : 'text-slate-200'}>
            {bucket.profitFactor != null ? bucket.profitFactor.toFixed(2) : '—'}
          </span>
        </span>
      </div>
    </div>
  );
}

export function WatcherTimeline({
  watching,
  events,
  paperSummary,
  smartWallets = [],
  smartWalletHits = [],
  smartWalletsLastScan = null,
  heliusReady = false,
  locked = false,
  checkingWallets = false,
  onAddWallet,
  onRemoveWallet,
  onCheckWallets,
  onInspectMint,
}: WatcherTimelineProps) {
  const [walletAddr, setWalletAddr] = useState('');
  const [walletLabel, setWalletLabel] = useState('');
  const [walletBusy, setWalletBusy] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddWallet) return;
    const addr = walletAddr.trim();
    if (!addr) {
      setWalletError('Nhập địa chỉ ví Solana cần theo dõi.');
      return;
    }
    setWalletBusy(true);
    setWalletError(null);
    try {
      await onAddWallet(addr, walletLabel.trim() || undefined);
      setWalletAddr('');
      setWalletLabel('');
    } catch (err: unknown) {
      setWalletError((err as Error).message);
    } finally {
      setWalletBusy(false);
    }
  };

  const handleRemove = async (address: string) => {
    if (!onRemoveWallet) return;
    setWalletError(null);
    try {
      await onRemoveWallet(address);
    } catch (err: unknown) {
      setWalletError((err as Error).message);
    }
  };

  const overall = paperSummary?.overall;
  const recentTrades = paperSummary?.recent ?? [];

  return (
    <div className="space-y-5 md:space-y-6">
      {/* #3 Paper-trade Outcome Statistics (RAM-only, 0 Supabase writes) */}
      <section className="border border-slate-800/80 bg-slate-900/60 rounded-lg overflow-hidden">
        <div className="p-3.5 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-slate-100">
              Thống kê Paper-trade thực tế
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Tự mở trên SIGNAL tường &amp; Hồi sinh (Chớm bật sạch, điểm ≥ 58). Chỉ lưu RAM (tối đa 200 lệnh), 0 ghi Supabase. Tự đóng khi chạm TP, SL, Trailing lãi (đỉnh ≥ +15%, tụt 8%) hoặc mất đà (30p/60p ≤ +2%).
            </p>
          </div>
          <span className="text-xs font-mono text-slate-300 tabular-nums whitespace-nowrap shrink-0">
            {overall ? `${overall.total} lệnh · ${overall.open} đang mở` : '0 lệnh'}
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 border-t border-slate-800/80 text-xs">
          <div className="p-3 sm:p-4 border-b border-r border-slate-800/80 lg:border-b-0">
            <div className="text-slate-400">Tỉ lệ thắng (đã đóng)</div>
            <div
              className={`text-lg sm:text-xl font-mono font-semibold mt-1 tabular-nums ${
                overall?.winRatePct != null && overall.winRatePct >= 50 ? 'text-emerald-300' : 'text-slate-100'
              }`}
            >
              {overall?.winRatePct != null ? `${overall.winRatePct.toFixed(0)}%` : '—'}
            </div>
            <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
              {overall ? `${overall.wins} thắng · ${overall.losses} lỗ` : '0 thắng · 0 lỗ'}
            </div>
          </div>

          <div className="p-3 sm:p-4 border-b border-slate-800/80 lg:border-b-0 lg:border-r">
            <div className="text-slate-400">Lãi TB (lệnh thắng)</div>
            <div className="text-lg sm:text-xl font-mono font-semibold text-emerald-400 mt-1 tabular-nums">
              {fmtSignedOrDash(overall?.avgWinPct)}
            </div>
            <div className="text-[11px] font-mono text-slate-500 mt-0.5">Kỳ vọng TP / Trailing</div>
          </div>

          <div className="p-3 sm:p-4 border-b border-r border-slate-800/80 lg:border-b-0">
            <div className="text-slate-400">Lỗ TB (lệnh thua)</div>
            <div className="text-lg sm:text-xl font-mono font-semibold text-rose-400 mt-1 tabular-nums">
              {fmtSignedOrDash(overall?.avgLossPct)}
            </div>
            <div className="text-[11px] font-mono text-slate-500 mt-0.5">Cắt lỗ SL</div>
          </div>

          <div className="p-3 sm:p-4 border-b border-slate-800/80 lg:border-b-0 lg:border-r">
            <div className="text-slate-400">Profit Factor</div>
            <div
              className={`text-lg sm:text-xl font-mono font-semibold mt-1 tabular-nums ${
                overall?.profitFactor != null && overall.profitFactor >= 1.2 ? 'text-emerald-300' : 'text-slate-100'
              }`}
            >
              {overall?.profitFactor != null ? overall.profitFactor.toFixed(2) : '—'}
            </div>
            <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
              TB/lệnh: {fmtSignedOrDash(overall?.avgPnlPct)}
            </div>
          </div>

          <div className="col-span-2 lg:col-span-1 p-3 sm:p-4">
            <div className="text-slate-400">Mất đà (Time-stop)</div>
            <div className="text-lg sm:text-xl font-mono font-semibold text-amber-300 mt-1 tabular-nums">
              {overall?.timeStops ?? 0}
            </div>
            <div className="text-[11px] font-mono text-slate-500 mt-0.5">Thoát sớm khi đứng giá</div>
          </div>
        </div>

        {paperSummary && (
          <div>
            <BucketRow title="Tín hiệu tường (SIGNAL)" bucket={paperSummary.wall} />
            <BucketRow title="Hồi sinh (Chớm bật)" bucket={paperSummary.revival} />
          </div>
        )}

        {recentTrades.length > 0 && (
          <div className="border-t border-slate-800/80">
            <div className="px-3.5 sm:px-4 py-2 text-[11px] font-mono text-slate-400 bg-slate-950/50">
              Lệnh paper-trade gần nhất ({recentTrades.length})
            </div>
            <div className="overflow-x-auto max-h-[260px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-950/95">
                  <tr className="border-b border-slate-800/80 text-slate-400">
                    <th className="py-2 px-3.5 font-medium">Token</th>
                    <th className="py-2 px-3 font-medium">Nguồn</th>
                    <th className="py-2 px-3 font-medium">Trạng thái</th>
                    <th className="py-2 px-3 font-medium text-right">PnL / Đỉnh</th>
                    <th className="py-2 px-3 font-medium text-right">TP / SL</th>
                    <th className="py-2 px-3.5 font-medium text-right">Mở lúc</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                  {recentTrades.map((t) => {
                    const sm = paperStatusMeta(t.status);
                    return (
                      <tr key={t.id} className="hover:bg-slate-800/30">
                        <td className="py-2 px-3.5">
                          <button
                            type="button"
                            onClick={() => onInspectMint(t.mint)}
                            className="font-sans font-semibold text-slate-100 hover:text-emerald-400 cursor-pointer"
                          >
                            ${t.symbol}
                          </button>
                        </td>
                        <td className="py-2 px-3 text-slate-400 font-sans whitespace-nowrap">
                          {t.source === 'REVIVAL_EARLY' ? 'Hồi sinh' : 'Tường xả'}
                        </td>
                        <td className={`py-2 px-3 whitespace-nowrap ${sm.cls}`}>{sm.label}</td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <span className={t.pnlPct >= 0 ? 'text-emerald-300' : 'text-rose-400'}>
                            {fmtPct(t.pnlPct, true)}
                          </span>
                          <span className="text-slate-600 mx-1">/</span>
                          <span className="text-slate-400">{fmtPct(t.peakPnlPct, true)}</span>
                        </td>
                        <td className="py-2 px-3 text-right text-slate-400 whitespace-nowrap">
                          +{t.tpPct.toFixed(0)}% / -{t.slPct.toFixed(0)}%
                        </td>
                        <td className="py-2 px-3.5 text-right text-slate-500 whitespace-nowrap">
                          {fmtRelativeTime(t.openedAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* #4 Smart Wallet Watch (Confluence, max 5 wallets, RAM + browser localStorage) */}
      <section className="border border-slate-800/80 bg-slate-900/60 rounded-lg overflow-hidden">
        <div className="p-3.5 sm:p-5 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-slate-100">
              Theo dõi ví thông minh (tối đa 5 ví)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 max-w-2xl">
              Quét nhẹ 5 phút/lần khi còn quota Helius, đối chiếu các lệnh mua trong 6 giờ qua lên bảng Tín hiệu, Có Gap và Hồi sinh. Danh sách tự lưu ở trình duyệt (0 ghi Supabase).
            </p>
            <p className="text-[11px] text-amber-300/90 mt-1">
              Lưu ý: Nên chọn ví đánh khung phút–giờ, không nên dùng ví scalper giữ 5–30 giây (bot sẽ vào sau khi lệnh đó đã đóng).
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="text-xs font-mono text-slate-400 tabular-nums whitespace-nowrap">
              {smartWallets.length}/5 ví
              {smartWalletsLastScan ? ` · ${fmtRelativeTime(smartWalletsLastScan)}` : ''}
            </span>
            {heliusReady && !locked && onCheckWallets && smartWallets.length > 0 && (
              <button
                type="button"
                disabled={checkingWallets}
                onClick={() => void onCheckWallets()}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-700 hover:border-emerald-500 text-slate-200 rounded-md disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingWallets ? 'animate-spin' : ''}`} />
                <span>{checkingWallets ? 'Đang quét...' : 'Quét ví ngay'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="p-3.5 sm:p-5 space-y-4">
          {!locked && onAddWallet ? (
            <form onSubmit={handleAdd} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={walletAddr}
                onChange={(e) => setWalletAddr(e.target.value)}
                placeholder="Dán địa chỉ ví Solana (32–44 ký tự)..."
                disabled={walletBusy || smartWallets.length >= 5}
                className="flex-1 px-3 py-2 text-base sm:text-xs font-mono bg-slate-950 border border-slate-800 rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 disabled:opacity-50"
              />
              <input
                type="text"
                value={walletLabel}
                onChange={(e) => setWalletLabel(e.target.value)}
                placeholder="Nhãn (tuỳ chọn, vd: Cá voi A)"
                disabled={walletBusy || smartWallets.length >= 5}
                className="sm:w-52 px-3 py-2 text-base sm:text-xs bg-slate-950 border border-slate-800 rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={walletBusy || smartWallets.length >= 5}
                className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-md whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{walletBusy ? 'Đang thêm...' : 'Thêm ví'}</span>
              </button>
            </form>
          ) : (
            <p className="text-xs text-amber-300">
              {locked ? 'Mở khóa CHECK_KEY ở đầu trang để thêm/xóa ví theo dõi.' : 'Chưa bật quản lý ví.'}
            </p>
          )}

          {walletError && <p className="text-xs text-rose-400">{walletError}</p>}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 space-y-2">
              <div className="text-xs font-medium text-slate-300">Danh sách ví đang theo dõi</div>
              {smartWallets.length === 0 ? (
                <div className="p-4 border border-dashed border-slate-800 rounded-md text-xs text-slate-500 text-center">
                  Chưa thêm ví nào. Khi thêm, server sẽ kiểm tra 6 giao dịch gần nhất mỗi 5 phút.
                </div>
              ) : (
                <div className="divide-y divide-slate-800/70 border border-slate-800/80 rounded-md bg-slate-950/40">
                  {smartWallets.map((w) => (
                    <div key={w.address} className="p-3 flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-100 truncate">{w.label}</div>
                        <div className="font-mono text-slate-400 mt-0.5">{shortAddr(w.address)}</div>
                        <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                          {w.buyCount} lệnh mua ·{' '}
                          {w.lastCheckedAt ? `Quét ${fmtRelativeTime(w.lastCheckedAt)}` : 'Chờ quét'}
                        </div>
                        {w.lastError && (
                          <div className="text-[11px] text-rose-400 mt-0.5 break-words">{w.lastError}</div>
                        )}
                      </div>
                      {!locked && onRemoveWallet && (
                        <button
                          type="button"
                          onClick={() => void handleRemove(w.address)}
                          aria-label={`Xóa ví ${w.label}`}
                          className="p-1.5 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 space-y-2">
              <div className="text-xs font-medium text-slate-300">
                Lệnh mua phát hiện gần đây ({smartWalletHits.length})
              </div>
              {smartWalletHits.length === 0 ? (
                <div className="p-4 border border-dashed border-slate-800 rounded-md text-xs text-slate-500 text-center">
                  {heliusReady
                    ? 'Chưa ghi nhận lệnh mua token mới từ các ví theo dõi.'
                    : 'Cần cấu hình HELIUS_RPC_URL trên server để quét giao dịch ví.'}
                </div>
              ) : (
                <div className="divide-y divide-slate-800/70 border border-slate-800/80 rounded-md bg-slate-950/40 max-h-[260px] overflow-y-auto">
                  {smartWalletHits.map((h) => (
                    <div
                      key={`${h.signature}-${h.mint}`}
                      className="p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs hover:bg-slate-800/30"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-mono text-emerald-300 font-medium">{h.label}</span>
                          <span className="text-slate-500">vừa mua</span>
                          <span className="font-semibold text-slate-100">${h.symbol}</span>
                          {(h.spendLabel || h.solSpent != null) && (
                            <span className="font-mono text-slate-300">
                              ({h.spendLabel || `${h.solSpent!.toFixed(2)} SOL`})
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 text-[11px] font-mono text-slate-500">
                          <span>{shortAddr(h.mint)}</span>
                          <span>·</span>
                          <span>{fmtRelativeTime(h.at)}</span>
                          <span>·</span>
                          <a
                            href={debotUrl(h.mint)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 underline underline-offset-2"
                          >
                            <span>debot.ai</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onInspectMint(h.mint)}
                        className="min-h-[32px] px-2.5 py-1 text-xs font-medium text-emerald-300 border border-emerald-500/40 hover:border-emerald-400 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Phân tích CA
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Active Watchlist & Event Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        <section className="lg:col-span-5 border border-slate-800/80 bg-slate-900/60 rounded-lg overflow-hidden">
          <div className="p-3.5 sm:p-5 border-b border-slate-800/80 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-semibold text-slate-100">Kèo đang theo dõi</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Cảnh báo khi sát mép tường, bị rút tường hoặc mất đà (&ge;45p).
              </p>
            </div>
            <span className="text-xs font-mono text-slate-300 tabular-nums shrink-0">{watching.length} / 15</span>
          </div>

          {watching.length === 0 ? (
            <div className="p-6 sm:p-8 text-center text-xs text-slate-400">
              Chưa có kèo SIGNAL nào đang theo dõi.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/60">
              {watching.map((w) => {
                const hasTimeStop = w.flags.includes('TIME_STOP');
                return (
                  <div key={w.mint} className="p-3.5 sm:p-4 hover:bg-slate-800/30 transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onInspectMint(w.mint)}
                        className="min-h-[36px] text-sm font-semibold text-slate-100 hover:text-emerald-400 transition-colors cursor-pointer"
                      >
                        ${w.symbol}
                      </button>
                      <span className="text-xs font-mono text-slate-400 tabular-nums">
                        {fmtRelativeTime(w.since)}
                      </span>
                    </div>
                    <div className="mt-1 grid grid-cols-2 gap-1.5 text-xs font-mono tabular-nums">
                      <div className="text-slate-400">
                        Entry: <span className="text-slate-200">{fmtPrice(w.entryPrice)}</span>
                      </div>
                      <div className="text-slate-400 text-right">
                        TP: <span className="text-emerald-400">+{w.tpPct.toFixed(1)}%</span>
                      </div>
                      <div className="text-slate-400">
                        SL: <span className="text-rose-400">{fmtPrice(w.slPrice)}</span>
                      </div>
                      <div className="text-slate-400 text-right">
                        Tường: <span className="text-slate-200">{w.wallPct0.toFixed(1)}%</span>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500 font-mono">
                      <div className="flex items-center gap-2">
                        <span>{shortAddr(w.pool)}</span>
                        <span aria-hidden="true">·</span>
                        <a
                          href={debotUrl(w.mint)}
                          target="_blank"
                          rel="noreferrer"
                          className="min-h-[32px] inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 underline underline-offset-2"
                        >
                          <span>debot.ai</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                      <span className={hasTimeStop ? 'text-amber-300 font-medium' : ''}>
                        {w.flags.length
                          ? `Cờ: ${w.flags.map((f) => (f === 'TIME_STOP' ? 'Mất đà' : f)).join(', ')}`
                          : 'Đang giám sát'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Event Stream */}
        <section className="lg:col-span-7 border border-slate-800/80 bg-slate-900/60 rounded-lg overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-800/80 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-100">Nhật ký sự kiện (Supabase wall_events)</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Lưu vết các chuyển biến tường theo thời gian thực để đánh giá hiệu suất paper-trade.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-400 tabular-nums">{events.length} bản ghi</span>
          </div>

          {events.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              Chưa có sự kiện nào được ghi nhận trong phiên hoặc trong bảng wall_events.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/60 max-h-[540px] overflow-y-auto">
              {events.map((evt, idx) => {
                const meta = statusMeta(evt.type);
                return (
                  <div
                    key={evt.id ?? `${evt.mint}-${evt.createdAt}-${idx}`}
                    className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 hover:bg-slate-800/30"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className={`font-mono font-medium ${meta.textClass}`}>{meta.label}</span>
                        <span className="text-slate-600">·</span>
                        <button
                          type="button"
                          onClick={() => onInspectMint(evt.mint)}
                          className="font-semibold text-slate-100 hover:text-emerald-400 cursor-pointer"
                        >
                          ${evt.symbol}
                        </button>
                        <span className="font-mono text-slate-500">{shortAddr(evt.mint)}</span>
                        <a
                          href={debotUrl(evt.mint)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-emerald-400 hover:text-emerald-300 underline underline-offset-2"
                        >
                          <span>debot.ai</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                      {evt.detail && Object.keys(evt.detail).length > 0 && (
                        <div className="text-xs font-mono text-slate-400 mt-1 truncate">
                          {JSON.stringify(evt.detail)}
                        </div>
                      )}
                    </div>
                    <div className="text-xs font-mono text-slate-400 whitespace-nowrap tabular-nums">
                      {fmtRelativeTime(evt.createdAt)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

