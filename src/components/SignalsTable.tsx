import { useMemo, useState } from 'react';
import { ExternalLink, RefreshCw, Search } from 'lucide-react';
import type {
  DiscoverCandidate,
  RecentEvaluation,
  RevivalCandidate,
  WallSignalRecord,
} from '../types/wall';
import {
  assessMainFlow,
  debotUrl,
  fmtAgeMin,
  fmtPct,
  fmtRelativeTime,
  fmtTimeRemaining,
  fmtUsd,
  mainDexLabel,
  revivalStageMeta,
  shortAddr,
  statusMeta,
} from '../utils/format';

interface SignalsTableProps {
  signals: WallSignalRecord[];
  gapSaved?: WallSignalRecord[];
  revivals?: RevivalCandidate[];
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

type StatusFilter = 'ALL' | 'SIGNAL' | 'WATCH' | 'GAP' | 'REVIVAL' | 'CLOSED' | 'RECENT';
type FeedFilter = 'ALL' | 'WALL_DEX' | 'PUMPSWAP' | 'RAYDIUM' | 'DEX_PAID' | 'BOOST' | 'PUMP_KEY';

function formatDexTags(item: {
  dexPaid?: boolean;
  dexAd?: boolean;
  dexBar?: boolean;
  boostAmount?: number;
  dexCto?: boolean;
  pumpGraduated?: boolean;
}): Array<{ text: string; cls: string }> {
  const out: Array<{ text: string; cls: string }> = [];
  if (item.dexPaid) out.push({ text: 'Dex Paid', cls: 'text-emerald-400' });
  if ((item.boostAmount ?? 0) > 0) out.push({ text: `Boost x${item.boostAmount}`, cls: 'text-amber-300' });
  if (item.dexBar) out.push({ text: 'Dex Bar', cls: 'text-sky-300' });
  else if (item.dexAd) out.push({ text: 'Dex AD', cls: 'text-sky-300' });
  if (item.dexCto) out.push({ text: 'CTO', cls: 'text-violet-300' });
  if (item.pumpGraduated) out.push({ text: 'Pump Grad', cls: 'text-slate-300' });
  return out;
}

export function SignalsTable({
  signals,
  gapSaved = [],
  revivals = [],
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
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('ALL');
  const [query, setQuery] = useState('');
  const [showAllFeed, setShowAllFeed] = useState(false);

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

  const filteredGap = useMemo(() => {
    const q = query.trim().toLowerCase();
    return gapSaved.filter((s) => {
      if (!q) return true;
      return s.symbol.toLowerCase().includes(q) || s.mint.toLowerCase().includes(q);
    });
  }, [gapSaved, query]);

  const filteredRevivals = useMemo(() => {
    const q = query.trim().toLowerCase();
    return revivals.filter((r) => {
      if (!q) return true;
      return r.symbol.toLowerCase().includes(q) || r.mint.toLowerCase().includes(q);
    });
  }, [revivals, query]);

  const filteredRecent = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recentEvaluations.filter((item) => {
      if (!q) return true;
      return item.symbol.toLowerCase().includes(q) || item.mint.toLowerCase().includes(q);
    });
  }, [recentEvaluations, query]);

  const filteredFeed = useMemo(() => {
    return discoverItems.filter((item) => {
      if (feedFilter === 'WALL_DEX') return item.directMeteora || Boolean(item.hasRaydiumClmm);
      if (feedFilter === 'PUMPSWAP') return /pumpswap/i.test(item.dex);
      if (feedFilter === 'RAYDIUM') return /raydium/i.test(item.dex) || Boolean(item.hasRaydiumClmm);
      if (feedFilter === 'DEX_PAID') return Boolean(item.dexPaid || item.dexAd || item.dexBar || item.dexCto);
      if (feedFilter === 'BOOST') return (item.boostAmount ?? 0) > 0;
      if (feedFilter === 'PUMP_KEY') return Boolean(item.pumpGraduated);
      return true;
    });
  }, [discoverItems, feedFilter]);

  const mobileFeedSlice = showAllFeed ? filteredFeed : filteredFeed.slice(0, 8);

