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
  const wallBuckets = buckets.filter((b) => b.side === 'wall');
  const maxWallPct = Math.max(0.5, ...wallBuckets.map((b) => b.memePctSupply));

  const minPct = -(plan?.slPct ?? 12) - 4;
  const maxPct = Math.max(
    (wall.gapPct ?? 40) + 40,
    ...(wallBuckets.length ? wallBuckets.map((b) => b.ratioPct + 10) : [120])
  );
  const span = Math.max(30, maxPct - minPct);
  const toX = (pct: number) => Math.max(4, Math.min(96, ((pct - minPct) / span) * 92 + 4));

  const activeX = toX(0);
  const slX = plan?.slPct != null ? toX(-plan.slPct) : null;
  const tpX = plan?.tpPct != null ? toX(plan.tpPct) : null;
  const frontX = wall.gapPct != null ? toX(wall.gapPct) : null;

  return (
    <div className="border border-slate-800/80 bg-slate-950/60 rounded-lg p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 mb-3">
        <div>
          <h4 className="text-xs sm:text-sm font-semibold text-slate-100">
            Cấu trúc Bin Meteora DLMM
          </h4>
          <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 tabular-nums">
            {wall.binCount > 0
              ? `${wall.binCount} bin · Step ${wall.binStep || '—'} · Tổng ${wall.wallPct.toFixed(2)}% supply`
              : `Tổng tường ${wall.wallPct.toFixed(2)}% supply · Gap +${(wall.gapPct ?? 0).toFixed(1)}%`}
          </p>
        </div>
        {hovered ? (
          <div className="text-[11px] sm:text-xs font-mono text-slate-200 tabular-nums">
            Bin #{hovered.binId} · {hovered.ratioPct >= 0 ? `+${hovered.ratioPct}%` : `${hovered.ratioPct}%`}
            {hovered.price != null ? ` · ${fmtPrice(hovered.price)} ${wall.quoteSymbol || ''}` : ''}
            {hovered.side === 'wall' ? ` · ${hovered.memePctSupply.toFixed(2)}%` : ''}
          </div>
        ) : (
          <div className="text-[11px] sm:text-xs font-mono text-slate-400 tabular-nums">
            Active {fmtPrice(wall.activePrice)} {wall.quoteSymbol || ''}
          </div>
        )}
      </div>

      <div className="relative w-full h-40 sm:h-44 select-none">
        <svg viewBox="0 0 800 176" className="w-full h-full overflow-visible">
          {/* Baseline */}
          <line x1="20" y1="142" x2="780" y2="142" stroke="#1e293b" strokeWidth="1" />

          {/* Empty Buy Gap Corridor */}
          {frontX != null && (
            <rect
              x={(activeX / 100) * 760 + 20}
              y="26"
              width={Math.max(4, ((frontX - activeX) / 100) * 760)}
              height="116"
              fill="rgba(16, 185, 129, 0.07)"
              stroke="rgba(16, 185, 129, 0.22)"
              strokeDasharray="3 3"
            />
          )}

          {/* Wall bars */}
          {wallBuckets.length > 0 ? (
            wallBuckets.map((b) => {
              const x = (toX(b.ratioPct) / 100) * 760 + 20;
              const barH = Math.max(6, (b.memePctSupply / maxWallPct) * 102);
              const y = 142 - barH;
              const isFront = wall.gapPct != null && b.ratioPct >= wall.gapPct - 2 && b.ratioPct <= wall.gapPct + 6;
              return (
                <rect
                  key={`${b.binId}-${b.ratioPct}`}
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
            frontX != null && (
              <rect
                x={(frontX / 100) * 760 + 20}
                y="42"
                width={Math.max(24, ((96 - frontX) / 100) * 760 * 0.6)}
                height="100"
                rx="3"
                fill="rgba(225, 29, 72, 0.35)"
                stroke="#e11d48"
                strokeWidth="1"
              />
            )
          )}

          {/* Stop Loss marker */}
          {slX != null && (
            <g>
              <line
                x1={(slX / 100) * 760 + 20}
                y1="24"
                x2={(slX / 100) * 760 + 20}
                y2="148"
                stroke="#ef4444"
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />
              <text
                x={(slX / 100) * 760 + 20}
                y="163"
                textAnchor="middle"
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
              x1={(activeX / 100) * 760 + 20}
              y1="16"
              x2={(activeX / 100) * 760 + 20}
              y2="148"
              stroke="#38bdf8"
              strokeWidth="2"
            />
            <text
              x={(activeX / 100) * 760 + 20}
              y="163"
              textAnchor="middle"
              fill="#7dd3fc"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              Active 0%
            </text>
          </g>

          {/* Take Profit marker */}
          {tpX != null && (
            <g>
              <line
                x1={(tpX / 100) * 760 + 20}
                y1="24"
                x2={(tpX / 100) * 760 + 20}
                y2="148"
                stroke="#10b981"
                strokeWidth="1.5"
                strokeDasharray="4 2"
              />
              <text
                x={(tpX / 100) * 760 + 20}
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
          {frontX != null && (
            <g>
              <line
                x1={(frontX / 100) * 760 + 20}
                y1="24"
                x2={(frontX / 100) * 760 + 20}
                y2="148"
                stroke="#f59e0b"
                strokeWidth="1.5"
              />
              <text
                x={(frontX / 100) * 760 + 20}
                y="163"
                textAnchor="middle"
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
        <span className="text-sky-300">Giá hiện tại (Active)</span>
        <span className="text-emerald-300">Khoảng trống tăng giá / TP</span>
        <span className="text-amber-300">Mép tường xả</span>
        <span className="text-rose-400">Thanh khoản tường xả (Token X/Y)</span>
      </div>
    </div>
  );
}
