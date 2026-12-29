import { useMemo, useState } from 'react';
import { ExternalLink, RefreshCw, Search } from 'lucide-react';
import type { DiscoverCandidate, RecentEvaluation, WallSignalRecord } from '../types/wall';
import { debotUrl, fmtAgeMin, fmtRelativeTime, fmtUsd, shortAddr, statusMeta } from '../utils/format';

interface SignalsTableProps {
  signals: WallSignalRecord[];
  recentEvaluations: RecentEvaluation[];
  discoverItems: DiscoverCandidate[];
  discoverLoading: boolean;
  heliusReady: boolean;
  onSelectSignal: (signal: WallSignalRecord) => void;
  onInspectMint: (mint: string) => void;
  onRefreshDiscover: () => void;
  onTriggerScan: () => void;
  scanning: boolean;
}

type StatusFilter = 'ALL' | 'SIGNAL' | 'WATCH' | 'CLOSED' | 'RECENT';

export function SignalsTable({
  signals,
  recentEvaluations,
  discoverItems,
  discoverLoading,
  heliusReady,
  onSelectSignal,
  onInspectMint,
  onRefreshDiscover,
  onTriggerScan,
  scanning,
}: SignalsTableProps) {
  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return signals.filter((s) => {
      if (filter === 'SIGNAL' && s.status !== 'SIGNAL') return false;
      if (filter === 'WATCH' && s.status !== 'WATCH') return false;
      if (
        filter === 'CLOSED' &&
        !['WALL_EATEN', 'WALL_PULLED', 'STOP_ZONE', 'EXPIRED'].includes(s.status)
      ) {
        return false;
      }
      if (!q) return true;
      return s.symbol.toLowerCase().includes(q) || s.mint.toLowerCase().includes(q);
    });
  }, [signals, filter, query]);

  const filteredRecent = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recentEvaluations.filter((item) => {
      if (!q) return true;
      return item.symbol.toLowerCase().includes(q) || item.mint.toLowerCase().includes(q);
    });
  }, [recentEvaluations, query]);

  return (
    <div className="space-y-8">
      {/* Signals Table Section */}
      <section className="border border-slate-800/80 bg-slate-900/60 rounded-lg overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-800/80 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-base font-semibold text-slate-100">Tín hiệu tường xả Meteora</h2>
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              {filter === 'RECENT'
                ? `${filteredRecent.length} / ${recentEvaluations.length} CA vừa quét`
                : `${filtered.length} / ${signals.length} kèo`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg overflow-x-auto">
              {(
                [
                  ['ALL', 'Tất cả'],
                  ['SIGNAL', 'SIGNAL'],
                  ['WATCH', 'WATCH'],
                  ['CLOSED', 'Đã đóng'],
                  ['RECENT', `Vừa quét (${recentEvaluations.length})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filter === key
                      ? 'bg-slate-800 text-slate-50'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Lọc symbol hoặc CA..."
                className="pl-9 pr-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 w-52"
              />
            </div>
          </div>
        </div>

        {filter === 'RECENT' ? (
          filteredRecent.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm text-slate-300 font-medium">
                {recentEvaluations.length === 0
                  ? 'Chưa có lịch sử quét trong RAM phiên này'
                  : 'Không có CA vừa quét nào khớp từ khóa'}
              </p>
              <p className="text-xs text-slate-400 mt-1.5 max-w-lg mx-auto">
                Danh sách này lưu tối đa 30 token hệ thống vừa kiểm tra trong RAM (không tốn bộ nhớ Supabase) để bạn xem lý do bị SKIP hoặc đạt ngưỡng.
              </p>
              {heliusReady && (
                <button
                  type="button"
                  disabled={scanning}
                  onClick={onTriggerScan}
                  className="mt-4 px-4 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-md transition-colors cursor-pointer"
                >
                  {scanning ? 'Đang quét thị trường...' : 'Chạy vòng quét ngay'}
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800/80 text-xs text-slate-400">
                    <th className="py-3 px-4 font-medium">Token</th>
                    <th className="py-3 px-3 font-medium">Kết quả</th>
                    <th className="py-3 px-3 font-medium text-right">Điểm</th>
                    <th className="py-3 px-3 font-medium text-right">Gap / Tường</th>
                    <th className="py-3 px-3 font-medium text-right">MC / LP</th>
                    <th className="py-3 px-3 font-medium">Lý do / Điều kiện chưa đạt</th>
                    <th className="py-3 px-3 font-medium text-right">Quét lúc</th>
                    <th className="py-3 px-4 font-medium text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-xs">
                  {filteredRecent.map((item) => {
                    const meta = statusMeta(item.status);
                    const detail = item.fails?.length
                      ? item.fails.join('; ')
                      : item.reason || (item.status === 'SKIP' ? 'Không đạt điều kiện' : 'Đạt ngưỡng lọc');
                    return (
                      <tr key={item.mint} className="hover:bg-slate-800/40 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-100">${item.symbol}</div>
                          <div className="font-mono text-slate-400 mt-0.5">{shortAddr(item.mint)}</div>
                          <a
                            href={debotUrl(item.mint)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400 hover:text-emerald-300 underline underline-offset-2 mt-1"
                          >
                            <span>Mở debot.ai</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className={`font-mono font-medium ${meta.textClass}`}>{meta.label}</span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-slate-100 tabular-nums">
                          {item.score}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-slate-300 tabular-nums whitespace-nowrap">
                          {item.gapPct != null ? `+${item.gapPct.toFixed(0)}%` : '—'}
                          <span className="text-slate-600 mx-1">/</span>
                          {item.wallPct != null ? `${item.wallPct.toFixed(1)}%` : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-slate-300 tabular-nums whitespace-nowrap">
                          {item.mc != null || item.liqUsd != null
                            ? `${fmtUsd(item.mc ?? 0)} / ${fmtUsd(item.liqUsd ?? 0)}`
                            : '—'}
                        </td>
                        <td className="py-3 px-3 text-slate-300 max-w-xs">{detail}</td>
                        <td className="py-3 px-3 text-right font-mono text-slate-400 tabular-nums whitespace-nowrap">
                          {fmtRelativeTime(item.at)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onInspectMint(item.mint)}
                            className="text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer"
                          >
                            Phân tích CA
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-300 font-medium">
              {signals.length === 0
                ? 'Chưa có kèo nào đạt ngưỡng trong phiên hiện tại'
                : 'Không có tín hiệu khớp với bộ lọc hiện tại'}
            </p>
            <p className="text-xs text-slate-400 mt-1.5 max-w-lg mx-auto">
              {heliusReady
                ? 'Hệ thống đang tự động quét GeckoTerminal và đọc bin Meteora DLMM theo chu kỳ. Bạn có thể bấm quét ngay, xem tab Vừa quét hoặc chọn một token bên dưới để kiểm tra sâu.'
                : 'Chưa cấu hình HELIUS_RPC_URL trên server. Bạn vẫn có thể xem feed GeckoTerminal bên dưới và nạp Helius RPC khi deploy Render để đọc bin on-chain.'}
            </p>
            {heliusReady && (
              <button
                type="button"
                disabled={scanning}
                onClick={onTriggerScan}
                className="mt-4 px-4 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-md transition-colors cursor-pointer"
              >
                {scanning ? 'Đang quét thị trường...' : 'Chạy vòng quét ngay'}
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs text-slate-400">
                  <th className="py-3 px-4 font-medium">Token</th>
                  <th className="py-3 px-3 font-medium">Trạng thái</th>
                  <th className="py-3 px-3 font-medium text-right">Điểm</th>
                  <th className="py-3 px-3 font-medium text-right">Gap mép</th>
                  <th className="py-3 px-3 font-medium text-right">Tường (% Sup)</th>
                  <th className="py-3 px-3 font-medium text-right">TP / SL (RR)</th>
                  <th className="py-3 px-3 font-medium text-right">MC / LP</th>
                  <th className="py-3 px-3 font-medium text-right">Cập nhật</th>
                  <th className="py-3 px-4 font-medium text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-xs">
                {filtered.map((s) => {
                  const meta = statusMeta(s.status);
                  return (
                    <tr
                      key={s.mint}
                      onClick={() => onSelectSignal(s)}
                      className="hover:bg-slate-800/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-100">${s.symbol}</div>
                        <div className="font-mono text-slate-400 mt-0.5">{shortAddr(s.mint)}</div>
                        <a
                          href={debotUrl(s.mint)}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400 hover:text-emerald-300 underline underline-offset-2 mt-1"
                        >
                          <span>Mở debot.ai</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`font-mono font-medium ${meta.textClass}`}>{meta.label}</span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-100 tabular-nums">
                        {s.score}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-emerald-300 tabular-nums">
                        {s.wall?.gapPct != null ? `+${s.wall.gapPct.toFixed(0)}%` : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-200 tabular-nums">
                        {s.wall?.wallPct != null ? `${s.wall.wallPct.toFixed(1)}%` : '—'}
                        {s.wall?.wallValueQuote != null && (
                          <span className="text-slate-400 ml-1">
                            ({s.wall.wallValueQuote.toFixed(1)} {s.wall.quoteSymbol || ''})
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {s.plan ? (
                          <span>
                            <span className="text-emerald-400">+{s.plan.tpPct?.toFixed(0)}%</span>
                            <span className="text-slate-600 mx-1">/</span>
                            <span className="text-rose-400">-{s.plan.slPct}%</span>
                            <span className="text-amber-300 ml-1.5">({s.plan.rr}x)</span>
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-300 tabular-nums whitespace-nowrap">
                        {fmtUsd(s.market?.mc)} / {fmtUsd(s.market?.liqUsd)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-400 tabular-nums whitespace-nowrap">
                        {fmtRelativeTime(s.updatedAt || s.at)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectSignal(s);
                          }}
                          className="text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer"
                        >
                          Xem tường
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Live GeckoTerminal Feed Discovery */}
      <section className="border border-slate-800/80 bg-slate-900/60 rounded-lg overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Nguồn phát hiện Solana trực tiếp (GeckoTerminal Free)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Tổng hợp pool Meteora DLMM trực tiếp cùng new_pools và trending_pools trên Solana. Ưu tiên pool DLMM để kiểm tra tường xả on-chain.
            </p>
          </div>
          <button
            type="button"
            disabled={discoverLoading}
            onClick={onRefreshDiscover}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border border-slate-700 hover:border-slate-500 text-slate-200 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${discoverLoading ? 'animate-spin' : ''}`} />
            <span>{discoverLoading ? 'Đang tải...' : 'Làm mới Feed'}</span>
          </button>
        </div>

        {discoverLoading && discoverItems.length === 0 ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-9 bg-slate-800/50 rounded animate-pulse" />
            ))}
          </div>
        ) : discoverItems.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Không lấy được danh sách pool từ GeckoTerminal lúc này. Bấm Làm mới Feed để thử lại.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs text-slate-400">
                  <th className="py-2.5 px-4 font-medium">Token</th>
                  <th className="py-2.5 px-3 font-medium">DEX</th>
                  <th className="py-2.5 px-3 font-medium text-right">MC</th>
                  <th className="py-2.5 px-3 font-medium text-right">LP</th>
                  <th className="py-2.5 px-3 font-medium text-right">Vol 1h</th>
                  <th className="py-2.5 px-3 font-medium text-right">B/S 1h</th>
                  <th className="py-2.5 px-3 font-medium text-right">5p</th>
                  <th className="py-2.5 px-3 font-medium text-right">Tuổi</th>
                  <th className="py-2.5 px-4 font-medium text-right">Kiểm tra</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-xs">
                {discoverItems.slice(0, 18).map((item) => (
                  <tr key={`${item.mint}-${item.poolAddress}`} className="hover:bg-slate-800/30">
                    <td className="py-2.5 px-4">
                      <div>
                        <span className="font-semibold text-slate-100">${item.symbol}</span>
                        <span className="text-slate-600 mx-1.5">·</span>
                        <span className="font-mono text-slate-400">{shortAddr(item.mint)}</span>
                      </div>
                      <a
                        href={debotUrl(item.mint)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400 hover:text-emerald-300 underline underline-offset-2 mt-0.5"
                      >
                        <span>Mở debot.ai</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </td>
                    <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                      <span className={item.directMeteora ? 'text-emerald-400' : 'text-slate-400'}>
                        {item.dex}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-200 tabular-nums">
                      {fmtUsd(item.mc)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-200 tabular-nums">
                      {fmtUsd(item.liqUsd)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-200 tabular-nums">
                      {fmtUsd(item.vol1h)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-200 tabular-nums">
                      {item.bs.toFixed(2)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                        item.chg5m >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {item.chg5m >= 0 ? `+${item.chg5m.toFixed(1)}%` : `${item.chg5m.toFixed(1)}%`}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-400 tabular-nums">
                      {fmtAgeMin(item.ageMin)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onInspectMint(item.mint)}
                        className="text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer"
                      >
                        Phân tích CA
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