  return (
    <div className="space-y-5 md:space-y-8">
      {/* Signals & Recent Evaluations Section */}
      <section className="border border-slate-800/80 bg-slate-900/60 rounded-lg overflow-hidden">
        <div className="p-3.5 sm:p-5 border-b border-slate-800/80 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm sm:text-base font-semibold text-slate-100">Tín hiệu tường xả</h2>
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              {filter === 'RECENT'
                ? `${filteredRecent.length} / ${recentEvaluations.length} CA`
                : filter === 'GAP'
                  ? `${filteredGap.length} / ${gapSaved.length} ca (lưu 3 ngày)`
                  : filter === 'REVIVAL'
                    ? `${filteredRevivals.length} / ${revivals.length} ca (0 credit)`
                    : `${filtered.length} / ${signals.length} kèo`}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg overflow-x-auto no-scrollbar">
              {(
                [
                  ['ALL', 'Tất cả'],
                  ['SIGNAL', 'SIGNAL'],
                  ['WATCH', 'WATCH'],
                  ['GAP', `Có Gap (${gapSaved.length})`],
                  ['REVIVAL', `Hồi sinh (${revivals.length})`],
                  ['CLOSED', 'Đã đóng'],
                  ['RECENT', `Vừa quét (${recentEvaluations.length})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filter === key
                      ? 'bg-slate-800 text-slate-50'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-52">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Lọc symbol hoặc CA..."
                className="w-full pl-9 pr-3 py-2 text-base sm:text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
        </div>

        {filter === 'GAP' ? (
          filteredGap.length === 0 ? (
            <div className="p-6 sm:p-10 text-center">
              <p className="text-sm text-slate-300 font-medium">
                {gapSaved.length === 0
                  ? 'Chưa có ca nào có khoảng Gap được lưu'
                  : 'Không có ca có Gap nào khớp từ khóa'}
              </p>
              <p className="text-xs text-slate-400 mt-1.5 max-w-lg mx-auto">
                Mọi token quét ra tường bán có khoảng Gap (kể cả SKIP như $Max) sẽ tự động lưu tại đây và hết hạn sau 3 ngày.
              </p>
              {heliusReady && (
                <button
                  type="button"
                  disabled={scanning}
                  onClick={onTriggerScan}
                  className="mt-4 min-h-[42px] px-4 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-md transition-colors cursor-pointer"
                >
                  {scanning ? 'Đang quét...' : 'Chạy vòng quét ngay'}
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile Saved Gap Cards */}
              <div className="md:hidden divide-y divide-slate-800/70">
                {filteredGap.map((item) => {
                  const meta = statusMeta(item.status);
                  const detail = item.fails?.length
                    ? item.fails.join('; ')
                    : item.reason || (item.status === 'SKIP' ? 'Có tường & khoảng Gap' : 'Đạt ngưỡng lọc');
                  const tags = item.market ? formatDexTags(item.market) : [];
                  return (
                    <div
                      key={item.mint}
                      onClick={() => onSelectSignal(item)}
                      className="p-3.5 space-y-2 active:bg-slate-800/40 cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-100 truncate">
                              ${item.symbol}
                            </span>
                            <span className={`text-xs font-mono font-medium ${meta.textClass}`}>
                              {meta.label}
                            </span>
                          </div>
                          <div className="text-xs font-mono text-slate-400 mt-0.5">
                            {shortAddr(item.mint)}
                          </div>
                        </div>
                        <div className="text-right font-mono tabular-nums shrink-0">
                          <div className="text-xs font-semibold text-slate-100">
                            Điểm {item.score}
                          </div>
                          <div className="text-[11px] text-amber-300/90">
                            {fmtTimeRemaining(item.expiresAt)}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-slate-300 tabular-nums">
                        <span className="text-emerald-300 font-semibold">
                          Gap {item.wall?.gapPct != null ? `+${item.wall.gapPct.toFixed(0)}%` : '—'}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span>
                          Tường {item.wall?.wallPct != null ? `${item.wall.wallPct.toFixed(1)}%` : '—'}
                        </span>
                        {item.wall?.dexType && (
                          <>
                            <span className="text-slate-600">·</span>
                            <span className="text-emerald-400">
                              {item.wall.dexType === 'raydium-clmm' ? 'CLMM' : 'DLMM'}
                            </span>
                          </>
                        )}
                        <span className="text-slate-600">·</span>
                        <span>
                          {fmtUsd(item.market?.mc)} / {fmtUsd(item.market?.liqUsd)}
                        </span>
                      </div>

                      {item.market && (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-slate-300 tabular-nums">
                          <span>Pool chính: {mainDexLabel(item.market.mainDex)}</span>
                          <span className="text-slate-600">·</span>
                          <span>
                            Vol {item.market.vol5m != null ? `5p ${fmtUsd(item.market.vol5m)} / ` : ''}1h{' '}
                            {fmtUsd(item.market.vol1h)}
                          </span>
                          <span className="text-slate-600">·</span>
                          {(() => {
                            const flow = assessMainFlow(item.market);
                            const color =
                              flow.short === 'Tiền khỏe'
                                ? 'text-emerald-300'
                                : flow.short === 'Tiền yếu'
                                  ? 'text-rose-300'
                                  : 'text-amber-200';
                            return <span className={color}>{flow.short}</span>;
                          })()}
                        </div>
                      )}

                      {tags.length > 0 && (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono">
                          {tags.map((tag, idx) => (
                            <span key={tag.text} className={tag.cls}>
                              {idx > 0 ? `· ${tag.text}` : tag.text}
                            </span>
                          ))}
                        </div>
                      )}

                      <p className="text-xs text-slate-300 leading-relaxed">{detail}</p>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <a
                          href={debotUrl(item.mint)}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-mono text-emerald-400 hover:text-emerald-300 underline underline-offset-2"
                        >
                          <span>Mở debot.ai</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectSignal(item);
                            }}
                            className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium text-slate-200 border border-slate-700 hover:border-slate-500 rounded-md cursor-pointer"
                          >
                            Chi tiết
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onInspectMint(item.mint);
                            }}
                            className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-emerald-300 border border-emerald-500/40 rounded-md hover:border-emerald-400 cursor-pointer"
                          >
                            Phân tích CA
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Saved Gap Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800/80 text-xs text-slate-400">
                      <th className="py-3 px-4 font-medium">Token</th>
                      <th className="py-3 px-3 font-medium">Trạng thái</th>
                      <th className="py-3 px-3 font-medium text-right">Điểm</th>
                      <th className="py-3 px-3 font-medium text-right">Gap / Tường</th>
                      <th className="py-3 px-3 font-medium text-right">MC / LP</th>
                      <th className="py-3 px-3 font-medium">Ghi chú / Lý do</th>
                      <th className="py-3 px-3 font-medium text-right">Lưu còn</th>
                      <th className="py-3 px-4 font-medium text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-xs">
                    {filteredGap.map((item) => {
                      const meta = statusMeta(item.status);
                      const detail = item.fails?.length
                        ? item.fails.join('; ')
                        : item.reason || (item.status === 'SKIP' ? 'Có tường & khoảng Gap' : 'Đạt ngưỡng lọc');
                      const tags = item.market ? formatDexTags(item.market) : [];
                      return (
                        <tr
                          key={item.mint}
                          onClick={() => onSelectSignal(item)}
                          className="hover:bg-slate-800/40 transition-colors cursor-pointer"
                        >
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-100">${item.symbol}</div>
                            <div className="font-mono text-slate-400 mt-0.5">{shortAddr(item.mint)}</div>
                            {tags.length > 0 && (
                              <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] font-mono mt-0.5">
                                {tags.map((tag, idx) => (
                                  <span key={tag.text} className={tag.cls}>
                                    {idx > 0 ? `· ${tag.text}` : tag.text}
                                  </span>
                                ))}
                              </div>
                            )}
                            <a
                              href={debotUrl(item.mint)}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400 hover:text-emerald-300 underline underline-offset-2 mt-0.5"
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
                          <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            <span className="text-emerald-300 font-semibold">
                              {item.wall?.gapPct != null ? `+${item.wall.gapPct.toFixed(0)}%` : '—'}
                            </span>
                            <span className="text-slate-600 mx-1">/</span>
                            <span className="text-slate-300">
                              {item.wall?.wallPct != null ? `${item.wall.wallPct.toFixed(1)}%` : '—'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-slate-300 tabular-nums whitespace-nowrap">
                            {fmtUsd(item.market?.mc)} / {fmtUsd(item.market?.liqUsd)}
                          </td>
                          <td className="py-3 px-3 text-slate-300 max-w-xs">{detail}</td>
                          <td className="py-3 px-3 text-right font-mono text-amber-300/90 tabular-nums whitespace-nowrap">
                            {fmtTimeRemaining(item.expiresAt)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onInspectMint(item.mint);
                              }}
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
            </>
          )
        ) : filter === 'REVIVAL' ? (
          filteredRevivals.length === 0 ? (
            <div className="p-6 sm:p-10 text-center">
              <p className="text-sm text-slate-300 font-medium">
                {revivals.length === 0
                  ? 'Chưa có coin cũ hồi sinh đạt ngưỡng gia tốc volume'
                  : 'Không có ca hồi sinh nào khớp từ khóa'}
              </p>
              <p className="text-xs text-slate-400 mt-1.5 max-w-lg mx-auto">
                Nhánh phụ chạy miễn phí trên dữ liệu DexScreener (0 credit Helius, 0 ghi Supabase): tự bắt coin tuổi 1–30 ngày, LP ≥ $10K có CTO / Dex Paid / Boost hoặc gia tốc Vol 5p so với trung bình 24h.
              </p>
              <button
                type="button"
                disabled={discoverLoading}
                onClick={onRefreshDiscover}
                className="mt-4 min-h-[40px] px-4 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-md transition-colors cursor-pointer"
              >
                {discoverLoading ? 'Đang tải feed...' : 'Làm mới dữ liệu DexScreener'}
              </button>
            </div>
          ) : (
            <>
              <div className="px-3.5 sm:px-5 py-2 border-b border-slate-800/70 bg-slate-950/40 text-[11px] text-slate-400">
                Nhánh phụ độc lập với tường Meteora (0 credit Helius): bắt coin cũ (1–30 ngày) đang tăng tốc volume 5p/1h so với TB 24h. Coin có Boost trả phí dễ có bẫy xả ngược — luôn kiểm tra ví top và giữ SL chặt.
              </div>

              {/* Mobile Revival Cards */}
              <div className="md:hidden divide-y divide-slate-800/70">
                {filteredRevivals.map((item) => {
                  const stage = revivalStageMeta(item.stage);
                  const tags = formatDexTags(item);
                  return (
                    <div key={item.mint} className="p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-slate-100 truncate">
                              ${item.symbol}
                            </span>
                            <span className={`text-[11px] font-mono px-1.5 py-0.5 rounded border ${stage.badgeClass}`}>
                              {stage.label}
                            </span>
                          </div>
                          <div className="text-xs font-mono text-slate-400 mt-0.5">
                            {shortAddr(item.mint)} · {fmtAgeMin(item.ageMin)} · {mainDexLabel(item.mainDex)}
                          </div>
                        </div>
                        <div className="text-right font-mono tabular-nums shrink-0">
                          <div className="text-xs font-semibold text-slate-100">
                            Điểm {item.score}
                          </div>
                          <div
                            className={`text-[11px] ${
                              item.gainSinceSeenPct > 0
                                ? 'text-emerald-300'
                                : item.gainSinceSeenPct < 0
                                  ? 'text-rose-300'
                                  : 'text-slate-400'
                            }`}
                          >
                            Từ bắt {fmtPct(item.gainSinceSeenPct, true)}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-slate-300 tabular-nums">
                        <span>{fmtUsd(item.mc)} / {fmtUsd(item.liqUsd)}</span>
                        <span className="text-slate-600">·</span>
                        <span className="text-emerald-300">
                          Vol 5p {item.m5VsBaseline != null ? `x${item.m5VsBaseline.toFixed(1)}` : '—'} TB 24h
                        </span>
                        {item.hourlyExpansion != null && (
                          <>
                            <span className="text-slate-600">·</span>
                            <span>1h x{item.hourlyExpansion.toFixed(1)}</span>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono text-slate-300 tabular-nums">
                        <span>5p {fmtUsd(item.vol5m)} / 1h {fmtUsd(item.vol1h)} / 24h {fmtUsd(item.vol24h)}</span>
                        <span className="text-slate-600">·</span>
                        <span>B/S 5p {item.buys5m}/{item.sells5m}</span>
                        <span className="text-slate-600">·</span>
                        <span className={item.chg1h >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                          {fmtPct(item.chg5m, true)} / {fmtPct(item.chg1h, true)}
                        </span>
                      </div>

                      {tags.length > 0 && (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono">
                          {tags.map((tag, idx) => (
                            <span key={tag.text} className={tag.cls}>
                              {idx > 0 ? `· ${tag.text}` : tag.text}
                            </span>
                          ))}
                          {item.hasMeteoraWallDex && (
                            <span className="text-emerald-400">· Có DLMM/CLMM</span>
                          )}
                        </div>
                      )}

                      {item.reasons.length > 0 && (
                        <p className="text-xs text-slate-300 leading-relaxed">
                          + {item.reasons.join(' · ')}
                        </p>
                      )}
                      {item.warnings.length > 0 && (
                        <p className="text-[11px] text-amber-300 leading-relaxed">
                          ! {item.warnings.join(' · ')}
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <a
                          href={debotUrl(item.mint)}
                          target="_blank"
                          rel="noreferrer"
                          className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-mono text-emerald-400 hover:text-emerald-300 underline underline-offset-2"
                        >
                          <span>Mở debot.ai</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-mono text-slate-500">
                            {fmtRelativeTime(item.firstSeenAt)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onInspectMint(item.mint)}
                            className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-emerald-300 border border-emerald-500/40 rounded-md hover:border-emerald-400 cursor-pointer"
                          >
                            Phân tích CA
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Revival Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800/80 text-xs text-slate-400">
                      <th className="py-3 px-4 font-medium">Token</th>
                      <th className="py-3 px-3 font-medium">Giai đoạn</th>
                      <th className="py-3 px-3 font-medium text-right">Điểm</th>
                      <th className="py-3 px-3 font-medium text-right">Gia tốc Vol</th>
                      <th className="py-3 px-3 font-medium text-right">B/S 5p &amp; Giá</th>
                      <th className="py-3 px-3 font-medium text-right">MC / LP</th>
                      <th className="py-3 px-3 font-medium">Tín hiệu &amp; Cảnh báo</th>
                      <th className="py-3 px-3 font-medium text-right">Từ lúc bắt</th>
                      <th className="py-3 px-4 font-medium text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-xs">
                    {filteredRevivals.map((item) => {
                      const stage = revivalStageMeta(item.stage);
                      const tags = formatDexTags(item);
                      return (
                        <tr key={item.mint} className="hover:bg-slate-800/40 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-100">${item.symbol}</div>
                            <div className="font-mono text-slate-400 mt-0.5">
                              {shortAddr(item.mint)} · {fmtAgeMin(item.ageMin)}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">{mainDexLabel(item.mainDex)}</div>
                            {tags.length > 0 && (
                              <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] font-mono mt-0.5">
                                {tags.map((tag, idx) => (
                                  <span key={tag.text} className={tag.cls}>
                                    {idx > 0 ? `· ${tag.text}` : tag.text}
                                  </span>
                                ))}
                              </div>
                            )}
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
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span className={`font-mono text-[11px] px-2 py-0.5 rounded border ${stage.badgeClass}`}>
                              {stage.label}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-slate-100 font-semibold tabular-nums">
                            {item.score}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            <div className="text-emerald-300">
                              5p {item.m5VsBaseline != null ? `x${item.m5VsBaseline.toFixed(1)}` : '—'}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              1h {item.hourlyExpansion != null ? `x${item.hourlyExpansion.toFixed(1)}` : '—'}
                              {item.m5Share1h != null ? ` · ${Math.round(item.m5Share1h * 100)}%` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            <div className="text-slate-200">{item.buys5m}/{item.sells5m}</div>
                            <div className={`text-[11px] ${item.chg1h >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                              {fmtPct(item.chg5m, true)} / {fmtPct(item.chg1h, true)}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-slate-300 tabular-nums whitespace-nowrap">
                            <div>{fmtUsd(item.mc)} / {fmtUsd(item.liqUsd)}</div>
                            <div className="text-[11px] text-slate-500">
                              {fmtUsd(item.vol1h)}/1h · {fmtUsd(item.vol24h)}/24h
                            </div>
                          </td>
                          <td className="py-3 px-3 max-w-xs space-y-1">
                            {item.reasons.length > 0 && (
                              <div className="text-slate-300">+ {item.reasons.join(' · ')}</div>
                            )}
                            {item.warnings.length > 0 && (
                              <div className="text-[11px] text-amber-300">! {item.warnings.join(' · ')}</div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            <div
                              className={
                                item.gainSinceSeenPct > 0
                                  ? 'text-emerald-300 font-semibold'
                                  : item.gainSinceSeenPct < 0
                                    ? 'text-rose-300'
                                    : 'text-slate-400'
                              }
                            >
                              {fmtPct(item.gainSinceSeenPct, true)}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {fmtRelativeTime(item.firstSeenAt)}
                            </div>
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
            </>
          )
        ) : filter === 'RECENT' ? (
          filteredRecent.length === 0 ? (
            <div className="p-6 sm:p-10 text-center">
              <p className="text-sm text-slate-300 font-medium">
                {recentEvaluations.length === 0
                  ? 'Chưa có lịch sử quét trong RAM phiên này'
                  : 'Không có CA vừa quét nào khớp từ khóa'}
              </p>
              <p className="text-xs text-slate-400 mt-1.5 max-w-lg mx-auto">
                Lưu tối đa 30 token vừa kiểm tra trong RAM để anh xem lý do bị SKIP hoặc đạt ngưỡng.
              </p>
              {heliusReady && (
                <button
                  type="button"
                  disabled={scanning}
                  onClick={onTriggerScan}
                  className="mt-4 min-h-[42px] px-4 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-md transition-colors cursor-pointer"
                >
                  {scanning ? 'Đang quét...' : 'Chạy vòng quét ngay'}
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile Recent Cards */}
              <div className="md:hidden divide-y divide-slate-800/70">
                {filteredRecent.map((item) => {
                  const meta = statusMeta(item.status);
                  const detail = item.fails?.length
                    ? item.fails.join('; ')
                    : item.reason || (item.status === 'SKIP' ? 'Không đạt điều kiện' : 'Đạt ngưỡng lọc');
                  return (
                    <div key={item.mint} className="p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-100 truncate">
                              ${item.symbol}
                            </span>
                            <span className={`text-xs font-mono font-medium ${meta.textClass}`}>
                              {meta.label}
                            </span>
                          </div>
                          <div className="text-xs font-mono text-slate-400 mt-0.5">
                            {shortAddr(item.mint)}
                          </div>
                        </div>
                        <div className="text-right font-mono tabular-nums shrink-0">
                          <div className="text-xs font-semibold text-slate-100">
                            Điểm {item.score}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {fmtRelativeTime(item.at)}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-slate-300 tabular-nums">
                        <span>
                          Gap {item.gapPct != null ? `+${item.gapPct.toFixed(0)}%` : '—'}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span>
                          Tường {item.wallPct != null ? `${item.wallPct.toFixed(1)}%` : '—'}
                        </span>
                        {item.dexType && (
                          <>
                            <span className="text-slate-600">·</span>
                            <span className="text-emerald-400">
                              {item.dexType === 'raydium-clmm' ? 'CLMM' : 'DLMM'}
                            </span>
                          </>
                        )}
                        <span className="text-slate-600">·</span>
                        <span>
                          {item.mc != null ? fmtUsd(item.mc) : '—'} / {item.liqUsd != null ? fmtUsd(item.liqUsd) : '—'}
                        </span>
                      </div>

                      {formatDexTags(item).length > 0 && (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono">
                          {formatDexTags(item).map((tag, idx) => (
                            <span key={tag.text} className={tag.cls}>
                              {idx > 0 ? `· ${tag.text}` : tag.text}
                            </span>
                          ))}
                        </div>
                      )}

                      <p className="text-xs text-slate-300 leading-relaxed">{detail}</p>

                      <div className="flex items-center justify-between pt-1">
                        <a
                          href={debotUrl(item.mint)}
                          target="_blank"
                          rel="noreferrer"
                          className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-mono text-emerald-400 hover:text-emerald-300 underline underline-offset-2"
                        >
                          <span>Mở debot.ai</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => onInspectMint(item.mint)}
                          className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-emerald-300 border border-emerald-500/40 rounded-md hover:border-emerald-400 cursor-pointer"
                        >
                          Phân tích CA
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Recent Table */}
              <div className="hidden md:block overflow-x-auto">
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
            </>
          )
        ) : filtered.length === 0 ? (
          <div className="p-6 sm:p-10 text-center">
            <p className="text-sm text-slate-300 font-medium">
              {signals.length === 0
                ? 'Chưa có kèo nào đạt ngưỡng trong phiên hiện tại'
                : 'Không có tín hiệu khớp với bộ lọc hiện tại'}
            </p>
            <p className="text-xs text-slate-400 mt-1.5 max-w-lg mx-auto">
              {heliusReady
                ? 'Bấm tab Vừa quét ở trên để xem bot vừa lọc những CA nào, hoặc bấm Kiểm tra ở thanh dưới để dán CA từ DeBot.'
                : 'Chưa cấu hình HELIUS_RPC_URL trên server. Bạn vẫn có thể xem feed GeckoTerminal bên dưới.'}
            </p>
            {heliusReady && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  disabled={scanning}
                  onClick={onTriggerScan}
                  className="min-h-[40px] px-4 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-md transition-colors cursor-pointer"
                >
                  {scanning ? 'Đang quét...' : 'Chạy vòng quét ngay'}
                </button>
                {gapSaved.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilter('GAP')}
                    className="min-h-[40px] px-4 py-2 text-xs font-medium border border-emerald-500/40 hover:border-emerald-400 text-emerald-300 rounded-md transition-colors cursor-pointer"
                  >
                    Xem {gapSaved.length} ca có Gap (3 ngày)
                  </button>
                )}
                {recentEvaluations.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilter('RECENT')}
                    className="min-h-[40px] px-4 py-2 text-xs font-medium border border-slate-700 hover:border-slate-500 text-slate-200 rounded-md transition-colors cursor-pointer"
                  >
                    Xem {recentEvaluations.length} CA vừa quét
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Signals Cards */}
            <div className="md:hidden divide-y divide-slate-800/70">
              {filtered.map((s) => {
                const meta = statusMeta(s.status);
                return (
                  <div
                    key={s.mint}
                    onClick={() => onSelectSignal(s)}
                    className="p-3.5 space-y-2.5 active:bg-slate-800/40 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-100 truncate">
                            ${s.symbol}
                          </span>
                          <span className={`text-xs font-mono font-medium ${meta.textClass}`}>
                            {meta.label}
                          </span>
                        </div>
                        <div className="text-xs font-mono text-slate-400 mt-0.5">
                          {shortAddr(s.mint)}
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className="text-sm font-semibold text-emerald-300">
                          {s.wall?.gapPct != null ? `+${s.wall.gapPct.toFixed(0)}%` : '—'}
                        </div>
                        <div className="text-[11px] text-slate-400">Điểm {s.score}</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-slate-300 tabular-nums">
                      <span>Tường {s.wall?.wallPct != null ? `${s.wall.wallPct.toFixed(1)}%` : '—'}</span>
                      <span className="text-slate-600">·</span>
                      {s.plan ? (
                        <span>
                          TP <span className="text-emerald-400">+{s.plan.tpPct?.toFixed(0)}%</span> / SL{' '}
                          <span className="text-rose-400">-{s.plan.slPct}%</span> ({s.plan.rr}x)
                        </span>
                      ) : (
                        <span>Chưa có plan</span>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-xs font-mono text-slate-400 tabular-nums">
                      <span>
                        {fmtUsd(s.market?.mc)} / {fmtUsd(s.market?.liqUsd)}
                      </span>
                      <span>{fmtRelativeTime(s.updatedAt || s.at)}</span>
                    </div>

                    <div className="flex items-center justify-between pt-0.5">
                      <a
                        href={debotUrl(s.mint)}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-mono text-emerald-400 hover:text-emerald-300 underline underline-offset-2"
                      >
                        <span>Mở debot.ai</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectSignal(s);
                        }}
                        className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-emerald-300 border border-emerald-500/40 rounded-md cursor-pointer"
                      >
                        Xem tường
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Signals Table */}
            <div className="hidden md:block overflow-x-auto">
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
          </>
        )}
      </section>

      {/* Live Multi-Source Feed Discovery (GeckoTerminal + DexScreener + Raydium) */}
      <section className="border border-slate-800/80 bg-slate-900/60 rounded-lg overflow-hidden">
        <div className="p-3.5 sm:p-5 border-b border-slate-800/80 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-slate-100">
                Nguồn Solana trực tiếp
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 truncate sm:whitespace-normal">
                Meteora (DLMM API, DBC, DAMM v2) · Raydium (CLMM v3, LaunchLab) · PumpSwap · DexScreener · Vol 1h ≥ $300.
              </p>
            </div>
            <button
              type="button"
              disabled={discoverLoading}
              onClick={onRefreshDiscover}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-700 hover:border-slate-500 text-slate-200 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${discoverLoading ? 'animate-spin' : ''}`} />
              <span>{discoverLoading ? 'Đang tải...' : 'Làm mới'}</span>
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg overflow-x-auto no-scrollbar">
            {(
              [
                ['ALL', `Tất cả (${discoverItems.length})`],
                ['WALL_DEX', 'DLMM / CLMM'],
                ['PUMPSWAP', 'PumpSwap'],
                ['RAYDIUM', 'Raydium'],
                ['DEX_PAID', 'Dex Paid / Ad'],
                ['BOOST', 'Boost'],
                ['PUMP_KEY', 'Pump Key MC'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setFeedFilter(key);
                  setShowAllFeed(false);
                }}
                className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  feedFilter === key
                    ? 'bg-slate-800 text-slate-50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {discoverLoading && discoverItems.length === 0 ? (
          <div className="p-4 sm:p-6 space-y-3">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-12 bg-slate-800/50 rounded animate-pulse" />
            ))}
          </div>
        ) : filteredFeed.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {discoverItems.length === 0
              ? 'Không lấy được danh sách pool lúc này. Bấm Làm mới để thử lại.'
              : 'Không có token nào trong bộ lọc này. Hãy chọn Tất cả hoặc nới khung MC trong Cài đặt.'}
          </div>
        ) : (
          <>
            {/* Mobile Compact Feed Cards (Zero horizontal scroll!) */}
            <div className="md:hidden divide-y divide-slate-800/70">
              {mobileFeedSlice.map((item) => {
                const tags = formatDexTags(item);
                const isWallDex = item.directMeteora || item.hasRaydiumClmm;
                return (
                  <div key={`${item.mint}-${item.poolAddress}`} className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-100 truncate">
                            ${item.symbol}
                          </span>
                          <span
                            className={`text-[11px] font-mono ${
                              isWallDex ? 'text-emerald-400' : 'text-slate-400'
                            }`}
                          >
                            {item.dex}
                          </span>
                        </div>
                        <div className="text-xs font-mono text-slate-400 mt-0.5">
                          {shortAddr(item.mint)}
                        </div>
                      </div>

                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className="text-sm font-medium text-slate-100">{fmtUsd(item.mc)}</div>
                        <div
                          className={`text-[11px] ${
                            item.chg5m >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          5p {item.chg5m >= 0 ? `+${item.chg5m.toFixed(1)}%` : `${item.chg5m.toFixed(1)}%`}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono text-slate-400 tabular-nums">
                      <span>LP {fmtUsd(item.liqUsd)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Vol {fmtUsd(item.vol1h)}</span>
                      <span aria-hidden="true">·</span>
                      <span>B/S {item.bs.toFixed(2)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{fmtAgeMin(item.ageMin)}</span>
                    </div>

                    {tags.length > 0 && (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono">
                        {tags.map((tag, idx) => (
                          <span key={tag.text} className={tag.cls}>
                            {idx > 0 ? `· ${tag.text}` : tag.text}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-0.5">
                      <a
                        href={debotUrl(item.mint)}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-mono text-emerald-400 hover:text-emerald-300 underline underline-offset-2"
                      >
                        <span>Mở debot.ai</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onInspectMint(item.mint)}
                        className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-emerald-300 border border-emerald-500/40 rounded-md cursor-pointer"
                      >
                        Phân tích CA
                      </button>
                    </div>
                  </div>
                );
              })}

              {filteredFeed.length > 8 && (
                <div className="p-3 text-center">
                  <button
                    type="button"
                    onClick={() => setShowAllFeed((v) => !v)}
                    className="min-h-[40px] px-4 py-2 text-xs font-medium text-slate-300 hover:text-slate-100 border border-slate-800 rounded-md cursor-pointer"
                  >
                    {showAllFeed ? 'Thu gọn danh sách' : `Xem thêm (${filteredFeed.length - 8} token)`}
                  </button>
                </div>
              )}
            </div>

            {/* Desktop Full Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800/80 text-xs text-slate-400">
                    <th className="py-2.5 px-4 font-medium">Token & Nhãn DexScreener</th>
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
                  {filteredFeed.slice(0, 24).map((item) => {
                    const tags = formatDexTags(item);
                    const isWallDex = item.directMeteora || item.hasRaydiumClmm;
                    return (
                      <tr key={`${item.mint}-${item.poolAddress}`} className="hover:bg-slate-800/30">
                        <td className="py-2.5 px-4">
                          <div>
                            <span className="font-semibold text-slate-100">${item.symbol}</span>
                            <span className="text-slate-600 mx-1.5">·</span>
                            <span className="font-mono text-slate-400">{shortAddr(item.mint)}</span>
                          </div>
                          {tags.length > 0 && (
                            <div className="flex flex-wrap items-center gap-x-2 text-[11px] font-mono mt-0.5">
                              {tags.map((tag, idx) => (
                                <span key={tag.text} className={tag.cls}>
                                  {idx > 0 ? `· ${tag.text}` : tag.text}
                                </span>
                              ))}
                            </div>
                          )}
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
                          <span className={isWallDex ? 'text-emerald-400' : 'text-slate-400'}>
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
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
