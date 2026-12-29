import { useEffect, useState } from 'react';
import { ExternalLink, Search } from 'lucide-react';
import type { DiscoverCandidate, WallSignalRecord } from '../types/wall';
import { debotUrl, fmtAgeMin, fmtPrice, fmtUsd, shortAddr, statusMeta } from '../utils/format';
import { BinWallChart } from './BinWallChart';

interface MintInspectorProps {
  initialMint: string;
  heliusReady: boolean;
  discoverItems: DiscoverCandidate[];
  onCheckMint: (mint: string) => Promise<WallSignalRecord>;
}

const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function MintInspector({
  initialMint,
  heliusReady,
  discoverItems,
  onCheckMint,
}: MintInspectorProps) {
  const [mintInput, setMintInput] = useState(initialMint);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<WallSignalRecord | null>(null);

  useEffect(() => {
    if (initialMint) {
      setMintInput(initialMint);
      void runCheck(initialMint);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMint]);

  async function runCheck(targetMint: string) {
    const clean = targetMint.trim();
    if (!MINT_RE.test(clean)) {
      setError('Địa chỉ CA Solana không hợp lệ (cần 32–44 ký tự Base58).');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await onCheckMint(clean);
      setResult(data);
    } catch (e: unknown) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const meteoraQuickPicks = discoverItems.filter((d) => d.directMeteora).slice(0, 5);
  const meta = result ? statusMeta(result.status) : null;

  return (
    <div className="space-y-6">
      <section className="border border-slate-800/80 bg-slate-900/60 rounded-lg p-5 sm:p-6">
        <div className="max-w-2xl">
          <h2 className="text-lg font-semibold text-slate-100">
            Kiểm tra tường xả theo Contract Address (CA)
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Tra cứu pool Meteora DLMM trên GeckoTerminal, đọc bin on-chain qua Helius RPC, tính mép tường, thanh khoản 1 phía và kế hoạch TP/SL.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runCheck(mintInput);
          }}
          className="mt-4 flex flex-col sm:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={mintInput}
              onChange={(e) => setMintInput(e.target.value)}
              placeholder="Dán địa chỉ mint token Solana (VD: 7GCih...)"
              className="w-full pl-10 pr-4 py-2.5 text-sm font-mono bg-slate-950 border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 text-sm font-medium bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? 'Đang quét DLMM...' : 'Phân tích CA'}
          </button>
        </form>

        {!heliusReady && (
          <div className="mt-4 p-3.5 border border-amber-500/30 bg-amber-500/5 rounded-lg text-xs text-amber-200">
            Cảnh báo cấu hình: Biến môi trường <code className="font-mono">HELIUS_RPC_URL</code> chưa được đặt trên server nên chỉ kiểm tra được dữ liệu thị trường GeckoTerminal, chưa đọc được bin DLMM on-chain.
          </div>
        )}

        {meteoraQuickPicks.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400">Pool Meteora vừa phát hiện:</span>
            {meteoraQuickPicks.map((item) => (
              <button
                key={item.mint}
                type="button"
                onClick={() => {
                  setMintInput(item.mint);
                  void runCheck(item.mint);
                }}
                className="px-2.5 py-1 font-mono bg-slate-950 border border-slate-800 hover:border-emerald-500/60 text-slate-200 rounded transition-colors cursor-pointer"
              >
                ${item.symbol} ({shortAddr(item.mint)})
              </button>
            ))}
          </div>
        )}

        {error && (
          <div className="mt-4 p-3.5 border border-rose-500/40 bg-rose-500/10 rounded-lg text-xs text-rose-200">
            {error}
          </div>
        )}
      </section>

      {loading && (
        <div className="border border-slate-800/80 bg-slate-900/60 rounded-lg p-6 space-y-4">
          <div className="h-6 w-48 bg-slate-800 rounded animate-pulse" />
          <div className="h-44 w-full bg-slate-800/60 rounded animate-pulse" />
        </div>
      )}

      {!loading && result && (
        <section className="border border-slate-800/80 bg-slate-900/60 rounded-lg p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <div className="flex items-center gap-3 text-xs font-mono">
                <span className={meta?.textClass}>{meta?.label}</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-slate-300 tabular-nums">Điểm {result.score}/100</span>
              </div>
              <h3 className="text-xl font-semibold text-slate-50 mt-1">
                ${result.symbol}
              </h3>
              <p className="text-xs font-mono text-slate-400 mt-0.5 break-all">{result.mint}</p>
              <a
                href={debotUrl(result.mint)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-mono text-emerald-400 hover:text-emerald-300 underline underline-offset-2 mt-1.5"
              >
                <span>Mở trên app debot.ai</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            {result.plan && (
              <div className="flex items-center gap-6 text-right font-mono tabular-nums">
                <div>
                  <div className="text-xs text-slate-400">TP gợi ý</div>
                  <div className="text-sm font-semibold text-emerald-400">
                    +{result.plan.tpPct?.toFixed(1)}% ({fmtPrice(result.plan.tpPrice)})
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">SL</div>
                  <div className="text-sm font-semibold text-rose-400">
                    -{result.plan.slPct}% ({fmtPrice(result.plan.slPrice)})
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">R:R</div>
                  <div className="text-sm font-semibold text-amber-300">{result.plan.rr}x</div>
                </div>
              </div>
            )}
          </div>

          {result.wall && (
            <div className="border border-slate-800 bg-slate-950/70 rounded-lg px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3">
              <div className="text-slate-200">
                {result.wall.gapPct == null || result.wall.wallPct < 0.5 ? (
                  <span>Không thấy tường xả DLMM đáng kể chắn phía trên.</span>
                ) : result.wall.gapPct < 10 ? (
                  <span className="text-amber-300">
                    Cẩn thận trần cản gần: tường {result.wall.wallPct.toFixed(1)}% supply nằm sát giá (+{result.wall.gapPct.toFixed(1)}%).
                  </span>
                ) : (
                  <span className="text-emerald-300">
                    Có khoảng trống +{result.wall.gapPct.toFixed(1)}% tới mép tường {result.wall.wallPct.toFixed(1)}% supply — chú ý chốt dưới mép tường.
                  </span>
                )}
              </div>
              {result.wall.bidRatio != null && (
                <span className="font-mono text-slate-400 tabular-nums">
                  Bên mua / Tường: {(result.wall.bidRatio * 100).toFixed(0)}%
                </span>
              )}
            </div>
          )}

          {result.wall && <BinWallChart wall={result.wall} plan={result.plan} />}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
            <div className="border-t border-slate-800 pt-3 space-y-2">
              <div className="font-semibold text-slate-200">Thị trường</div>
              <div className="flex justify-between">
                <span className="text-slate-400">MC / LP</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {fmtUsd(result.market?.mc)} / {fmtUsd(result.market?.liqUsd)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Vol 1h · B/S</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {fmtUsd(result.market?.vol1h)} · {result.market ? result.market.bs.toFixed(2) : '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Tuổi pool</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {fmtAgeMin(result.market?.ageMin)}
                </span>
              </div>
            </div>

            <div className="border-t border-slate-800 pt-3 space-y-1.5">
              <div className="font-semibold text-emerald-400">Lý do cộng điểm</div>
              {result.reasons && result.reasons.length > 0 ? (
                result.reasons.map((r, i) => (
                  <div key={i} className="text-slate-300">
                    + {r}
                  </div>
                ))
              ) : (
                <div className="text-slate-500">Chưa có điểm cộng.</div>
              )}
            </div>

            <div className="border-t border-slate-800 pt-3 space-y-1.5">
              <div className="font-semibold text-rose-400">Cổng chưa đạt / Cảnh báo</div>
              {result.fails && result.fails.length > 0 ? (
                result.fails.map((f, i) => (
                  <div key={i} className="text-rose-300">
                    × {f}
                  </div>
                ))
              ) : result.reason ? (
                <div className="text-rose-300">× {result.reason}</div>
              ) : (
                <div className="text-emerald-300">Đạt đủ điều kiện lọc.</div>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
