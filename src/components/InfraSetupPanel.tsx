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

export function InfraSetupPanel({ overview, onSaveConfig }: InfraSetupPanelProps) {
  const [form, setForm] = useState<RuntimeFilterConfig>(overview.config);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setForm(overview.config);
  }, [overview.config]);

  const updateNum = (key: keyof RuntimeFilterConfig, value: string) => {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      setForm((prev) => ({ ...prev, [key]: parsed }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);
    try {
      await onSaveConfig(form);
      setSavedMsg('Đã cập nhật bộ lọc runtime trên server.');
    } catch (err: unknown) {
      setErrorMsg((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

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
              Áp dụng ngay cho các vòng quét tiếp theo trên server.
            </p>
          </div>
          {savedMsg && <span className="text-xs text-emerald-400">{savedMsg}</span>}
          {errorMsg && <span className="text-xs text-rose-400">{errorMsg}</span>}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
            {(
              [
                ['dailyCreditBudget', 'Budget Helius/ngày', 1000],
                ['scanEverySec', 'Chu kỳ quét (giây)', 10],
                ['maxLookups', 'Max CA / vòng', 1],
                ['minScore', 'Điểm SIGNAL tối thiểu', 1],
                ['minWallPct', 'Tường tối thiểu (%)', 0.5],
                ['minGapPct', 'Gap tối thiểu (%)', 1],
                ['maxGapPct', 'Gap tối đa (%)', 5],
                ['tpBufferPct', 'Đệm TP dưới mép (%)', 0.5],
                ['slPct', 'Stop Loss (%)', 1],
                ['minRr', 'RR tối thiểu', 0.1],
                ['oneSidedRatio', 'Bên mua tối đa (tỷ lệ)', 0.05],
                ['minMcUsd', 'MC tối thiểu ($)', 5000],
                ['maxMcUsd', 'MC tối đa ($)', 100000],
                ['minLiqUsd', 'LP tối thiểu ($)', 1000],
                ['minVolH1', 'Vol 1h tối thiểu ($)', 500],
              ] as const
            ).map(([key, label, step]) => (
              <label key={key} className="block">
                <span className="text-[11px] sm:text-xs text-slate-400 block mb-1 truncate">{label}</span>
                <input
                  type="number"
                  step={step}
                  value={Number(form[key])}
                  onChange={(e) => updateNum(key, e.target.value)}
                  className="w-full px-3 py-2 text-base sm:text-xs font-mono bg-slate-950 border border-slate-800 rounded-md text-slate-100 focus:outline-none focus:border-emerald-500 tabular-nums"
                />
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-center gap-3 sm:gap-5 pt-1 text-xs text-slate-300">
            <label className="min-h-[36px] inline-flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.requireKnownQuote}
                onChange={(e) => setForm((p) => ({ ...p, requireKnownQuote: e.target.checked }))}
                className="w-4 h-4 accent-emerald-500"
              />
              <span>Chỉ nhận quote SOL/USDC/USDT</span>
            </label>
            <label className="min-h-[36px] inline-flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.requireNoFreeze}
                onChange={(e) => setForm((p) => ({ ...p, requireNoFreeze: e.target.checked }))}
                className="w-4 h-4 accent-emerald-500"
              />
              <span>Đã thu hồi Freeze Authority</span>
            </label>
            <label className="min-h-[36px] inline-flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.requireNoMint}
                onChange={(e) => setForm((p) => ({ ...p, requireNoMint: e.target.checked }))}
                className="w-4 h-4 accent-emerald-500"
              />
              <span>Đã thu hồi Mint Authority</span>
            </label>
            <label className="min-h-[36px] inline-flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.traceOwner}
                onChange={(e) => setForm((p) => ({ ...p, traceOwner: e.target.checked }))}
                className="w-4 h-4 accent-emerald-500"
              />
              <span>Truy vết ví chủ khi đạt SIGNAL</span>
            </label>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-md transition-colors cursor-pointer"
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
