import { useMemo, useState } from 'react';
import { ExternalLink, RefreshCw, Search } from 'lucide-react';
import type { RevivalCandidate, RevivalStage } from '../types/wall';
import {
  debotUrl,
  estimateSafeTradeSize,
  fmtAgeMin,
  fmtPct,
  fmtRelativeTime,
  fmtUsd,
  mainDexLabel,
  revivalStageMeta,
  shortAddr,
} from '../utils/format';

interface RevivalPanelProps {
  revivals: RevivalCandidate[];
  loading: boolean;
  onRefresh: () => void;
  onInspectMint: (mint: string) => void;
}

type StageFilter = 'ALL' | RevivalStage;

function formatRevivalTags(item: RevivalCandidate): Array<{ text: string; cls: string }> {
  const out: Array<{ text: string; cls: string }> = [];
  if (item.dexPaid) out.push({ text: 'Dex Paid', cls: 'text-emerald-400' });
  if ((item.boostAmount ?? 0) > 0) {
    out.push({ text: `Boost x${item.boostAmount}`, cls: 'text-amber-300' });
  }
  if (item.dexBar) out.push({ text: 'Dex Bar', cls: 'text-sky-300' });
  else if (item.dexAd) out.push({ text: 'Dex AD', cls: 'text-sky-300' });
  if (item.dexCto) out.push({ text: 'CTO', cls: 'text-violet-300' });
  if (item.hasMeteoraWallDex) out.push({ text: 'Có DLMM/CLMM', cls: 'text-emerald-400' });
  return out;
}

