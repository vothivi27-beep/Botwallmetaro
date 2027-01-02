import { useMemo, useState } from 'react';
import { BarChart3, ChevronDown, ChevronUp, ExternalLink, RefreshCw } from 'lucide-react';
import type { CaptureStatRecord, CaptureStatsPayload } from '../types/wall';
import { debotUrl, fmtAgeMin, fmtRelativeTime, fmtUsd, shortAddr } from '../utils/format';

interface CaptureStatsPanelProps {
  stats?: CaptureStatsPayload;
  onInspectMint: (mint: string) => void;
  onRefresh: () => void;
  refreshing?: boolean;
}

type WindowFilter = '5m' | '1h' | '6h' | '24h' | '7d' | 'ALL';

function countForWindow(item: CaptureStatRecord, win: WindowFilter): number {
  if (win === '5m') return item.count5m;
  if (win === '1h') return item.count1h;
  if (win === '6h') return item.count6h;
  if (win === '24h') return item.count24h;
  return item.count7d;
}

export function CaptureStatsPanel({
  stats,
  onInspectMint,
  onRefresh,
  refreshing = false,
}: CaptureStatsPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [windowFilter, setWindowFilter] = useState<WindowFilter>('6h');

  const items = stats?.items ?? [];
  const windows = stats?.windows ?? {
    m5: { cas: 0, pushes: 0 },
    h1: { cas: 0, pushes: 0 },
    h6: { cas: 0, pushes: 0 },
    h24: { cas: 0, pushes: 0 },
    d7: { cas: 0, pushes: 0 },
  };

  const filtered = useMemo(() => {
    const list =
      windowFilter === 'ALL' || windowFilter === '7d'
        ? items
        : items.filter((it) => countForWindow(it, windowFilter) > 0);
    return [...list].sort(
      (a, b) =>
        countForWindow(b, windowFilter) - countForWindow(a, windowFilter) ||
        Date.parse(b.lastAt) - Date.parse(a.lastAt)
    );
  }, [items, windowFilter]);

  const activeTotalCount = filtered.length;

  return (
    <section className="border border-slate-800/80 bg-slate-900/60 rounded-lg overflow-hidden">
      {/* Header matching IMG_8965 */}
      <div className="px-3.5 py-3 sm:px-5 sm:py-4 border-b border-slate-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <BarChart3 className="w-4 h-4 text-emerald-400 shrink-0" />
          <h2 className="text-sm sm:text-base font-semibold text-slate-100 truncate">
            Thống kê CA được thông báo đẩy
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={refreshing}
            onClick={onRefresh}
            aria-label="Làm mới thống kê"
            className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-700 hover:border-slate-500 text-slate-200 rounded-md disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{refreshing ? 'Đang tải...' : 'Cào mới'}</span>
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-700/80 hover:border-slate-500 text-slate-200 rounded-md cursor-pointer"
          >
            <span>{collapsed ? 'Mở rộng' : 'Thu gọn'}</span>
            {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="p-3.5 sm:p-5 space-y-4">
          <div className="px-3 py-2 rounded-lg border border-slate-800/80 bg-slate-950/50 text-[11px] text-slate-400">
            Lưu 7 ngày trên Supabase (đồng bộ mọi máy, không mất khi Render restart; tối đa 600 mã, ghi thưa 45p/lần). Khi chạm 7 ngày sẽ ưu tiên xoá 3 ngày cũ nhất để nhẹ gói Free.
          </div>

          {/* 2x2 KPI Summary Cards */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {(
              [
                ['5m', '5 phút qua', windows.m5],
                ['1h', '1 giờ qua', windows.h1],
                ['6h', '6 giờ qua', windows.h6],
                ['24h', '24 giờ qua', windows.h24],
              ] as const
            ).map(([key, label, summary]) => {
              const active = windowFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setWindowFilter(key)}
                  className={`text-left p-3 sm:p-4 rounded-xl border transition-colors cursor-pointer ${
                    active
                      ? 'border-emerald-500/70 bg-emerald-950/20'
                      : 'border-slate-800/90 bg-slate-950/60 hover:border-slate-700'
                  }`}
                >
                  <div className="text-xs text-slate-400">{label}</div>
                  <div className="mt-1.5 flex items-baseline gap-1.5 font-mono tabular-nums flex-wrap">
                    <span
                      className={`text-base sm:text-xl font-bold ${
                        active ? 'text-emerald-300' : 'text-slate-50'
                      }`}
                    >
                      {summary.cas} CA
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="text-xs text-slate-400">{summary.pushes} lần đẩy</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Timeframe Selector Strip */}
          <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg overflow-x-auto no-scrollbar">
            {(
              [
                ['5m', '5 phút'],
                ['1h', '1 giờ'],
                ['6h', '6 giờ'],
                ['24h', '24 giờ'],
                ['7d', `7 ngày (${windows.d7.cas})`],
                ['ALL', `Tất cả (${items.length})`],
              ] as const
            ).map(([key, label]) => {
              const active = windowFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setWindowFilter(key)}
                  className={`min-h-[34px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-emerald-700/80 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="text-xs font-mono text-slate-400 tabular-nums">
            Hiển thị {activeTotalCount} CA được hệ thống bắt thông tin (Vol 1h ≥ $300 · tổng lưu {windows.d7.cas} CA / {windows.d7.pushes} lần đẩy)
          </div>

          {/* Frequency Matrix Table (5p | 1h | 6h | 24h | 7d) */}
          {filtered.length === 0 ? (
            <div className="border border-slate-800/80 rounded-lg p-6 text-center text-xs text-slate-400">
              {items.length === 0
                ? 'Chưa ghi nhận CA nào trong 7 ngày qua. Bấm Cào mới hoặc chờ vòng quét nền.'
                : 'Chưa có CA nào xuất hiện trong khung thời gian này. Hãy chọn 24 giờ, 7 ngày hoặc Tất cả.'}
            </div>
          ) : (
            <div className="border border-slate-800/80 rounded-lg overflow-hidden bg-slate-950/40">
              <div className="grid grid-cols-[minmax(0,1fr)_28px_28px_28px_32px_32px] sm:grid-cols-[minmax(0,1fr)_44px_44px_44px_48px_48px] items-center px-3 py-2.5 border-b border-slate-800/80 text-[11px] sm:text-xs font-mono text-slate-400">
                <span>Token / CA</span>
                <span className={`text-right ${windowFilter === '5m' ? 'text-emerald-400' : ''}`}>5p</span>
                <span className={`text-right ${windowFilter === '1h' ? 'text-emerald-400' : ''}`}>1h</span>
                <span className={`text-right ${windowFilter === '6h' ? 'text-emerald-400' : ''}`}>6h</span>
                <span className={`text-right ${windowFilter === '24h' ? 'text-emerald-400' : ''}`}>24h</span>
                <span className={`text-right ${windowFilter === '7d' || windowFilter === 'ALL' ? 'text-emerald-400' : ''}`}>7d</span>
              </div>

              <div className="divide-y divide-slate-800/70">
                {filtered.map((item) => {
                  const numCls = (val: number, col: WindowFilter) => {
                    if (val <= 0) return 'text-slate-600';
                    if (windowFilter === col || (windowFilter === 'ALL' && col === '7d')) {
                      return 'text-emerald-400 font-semibold';
                    }
                    return 'text-slate-100 font-medium';
                  };
                  return (
                    <div
                      key={item.mint}
                      onClick={() => onInspectMint(item.mint)}
                      className="grid grid-cols-[minmax(0,1fr)_28px_28px_28px_32px_32px] sm:grid-cols-[minmax(0,1fr)_44px_44px_44px_48px_48px] items-center px-3 py-2.5 hover:bg-slate-800/40 active:bg-slate-800/50 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs sm:text-sm font-semibold text-emerald-400 truncate">
                            ${item.symbol}
                          </span>
                          <span className="text-[11px] sm:text-xs font-mono text-slate-400 shrink-0">
                            {shortAddr(item.mint)}
                          </span>
                          <a
                            href={debotUrl(item.mint)}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Mở ${item.symbol} trên debot.ai`}
                            onClick={(e) => e.stopPropagation()}
                            className="p-1 -m-0.5 text-slate-400 hover:text-emerald-400 shrink-0"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums truncate">
                          MC {fmtUsd(item.mc)} · {fmtAgeMin(item.ageMin)} · {fmtRelativeTime(item.lastAt)}
                        </div>
                      </div>

                      <span className={`text-right text-xs sm:text-sm font-mono tabular-nums ${numCls(item.count5m, '5m')}`}>
                        {item.count5m}
                      </span>
                      <span className={`text-right text-xs sm:text-sm font-mono tabular-nums ${numCls(item.count1h, '1h')}`}>
                        {item.count1h}
                      </span>
                      <span className={`text-right text-xs sm:text-sm font-mono tabular-nums ${numCls(item.count6h, '6h')}`}>
                        {item.count6h}
                      </span>
                      <span className={`text-right text-xs sm:text-sm font-mono tabular-nums ${numCls(item.count24h, '24h')}`}>
                        {item.count24h}
                      </span>
                      <span className={`text-right text-xs sm:text-sm font-mono tabular-nums ${numCls(item.count7d, '7d')}`}>
                        {item.count7d}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
