import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { OverviewResponse, RuntimeFilterConfig } from '../types/wall';

interface InfraSetupPanelProps {
  overview: OverviewResponse;
  onSaveConfig: (patch: Partial<RuntimeFilterConfig>) => Promise<void>;
}

const SUPABASE_SQL = `create table if not exists wall_signals (
  mint text primary key,
  symbol text,
  pool text,
  status text,
  score int,
  gap_pct numeric,
  wall_pct numeric,
  wall_value_quote numeric,
  quote_symbol text,
  one_sided boolean,
  active_price numeric,
  front_price numeric,
  tp_price numeric,
  sl_price numeric,
  rr numeric,
  owners jsonb,
  market jsonb,
  reasons jsonb,
  fails jsonb,
  first_seen timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists wall_events (
  id bigserial primary key,
  mint text,
  symbol text,
  type text,
  detail jsonb,
  created_at timestamptz default now()
);

alter table wall_signals enable row level security;
alter table wall_events enable row level security;`;

const CLOUDFLARE_WORKER = `// wrangler.toml: [triggers] crons = ["*/10 * * * *"]
export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(fetch(env.RENDER_URL + "/health"));
  },
  async fetch(req, env) {
    const mint = new URL(req.url).searchParams.get("mint");
    if (!mint) return new Response("thiếu ?mint=", { status: 400 });
    return fetch(\`\${env.RENDER_URL}/check?mint=\${mint}\`, {
      headers: { "x-key": env.CHECK_KEY },
    });
  },
};`;

function CopyBlock({ title, code }: { title: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <details className="border border-slate-800 bg-slate-950/70 rounded-lg overflow-hidden group">
      <summary className="px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer list-none">
        <span className="text-xs font-medium text-slate-200">{title}</span>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            void handleCopy();
          }}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs text-slate-300 hover:text-emerald-400 border border-slate-800 rounded transition-colors cursor-pointer shrink-0"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Đã chép' : 'Copy'}</span>
        </button>
      </summary>
      <pre className="p-3.5 border-t border-slate-800 text-xs font-mono text-slate-300 overflow-x-auto leading-relaxed">{code}</pre>
    </details>
  );
}

type NumericConfigKey =
  | 'dailyCreditBudget'
  | 'scanEverySec'
  | 'watchEverySec'
  | 'maxLookups'
  | 'minLiqUsd'
  | 'minMcUsd'
  | 'maxMcUsd'
  | 'minAgeMin'
  | 'maxAgeMin'
  | 'minVolH1'
  | 'minBs'
  | 'minChg5m'
  | 'minWallPct'
  | 'minGapPct'
  | 'maxGapPct'
  | 'tpBufferPct'
  | 'slPct'
  | 'minRr'
  | 'minScore'
  | 'oneSidedRatio';

const NUMERIC_FIELDS: ReadonlyArray<readonly [NumericConfigKey, string]> = [
  ['minLiqUsd', 'LP tối thiểu ($)'],
  ['minVolH1', 'Vol 1h tối thiểu ($)'],
  ['minScore', 'Điểm SIGNAL tối thiểu'],
  ['minWallPct', 'Tường tối thiểu (%)'],
  ['minGapPct', 'Gap tối thiểu (%)'],
  ['maxGapPct', 'Gap tối đa (%)'],
  ['tpBufferPct', 'Đệm TP dưới mép (%)'],
  ['slPct', 'Stop Loss (%)'],
  ['minRr', 'RR tối thiểu'],
  ['oneSidedRatio', 'Bên mua tối đa (tỷ lệ)'],
  ['dailyCreditBudget', 'Budget Helius/ngày'],
  ['scanEverySec', 'Chu kỳ quét (giây)'],
  ['maxLookups', 'Max CA / vòng'],
];

const ALL_NUMERIC_KEYS: NumericConfigKey[] = [
  'minMcUsd',
  'maxMcUsd',
  ...NUMERIC_FIELDS.map(([k]) => k),
  'watchEverySec',
  'minAgeMin',
  'maxAgeMin',
  'minBs',
  'minChg5m',
];

function configToDrafts(cfg: RuntimeFilterConfig): Record<NumericConfigKey, string> {
  const out = {} as Record<NumericConfigKey, string>;
  for (const key of ALL_NUMERIC_KEYS) {
    out[key] = String(cfg[key]);
  }
  return out;
}

