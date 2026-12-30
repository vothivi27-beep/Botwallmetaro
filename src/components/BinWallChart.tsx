import { useState } from 'react';
import type { BinBucket, TradePlan, WallAnalysis } from '../types/wall';
import { fmtPrice } from '../utils/format';

interface BinWallChartProps {
  wall: WallAnalysis;
  plan?: TradePlan | null;
}

export function BinWallChart({ wall, plan }: BinWallChartProps) {
  const [hovered, setHovered] = useState<BinBucket | null>(null);
  const buckets = wall.binProfile ?? [];
  const bidBuckets = buckets
    .filter((b) => b.side === 'bid' && b.quoteAmount > 0)
    .sort((a, b) => a.ratioPct - b.ratioPct);
  const wallBuckets = buckets
    .filter((b) => b.side === 'wall')
    .sort((a, b) => a.ratioPct - b.ratioPct);

  // Tự chuẩn hóa chiều cao theo đỉnh thực tế của từng phía để không còn khoảng trống lớn khi tường mỏng,
  // đồng thời gắn nhãn đỉnh (Đỉnh Bid / Đỉnh Ask) ngay trên biểu đồ để tránh nhìn nhầm độ dày.
  const peakWallPct = Math.max(0, ...wallBuckets.map((b) => b.memePctSupply));
  const maxWallPct = peakWallPct > 0 ? peakWallPct : 0.01;
  const peakBidQuote = Math.max(0, ...bidBuckets.map((b) => b.quoteAmount));
  const maxBidQuote = peakBidQuote > 0 ? peakBidQuote : 0.1;
  const isContinuous = Boolean(wall.isContinuousWall);

  const minBidPct = bidBuckets.length
    ? Math.max(-58, Math.min(...bidBuckets.map((b) => b.ratioPct)) - 3)
    : -16;
  const minPct = Math.min(-(plan?.slPct ?? 12) - 4, minBidPct);
  const maxWallBucketPct = wallBuckets.length ? Math.max(...wallBuckets.map((b) => b.ratioPct)) : null;
  const maxPct = Math.max(
    (wall.gapPct ?? 30) + 18,
    maxWallBucketPct != null ? maxWallBucketPct + 6 : 110
  );
  const span = Math.max(24, maxPct - minPct);
  const plotLeft = 24;
  const plotRight = 776;
  const plotWidth = plotRight - plotLeft;
  const toSvgX = (pct: number) => {
    const t = Math.max(0, Math.min(1, (pct - minPct) / span));
    return plotLeft + t * plotWidth;
  };

  // Tính bề rộng cột động theo khoảng cách thực tế giữa các cụm bin
  const calcBarWidth = (arr: BinBucket[], minW: number, maxW: number) => {
    if (arr.length <= 1) return Math.min(maxW, 20);
    const diffs: number[] = [];
    for (let i = 1; i < arr.length; i++) {
      const d = Math.abs(toSvgX(arr[i].ratioPct) - toSvgX(arr[i - 1].ratioPct));
      if (d > 1) diffs.push(d);
    }
    if (!diffs.length) return Math.min(maxW, 18);
    diffs.sort((a, b) => a - b);
    const typicalGap = diffs[Math.floor(diffs.length * 0.35)];
    return Math.max(minW, Math.min(maxW, typicalGap * 0.78));
  };

  const bidBarW = calcBarWidth(bidBuckets, 6, 32);
  const wallBarW = calcBarWidth(wallBuckets, 6, 26);

  const baselineY = 154;
  const topPlotY = 38;
  const maxBarH = baselineY - topPlotY - 8; // 108px

  const activePx = toSvgX(0);
  const slPx = plan?.slPct != null ? toSvgX(-plan.slPct) : null;
  const tpPx = plan?.tpPct != null ? toSvgX(plan.tpPct) : null;
  const frontPx = wall.gapPct != null ? toSvgX(wall.gapPct) : null;

  // Chống đè nhãn trên trục X khi SL / Active / Mép sát nhau trên màn hình nhỏ
  const slCrowded = slPx != null && Math.abs(activePx - slPx) < 92;
  const frontCrowded = frontPx != null && Math.abs(frontPx - activePx) < 92;
  const slLabelY = slCrowded ? 191 : 175;
  const frontLabelY = frontCrowded ? 191 : 175;

  const fmtPeakWall = (v: number) => (v >= 0.1 ? `${v.toFixed(2)}%` : `${v.toFixed(3)}%`);
  const fmtPeakBid = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}K` : v >= 10 ? v.toFixed(1) : v.toFixed(2));
  const thinWallNote = wall.wallPct < 1.0 && peakWallPct > 0;

  return (
    <div className="border border-slate-800/80 bg-slate-950/60 rounded-lg p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 mb-3">
        <div>
          <h4 className="text-xs sm:text-sm font-semibold text-slate-100">
            Cấu trúc Bin {wall.dexType === 'raydium-clmm' ? 'Raydium CLMM' : 'Meteora DLMM'}
          </h4>
          <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 tabular-nums">
            {wall.binCount > 0
              ? `${wall.binCount} bin · Step ${wall.binStep || '—'} · Tổng ${wall.wallPct.toFixed(2)}% supply`
              : `Tổng tường ${wall.wallPct.toFixed(2)}% supply · Mép +${(wall.gapPct ?? 0).toFixed(1)}%`}
          </p>
        </div>
        {hovered ? (
          <div className="text-[11px] sm:text-xs font-mono text-slate-200 tabular-nums">
            Bin #{hovered.binId} · {hovered.ratioPct >= 0 ? `+${hovered.ratioPct}%` : `${hovered.ratioPct}%`}
            {hovered.price != null ? ` · ${fmtPrice(hovered.price)} ${wall.quoteSymbol || ''}` : ''}
            {hovered.side === 'wall'
              ? ` · ${fmtPeakWall(hovered.memePctSupply)}`
              : hovered.side === 'bid'
                ? ` · ${hovered.quoteAmount.toFixed(2)} ${wall.quoteSymbol || ''}`
                : ''}
          </div>
        ) : (
          <div className="text-[11px] sm:text-xs font-mono text-slate-400 tabular-nums">
            Active {fmtPrice(wall.activePrice)} {wall.quoteSymbol || ''}
          </div>
        )}
      </div>

      {isContinuous && (
        <div className="mb-2.5 px-2.5 py-1.5 rounded border border-amber-500/30 bg-amber-500/10 text-[11px] text-amber-200">
          Tường rải đều từ sát giá (+{(wall.firstAnyGapPct ?? 0).toFixed(1)}%), phủ{' '}
          {Math.round((wall.gapFillRatio ?? 0) * 100)}% bin trước mép — đây không phải khoảng trống rỗng.
        </div>
      )}

      <div className="relative w-full h-52 sm:h-56 select-none">
        <svg viewBox="0 0 800 204" className="w-full h-full overflow-visible">
          {/* Subtle horizontal guide lines for readable relative depth */}
          <line
            x1={plotLeft}
            y1={baselineY - maxBarH}
            x2={plotRight}
            y2={baselineY - maxBarH}
            stroke="#1e293b"
            strokeWidth="1"
            strokeDasharray="3 4"
            strokeOpacity="0.6"
          />
          <line
            x1={plotLeft}
            y1={baselineY - maxBarH * 0.5}
            x2={plotRight}
            y2={baselineY - maxBarH * 0.5}
            stroke="#1e293b"
            strokeWidth="1"
            strokeDasharray="3 4"
            strokeOpacity="0.45"
          />
          {/* Baseline */}
          <line x1={plotLeft} y1={baselineY} x2={plotRight} y2={baselineY} stroke="#334155" strokeWidth="1" />

          {/* Peak scale annotations (honest independent normalization) */}
          {bidBuckets.length > 0 && (
            <text
              x={plotLeft}
              y="15"
              textAnchor="start"
              fill="#38bdf8"
              fillOpacity="0.85"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              Đỉnh Bid: {fmtPeakBid(peakBidQuote)} {wall.quoteSymbol || ''}
            </text>
          )}
          {wallBuckets.length > 0 && (
            <text
              x={plotRight}
              y="15"
              textAnchor="end"
              fill="#fb7185"
              fillOpacity="0.9"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              Đỉnh Ask: {fmtPeakWall(peakWallPct)} supply
              {thinWallNote ? ' (tường mỏng)' : ''}
            </text>
          )}

          {/* Corridor between Active and Front */}
          {frontPx != null && (
            <rect
              x={activePx}
              y={topPlotY}
              width={Math.max(4, frontPx - activePx)}
              height={baselineY - topPlotY}
              fill={isContinuous ? 'rgba(245, 158, 11, 0.08)' : 'rgba(16, 185, 129, 0.08)'}
              stroke={isContinuous ? 'rgba(245, 158, 11, 0.4)' : 'rgba(16, 185, 129, 0.28)'}
              strokeDasharray="3 3"
            />
          )}

          {/* Bid bars (left of Active 0%) */}
          {bidBuckets.map((b) => {
            const centerX = toSvgX(b.ratioPct);
            const rawX = centerX - bidBarW / 2;
            const maxRight = activePx - 2;
            const x = Math.min(rawX, maxRight - bidBarW);
            const barH = Math.max(4, (b.quoteAmount / maxBidQuote) * maxBarH);
            const y = baselineY - barH;
            return (
              <rect
                key={`bid-${b.binId}-${b.ratioPct}`}
                x={Math.max(plotLeft, x)}
                y={y}
                width={bidBarW}
                height={barH}
                rx="2"
                fill="#0ea5e9"
                fillOpacity={hovered?.binId === b.binId ? 1 : 0.78}
                className="cursor-pointer transition-opacity"
                onMouseEnter={() => setHovered(b)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => setHovered((prev) => (prev?.binId === b.binId ? null : b))}
              />
            );
          })}

          {/* Wall bars (right of Active 0%) */}
          {wallBuckets.length > 0 ? (
            wallBuckets.map((b) => {
              const centerX = toSvgX(b.ratioPct);
              const rawX = centerX - wallBarW / 2;
              const minLeft = activePx + 2;
              const clampedX = Math.max(minLeft, Math.min(plotRight - wallBarW, rawX));
              const barH = Math.max(5, (b.memePctSupply / maxWallPct) * maxBarH);
              const y = baselineY - barH;
              const isFront = wall.gapPct != null && b.ratioPct >= wall.gapPct - 2 && b.ratioPct <= wall.gapPct + 6;
              return (
                <rect
                  key={`wall-${b.binId}-${b.ratioPct}`}
                  x={clampedX}
                  y={y}
                  width={wallBarW}
                  height={barH}
                  rx="2"
                  fill={isFront ? '#f59e0b' : '#e11d48'}
                  fillOpacity={hovered?.binId === b.binId ? 1 : thinWallNote ? 0.72 : 0.85}
                  className="cursor-pointer transition-opacity"
                  onMouseEnter={() => setHovered(b)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => setHovered((prev) => (prev?.binId === b.binId ? null : b))}
                />
              );
            })
          ) : (
            // Fallback visual wall block for restored Supabase records without bin buckets
            frontPx != null && (
              <rect
                x={frontPx}
                y={topPlotY + 12}
                width={Math.max(24, (plotRight - frontPx) * 0.75)}
                height={baselineY - topPlotY - 12}
                rx="3"
                fill="rgba(225, 29, 72, 0.35)"
                stroke="#e11d48"
                strokeWidth="1"
              />
            )
          )}

          {/* Stop Loss marker */}
          {slPx != null && (
            <g>
              <line
                x1={slPx}
                y1={topPlotY}
                x2={slPx}
                y2={slCrowded ? '179' : '162'}
                stroke="#ef4444"
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />
              <text
                x={slPx}
                y={slLabelY}
                textAnchor={slCrowded ? 'end' : 'middle'}
                dx={slCrowded ? 6 : 0}
                fill="#fca5a5"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
                stroke="#020617"
                strokeWidth="3.5"
                paintOrder="stroke"
              >
                SL -{plan?.slPct}%
              </text>
            </g>
          )}

          {/* Take Profit marker */}
          {tpPx != null && (
            <g>
              <line
                x1={tpPx}
                y1={topPlotY}
                x2={tpPx}
                y2="160"
                stroke="#10b981"
                strokeWidth="1.5"
                strokeDasharray="4 2"
              />
              <text
                x={tpPx}
                y="31"
                textAnchor="middle"
                fill="#6ee7b7"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
                stroke="#020617"
                strokeWidth="3.5"
                paintOrder="stroke"
              >
                TP +{plan?.tpPct?.toFixed(0)}%
              </text>
            </g>
          )}

          {/* Front of Wall marker */}
          {frontPx != null && (
            <g>
              <line
                x1={frontPx}
                y1={topPlotY}
                x2={frontPx}
                y2={frontCrowded ? '179' : '162'}
                stroke="#f59e0b"
                strokeWidth="1.5"
              />
              <text
                x={frontPx}
                y={frontLabelY}
                textAnchor={frontCrowded ? 'start' : 'middle'}
                dx={frontCrowded ? -4 : 0}
                fill="#fcd34d"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
                stroke="#020617"
                strokeWidth="3.5"
                paintOrder="stroke"
              >
                Mép +{wall.gapPct?.toFixed(0)}%
              </text>
            </g>
          )}

          {/* Active Price marker (drawn last so its label stays unobstructed and line ends cleanly above text) */}
          <g>
            <line
              x1={activePx}
              y1={topPlotY - 8}
              x2={activePx}
              y2="161"
              stroke="#38bdf8"
              strokeWidth="2"
            />
            <text
              x={activePx}
              y="175"
              textAnchor={slCrowded && !frontCrowded ? 'start' : 'middle'}
              dx={slCrowded && !frontCrowded ? -2 : 0}
              fill="#7dd3fc"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
              stroke="#020617"
              strokeWidth="4"
              paintOrder="stroke"
            >
              Active 0%
            </text>
          </g>
        </svg>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-400 mt-1 border-t border-slate-800/60 pt-2.5">
        <span className="text-sky-400">Thanh khoản mua (Bid)</span>
        <span className="text-sky-200">Giá hiện tại (Active)</span>
        <span className={isContinuous ? 'text-amber-300' : 'text-emerald-300'}>
          {isContinuous ? 'Tường rải đều' : 'Khoảng trống tăng giá / TP'}
        </span>
        <span className="text-amber-300">Mép tường xả</span>
        <span className="text-rose-400">Thanh khoản tường xả</span>
      </div>
    </div>
  );
}
