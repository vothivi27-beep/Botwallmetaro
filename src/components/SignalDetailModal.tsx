import { useState } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';
import type { WallSignalRecord } from '../types/wall';
import {
  assessBotVolume,
  assessMainFlow,
  debotUrl,
  debotWalletUrl,
  estimateSafeTradeSize,
  fmtAgeMin,
  fmtPrice,
  fmtRelativeTime,
  fmtUsd,
  mainDexLabel,
  shortAddr,
  statusMeta,
} from '../utils/format';
import { BinWallChart } from './BinWallChart';

interface SignalDetailModalProps {
  signal: WallSignalRecord | null;
  onClose: () => void;
  onReevaluate?: (mint: string) => void;
  reloading?: boolean;
}

export function SignalDetailModal({
  signal,
  onClose,
  onReevaluate,
  reloading = false,
}: SignalDetailModalProps) {
  const [copiedMint, setCopiedMint] = useState(false);
  const [copiedOwner, setCopiedOwner] = useState<string | null>(null);

  if (!signal) return null;

  const meta = statusMeta(signal.status);
  const w = signal.wall;
  const p = signal.plan;
  const m = signal.market;
  const quote = w?.quoteSymbol || 'Quote';

  const copyMint = async () => {
    try {
      await navigator.clipboard.writeText(signal.mint);
      setCopiedMint(true);
      setTimeout(() => setCopiedMint(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const copyOwner = async (owner: string) => {
    try {
      await navigator.clipboard.writeText(owner);
      setCopiedOwner(owner);
      setTimeout(() => setCopiedOwner((cur) => (cur === owner ? null : cur)), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-stretch justify-end bg-slate-950/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Chi tiết ${signal.symbol}`}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl max-h-[92dvh] sm:max-h-full sm:h-full overflow-y-auto bg-slate-900 border-t sm:border-t-0 sm:border-l border-slate-800 rounded-t-2xl sm:rounded-none p-4 sm:p-6 pb-8 sm:pb-6 flex flex-col gap-5 sm:gap-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-700 rounded-full mx-auto -mt-1 sm:hidden shrink-0" />

        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <span className={meta.textClass}>{meta.label}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-slate-400 tabular-nums">Điểm {signal.score}/100</span>
              {w?.dexType && (
                <>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-emerald-400">
                    {w.dexType === 'raydium-clmm' ? 'Raydium CLMM' : 'Meteora DLMM'}
                  </span>
                </>
              )}
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-slate-400">{fmtRelativeTime(signal.updatedAt || signal.at)}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold text-slate-50 mt-1 tracking-tight">
              ${signal.symbol}
            </h2>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xs font-mono text-slate-400 truncate">{signal.mint}</span>
              <button
                type="button"
                onClick={copyMint}
                className="min-h-[36px] inline-flex items-center gap-1 text-xs text-slate-300 hover:text-emerald-400 px-2.5 py-1 rounded border border-slate-800 hover:border-slate-700 transition-colors cursor-pointer shrink-0"
              >
                {copiedMint ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedMint ? 'Đã chép' : 'Copy'}</span>
              </button>
            </div>
            <a
              href={debotUrl(signal.mint)}
              target="_blank"
              rel="noreferrer"
              className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-mono text-emerald-400 hover:text-emerald-300 underline underline-offset-2 mt-1"
            >
              <span>Mở trên app debot.ai</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onReevaluate && (
              <button
                type="button"
                disabled={reloading}
                onClick={() => onReevaluate(signal.mint)}
                className="min-h-[40px] px-3 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                {reloading ? 'Đang đọc...' : 'Kiểm tra lại'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-slate-100 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Smart Wallet Confluence Alert (#4) */}
        {signal.smartWalletHits && signal.smartWalletHits.length > 0 && (
          <div className="px-3 py-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-xs text-emerald-200 space-y-1">
            <div className="font-semibold">
              Trùng khớp kép: Ví theo dõi vừa mua token này
            </div>
            <div className="text-[11px] font-mono text-emerald-300/90">
              {signal.smartWalletHits
                .slice(0, 3)
                .map(
                  (h) =>
                    `${h.label}${h.solSpent != null ? ` (${h.solSpent.toFixed(2)} SOL)` : ''} · ${fmtRelativeTime(h.at)}`
                )
                .join(' | ')}
            </div>
          </div>
        )}

        {/* Chart */}
        {w && <BinWallChart wall={w} plan={p} />}

        {/* Trade Plan */}
        {p && (
          <div>
            <h3 className="text-sm font-semibold text-slate-200 mb-2.5">Kế hoạch giao dịch (Paper-trade)</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-800 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-800 bg-slate-950/50">
              <div className="p-3.5">
                <div className="text-xs text-slate-400">Entry tham chiếu</div>
                <div className="text-sm font-mono font-semibold text-slate-100 mt-1 tabular-nums">
                  {fmtPrice(p.entryRef)} {quote}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-xs text-slate-400">Take Profit (+{p.tpPct?.toFixed(1)}%)</div>
                <div className="text-sm font-mono font-semibold text-emerald-400 mt-1 tabular-nums">
                  {fmtPrice(p.tpPrice)} {quote}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-xs text-slate-400">Stop Loss (-{p.slPct}%)</div>
                <div className="text-sm font-mono font-semibold text-rose-400 mt-1 tabular-nums">
                  {fmtPrice(p.slPrice)} {quote}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-xs text-slate-400">Tỷ lệ R:R</div>
                <div className="text-sm font-mono font-semibold text-amber-300 mt-1 tabular-nums">
                  {p.rr != null ? `${p.rr}x` : '—'}
                </div>
              </div>
            </div>
            {(() => {
              const sz = estimateSafeTradeSize(m?.liqUsd);
              if (!sz) return null;
              return (
                <div className="mt-2 px-3 py-2 rounded-md border border-slate-800/80 bg-slate-950/40 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                  <span className="text-slate-400">
                    Size an toàn (~1% trượt giá):{' '}
                    <span className="text-emerald-300 font-semibold">{fmtUsd(sz.safeUsd)}</span>
                  </span>
                  <span className="text-slate-400">
                    Tối đa (~2%): <span className="text-amber-300 font-semibold">{fmtUsd(sz.maxUsd)}</span>
                  </span>
                  {sz.lowLiquidity && (
                    <span className="text-rose-300">LP mỏng — cẩn thận trượt giá khứ hồi</span>
                  )}
                </div>
              );
            })()}
          </div>
        )}

        {/* Market & Wall Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <h3 className="text-sm font-semibold text-slate-200 mb-2.5">
              Thông số Tường ({w?.dexType === 'raydium-clmm' ? 'Raydium CLMM' : 'Meteora DLMM'})
            </h3>
            <dl className="space-y-2 text-xs border-t border-slate-800 pt-2.5">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Khoảng trống tới mép</dt>
                <dd
                  className={`font-mono tabular-nums text-right ${
                    w?.isContinuousWall ? 'text-amber-300' : 'text-emerald-300'
                  }`}
                >
                  {w?.gapPct != null
                    ? `+${w.gapPct.toFixed(1)}%${w.isContinuousWall ? ' (tường rải)' : ''}`
                    : '—'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Lần quét gần nhất</dt>
                <dd className="font-mono text-slate-300 tabular-nums">
                  {fmtRelativeTime(signal.updatedAt || signal.at)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Tỷ lệ supply trong tường</dt>
                <dd className="font-mono text-slate-100 tabular-nums">
                  {w?.wallPct != null ? `${w.wallPct.toFixed(2)}%` : '—'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Giá trị tường ({quote})</dt>
                <dd className="font-mono text-slate-100 tabular-nums">
                  {w?.wallValueQuote != null ? `${w.wallValueQuote.toFixed(2)} ${quote}` : '—'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Thanh khoản mua (Bid)</dt>
                <dd className="font-mono text-slate-100 tabular-nums">
                  {w?.bidQuote != null ? `${w.bidQuote.toFixed(2)} ${quote}` : '—'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Loại thanh khoản</dt>
                <dd className="font-mono text-slate-200">
                  {w?.oneSided === true ? 'Pool 1 phía (thuần tường)' : w?.oneSided === false ? 'Có thanh khoản 2 phía' : 'Chưa xác định'}
                </dd>
              </div>
              {w?.authorities && (
                <div className="flex justify-between">
                  <dt className="text-slate-400">Quyền Mint / Freeze</dt>
                  <dd className="font-mono text-slate-200">
                    {w.authorities.mintRevoked ? 'Mint: Đã thu hồi' : 'Mint: Còn'} · {w.authorities.freezeRevoked ? 'Freeze: Đã thu hồi' : 'Freeze: Còn'}
                  </dd>
                </div>
              )}
              <div className="space-y-2 pt-0.5">
                <div className="flex justify-between">
                  <dt className="text-slate-400">Chủ position tường</dt>
                  <dd className="font-mono text-slate-200 text-right">
                    {w?.owners
                      ? `${w.owners.length} ví`
                      : w?.dexType === 'raydium-clmm'
                        ? 'Chưa hỗ trợ (CLMM)'
                        : onReevaluate
                          ? 'Chưa truy vết (bấm Kiểm tra lại)'
                          : 'Chưa truy vết'}
                  </dd>
                </div>
                {w?.owners && w.owners.length > 0 && (
                  <ul className="border border-slate-800/80 bg-slate-950/50 rounded-md divide-y divide-slate-800/70">
                    {w.owners.map((o, idx) => (
                      <li key={o.owner} className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                        <div className="flex items-center gap-2 min-w-0 font-mono">
                          <span className="text-slate-500 tabular-nums w-4 shrink-0">{idx + 1}.</span>
                          <a
                            href={debotWalletUrl(o.owner)}
                            target="_blank"
                            rel="noreferrer"
                            title={o.owner}
                            className="text-slate-200 hover:text-emerald-300 truncate transition-colors"
                          >
                            {shortAddr(o.owner)}
                          </a>
                          {o.positions > 1 && (
                            <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                              ({o.positions} pos)
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => copyOwner(o.owner)}
                            title="Copy địa chỉ ví"
                            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 px-1.5 py-0.5 rounded border border-slate-800 hover:border-slate-700 cursor-pointer transition-colors"
                          >
                            {copiedOwner === o.owner ? (
                              <Check className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                          <a
                            href={debotWalletUrl(o.owner)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-400 hover:text-emerald-300 underline underline-offset-2"
                          >
                            <span>debot.ai</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </dl>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-200 mb-2.5">
              Dòng tiền Pool chính & Thị trường
            </h3>
            {(() => {
              const flow = m ? assessMainFlow(m) : null;
              const botCheck = m ? assessBotVolume(m) : null;
              return (
                <div className="space-y-2.5 border-t border-slate-800 pt-2.5">
                  {flow && (
                    <div className={`px-2.5 py-2 rounded-md border text-xs ${flow.cls}`}>
                      <div className="font-semibold">{flow.label}</div>
                      <div className="text-[11px] opacity-90 mt-0.5">{flow.note}</div>
                    </div>
                  )}
                  {botCheck && botCheck.level !== 'ORGANIC' && (
                    <div className={`px-2.5 py-2 rounded-md border text-xs ${botCheck.cls}`}>
                      <div className="font-semibold">
                        {botCheck.label}
                        {botCheck.avgTradeUsd5m != null ? ` (TB ${fmtUsd(botCheck.avgTradeUsd5m)}/lệnh)` : ''}
                      </div>
                      <div className="text-[11px] opacity-90 mt-0.5">{botCheck.note}</div>
                    </div>
                  )}
                  <dl className="space-y-2 text-xs">
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-400">Pool chính (dẫn giá)</dt>
                      <dd className="font-mono text-slate-100 text-right tabular-nums">
                        {mainDexLabel(m?.mainDex)}
                        {m?.mainLiqSharePct != null ? ` (${m.mainLiqSharePct.toFixed(0)}% LP)` : ''}
                      </dd>
                    </div>
                    {m && m.mainIsSameAsWall === false && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-400">Pool tường phụ</dt>
                        <dd className="font-mono text-amber-300 text-right tabular-nums">
                          {fmtUsd(m.wallPoolLiqUsd)} LP · {fmtUsd(m.wallPoolVol1h)}/1h
                          {m.wallPoolLiqSharePct != null ? ` (${m.wallPoolLiqSharePct.toFixed(0)}%)` : ''}
                        </dd>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <dt className="text-slate-400">Vốn hóa (MC / FDV)</dt>
                      <dd className="font-mono text-slate-100 tabular-nums">{fmtUsd(m?.mc)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-400">Thanh khoản pool chính (LP)</dt>
                      <dd className="font-mono text-slate-100 tabular-nums">{fmtUsd(m?.liqUsd)}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-400">Volume 5p / 1h / 24h</dt>
                      <dd className="font-mono text-slate-100 tabular-nums text-right">
                        {m?.vol5m != null ? fmtUsd(m.vol5m) : '—'} / {fmtUsd(m?.vol1h)} /{' '}
                        {m?.vol24h != null ? fmtUsd(m.vol24h) : '—'}
                      </dd>
                    </div>
                    {m?.volAccel != null && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-400">Nhịp tiền 5p so với TB 1h</dt>
                        <dd
                          className={`font-mono tabular-nums ${
                            m.volAccel >= 1.3
                              ? 'text-emerald-300'
                              : m.volAccel < 0.5
                                ? 'text-rose-300'
                                : 'text-slate-200'
                          }`}
                        >
                          {m.volAccel.toFixed(2)}x
                        </dd>
                      </div>
                    )}
                    {m?.volToLiq1h != null && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-400">Vòng quay Vol 1h / LP</dt>
                        <dd className="font-mono text-slate-100 tabular-nums">
                          {m.volToLiq1h.toFixed(2)}x
                        </dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-400">Mua / Bán 5p (lệnh)</dt>
                      <dd className="font-mono text-slate-100 tabular-nums">
                        {m?.buys5m != null || m?.sells5m != null
                          ? `${m?.buys5m ?? 0} / ${m?.sells5m ?? 0}`
                          : '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-400">Tỷ lệ Mua/Bán 1h</dt>
                      <dd className="font-mono text-slate-100 tabular-nums text-right">
                        {m?.bs != null
                          ? `${m.bs.toFixed(2)}${
                              m.buys1h != null && m.sells1h != null
                                ? ` (${m.buys1h}/${m.sells1h})`
                                : m.buyers1h > 0
                                  ? ` (${m.buyers1h} buyers)`
                                  : ''
                            }`
                          : '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-400">Biến động 5p / 1h</dt>
                      <dd className="font-mono text-slate-100 tabular-nums">
                        {m ? `${m.chg5m.toFixed(1)}% / ${m.chg1h.toFixed(1)}%` : '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-400">Tuổi pool</dt>
                      <dd className="font-mono text-slate-100 tabular-nums">{fmtAgeMin(m?.ageMin)}</dd>
                    </div>
                  </dl>
                </div>
              );
            })()}
          </div>
        </div>

        {/* Reasons & Fails */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-slate-800 pt-4">
          <div>
            <h4 className="text-xs font-semibold text-emerald-400 mb-2">Điểm cộng đạt được</h4>
            {signal.reasons && signal.reasons.length > 0 ? (
              <ul className="space-y-1 text-xs text-slate-300">
                {signal.reasons.map((r, i) => (
                  <li key={i}>+ {r}</li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-500">Không có ghi chú điểm cộng.</p>
            )}
          </div>
          <div>
            <h4 className="text-xs font-semibold text-rose-400 mb-2">Điểm trừ / Điều kiện chưa đạt</h4>
            {signal.fails && signal.fails.length > 0 ? (
              <ul className="space-y-1 text-xs text-rose-300">
                {signal.fails.map((f, i) => (
                  <li key={i}>× {f}</li>
                ))}
              </ul>
            ) : signal.reason ? (
              <p className="text-xs text-rose-300">× {signal.reason}</p>
            ) : (
              <p className="text-xs text-slate-400">Đạt tất cả bộ lọc an toàn & tường.</p>
            )}
          </div>
        </div>

        {/* External Links */}
        <div className="flex flex-wrap items-center gap-3 border-t border-slate-800 pt-4 text-xs">
          <a
            href={debotUrl(signal.mint)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-emerald-500/50 text-emerald-300 hover:border-emerald-400 transition-colors"
          >
            <span>debot.ai</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          {w?.pool && (
            <a
              href={`https://www.geckoterminal.com/solana/pools/${w.pool}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 text-slate-200 hover:border-slate-500 transition-colors"
            >
              <span>GeckoTerminal</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          <a
            href={`https://dexscreener.com/solana/${signal.mint}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 text-slate-200 hover:border-slate-500 transition-colors"
          >
            <span>DexScreener</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href={`https://app.bubblemaps.io/sol/token/${signal.mint}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 text-slate-200 hover:border-slate-500 transition-colors"
          >
            <span>Bubblemaps</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href={`https://rugcheck.xyz/tokens/${signal.mint}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 text-slate-200 hover:border-slate-500 transition-colors"
          >
            <span>RugCheck</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