function parseFlexibleNum(raw: string): number | null {
  const cleaned = raw.trim().replace(/[,$\s_]/g, '').toLowerCase();
  if (!cleaned) return null;
  const match = cleaned.match(/^(-?\d+(?:\.\d+)?)([km])?$/);
  if (!match) return null;
  const base = Number(match[1]);
  if (!Number.isFinite(base)) return null;
  const suffix = match[2];
  if (suffix === 'k') return Math.round(base * 1000);
  if (suffix === 'm') return Math.round(base * 1_000_000);
  return base;
}

function fmtCompactUsd(val: number | null): string {
  if (val == null || !Number.isFinite(val)) return '—';
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}K`;
  return `$${val.toFixed(0)}`;
}

const MC_PRESETS: ReadonlyArray<{ label: string; min: number; max: number }> = [
  { label: '$20K – $500K', min: 20000, max: 500000 },
  { label: '$65K – $2M', min: 65000, max: 2000000 },
  { label: '$65K – $5M', min: 65000, max: 5000000 },
  { label: '$100K – $10M', min: 100000, max: 10000000 },
];

export function InfraSetupPanel({ overview, onSaveConfig }: InfraSetupPanelProps) {
  const [drafts, setDrafts] = useState<Record<NumericConfigKey, string>>(() =>
    configToDrafts(overview.config)
  );
  const [flags, setFlags] = useState({
    requireKnownQuote: overview.config.requireKnownQuote,
    requireNoFreeze: overview.config.requireNoFreeze,
    requireNoMint: overview.config.requireNoMint,
    traceOwner: overview.config.traceOwner,
    enableRaydiumClmm: overview.config.enableRaydiumClmm,
    onlyDexPaid: overview.config.onlyDexPaid,
    onlyPumpGraduated: overview.config.onlyPumpGraduated,
  });
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (dirty) return;
    setDrafts(configToDrafts(overview.config));
    setFlags({
      requireKnownQuote: overview.config.requireKnownQuote,
      requireNoFreeze: overview.config.requireNoFreeze,
      requireNoMint: overview.config.requireNoMint,
      traceOwner: overview.config.traceOwner,
      enableRaydiumClmm: overview.config.enableRaydiumClmm,
      onlyDexPaid: overview.config.onlyDexPaid,
      onlyPumpGraduated: overview.config.onlyPumpGraduated,
    });
  }, [overview.config, dirty]);

  const updateDraft = (key: NumericConfigKey, value: string) => {
    setDirty(true);
    setSavedMsg(null);
    setErrorMsg(null);
    setDrafts((prev) => ({ ...prev, [key]: value }));
  };

  const applyMcPreset = (min: number, max: number) => {
    setDirty(true);
    setSavedMsg(null);
    setErrorMsg(null);
    setDrafts((prev) => ({
      ...prev,
      minMcUsd: String(min),
      maxMcUsd: String(max),
    }));
  };

  const parsedMinMc = parseFlexibleNum(drafts.minMcUsd);
  const parsedMaxMc = parseFlexibleNum(drafts.maxMcUsd);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    setErrorMsg(null);

    const payload: Partial<RuntimeFilterConfig> = { ...flags };
    for (const key of ALL_NUMERIC_KEYS) {
      const parsed = parseFlexibleNum(drafts[key]);
      if (parsed == null) {
        setErrorMsg(`Giá trị "${drafts[key]}" ở ô ${key} chưa hợp lệ (nhập số, vd: 65000 hoặc 65k).`);
        return;
      }
      payload[key] = parsed;
    }

    if ((payload.minMcUsd ?? 0) > (payload.maxMcUsd ?? 0)) {
      setErrorMsg('MC tối thiểu không thể lớn hơn MC tối đa.');
      return;
    }

    setSaving(true);
    try {
      await onSaveConfig(payload);
      setDirty(false);
      setSavedMsg(
        `Đã lưu (${fmtCompactUsd(payload.minMcUsd ?? null)} – ${fmtCompactUsd(payload.maxMcUsd ?? null)}).`
      );
    } catch (err: unknown) {
      setErrorMsg((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const locked = Boolean(overview.integrations.authProtected && !overview.integrations.authenticated);

  const envItems = [
    {
      key: 'HELIUS_RPC_URL',
      active: overview.integrations.heliusRpc,
      required: true,
      desc: 'RPC Helius Free (1M credits/tháng) để đọc bin Meteora DLMM & mint authority.',
    },
    {
      key: 'SUPABASE_URL & SUPABASE_SERVICE_KEY',
      active: overview.integrations.supabase,
      required: true,
      desc: 'Lưu wall_signals & wall_events, khôi phục kèo theo dõi khi Render sleep/wake.',
    },
    {
      key: 'CHECK_KEY',
      active: overview.integrations.authProtected,
      required: false,
      desc: 'Khóa bảo vệ các endpoint /check, /signals, quét tay và sửa ngưỡng trên web.',
    },
    {
      key: 'TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID',
      active: overview.integrations.telegram,
      required: false,
      desc: 'Nhận cảnh báo SIGNAL, NEAR_FRONT, WALL_EATEN, WALL_PULLED qua Telegram.',
    },
  ];

  return (
    <div className="space-y-5 sm:space-y-8">
      {/* Runtime Filter Tuning */}
      <section className="border border-slate-800/80 bg-slate-900/60 rounded-lg p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3.5 mb-4">
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-slate-100">Tinh chỉnh bộ lọc & Quota</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Hỗ trợ nhập thẳng số hoặc viết tắt như <span className="font-mono text-slate-300">65k</span>,{' '}
              <span className="font-mono text-slate-300">2.5m</span>. Áp dụng ngay cho Feed & vòng quét mới.
            </p>
          </div>
          {dirty && <span className="text-xs font-medium text-amber-400">Có thay đổi chưa lưu</span>}
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Dedicated Market Cap Range Block */}
          <div className="border border-slate-800 bg-slate-950/60 rounded-lg p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">Khung vốn hoá lọc (Market Cap)</span>
              <span className="text-xs font-mono text-emerald-400 tabular-nums">
                {fmtCompactUsd(parsedMinMc)} – {fmtCompactUsd(parsedMaxMc)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[11px] sm:text-xs text-slate-400 block mb-1">MC tối thiểu ($)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="vd: 65000 hoặc 65k"
                  value={drafts.minMcUsd}
                  onChange={(e) => updateDraft('minMcUsd', e.target.value)}
                  className="w-full px-3 py-2 text-base sm:text-xs font-mono bg-slate-950 border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-emerald-500 tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-[11px] sm:text-xs text-slate-400 block mb-1">MC tối đa ($)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="vd: 5000000 hoặc 5m"
                  value={drafts.maxMcUsd}
                  onChange={(e) => updateDraft('maxMcUsd', e.target.value)}
                  className="w-full px-3 py-2 text-base sm:text-xs font-mono bg-slate-950 border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-emerald-500 tabular-nums"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {MC_PRESETS.map((preset) => {
                const active = parsedMinMc === preset.min && parsedMaxMc === preset.max;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyMcPreset(preset.min, preset.max)}
                    className={`min-h-[36px] px-2.5 py-1.5 text-[11px] sm:text-xs font-mono rounded-md border transition-colors cursor-pointer tabular-nums ${
                      active
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-800 bg-slate-900/80 text-slate-300 hover:border-slate-700 hover:text-slate-100'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
            {NUMERIC_FIELDS.map(([key, label]) => (
              <label key={key} className="block">
                <span className="text-[11px] sm:text-xs text-slate-400 block mb-1 truncate">{label}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={drafts[key]}
                  onChange={(e) => updateDraft(key, e.target.value)}
                  className="w-full px-3 py-2 text-base sm:text-xs font-mono bg-slate-950 border border-slate-800 rounded-md text-slate-100 focus:outline-none focus:border-emerald-500 tabular-nums"
                />
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-center gap-3 sm:gap-5 pt-1 text-xs text-slate-300">
            <label className="min-h-[36px] inline-flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={flags.requireKnownQuote}
                onChange={(e) => {
                  setDirty(true);
                  setSavedMsg(null);
                  setFlags((p) => ({ ...p, requireKnownQuote: e.target.checked }));
                }}
                className="w-4 h-4 accent-emerald-500"
              />
              <span>Chỉ nhận quote SOL/USDC/USDT</span>
            </label>
            <label className="min-h-[36px] inline-flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={flags.requireNoFreeze}
                onChange={(e) => {
                  setDirty(true);
                  setSavedMsg(null);
                  setFlags((p) => ({ ...p, requireNoFreeze: e.target.checked }));
                }}
                className="w-4 h-4 accent-emerald-500"
              />
              <span>Đã thu hồi Freeze Authority</span>
            </label>
            <label className="min-h-[36px] inline-flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={flags.requireNoMint}
                onChange={(e) => {
                  setDirty(true);
                  setSavedMsg(null);
                  setFlags((p) => ({ ...p, requireNoMint: e.target.checked }));
                }}
                className="w-4 h-4 accent-emerald-500"
              />
              <span>Đã thu hồi Mint Authority</span>
            </label>
            <label className="min-h-[36px] inline-flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={flags.traceOwner}
                onChange={(e) => {
                  setDirty(true);
                  setSavedMsg(null);
                  setFlags((p) => ({ ...p, traceOwner: e.target.checked }));
                }}
                className="w-4 h-4 accent-emerald-500"
              />
              <span>Truy vết ví chủ khi đạt SIGNAL</span>
            </label>
            <label className="min-h-[36px] inline-flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={flags.enableRaydiumClmm}
                onChange={(e) => {
                  setDirty(true);
                  setSavedMsg(null);
                  setFlags((p) => ({ ...p, enableRaydiumClmm: e.target.checked }));
                }}
                className="w-4 h-4 accent-emerald-500"
              />
              <span>Soi tường thêm Raydium CLMM</span>
            </label>
            <label className="min-h-[36px] inline-flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={flags.onlyDexPaid}
                onChange={(e) => {
                  setDirty(true);
                  setSavedMsg(null);
                  setFlags((p) => ({ ...p, onlyDexPaid: e.target.checked }));
                }}
                className="w-4 h-4 accent-emerald-500"
              />
              <span>Chỉ quét CA có Dex Paid / Boost / Ad</span>
            </label>
            <label className="min-h-[36px] inline-flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={flags.onlyPumpGraduated}
                onChange={(e) => {
                  setDirty(true);
                  setSavedMsg(null);
                  setFlags((p) => ({ ...p, onlyPumpGraduated: e.target.checked }));
                }}
                className="w-4 h-4 accent-emerald-500"
              />
              <span>Chỉ quét Pump đã tốt nghiệp (Key MC)</span>
            </label>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="text-xs min-h-[20px]">
              {locked && (
                <span className="text-amber-400">
                  Cần nhập CHECK_KEY ở trang chính để lưu cấu hình lên server.
                </span>
              )}
              {!locked && savedMsg && <span className="text-emerald-400">{savedMsg}</span>}
              {errorMsg && <span className="text-rose-400">{errorMsg}</span>}
            </div>
            <button
              type="submit"
              disabled={saving || locked}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-md transition-colors cursor-pointer shrink-0"
            >
              {saving ? 'Đang lưu...' : 'Lưu bộ lọc'}
            </button>
          </div>
        </form>
      </section>

      {/* Render & Supabase Free Blueprint */}
      <section className="border border-slate-800/80 bg-slate-900/60 rounded-lg p-5 sm:p-6 space-y-6">
        <div>
          <h2 className="text-base font-semibold text-slate-100">Hướng dẫn triển khai Render Free & Supabase Free</h2>
          <p className="text-xs text-slate-400 mt-1">
            Toàn bộ ứng dụng chạy gọn trong 1 Render Web Service gói Free (gồm API, trình quét nền và giao diện web), kết nối Supabase Free qua REST API.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="border border-slate-800 bg-slate-950/60 rounded-lg p-4 space-y-2.5 text-xs">
            <div className="font-semibold text-slate-100">Thiết lập Render Web Service (Free)</div>
            <div className="flex justify-between">
              <span className="text-slate-400">Runtime</span>
              <span className="font-mono text-slate-200">Node 22+</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Build Command</span>
              <span className="font-mono text-slate-200">npm install && npm run build</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Start Command</span>
              <span className="font-mono text-slate-200">npm start</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Health Check Path</span>
              <span className="font-mono text-emerald-400">/health</span>
            </div>
          </div>

          <div className="border border-slate-800 bg-slate-950/60 rounded-lg p-4 space-y-2.5 text-xs">
            <div className="font-semibold text-slate-100">Trạng thái Biến môi trường hiện tại</div>
            {envItems.map((item) => (
              <div key={item.key} className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-slate-200">{item.key}</div>
                  <div className="text-slate-400 mt-0.5">{item.desc}</div>
                </div>
                <span
                  className={`font-mono whitespace-nowrap shrink-0 ${
                    item.active ? 'text-emerald-400' : item.required ? 'text-amber-400' : 'text-slate-500'
                  }`}
                >
                  {item.active ? 'Đã cấu hình' : item.required ? 'Cần cấu hình' : 'Tùy chọn'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <CopyBlock title="1. Supabase SQL Editor (Chạy 1 lần)" code={SUPABASE_SQL} />
          <CopyBlock title="2. Cloudflare Worker Keep-Alive (Ping /health mỗi 10 phút)" code={CLOUDFLARE_WORKER} />
        </div>
      </section>
    </div>
  );
}