export function RevivalPanel({
  revivals,
  loading,
  onRefresh,
  onInspectMint,
}: RevivalPanelProps) {
  const [stageFilter, setStageFilter] = useState<StageFilter>('ALL');
  const [query, setQuery] = useState('');

  const counts = useMemo(() => {
    const c = { ALL: revivals.length, EARLY: 0, BASE: 0, MOMENTUM: 0, EXTENDED: 0, DUMPING: 0 };
    for (const r of revivals) c[r.stage] += 1;
    return c;
  }, [revivals]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return revivals.filter((r) => {
      if (stageFilter !== 'ALL' && r.stage !== stageFilter) return false;
      if (!q) return true;
      return r.symbol.toLowerCase().includes(q) || r.mint.toLowerCase().includes(q);
    });
  }, [revivals, stageFilter, query]);

  return (
    <section className="border border-slate-800/80 bg-slate-900/60 rounded-lg overflow-hidden">
      <div className="p-3.5 sm:p-5 border-b border-slate-800/80 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-sm sm:text-base font-semibold text-slate-100">
                Coin cũ hồi sinh (Breakout)
              </h2>
              <span className="text-xs text-slate-400 font-mono tabular-nums">
                {filtered.length} / {revivals.length} ca · 0 credit Helius
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Ưu tiên ~75% dòng tiền thật: gia tốc Vol 5p so với nhịp 1h &amp; trung vị RAM (VSM), tỉ lệ mua 5p (Buyer Dominance), số ví mua độc lập và độ nén nền giá; xúc tác trả phí chỉ chiếm tối đa 12đ. Tự cập nhật ~2,5 phút/lần, 0 credit Helius.
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onRefresh}
            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-medium border border-slate-700 hover:border-slate-500 text-slate-200 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Đang tải...' : 'Làm mới'}</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg overflow-x-auto no-scrollbar">
            {(
              [
                ['ALL', `Tất cả (${counts.ALL})`],
                ['EARLY', `Chớm bật (${counts.EARLY})`],
                ['BASE', `Tích lũy (${counts.BASE})`],
                ['MOMENTUM', `Đang chạy (${counts.MOMENTUM})`],
                ['EXTENDED', `Bay xa (${counts.EXTENDED})`],
                ['DUMPING', `Đang xả (${counts.DUMPING})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStageFilter(key)}
                className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  stageFilter === key
                    ? 'bg-slate-800 text-slate-50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-56">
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

      {revivals.length > 0 && (
        <div className="px-3.5 sm:px-5 py-2 border-b border-slate-800/70 bg-amber-500/5 text-[11px] text-amber-200/90">
          Lưu 7 ngày trên Supabase (đồng bộ mọi máy, không mất khi Render restart; tối đa 200 mã, ghi thưa 45p/lần). Khi chạm 7 ngày sẽ ưu tiên xoá 3 ngày cũ nhất để nhẹ gói Free. Coin cũ gắn Boost trả phí rất hay có bẫy xả ngược — luôn kiểm tra ví top và giữ SL chặt.
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="p-6 sm:p-10 text-center">
          <p className="text-sm text-slate-300 font-medium">
            {revivals.length === 0
              ? 'Chưa có coin cũ hồi sinh đạt ngưỡng gia tốc volume'
              : 'Không có ca hồi sinh nào khớp bộ lọc'}
          </p>
          <p className="text-xs text-slate-400 mt-1.5 max-w-lg mx-auto">
            Hệ thống tự kiểm tra lại mỗi ~2,5 phút (cùng vòng quét nền) trên nguồn DexScreener Boosts / Profiles / CTO / Ads và GeckoTerminal.
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={onRefresh}
            className="mt-4 min-h-[40px] px-4 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-md transition-colors cursor-pointer"
          >
            {loading ? 'Đang quét feed...' : 'Quét feed ngay'}
          </button>
        </div>
      ) : (
        <>
          {/* Mobile Revival Cards */}
          <div className="md:hidden divide-y divide-slate-800/70">
            {filtered.map((item) => {
              const stage = revivalStageMeta(item.stage);
              const tags = formatRevivalTags(item);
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
                    {(() => {
                      const sz = estimateSafeTradeSize(item.liqUsd);
                      return sz ? (
                        <>
                          <span className="text-slate-600">·</span>
                          <span className="text-slate-300">Size ~{fmtUsd(sz.safeUsd)}</span>
                        </>
                      ) : null;
                    })()}
                    <span className="text-slate-600">·</span>
                    <span className="text-emerald-300">
                      {item.vsm != null
                        ? `VSM x${item.vsm.toFixed(1)}`
                        : item.m5Vs1h != null
                          ? `5p/1h x${item.m5Vs1h.toFixed(1)}`
                          : item.m5VsBaseline != null
                            ? `5p x${item.m5VsBaseline.toFixed(1)} TB 24h`
                            : '—'}
                    </span>
                    {item.buyShare5m != null && (
                      <>
                        <span className="text-slate-600">·</span>
                        <span
                          className={
                            item.buyShare5m >= 0.6
                              ? 'text-emerald-300'
                              : item.buyShare5m < 0.4
                                ? 'text-rose-300'
                                : 'text-slate-300'
                          }
                        >
                          Mua {Math.round(item.buyShare5m * 100)}%
                        </span>
                      </>
                    )}
                    {item.rangeWidthPct != null && (
                      <>
                        <span className="text-slate-600">·</span>
                        <span className="text-sky-300">Nền {item.rangeWidthPct.toFixed(1)}%</span>
                      </>
                    )}
                  </div>

                  {item.smartWalletHits && item.smartWalletHits.length > 0 && (
                    <div className="text-[11px] font-mono text-emerald-300">
                      Trùng khớp: {item.smartWalletHits.map((h) => h.label).join(', ')} vừa mua
                    </div>
                  )}

                  {item.botVolumeLevel === 'BOT_LIKELY' && (
                    <div className="text-[11px] font-mono text-rose-300">
                      Cảnh báo: Nghi vol bot / đảo nhanh
                      {item.avgTradeUsd5m != null ? ` (TB ${fmtUsd(item.avgTradeUsd5m)}/lệnh)` : ''}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono text-slate-300 tabular-nums">
                    <span>5p {fmtUsd(item.vol5m)} / 1h {fmtUsd(item.vol1h)} / 24h {fmtUsd(item.vol24h)}</span>
                    <span className="text-slate-600">·</span>
                    <span>
                      B/S {item.buys5m}/{item.sells5m}
                      {item.buyers5m != null ? ` (${item.buyers5m} ví mua)` : ''}
                    </span>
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
                {filtered.map((item) => {
                  const stage = revivalStageMeta(item.stage);
                  const tags = formatRevivalTags(item);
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
                          {item.m5Vs1h != null ? `5p/1h x${item.m5Vs1h.toFixed(1)}` : item.m5VsBaseline != null ? `5p x${item.m5VsBaseline.toFixed(1)}` : '—'}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {item.vsm != null ? `VSM x${item.vsm.toFixed(1)}` : `1h ${item.hourlyExpansion != null ? `x${item.hourlyExpansion.toFixed(1)}` : '—'}`}
                          {item.rangeWidthPct != null ? ` · Nền ${item.rangeWidthPct.toFixed(1)}%` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="text-slate-200">
                          {item.buys5m}/{item.sells5m}
                          {item.buyShare5m != null && (
                            <span
                              className={`ml-1 ${
                                item.buyShare5m >= 0.6
                                  ? 'text-emerald-300'
                                  : item.buyShare5m < 0.4
                                    ? 'text-rose-300'
                                    : 'text-slate-400'
                              }`}
                            >
                              ({Math.round(item.buyShare5m * 100)}%)
                            </span>
                          )}
                        </div>
                        <div className={`text-[11px] ${item.chg1h >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                          {fmtPct(item.chg5m, true)} / {fmtPct(item.chg1h, true)}
                        </div>
                        {item.buyers5m != null && (
                          <div className="text-[11px] text-slate-500">
                            {item.buyers5m} ví mua / {item.sellers5m ?? 0} bán
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-300 tabular-nums whitespace-nowrap">
                        <div>{fmtUsd(item.mc)} / {fmtUsd(item.liqUsd)}</div>
                        {(() => {
                          const sz = estimateSafeTradeSize(item.liqUsd);
                          return sz ? (
                            <div className="text-[11px] text-slate-400">
                              Size ~{fmtUsd(sz.safeUsd)}{sz.lowLiquidity ? ' · LP mỏng' : ''}
                            </div>
                          ) : null;
                        })()}
                        <div className="text-[11px] text-slate-500">
                          {fmtUsd(item.vol1h)}/1h · {fmtUsd(item.vol24h)}/24h
                        </div>
                      </td>
                      <td className="py-3 px-3 max-w-xs space-y-1">
                        {item.smartWalletHits && item.smartWalletHits.length > 0 && (
                          <div className="text-[11px] font-mono text-emerald-300">
                            Trùng khớp: {item.smartWalletHits.map((h) => h.label).join(', ')} vừa mua
                          </div>
                        )}
                        {item.botVolumeLevel === 'BOT_LIKELY' && (
                          <div className="text-[11px] font-mono text-rose-300">
                            ! Nghi vol bot / đảo nhanh
                            {item.avgTradeUsd5m != null ? ` (TB ${fmtUsd(item.avgTradeUsd5m)}/lệnh)` : ''}
                          </div>
                        )}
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
      )}
    </section>
  );
}
