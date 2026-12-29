import { ExternalLink } from 'lucide-react';
import type { WallEventRecord, WatchItem } from '../types/wall';
import { debotUrl, fmtPrice, fmtRelativeTime, shortAddr, statusMeta } from '../utils/format';

interface WatcherTimelineProps {
  watching: WatchItem[];
  events: WallEventRecord[];
  onInspectMint: (mint: string) => void;
}

export function WatcherTimeline({
  watching,
  events,
  onInspectMint,
}: WatcherTimelineProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Active Watchlist */}
      <section className="lg:col-span-5 border border-slate-800/80 bg-slate-900/60 rounded-lg overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-800/80 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-100">Kèo đang theo dõi sau báo</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Giám sát tường còn đủ thanh khoản, cảnh báo khi sát mép (NEAR_FRONT) hoặc rút tường.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-300 tabular-nums">{watching.length} / 15</span>
        </div>

        {watching.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Chưa có kèo SIGNAL nào đang theo dõi. Khi có kèo mới hoặc khôi phục từ Supabase khi khởi động, kèo sẽ hiện tại đây.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {watching.map((w) => (
              <div key={w.mint} className="p-4 hover:bg-slate-800/30 transition-colors">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onInspectMint(w.mint)}
                    className="text-sm font-semibold text-slate-100 hover:text-emerald-400 transition-colors cursor-pointer"
                  >
                    ${w.symbol}
                  </button>
                  <span className="text-xs font-mono text-slate-400 tabular-nums">
                    {fmtRelativeTime(w.since)}
                  </span>
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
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
                    Tường gốc: <span className="text-slate-200">{w.wallPct0.toFixed(1)}%</span>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-slate-500 font-mono">
                  <div className="flex items-center gap-2">
                    <span>Pool {shortAddr(w.pool)}</span>
                    <span aria-hidden="true">·</span>
                    <a
                      href={debotUrl(w.mint)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 underline underline-offset-2"
                    >
                      <span>debot.ai</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <span>{w.flags.length ? `Cờ: ${w.flags.join(', ')}` : 'Đang giám sát'}</span>
                </div>
              </div>
            ))}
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
  );
}
