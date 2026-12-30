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
  const bidBuckets = buckets.filter((b) => b.side === 'bid' && b.quoteAmount > 0);
  const wallBuckets = buckets.filter((b) => b.side === 'wall');
  const maxWallPct = Math.max(0.5, ...wallBuckets.map((b) => b.memePctSupply));
  const maxBidQuote = Math.max(0.1, ...bidBuckets.map((b) => b.quoteAmount));
  const isContinuous = Boolean(wall.isContinuousWall);

  const minBidPct = bidBuckets.length ? Math.max(-55, Math.min(...bidBuckets.map((b) => b.ratioPct - 4))) : -16;
  const minPct = Math.min(-(plan?.slPct ?? 12) - 4, minBidPct);
  const maxPct = Math.max(
    (wall.gapPct ?? 40) + 40,
    ...(wallBuckets.length ? wallBuckets.map((b) => b.ratioPct + 10) : [120])
  );
  const span = Math.max(30, maxPct - minPct);
  const toX = (pct: number) => Math.max(4, Math.min(96, ((pct - minPct) / span) * 92 + 4));
  const toSvgX = (pct: number) => (toX(pct) / 100) * 760 + 20;

  const activePx = toSvgX(0);
  const slPx = plan?.slPct != null ? toSvgX(-plan.slPct) : null;
  const tpPx = plan?.tpPct != null ? toSvgX(plan.tpPct) : null;
  const frontPx = wall.gapPct != null ? toSvgX(wall.gapPct) : null;

  // Chống đè nhãn trên trục X khi SL / Active / Mép sát nhau trên màn hình nhỏ
  const slCrowded = slPx != null && Math.abs(activePx - slPx) < 76;
  const frontCrowded = frontPx != null && Math.abs(frontPx - activePx) < 76;
  const slLabelY = slCrowded ? 174 : 161;
  const frontLabelY = frontCrowded ? 174 : 161;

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
              ? ` · ${hovered.memePctSupply.toFixed(2)}%`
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

      <div className="relative w-full h-44 sm:h-48 select-none">
        <svg viewBox="0 0 800 184" className="w-full h-full overflow-visible">
          {/* Baseline */}
          <line x1="20" y1="142" x2="780" y2="142" stroke="#1e293b" strokeWidth="1" />

          {/* Corridor between Active and Front */}
          {frontPx != null && (
            <rect
              x={activePx}
              y="26"
              width={Math.max(4, frontPx - activePx)}
              height="116"
              fill={isContinuous ? 'rgba(245, 158, 11, 0.08)' : 'rgba(16, 185, 129, 0.07)'}
              stroke={isContinuous ? 'rgba(245, 158, 11, 0.35)' : 'rgba(16, 185, 129, 0.22)'}
              strokeDasharray="3 3"
            />
          )}

          {/* Bid bars (left of Active 0%) */}
          {bidBuckets.map((b) => {
            const x = toSvgX(b.ratioPct);
            const barH = Math.max(5, (b.quoteAmount / maxBidQuote) * 96);
            const y = 142 - barH;
            return (
              <rect
                key={`bid-${b.binId}-${b.ratioPct}`}
                x={x - 4}
                y={y}
                width="8"
                height={barH}
                rx="2"
                fill="#0ea5e9"
                fillOpacity={hovered?.binId === b.binId ? 1 : 0.72}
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
              const x = toSvgX(b.ratioPct);
              const barH = Math.max(6, (b.memePctSupply / maxWallPct) * 102);
              const y = 142 - barH;
              const isFront = wall.gapPct != null && b.ratioPct >= wall.gapPct - 2 && b.ratioPct <= wall.gapPct + 6;
              return (
                <rect
                  key={`wall-${b.binId}-${b.ratioPct}`}
                  x={x - 5}
                  y={y}
                  width="10"
                  height={barH}
                  rx="2"
                  fill={isFront ? '#f59e0b' : '#e11d48'}
                  fillOpacity={hovered?.binId === b.binId ? 1 : 0.78}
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
                y="42"
                width={Math.max(24, (780 - frontPx) * 0.6)}
                height="100"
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
                y1="24"
                x2={slPx}
                y2={slCrowded ? '162' : '148'}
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
              >
                SL -{plan?.slPct}%
              </text>
            </g>
          )}

          {/* Active Price marker */}
          <g>
            <line
              x1={activePx}
              y1="16"
              x2={activePx}
              y2="148"
              stroke="#38bdf8"
              strokeWidth="2"
            />
            <text
              x={activePx}
              y="161"
              textAnchor={slCrowded && !frontCrowded ? 'start' : 'middle'}
              dx={slCrowded && !frontCrowded ? -2 : 0}
              fill="#7dd3fc"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              Active 0%
            </text>
          </g>

          {/* Take Profit marker */}
          {tpPx != null && (
            <g>
              <line
                x1={tpPx}
                y1="24"
                x2={tpPx}
                y2="148"
                stroke="#10b981"
                strokeWidth="1.5"
                strokeDasharray="4 2"
              />
              <text
                x={tpPx}
                y="18"
                textAnchor="middle"
                fill="#6ee7b7"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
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
                y1="24"
                x2={frontPx}
                y2={frontCrowded ? '162' : '148'}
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
              >
                Mép +{wall.gapPct?.toFixed(0)}%
              </text>
            </g>
          )}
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
