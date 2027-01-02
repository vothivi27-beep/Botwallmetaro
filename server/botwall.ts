import { createRequire } from 'node:module';
import { Connection, PublicKey } from '@solana/web3.js';
import {
  address,
  createDefaultRpcTransport,
  createSolanaRpcFromTransport,
  getAddressEncoder,
  getProgramDerivedAddress,
} from '@solana/kit';
import type {
  BinBucket,
  BotVolumeLevel,
  CaptureStatRecord,
  CaptureStatsPayload,
  DexPaidTags,
  DiscoverCandidate,
  MarketMetrics,
  OverviewResponse,
  PaperBucketStats,
  PaperSummary,
  PaperTradeRecord,
  PaperTradeSource,
  RecentEvaluation,
  RevivalCandidate,
  RevivalStage,
  RuntimeFilterConfig,
  SignalStatus,
  SmartPositionStatus,
  SmartSidewayHolder,
  SmartSidewaySignal,
  SmartWalletAction,
  SmartWalletEntry,
  SmartWalletHit,
  SmartWebhookStatus,
  TradePlan,
  WallAnalysis,
  WallEventRecord,
  WallOwner,
  WallSignalRecord,
  WatchItem,
} from '../src/types/wall.ts';

const require = createRequire(import.meta.url);
const DlmmPkg = require('@meteora-ag/dlmm');
const DLMM = [DlmmPkg, DlmmPkg?.default, DlmmPkg?.default?.default].find(
  (x) => typeof x?.create === 'function'
);

const E = process.env;
const num = (k: string, d: number): number =>
  E[k] !== undefined && E[k] !== '' && Number.isFinite(Number(E[k])) ? Number(E[k]) : d;
const bool = (k: string, d: boolean): boolean =>
  E[k] === undefined || E[k] === ''
    ? d
    : ['1', 'true', 'yes', 'on'].includes(String(E[k]).toLowerCase());

const cleanEnv = (v: string | undefined): string => {
  let s = (v || '').trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  return s;
};

const normalizeHeliusRpc = (raw: string | undefined): { url: string; warning: string | null } => {
  const s = cleanEnv(raw);
  if (!s) return { url: '', warning: null };
  let candidate = s;
  if (/^[a-zA-Z0-9_-]{20,}$/.test(s) && !s.includes('.') && !s.includes('/')) {
    candidate = `https://mainnet.helius-rpc.com/?api-key=${s}`;
  } else if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { url: '', warning: 'HELIUS_RPC_URL phải bắt đầu bằng https://' };
    }
    return { url: parsed.toString(), warning: null };
  } catch {
    return { url: '', warning: 'HELIUS_RPC_URL không đúng định dạng URL (cần dạng https://mainnet.helius-rpc.com/?api-key=...)' };
  }
};

const normalizeHttpUrl = (raw: string | undefined, name: string): { url: string; warning: string | null } => {
  const s = cleanEnv(raw).replace(/\/+$/, '');
  if (!s) return { url: '', warning: null };
  const candidate = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const parsed = new URL(candidate);
    return { url: parsed.toString().replace(/\/+$/, ''), warning: null };
  } catch {
    return { url: '', warning: `${name} không đúng định dạng URL` };
  }
};

const heliusInit = normalizeHeliusRpc(E.HELIUS_RPC_URL);
const supabaseInit = normalizeHttpUrl(E.SUPABASE_URL, 'SUPABASE_URL');
const gtBaseInit = normalizeHttpUrl(E.GT_BASE_URL || 'https://api.geckoterminal.com/api/v2', 'GT_BASE_URL');

export const ENV_CFG = {
  rpc: heliusInit.url,
  rpcWarning: heliusInit.warning,
  port: num('PORT', 3000),
  rpcMinGapMs: num('RPC_MIN_GAP_MS', 140),
  gtBase: gtBaseInit.url || 'https://api.geckoterminal.com/api/v2',
  gtKey: cleanEnv(E.GT_API_KEY),
  gtGapMs: num('GT_MIN_GAP_MS', 2300),
  watchConcurrency: num('WATCH_CONCURRENCY', 3),
  recheckMin: num('RECHECK_MIN', 25),
  gapRecheckMin: num('GAP_RECHECK_MIN', 10),
  poolCacheMin: num('POOL_CACHE_MIN', 30),
  mintCacheMin: num('MINT_CACHE_MIN', 15),
  frontCumPct: num('FRONT_CUM_PCT', 0.2),
  scanRangePct: num('SCAN_RANGE_PCT', 400),
  maxBins: num('MAX_BINS', 4000),
  meteoraNewPages: num('METEORA_NEW_PAGES', 2),
  meteoraVolPages: num('METEORA_VOL_PAGES', 3),
  meteoraPageSize: num('METEORA_PAGE_SIZE', 100),
  nearFrontPct: num('NEAR_FRONT_PCT', 4),
  watchTtlMin: num('WATCH_TTL_MIN', 180),
  watchMax: num('WATCH_MAX', 15),
  alertCooldownMin: num('ALERT_COOLDOWN_MIN', 60),
  sbUrl: supabaseInit.url,
  sbWarning: supabaseInit.warning,
  sbKey: cleanEnv(E.SUPABASE_SERVICE_KEY),
  tgToken: cleanEnv(E.TELEGRAM_BOT_TOKEN),
  tgChat: cleanEnv(E.TELEGRAM_CHAT_ID),
  checkKey: cleanEnv(E.CHECK_KEY),
  heliusWebhookSecret: cleanEnv(E.HELIUS_WEBHOOK_SECRET),
  heliusApiKey: cleanEnv(E.HELIUS_API_KEY),
  publicAppUrl: normalizeHttpUrl(E.PUBLIC_APP_URL, 'PUBLIC_APP_URL').url,
};

export const runtimeCfg: RuntimeFilterConfig = {
  dailyCreditBudget: num('HELIUS_DAILY_CREDIT_BUDGET', 26000),
  scanEverySec: num('SCAN_EVERY_SEC', 150),
  watchEverySec: num('WATCH_EVERY_SEC', 120),
  maxLookups: num('MAX_LOOKUPS_PER_CYCLE', 8),
  minLiqUsd: num('MIN_LIQ_USD', 8000),
  minMcUsd: num('MIN_MC_USD', 20000),
  maxMcUsd: num('MAX_MC_USD', 5000000),
  minAgeMin: num('MIN_AGE_MIN', 3),
  maxAgeMin: num('MAX_AGE_MIN', 4320),
  minVolH1: num('MIN_VOL_H1_USD', 2500),
  minBs: num('MIN_BUY_SELL_H1', 0.85),
  minChg5m: num('MIN_CHG_5M', -12),
  minWallPct: num('MIN_WALL_PCT', 1.0),
  minGapPct: num('MIN_GAP_PCT', 10),
  maxGapPct: num('MAX_GAP_PCT', 180),
  tpBufferPct: num('TP_BUFFER_PCT', 3),
  slPct: num('SL_PCT', 12),
  minRr: num('MIN_RR', 1.0),
  minScore: num('MIN_SCORE', 52),
  oneSidedRatio: num('ONE_SIDED_RATIO', 0.2),
  requireKnownQuote: bool('REQUIRE_KNOWN_QUOTE', true),
  requireNoFreeze: bool('REQUIRE_NO_FREEZE', true),
  requireNoMint: bool('REQUIRE_NO_MINT', false),
  traceOwner: bool('TRACE_OWNER', true),
  enableRaydiumClmm: bool('ENABLE_RAYDIUM_CLMM', true),
  onlyDexPaid: bool('ONLY_DEX_PAID', false),
  onlyPumpGraduated: bool('ONLY_PUMP_GRADUATED', false),
};

const WSOL = 'So11111111111111111111111111111111111111112';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const USDT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';
const DLMM_PROGRAM = 'LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo';
const CLMM_PROGRAM = 'CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK';
const ADDRESS_ENCODER = getAddressEncoder();
const QUOTES: Record<string, { sym: string; dec: number }> = {
  [WSOL]: { sym: 'SOL', dec: 9 },
  [USDC]: { sym: 'USDC', dec: 6 },
  [USDT]: { sym: 'USDT', dec: 6 },
};
const STABLES = new Set([WSOL, USDC, USDT]);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);
const n = (v: unknown): number => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] || c));
const fmtUsd = (v: number | null | undefined): string =>
  v == null || !Number.isFinite(v)
    ? '?'
    : v >= 1e6
      ? `$${(v / 1e6).toFixed(2)}M`
      : v >= 1e3
        ? `$${(v / 1e3).toFixed(1)}K`
        : `$${v.toFixed(0)}`;
const sig = (x: number, d = 8): number | null =>
  Number.isFinite(x) ? Number(x.toPrecision(d)) : null;

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, idx: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let idx = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const i = idx++;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}

async function withRetry<T>(fn: () => Promise<T>, label = '', tries = 4): Promise<T> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e: unknown) {
      last = e;
      const m = String((e as Error)?.message || e);
      const transient = /429|rate limit|too many|timeout|timed out|ETIMEDOUT|ECONNRESET|fetch failed|502|503|504/i.test(m);
      if (!transient || i === tries - 1) break;
      await sleep(1000 * 2 ** i);
    }
  }
  const err = last instanceof Error ? last : new Error(String(last));
  if (label) err.message = `[${label}] ${err.message}`;
  throw err;
}

async function fetchJson(url: string, opts: RequestInit = {}, timeoutMs = 15000): Promise<unknown> {
  const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status} ${url.slice(0, 90)}`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// ─────────────────────────────── GECKOTERMINAL ───────────────────────────────
let gtNext = 0;
async function gt(path: string): Promise<{ data?: unknown[] }> {
  for (let i = 0; i < 2; i++) {
    const slot = Math.max(Date.now(), gtNext);
    gtNext = slot + ENV_CFG.gtGapMs;
    if (slot > Date.now()) await sleep(slot - Date.now());
    const headers: Record<string, string> = { accept: 'application/json;version=20230302' };
    if (ENV_CFG.gtKey) headers['x-cg-demo-api-key'] = ENV_CFG.gtKey;
    try {
      return (await fetchJson(ENV_CFG.gtBase + path, { headers })) as { data?: unknown[] };
    } catch (e: unknown) {
      const status = (e as { status?: number }).status;
      if (status === 429 || (status != null && status >= 500 && status < 600)) {
        gtNext = Date.now() + 2500 * (i + 1);
        continue;
      }
      throw e;
    }
  }
  throw new Error('GeckoTerminal quá tải: ' + path);
}

interface ParsedGtPool {
  address: string;
  name: string;
  dex: string;
  baseMint: string;
  quoteMint: string;
  createdAt: number | null;
  liqUsd: number;
  mc: number;
  priceUsd: number;
  vol: { m5: number; h1: number; h24: number };
  chg: { m5: number; h1: number; h24: number };
  tx: {
    m5: { buys: number; sells: number; buyers: number; sellers: number };
    h1: { buys: number; sells: number; buyers: number; sellers: number };
  };
}

function parseGtPool(p: unknown): ParsedGtPool {
  const obj = (p || {}) as Record<string, unknown>;
  const a = (obj.attributes || {}) as Record<string, unknown>;
  const rel = (obj.relationships || {}) as Record<string, unknown>;
  const id = (x: unknown) => {
    const d = (x as { data?: { id?: string } })?.data?.id;
    return String(d || '').replace(/^solana_/, '');
  };
  const transactions = (a.transactions || {}) as Record<string, Record<string, unknown>>;
  const tx = (k: 'm5' | 'h1') => ({
    buys: n(transactions?.[k]?.buys),
    sells: n(transactions?.[k]?.sells),
    buyers: n(transactions?.[k]?.buyers),
    sellers: n(transactions?.[k]?.sellers),
  });
  const volUsd = (a.volume_usd || {}) as Record<string, unknown>;
  const chgPct = (a.price_change_percentage || {}) as Record<string, unknown>;
  return {
    address: String(a.address || ''),
    name: String(a.name || ''),
    dex: String((rel.dex as { data?: { id?: string } })?.data?.id || ''),
    baseMint: id(rel.base_token),
    quoteMint: id(rel.quote_token),
    createdAt: a.pool_created_at ? Date.parse(String(a.pool_created_at)) : null,
    liqUsd: n(a.reserve_in_usd),
    mc: n(a.market_cap_usd) || n(a.fdv_usd),
    priceUsd: n(a.base_token_price_usd),
    vol: { m5: n(volUsd.m5), h1: n(volUsd.h1), h24: n(volUsd.h24) },
    chg: { m5: n(chgPct.m5), h1: n(chgPct.h1), h24: n(chgPct.h24) },
    tx: { m5: tx('m5'), h1: tx('h1') },
  };
}

const memeMintOf = (p: ParsedGtPool): string | null =>
  p.baseMint && !STABLES.has(p.baseMint)
    ? p.baseMint
    : p.quoteMint && !STABLES.has(p.quoteMint)
      ? p.quoteMint
      : null;

// ───────────────────────────────────── TRẠNG THÁI ────────────────────────────────────
const utcDay = () => new Date().toISOString().slice(0, 10);
const utcMonth = () => new Date().toISOString().slice(0, 7);

interface InternalWatchItem extends Omit<WatchItem, 'flags'> {
  flags: Set<string>;
  dexType?: 'meteora-dlmm' | 'raydium-clmm';
  entryPriceUsd?: number;
}

interface DexTokenSnapshot {
  tags: DexPaidTags;
  pools: ParsedGtPool[];
  at: number;
}

const GAP_SAVE_TTL_MS = 3 * 24 * 3600000;
const SEVEN_DAY_RETENTION_MS = 7 * 24 * 3600000;
const TRIM_OLDEST_SLICE_MS = 3 * 24 * 3600000;
const REVIVAL_SAVE_TTL_MS = SEVEN_DAY_RETENTION_MS;
const REVIVAL_SB_MIN_SYNC_MS = 45 * 60000;
const REVIVAL_SB_UPGRADE_SYNC_MS = 10 * 60000;
const REVIVAL_SB_MAX_PER_CYCLE = 8;
const CAPTURE_STATS_TTL_MS = SEVEN_DAY_RETENTION_MS;
const CAPTURE_STATS_MAX_ITEMS = 600;
const CAPTURE_STATS_MAX_HITS = 120;
const CAPTURE_STATS_SB_MIN_SYNC_MS = 45 * 60000;
const CAPTURE_STATS_SB_BURST_SYNC_MS = 12 * 60000;
const CAPTURE_STATS_SB_MAX_PER_CYCLE = 12;
const MIN_DISCOVER_VOL_H1 = 300;

interface CaptureStatInternal {
  mint: string;
  symbol: string;
  mc: number;
  liqUsd: number;
  vol1h: number;
  dex: string;
  ageMin: number | null;
  boostAmount: number;
  dexPaid: boolean;
  dexAd: boolean;
  lastCountedMc: number;
  lastCountedVol1h: number;
  hits: number[];
  lastAt: number;
  lastSeenAt: number;
}

const state = {
  seen: new Map<string, number>(),
  seenNoWall: new Map<string, number>(),
  seenPools: new Set<string>(),
  alerted: new Map<string, number>(),
  watch: new Map<string, InternalWatchItem>(),
  latest: new Map<string, WallSignalRecord>(),
  gapSaved: new Map<string, WallSignalRecord>(),
  revivalSaved: new Map<string, RevivalCandidate>(),
  revivalHistory: new Map<string, Array<{ at: number; priceUsd: number; vol5m: number }>>(),
  revivalSbSyncedAt: new Map<string, { at: number; stage: RevivalStage; score: number }>(),
  paperTrades: new Map<string, PaperTradeRecord>(),
  smartWallets: new Map<string, SmartWalletInternal>(),
  smartWalletHits: [] as SmartWalletHit[],
  smartPositions: new Map<string, SmartWalletPositionInternal>(),
  smartPosSbDirty: new Set<string>(),
  smartPosSbSyncedAt: new Map<string, number>(),
  smartLinkedPairs: new Set<string>(), // canonical "addrA|addrB" sorted
  smartSidewaySignals: new Map<string, SmartSidewaySignal>(),
  smartSidewayAlertedAt: new Map<string, number>(),
  smartSidewayExitAlertedAt: new Map<string, number>(),
  smartWebhook: {
    dayKey: utcDay(),
    webhookId: null as string | null,
    webhookAddressCount: 0,
    lastEventAt: null as string | null,
    lastSyncedAt: null as string | null,
    lastVerifyAt: null as string | null,
    eventsToday: 0,
    lastError: null as string | null,
    processedSigs: new Set<string>(),
  },
  smartWalletsLastScan: null as string | null,
  captureStats: new Map<string, CaptureStatInternal>(),
  captureSbSyncedAt: new Map<string, { at: number; hitCount: number }>(),
  captureSbDirty: new Set<string>(),
  lastRollingTrimAt: { REVIVAL: 0, CAPSTAT: 0, SM_POS: 0 },
  events: [] as WallEventRecord[],
  recentEvaluations: [] as RecentEvaluation[],
  mintCache: new Map<
    string,
    { raw: bigint; decimals: number; mintAuthority: string | null; freezeAuthority: string | null; at: number }
  >(),
  poolCache: new Map<string, { pool: unknown; at: number }>(),
  ownerCache: new Map<string, { owners: WallOwner[]; at: number }>(),
  dexTagCache: { at: 0, tags: new Map<string, DexPaidTags>() },
  dexTokenCache: new Map<string, DexTokenSnapshot>(),
  gtRawCache: { at: 0, throttled: false, pools: [] as ParsedGtPool[] },
  gtFeedCache: new Map<string, { at: number; pools: ParsedGtPool[] }>(),
  gtRotateIdx: 0,
  meteoraRawCache: { at: 0, pools: [] as ParsedGtPool[] },
  raydiumRawCache: { at: 0, pools: [] as ParsedGtPool[] },
  discoverRolling: new Map<string, { item: DiscoverCandidate; seenAt: number }>(),
  discoverCache: { at: 0, items: [] as DiscoverCandidate[] },
  lastScan: null as string | null,
  lastError: null as string | null,
  lastSbCleanupAt: 0,
  scannerStarted: false,
  scannerPaused: false,
  scanInFlight: false,
  stats: { scans: 0, lookups: 0, signals: 0, errors: 0 },
  credits: {
    dayKey: utcDay(),
    monthKey: utcMonth(),
    today: 0,
    month: 0,
    rpcCallsToday: 0,
    gpaToday: 0,
  },
};

function rolloverCredits() {
  const d = utcDay();
  const m = utcMonth();
  if (state.credits.dayKey !== d) {
    state.credits.dayKey = d;
    state.credits.today = 0;
    state.credits.rpcCallsToday = 0;
    state.credits.gpaToday = 0;
  }
  if (state.credits.monthKey !== m) {
    state.credits.monthKey = m;
    state.credits.month = 0;
  }
}

function creditRatio(): number {
  rolloverCredits();
  return runtimeCfg.dailyCreditBudget > 0 ? state.credits.today / runtimeCfg.dailyCreditBudget : 0;
}
export const isThrottled = (): boolean => creditRatio() >= 0.75;
export const isBudgetExhausted = (): boolean => creditRatio() >= 1.0;

const HELIUS_HIGH_COST_METHODS = new Set([
  'getProgramAccounts',
  'getSignaturesForAddress',
  'getTransaction',
]);

function recordRpcCredits(payload: unknown) {
  rolloverCredits();
  let cost = 1;
  let gpaCount = 0;
  let callCount = 1;
  const items = Array.isArray(payload) ? payload : payload ? [payload] : [];
  if (items.length) {
    callCount = items.length;
    cost = 0;
    for (const req of items) {
      const method = (req as { method?: string })?.method || '';
      if (method === 'getProgramAccounts') {
        cost += 10;
        gpaCount++;
      } else if (HELIUS_HIGH_COST_METHODS.has(method)) {
        cost += 10;
      } else {
        cost += 1;
      }
    }
  }
  state.credits.today += cost;
  state.credits.month += cost;
  state.credits.rpcCallsToday += callCount;
  state.credits.gpaToday += gpaCount;
}

let rpcNext = 0;
async function waitRpcSlot() {
  const slot = Math.max(Date.now(), rpcNext);
  rpcNext = slot + ENV_CFG.rpcMinGapMs;
  if (slot > Date.now()) await sleep(slot - Date.now());
}

async function meteredHeliusFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  await waitRpcSlot();
  try {
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : null;
    recordRpcCredits(body);
  } catch {
    recordRpcCredits(null);
  }
  return fetch(input, { ...init, signal: init.signal || AbortSignal.timeout(15000) });
}

let conn: Connection | null = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let dlmmRpc: any = null;
let connInitWarning: string | null = ENV_CFG.rpcWarning || ENV_CFG.sbWarning || null;
if (ENV_CFG.rpc) {
  try {
    conn = new Connection(ENV_CFG.rpc, { commitment: 'confirmed', fetch: meteredHeliusFetch });
    const baseTransport = createDefaultRpcTransport({ url: ENV_CFG.rpc });
    dlmmRpc = createSolanaRpcFromTransport(async (req) => {
      await waitRpcSlot();
      recordRpcCredits((req as { payload?: unknown })?.payload);
      return baseTransport(req);
    });
  } catch (e: unknown) {
    connInitWarning = `Lỗi khởi tạo Helius RPC: ${(e as Error).message}`;
    conn = null;
    dlmmRpc = null;
  }
}
if (connInitWarning) {
  state.lastError = connInitWarning;
  console.error(new Date().toISOString(), connInitWarning);
}

function pruneMap<K, V>(map: Map<K, V>, maxSize: number, ttlMs: number, tsOf: (v: V) => number) {
  const now = Date.now();
  if (ttlMs) {
    for (const [k, v] of map) {
      if (now - tsOf(v) > ttlMs) map.delete(k);
    }
  }
  while (map.size > maxSize) {
    const first = map.keys().next().value;
    if (first === undefined) break;
    map.delete(first);
  }
}

function trimRolling7dMap<V>(
  map: Map<string, V>,
  maxSize: number,
  tsOf: (v: V) => number,
  now = Date.now(),
  onDrop?: (key: string) => void
): { trimmed: boolean; trimCutoff: number | null; dropped: number } {
  let oldestTs = Infinity;
  for (const v of map.values()) {
    const ts = tsOf(v);
    if (ts > 0 && ts < oldestTs) oldestTs = ts;
  }
  let trimmed = false;
  let trimCutoff: number | null = null;
  let dropped = 0;

  if (oldestTs !== Infinity && now - oldestTs >= SEVEN_DAY_RETENTION_MS) {
    // Reached 7 days: prioritize removing the oldest 3-day slice, keeping newest 4 days.
    // Math.max also purges stale >7d rows after long downtime.
    trimCutoff = Math.max(
      now - (SEVEN_DAY_RETENTION_MS - TRIM_OLDEST_SLICE_MS),
      oldestTs + TRIM_OLDEST_SLICE_MS
    );
    trimmed = true;
    for (const [k, v] of map) {
      const ts = tsOf(v);
      if (ts <= 0 || ts <= trimCutoff) {
        map.delete(k);
        onDrop?.(k);
        dropped++;
      }
    }
  }

  if (map.size > maxSize) {
    // Evict by actual oldest timestamp, not Map insertion order.
    const entries = [...map.entries()].sort((a, b) => tsOf(a[1]) - tsOf(b[1]));
    const excess = map.size - maxSize;
    for (let i = 0; i < excess; i++) {
      const [k] = entries[i];
      map.delete(k);
      onDrop?.(k);
      dropped++;
    }
  }

  return { trimmed, trimCutoff, dropped };
}

function recordCaptureHit(
  c: {
    mint: string;
    symbol: string;
    mc: number;
    liqUsd: number;
    vol1h: number;
    dex: string;
    ageMin: number | null;
    boostAmount?: number;
    dexPaid?: boolean;
    dexAd?: boolean;
  },
  opts: { hitAt?: number; reason?: 'discovery' | 'wall_eval' | 'hydrate' } = {}
) {
  const hitAt = opts.hitAt ?? Date.now();
  const reason = opts.reason ?? 'discovery';
  if (!c.mint || (reason !== 'wall_eval' && c.vol1h < MIN_DISCOVER_VOL_H1)) return;
  const cutoff7d = Date.now() - CAPTURE_STATS_TTL_MS;
  if (hitAt < cutoff7d) return;

  const boost = c.boostAmount ?? 0;
  const paid = Boolean(c.dexPaid);
  const ad = Boolean(c.dexAd);

  const existing = state.captureStats.get(c.mint);
  if (!existing) {
    state.captureStats.set(c.mint, {
      mint: c.mint,
      symbol: c.symbol || c.mint.slice(0, 6),
      mc: c.mc,
      liqUsd: c.liqUsd,
      vol1h: c.vol1h,
      dex: c.dex,
      ageMin: c.ageMin,
      boostAmount: boost,
      dexPaid: paid,
      dexAd: ad,
      lastCountedMc: c.mc,
      lastCountedVol1h: c.vol1h,
      hits: [hitAt],
      lastAt: hitAt,
      lastSeenAt: hitAt,
    });
    if (reason !== 'hydrate') state.captureSbDirty.add(c.mint);
    return;
  }

  existing.symbol = c.symbol || existing.symbol;
  if (c.mc > 0) existing.mc = c.mc;
  if (c.liqUsd > 0) existing.liqUsd = c.liqUsd;
  if (c.vol1h > 0) existing.vol1h = c.vol1h;
  if (c.dex) existing.dex = c.dex;
  if (c.ageMin != null) existing.ageMin = c.ageMin;
  existing.hits = existing.hits.filter((ts) => ts >= cutoff7d);

  if (reason === 'hydrate') {
    const dup = existing.hits.some((ts) => Math.abs(ts - hitAt) < 60000);
    if (!dup) {
      existing.hits.push(hitAt);
      existing.hits.sort((a, b) => a - b);
      if (existing.hits.length > CAPTURE_STATS_MAX_HITS) {
        existing.hits = existing.hits.slice(-CAPTURE_STATS_MAX_HITS);
      }
      existing.lastAt = Math.max(existing.lastAt, hitAt);
      existing.lastSeenAt = Math.max(existing.lastSeenAt, hitAt);
    }
    return;
  }

  const prevHit = existing.hits[existing.hits.length - 1] ?? 0;
  const sinceLastHit = hitAt - prevHit;
  const sinceLastSeen = hitAt - existing.lastSeenAt;
  existing.lastSeenAt = Math.max(existing.lastSeenAt, hitAt);

  const reappeared = sinceLastSeen >= 15 * 60000;
  const newBoostOrPaid =
    boost > existing.boostAmount || (paid && !existing.dexPaid) || (ad && !existing.dexAd);
  const volSurged =
    existing.lastCountedVol1h > 0 &&
    c.vol1h >= existing.lastCountedVol1h * 1.2 &&
    c.vol1h - existing.lastCountedVol1h >= 2000;
  const mcMoved =
    existing.lastCountedMc > 0 &&
    c.mc > 0 &&
    Math.abs(c.mc - existing.lastCountedMc) / existing.lastCountedMc >= 0.12;

  existing.boostAmount = Math.max(existing.boostAmount, boost);
  existing.dexPaid = existing.dexPaid || paid;
  existing.dexAd = existing.dexAd || ad;

  const shouldCount =
    !prevHit ||
    reappeared ||
    (reason === 'wall_eval' && sinceLastHit >= 15 * 60000) ||
    (newBoostOrPaid && sinceLastHit >= 5 * 60000) ||
    (volSurged && sinceLastHit >= 5 * 60000) ||
    (mcMoved && sinceLastHit >= 10 * 60000);

  if (shouldCount) {
    existing.hits.push(hitAt);
    if (existing.hits.length > CAPTURE_STATS_MAX_HITS) {
      existing.hits = existing.hits.slice(-CAPTURE_STATS_MAX_HITS);
    }
    existing.lastAt = Math.max(existing.lastAt, hitAt);
    if (c.mc > 0) existing.lastCountedMc = c.mc;
    if (c.vol1h > 0) existing.lastCountedVol1h = c.vol1h;
    state.captureSbDirty.add(c.mint);
  }
}

function buildCaptureStatsPayload(): CaptureStatsPayload {
  const now = Date.now();
  const c5m = now - 5 * 60000;
  const c1h = now - 3600000;
  const c6h = now - 6 * 3600000;
  const c24h = now - 24 * 3600000;
  const c7d = now - CAPTURE_STATS_TTL_MS;

  const windows = {
    m5: { cas: 0, pushes: 0 },
    h1: { cas: 0, pushes: 0 },
    h6: { cas: 0, pushes: 0 },
    h24: { cas: 0, pushes: 0 },
    d7: { cas: 0, pushes: 0 },
  };
  const items: CaptureStatRecord[] = [];

  for (const [mint, entry] of state.captureStats) {
    entry.hits = entry.hits.filter((ts) => ts >= c7d);
    if (!entry.hits.length) {
      state.captureStats.delete(mint);
      state.captureSbSyncedAt.delete(mint);
      state.captureSbDirty.delete(mint);
      continue;
    }
    let count5m = 0;
    let count1h = 0;
    let count6h = 0;
    let count24h = 0;
    const count7d = entry.hits.length;
    for (const ts of entry.hits) {
      if (ts >= c5m) count5m++;
      if (ts >= c1h) count1h++;
      if (ts >= c6h) count6h++;
      if (ts >= c24h) count24h++;
    }
    if (count5m > 0) {
      windows.m5.cas++;
      windows.m5.pushes += count5m;
    }
    if (count1h > 0) {
      windows.h1.cas++;
      windows.h1.pushes += count1h;
    }
    if (count6h > 0) {
      windows.h6.cas++;
      windows.h6.pushes += count6h;
    }
    if (count24h > 0) {
      windows.h24.cas++;
      windows.h24.pushes += count24h;
    }
    windows.d7.cas++;
    windows.d7.pushes += count7d;

    const ageMinNow =
      entry.ageMin != null ? entry.ageMin + Math.max(0, (now - entry.lastAt) / 60000) : null;
    items.push({
      mint: entry.mint,
      symbol: entry.symbol,
      mc: entry.mc,
      liqUsd: entry.liqUsd,
      vol1h: entry.vol1h,
      dex: entry.dex,
      ageMin: ageMinNow,
      lastAt: new Date(entry.lastAt).toISOString(),
      count5m,
      count1h,
      count6h,
      count24h,
      count7d,
    });
  }

  items.sort((a, b) => Date.parse(b.lastAt) - Date.parse(a.lastAt) || b.count7d - a.count7d);
  return {
    windows,
    totalTracked: items.length,
    items: items.slice(0, 200),
  };
}

function applyRollingTrim(now = Date.now()) {
  const revTrim = trimRolling7dMap(
    state.revivalSaved,
    200,
    (r) => Date.parse(r.updatedAt) || 0,
    now,
    (k) => state.revivalSbSyncedAt.delete(k)
  );
  if (revTrim.trimmed && revTrim.trimCutoff != null) {
    void deleteRollingSliceOnSupabase('REVIVAL', revTrim.trimCutoff, now);
  }

  const capTrim = trimRolling7dMap(
    state.captureStats,
    CAPTURE_STATS_MAX_ITEMS,
    (v) => v.lastAt,
    now,
    (k) => {
      state.captureSbSyncedAt.delete(k);
      state.captureSbDirty.delete(k);
    }
  );
  if (capTrim.trimmed && capTrim.trimCutoff != null) {
    void deleteRollingSliceOnSupabase('CAPSTAT', capTrim.trimCutoff, now);
  }

  const smPosTrim = trimRolling7dMap(
    state.smartPositions,
    SMART_POS_MAX_ITEMS,
    (p) => p.updatedAtMs,
    now,
    (k) => {
      state.smartPosSbSyncedAt.delete(k);
      state.smartPosSbDirty.delete(k);
    }
  );
  if (smPosTrim.trimmed && smPosTrim.trimCutoff != null) {
    void deleteRollingSliceOnSupabase('SM_POS', smPosTrim.trimCutoff, now);
  }
}

function pruneState() {
  const now = Date.now();
  pruneMap(state.seen, 2000, 6 * 3600000, (ts) => ts);
  pruneMap(state.seenNoWall, 2000, 6 * 3600000, (ts) => ts);
  pruneMap(state.alerted, 1000, 24 * 3600000, (ts) => ts);
  pruneMap(state.latest, 300, GAP_SAVE_TTL_MS, (r) => Date.parse(r.updatedAt || r.at || '') || 0);
  pruneMap(state.gapSaved, 500, GAP_SAVE_TTL_MS, (r) => Date.parse(r.updatedAt || r.at || '') || 0);
  applyRollingTrim(now);
  pruneMap(state.revivalHistory, 160, 6 * 3600000, (arr) => arr[arr.length - 1]?.at || 0);
  pruneMap(state.revivalSbSyncedAt, 250, REVIVAL_SAVE_TTL_MS, (v) => v.at);
  pruneMap(state.captureSbSyncedAt, 700, CAPTURE_STATS_TTL_MS, (v) => v.at);
  pruneMap(state.paperTrades, 200, 7 * 24 * 3600000, (r) => Date.parse(r.updatedAt) || 0);
  state.smartWalletHits = state.smartWalletHits
    .filter((h) => now - (Date.parse(h.at) || 0) <= 12 * 3600000)
    .slice(0, 40);
  pruneMap(state.discoverRolling, 300, 4 * 3600000, (v) => v.seenAt);
  pruneMap(state.mintCache, 500, ENV_CFG.mintCacheMin * 60000, (v) => v.at);
  pruneMap(state.poolCache, 80, ENV_CFG.poolCacheMin * 60000, (v) => v.at);
  pruneMap(state.ownerCache, 200, ENV_CFG.gapRecheckMin * 60000, (v) => v.at);
  pruneMap(state.dexTokenCache, 300, 5 * 60000, (v) => v.at);
  pruneMap(state.gtFeedCache, 20, 15 * 60000, (v) => v.at);
  while (state.seenPools.size > 3000) {
    const first = state.seenPools.values().next().value;
    if (first === undefined) break;
    state.seenPools.delete(first);
  }
  flushCaptureStatsToSupabase(now);
  flushSmartPositionsToSupabase(now);
  if (ENV_CFG.sbUrl && ENV_CFG.sbKey && now - state.lastSbCleanupAt > 30 * 60000) {
    state.lastSbCleanupAt = now;
    const expiredCutoff = new Date(now - GAP_SAVE_TTL_MS).toISOString();
    void sb(
      'DELETE',
      `wall_signals?status=eq.SKIP&updated_at=lt.${encodeURIComponent(expiredCutoff)}`,
      undefined,
      { Prefer: 'return=minimal' }
    ).catch((e: unknown) => log('dọn gap hết hạn Supabase lỗi:', (e as Error).message));
    void maybeTrimSupabaseRolling7d('REVIVAL', now);
    void maybeTrimSupabaseRolling7d('CAPSTAT', now);
    void maybeTrimSupabaseRolling7d('SM_POS', now);
  }
}

async function getMintMeta(mint: string) {
  if (!conn) throw new Error('Chưa cấu hình HELIUS_RPC_URL');
  const cached = state.mintCache.get(mint);
  if (cached && Date.now() - cached.at < ENV_CFG.mintCacheMin * 60000) return cached;

  const r = await withRetry(() => conn.getParsedAccountInfo(new PublicKey(mint)), 'getMintMeta');
  const parsed = (r?.value?.data as { parsed?: { info?: { supply?: string; decimals?: number; mintAuthority?: string; freezeAuthority?: string } } })?.parsed?.info;
  let meta;
  if (parsed && parsed.supply != null && parsed.decimals != null) {
    meta = {
      raw: BigInt(parsed.supply),
      decimals: Number(parsed.decimals),
      mintAuthority: parsed.mintAuthority || null,
      freezeAuthority: parsed.freezeAuthority || null,
      at: Date.now(),
    };
  } else {
    const s = await withRetry(() => conn.getTokenSupply(new PublicKey(mint)), 'getTokenSupply');
    meta = {
      raw: BigInt(s.value.amount),
      decimals: s.value.decimals,
      // Không đọc được authority → coi là CHƯA revoke (an toàn), không được mặc định là đã revoke.
      mintAuthority: 'unknown',
      freezeAuthority: 'unknown',
      at: Date.now(),
    };
  }
  state.mintCache.set(mint, meta);
  return meta;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function getPoolInstance(poolAddr: string): Promise<any> {
  if (!dlmmRpc || !DLMM) throw new Error('Chưa cấu hình HELIUS_RPC_URL hoặc SDK DLMM');
  const cached = state.poolCache.get(poolAddr);
  if (cached && Date.now() - cached.at < ENV_CFG.poolCacheMin * 60000) {
    const poolObj = cached.pool as { refetchStates?: () => Promise<void> };
    if (typeof poolObj.refetchStates === 'function') {
      try {
        await withRetry(() => poolObj.refetchStates!(), 'refetchStates');
        return poolObj;
      } catch (e: unknown) {
        log(`refetchStates ${poolAddr.slice(0, 6)}… fallback create: ${(e as Error).message}`);
      }
    }
  }
  const pool = await withRetry(() => DLMM.create(dlmmRpc, address(poolAddr)), 'DLMM.create');
  state.poolCache.set(poolAddr, { pool, at: Date.now() });
  return pool;
}

async function filterWallPools(addresses: string[]): Promise<{ dlmmPools: string[]; clmmPools: string[] }> {
  const unique = [...new Set(addresses.filter(Boolean))];
  if (!unique.length || !conn) return { dlmmPools: [], clmmPools: [] };
  const dlmmPools: string[] = [];
  const clmmPools: string[] = [];
  for (let i = 0; i < unique.length; i += 20) {
    const batch = unique.slice(i, i + 20);
    const infos = await withRetry(
      () => conn!.getMultipleAccountsInfo(batch.map((a) => new PublicKey(a))),
      'getMultipleAccountsInfo'
    );
    batch.forEach((addr, idx) => {
      const owner = infos[idx]?.owner?.toBase58();
      if (owner === DLMM_PROGRAM) dlmmPools.push(addr);
      else if (owner === CLMM_PROGRAM) clmmPools.push(addr);
    });
  }
  return { dlmmPools, clmmPools };
}

// ────────────────────── LÕI TÍNH TƯỜNG CHUNG (DLMM & CLMM) ───────────────────
function buildWallStatsFromRaw(params: {
  wall: Array<{ id: number; ratio: number; meme: bigint }>;
  bidBins: Array<{ id: number; ratio: number; quote: bigint }>;
  bidQuoteRaw: bigint;
  activeId: number;
  supplyRaw: bigint;
  memeDec: number;
  quoteDec: number | null;
  activePriceQuote: number;
  frontCumPct: number;
  binStepUnit?: number;
}) {
  const {
    wall,
    bidBins,
    bidQuoteRaw,
    activeId,
    supplyRaw,
    memeDec,
    quoteDec,
    activePriceQuote,
    frontCumPct,
    binStepUnit = 1,
  } = params;
  wall.sort((a, b) => a.ratio - b.ratio);

  const wallRaw = wall.reduce((s, b) => s + b.meme, 0n);
  const wallPct = supplyRaw > 0n ? Number((wallRaw * 1000000n) / supplyRaw) / 10000 : 0;

  // Ngưỡng động: với tường nhỏ (vd 0.45% supply), không để frontCumPct=0.2% đẩy "mép tường" ra tận giữa tường.
  const effectiveFrontPct =
    wallPct > 0 ? Math.min(frontCumPct, Math.max(0.03, wallPct * 0.15)) : frontCumPct;
  const thr = (supplyRaw * BigInt(Math.max(1, Math.round(effectiveFrontPct * 10000)))) / 1000000n;
  const dustBinRaw = supplyRaw > 0n ? supplyRaw / 50000n : 0n; // 0.002% supply per bin

  let cum = 0n;
  let front: { id: number; ratio: number; meme: bigint } | null = null;
  for (const b of wall) {
    cum += b.meme;
    if (cum >= thr) {
      front = b;
      break;
    }
  }

  const firstNonDust = wall.find((b) => b.meme >= dustBinRaw) || wall[0] || null;
  const firstAnyGapPct = firstNonDust ? (firstNonDust.ratio - 1) * 100 : null;
  const gapPct = front ? (front.ratio - 1) * 100 : null;

  let gapFillRatio: number | null = null;
  if (front) {
    const unit = Math.max(1, binStepUnit);
    const totalSteps = Math.max(0, Math.floor(Math.abs(front.id - activeId) / unit) - 1);
    if (totalSteps > 0) {
      let filled = 0;
      for (const b of wall) {
        if (b.ratio < front.ratio && b.meme >= dustBinRaw) filled++;
      }
      gapFillRatio = Math.min(1, filled / totalSteps);
    } else {
      gapFillRatio = 0;
    }
  }
  const isContinuousWall = Boolean(
    front &&
      gapPct != null &&
      gapPct >= 8 &&
      ((gapFillRatio != null && gapFillRatio >= 0.5) ||
        (firstAnyGapPct != null && firstAnyGapPct < 3 && wallPct < 0.8 && (gapFillRatio ?? 0) >= 0.35))
  );

  const memeUi = (raw: bigint) => Number(raw) / 10 ** memeDec;
  const wallValueQuote = Number.isFinite(activePriceQuote)
    ? wall.reduce((s, b) => s + memeUi(b.meme) * activePriceQuote * b.ratio, 0)
    : null;
  const bidQuote = quoteDec != null ? Number(bidQuoteRaw) / 10 ** quoteDec : null;
  const oneSided = bidQuote != null && wallValueQuote != null && wallValueQuote > 0 ? bidQuote / wallValueQuote : null;

  const binProfile: BinBucket[] = [];
  const maxWallRatio = wall.length ? Math.min(wall[wall.length - 1].ratio, 3.5) : 2.5;
  const bucketSpanPct = Math.max(4, Math.ceil(((maxWallRatio - 1) * 100) / 24));

  // Gom Bid theo cụm % giá (âm) để biểu đồ hiện đầy đủ thanh khoản mua bên trái Active 0%
  if (quoteDec != null && bidBins.length > 0) {
    const bidSpanPct = 4;
    const bidBuckets = new Map<number, { binId: number; quote: bigint; ratioSum: number; count: number }>();
    for (const b of bidBins) {
      const pct = (b.ratio - 1) * 100; // <= 0
      if (pct < -60) continue;
      const key = Math.ceil(pct / bidSpanPct) * bidSpanPct;
      const cur = bidBuckets.get(key) || { binId: b.id, quote: 0n, ratioSum: 0, count: 0 };
      cur.quote += b.quote;
      cur.ratioSum += pct;
      cur.count += 1;
      bidBuckets.set(key, cur);
    }
    for (const [key, val] of [...bidBuckets.entries()].sort((a, b) => a[0] - b[0]).slice(-16)) {
      const avgPct = val.ratioSum / val.count;
      const ratio = 1 + avgPct / 100;
      binProfile.push({
        binId: val.binId,
        ratioPct: Number(key.toFixed(1)),
        price: Number.isFinite(activePriceQuote) ? sig(activePriceQuote * ratio) : null,
        memePctSupply: 0,
        quoteAmount: Number(val.quote) / 10 ** quoteDec,
        side: 'bid',
      });
    }
  }

  binProfile.push({
    binId: activeId,
    ratioPct: 0,
    price: Number.isFinite(activePriceQuote) ? sig(activePriceQuote) : null,
    memePctSupply: 0,
    quoteAmount: 0,
    side: 'active',
  });

  const wallBuckets = new Map<number, { binId: number; meme: bigint; ratioSum: number; count: number }>();
  for (const b of wall) {
    const pct = (b.ratio - 1) * 100;
    const key = Math.floor(pct / bucketSpanPct) * bucketSpanPct;
    const cur = wallBuckets.get(key) || { binId: b.id, meme: 0n, ratioSum: 0, count: 0 };
    cur.meme += b.meme;
    cur.ratioSum += pct;
    cur.count += 1;
    wallBuckets.set(key, cur);
  }
  for (const [key, val] of [...wallBuckets.entries()].sort((a, b) => a[0] - b[0]).slice(0, 32)) {
    const avgPct = val.ratioSum / val.count;
    const ratio = 1 + avgPct / 100;
    binProfile.push({
      binId: val.binId,
      ratioPct: Number(key.toFixed(1)),
      price: Number.isFinite(activePriceQuote) ? sig(activePriceQuote * ratio) : null,
      memePctSupply: supplyRaw > 0n ? Number((val.meme * 100000n) / supplyRaw) / 1000 : 0,
      quoteAmount: 0,
      side: 'wall',
    });
  }

  return {
    wallPct,
    binCount: wall.length,
    frontRatio: front ? front.ratio : null,
    gapPct,
    firstAnyRatio: firstNonDust ? firstNonDust.ratio : null,
    firstAnyGapPct: firstAnyGapPct != null ? sig(firstAnyGapPct, 4) : null,
    gapFillRatio: gapFillRatio != null ? sig(gapFillRatio, 3) : null,
    isContinuousWall,
    spanPct: front && wall.length ? (wall[wall.length - 1].ratio / front.ratio - 1) * 100 : null,
    wallIdLo: wall.length ? Math.min(...wall.map((b) => b.id)) : null,
    wallIdHi: wall.length ? Math.max(...wall.map((b) => b.id)) : null,
    wallValueQuote: wallValueQuote != null ? sig(wallValueQuote, 6) : null,
    bidQuote: bidQuote != null ? sig(bidQuote, 6) : null,
    bidRatio: oneSided != null ? sig(oneSided, 4) : null,
    binProfile,
  };
}

export function computeWall(params: {
  bins: Array<{ binId: number; xAmount: { toString(): string }; yAmount: { toString(): string } }>;
  activeId: number;
  binStep: number;
  memeIsX: boolean;
  supplyRaw: bigint;
  memeDec: number;
  quoteDec: number | null;
  activePriceQuote: number;
  frontCumPct: number;
}) {
  const { bins, activeId, binStep, memeIsX, supplyRaw, memeDec, quoteDec, activePriceQuote, frontCumPct } = params;
  const stepF = 1 + binStep / 10000;
  const wall: Array<{ id: number; ratio: number; meme: bigint }> = [];
  const bidBins: Array<{ id: number; ratio: number; quote: bigint }> = [];
  let bidQuoteRaw = 0n;

  for (const b of bins) {
    const id = b.binId;
    const meme = BigInt((memeIsX ? b.xAmount : b.yAmount).toString());
    const quote = BigInt((memeIsX ? b.yAmount : b.xAmount).toString());
    const onWallSide = memeIsX ? id > activeId : id < activeId;
    const onBidSide = memeIsX ? id < activeId : id > activeId;
    const signedSteps = memeIsX ? id - activeId : activeId - id;
    const ratio = Math.pow(stepF, signedSteps);
    if (onWallSide && meme > 0n) {
      wall.push({ id, ratio, meme });
    } else if (onBidSide && quote > 0n) {
      bidQuoteRaw += quote;
      bidBins.push({ id, ratio, quote });
    }
  }

  return buildWallStatsFromRaw({
    wall,
    bidBins,
    bidQuoteRaw,
    activeId,
    supplyRaw,
    memeDec,
    quoteDec,
    activePriceQuote,
    frontCumPct,
  });
}


// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function traceOwners(
  pool: any,
  idLo: number | null,
  idHi: number | null,
  { force = false } = {}
): Promise<WallOwner[] | null> {
  const poolKey = String(pool.pubkey?.toBase58 ? pool.pubkey.toBase58() : pool.pubkey || '');
  const cacheKey = `${poolKey}:${idLo ?? ''}:${idHi ?? ''}`;
  if (!force && poolKey) {
    const cached = state.ownerCache.get(cacheKey);
    if (cached && Date.now() - cached.at < ENV_CFG.gapRecheckMin * 60000) {
      return cached.owners;
    }
  }
  try {
    const by = new Map<string, WallOwner>();
    if (
      dlmmRpc &&
      typeof DlmmPkg?.positionV2Filter === 'function' &&
      typeof DlmmPkg?.positionLbPairFilter === 'function' &&
      typeof DlmmPkg?.getPositionV2Decoder === 'function'
    ) {
      const programAddr = String(pool.programAddress || DlmmPkg.LB_CLMM_PROGRAM_ADDRESS || DLMM_PROGRAM);
      const accs = (await Promise.race([
        dlmmRpc
          .getProgramAccounts(address(programAddr), {
            encoding: 'base64',
            filters: [DlmmPkg.positionV2Filter(), DlmmPkg.positionLbPairFilter(address(poolKey))],
          })
          .send(),
        new Promise((_, rej) => setTimeout(() => rej(new Error('traceOwners timeout')), 8000)),
      ])) as Array<{ account: { data: [string, string] | string } }>;
      const decoder = DlmmPkg.getPositionV2Decoder();
      for (const item of accs) {
        const b64 = Array.isArray(item.account?.data) ? item.account.data[0] : item.account?.data;
        if (!b64) continue;
        const pos = decoder.decode(Buffer.from(b64, 'base64')) as {
          upperBinId: number;
          lowerBinId: number;
          owner: string;
        };
        if (idLo == null || idHi == null || pos.upperBinId < idLo || pos.lowerBinId > idHi) continue;
        const o = String(pos.owner);
        const cur = by.get(o) || { owner: o, positions: 0 };
        cur.positions++;
        by.set(o, cur);
      }
      const owners = [...by.values()].sort((a, b) => b.positions - a.positions).slice(0, 20);
      if (poolKey) state.ownerCache.set(cacheKey, { owners, at: Date.now() });
      return owners;
    }

    if (pool.program?.account?.positionV2?.all) {
      const accs = (await Promise.race([
        pool.program.account.positionV2.all([{ memcmp: { offset: 8, bytes: pool.pubkey.toBase58() } }]),
        new Promise((_, rej) => setTimeout(() => rej(new Error('traceOwners timeout')), 8000)),
      ])) as Array<{ account: { upperBinId: number; lowerBinId: number; owner: { toBase58(): string } } }>;
      for (const { account: a } of accs) {
        if (idLo == null || idHi == null || a.upperBinId < idLo || a.lowerBinId > idHi) continue;
        const o = a.owner.toBase58();
        const cur = by.get(o) || { owner: o, positions: 0 };
        cur.positions++;
        by.set(o, cur);
      }
      const owners = [...by.values()].sort((a, b) => b.positions - a.positions).slice(0, 20);
      if (poolKey) state.ownerCache.set(cacheKey, { owners, at: Date.now() });
      return owners;
    }

    return null;
  } catch (e: unknown) {
    log('traceOwners lỗi:', (e as Error).message);
    return null;
  }
}

async function analyzeWall(poolAddr: string, mint: string, { keepPool = false } = {}): Promise<(WallAnalysis & { _pool?: unknown }) | null> {
  const pool = await getPoolInstance(poolAddr);
  const lb = pool.lbPair;
  const xMint = typeof lb.tokenXMint === 'string' ? lb.tokenXMint : lb.tokenXMint.toBase58();
  const yMint = typeof lb.tokenYMint === 'string' ? lb.tokenYMint : lb.tokenYMint.toBase58();
  const memeIsX = xMint === mint;
  if (!memeIsX && yMint !== mint) return null;
  const quoteMint = memeIsX ? yMint : xMint;
  const quote = QUOTES[quoteMint] || null;
  const binStep = Number(lb.binStep);
  const stepF = 1 + binStep / 10000;

  const active = await withRetry<{ binId: number; pricePerToken: string | number }>(() => pool.getActiveBin(), 'getActiveBin');
  const activeId = active.binId;
  const px = Number(active.pricePerToken);
  const activePrice = memeIsX ? px : px > 0 ? 1 / px : NaN;

  const mintMeta = await getMintMeta(mint);
  const nUp = Math.min(ENV_CFG.maxBins, Math.ceil(Math.log(1 + ENV_CFG.scanRangePct / 100) / Math.log(stepF)));
  const coveredPct = (Math.pow(stepF, nUp) - 1) * 100;
  const scanIncomplete = coveredPct < runtimeCfg.minGapPct;

  const nDown = 140;
  const lo = memeIsX ? activeId - nDown : activeId - nUp;
  const hi = memeIsX ? activeId + nUp : activeId + nDown;
  const r = await withRetry<{ bins?: unknown[] } | unknown[]>(() => pool.getBinsBetweenLowerAndUpperBound(lo, hi), 'getBins');
  const bins = (Array.isArray(r) ? r : r?.bins ?? []) as Array<{
    binId: number;
    xAmount: { toString(): string };
    yAmount: { toString(): string };
  }>;

  const w = computeWall({
    bins,
    activeId,
    binStep,
    memeIsX,
    supplyRaw: mintMeta.raw,
    memeDec: mintMeta.decimals,
    quoteDec: quote?.dec ?? null,
    activePriceQuote: activePrice,
    frontCumPct: ENV_CFG.frontCumPct,
  });

  return {
    pool: poolAddr,
    dexType: 'meteora-dlmm',
    memeIsX,
    quoteSymbol: quote?.sym || null,
    binStep,
    activeId,
    activePrice: sig(activePrice),
    frontPrice: w.frontRatio ? sig(activePrice * w.frontRatio) : null,
    oneSided: w.bidRatio == null ? null : w.bidRatio < runtimeCfg.oneSidedRatio,
    scanIncomplete,
    coveredPct: sig(coveredPct, 4),
    authorities: {
      mintRevoked: !mintMeta.mintAuthority,
      freezeRevoked: !mintMeta.freezeAuthority,
      mintUnknown: mintMeta.mintAuthority === 'unknown',
      freezeUnknown: mintMeta.freezeAuthority === 'unknown',
    },
    ...w,
    _pool: keepPool ? pool : undefined,
  };
}

// ─────────────────────── LÕI PHÂN TÍCH TƯỜNG RAYDIUM CLMM ────────────────────
function floatToBigIntRaw(val: number): bigint {
  if (!Number.isFinite(val) || val <= 0) return 0n;
  const clamped = Math.min(val, 1e30);
  if (clamped <= Number.MAX_SAFE_INTEGER) return BigInt(Math.round(clamped));
  const str = clamped.toFixed(0);
  return /^\d+$/.test(str) ? BigInt(str) : 0n;
}

async function analyzeRaydiumClmmWall(poolAddr: string, mint: string): Promise<WallAnalysis | null> {
  if (!conn) throw new Error('Chưa cấu hình HELIUS_RPC_URL');
  const poolPk = new PublicKey(poolAddr);
  const poolInfo = await withRetry(() => conn!.getAccountInfo(poolPk), 'clmm.PoolState');
  if (!poolInfo || poolInfo.owner.toBase58() !== CLMM_PROGRAM) return null;

  const buf = Buffer.from(poolInfo.data);
  if (buf.length < 274) return null;

  const mint0 = new PublicKey(buf.subarray(73, 105)).toBase58();
  const mint1 = new PublicKey(buf.subarray(105, 137)).toBase58();
  const memeIs0 = mint0 === mint;
  if (!memeIs0 && mint1 !== mint) return null;

  const quoteMint = memeIs0 ? mint1 : mint0;
  const quote = QUOTES[quoteMint] || null;
  const dec0 = buf.readUInt8(233);
  const dec1 = buf.readUInt8(234);
  const tickSpacing = buf.readUInt16LE(235);
  if (!tickSpacing) return null;

  const activeLiquidity = (buf.readBigUInt64LE(245) << 64n) + buf.readBigUInt64LE(237);
  const sqrtPriceX64 = (buf.readBigUInt64LE(261) << 64n) + buf.readBigUInt64LE(253);
  const tickCurrent = buf.readInt32LE(269);

  const q64 = Number(sqrtPriceX64) / 2 ** 64;
  const rawPrice0In1 = q64 * q64;
  const price0In1Human = rawPrice0In1 * 10 ** (dec0 - dec1);
  const activePrice = memeIs0 ? price0In1Human : price0In1Human > 0 ? 1 / price0In1Human : NaN;

  const mintMeta = await getMintMeta(mint);
  const ticksPerArray = 60 * tickSpacing;
  const centerStart = Math.floor(tickCurrent / ticksPerArray) * ticksPerArray;

  const wallTicksNeed = Math.ceil(Math.log(1 + ENV_CFG.scanRangePct / 100) / Math.log(1.0001));
  const bidTicksNeed = 7000;
  const arraysWallSide = Math.min(20, Math.max(2, Math.ceil(wallTicksNeed / ticksPerArray) + 1));
  const arraysBidSide = Math.min(8, Math.max(1, Math.ceil(bidTicksNeed / ticksPerArray) + 1));

  const loArrays = memeIs0 ? arraysBidSide : arraysWallSide;
  const hiArrays = memeIs0 ? arraysWallSide : arraysBidSide;

  const poolBytes = ADDRESS_ENCODER.encode(address(poolAddr));
  const clmmProg = address(CLMM_PROGRAM);
  const startIndices: number[] = [];
  for (let k = -loArrays; k <= hiArrays; k++) {
    startIndices.push(centerStart + k * ticksPerArray);
  }

  const pdaKeys = await Promise.all(
    startIndices.map(async (startIdx) => {
      const i32be = Buffer.alloc(4);
      i32be.writeInt32BE(startIdx, 0);
      const [pda] = await getProgramDerivedAddress({
        programAddress: clmmProg,
        seeds: [Buffer.from('tick_array'), poolBytes, i32be],
      });
      return new PublicKey(pda);
    })
  );

  const taInfos: Array<{ data: Uint8Array } | null> = [];
  for (let i = 0; i < pdaKeys.length; i += 30) {
    const batch = pdaKeys.slice(i, i + 30);
    const res = await withRetry(() => conn!.getMultipleAccountsInfo(batch), 'clmm.TickArrays');
    taInfos.push(...res);
  }

  const tickNetMap = new Map<number, bigint>();
  for (const acc of taInfos) {
    if (!acc) continue;
    const tb = Buffer.from(acc.data);
    if (tb.length < 44 + 60 * 168) continue;
    for (let i = 0; i < 60; i++) {
      const off = 44 + i * 168;
      const tick = tb.readInt32LE(off);
      const lnLo = tb.readBigUInt64LE(off + 4);
      const lnHi = tb.readBigInt64LE(off + 12);
      const liqNet = (lnHi << 64n) + lnLo;
      if (liqNet !== 0n) tickNetMap.set(tick, liqNet);
    }
  }

  const activeBase = Math.floor(tickCurrent / tickSpacing) * tickSpacing;
  const minTick = centerStart - loArrays * ticksPerArray;
  const maxTick = centerStart + (hiArrays + 1) * ticksPerArray;

  const sqrtTick = (t: number) => Math.pow(1.0001, t / 2);
  const wall: Array<{ id: number; ratio: number; meme: bigint }> = [];
  const bidBins: Array<{ id: number; ratio: number; quote: bigint }> = [];
  let bidQuoteRaw = 0n;

  // Walk upward ticks [t, t + tickSpacing] strictly above activeBase
  let LUp = activeLiquidity + (tickNetMap.get(activeBase + tickSpacing) ?? 0n);
  if (LUp < 0n) LUp = 0n;
  for (let t = activeBase + tickSpacing; t + tickSpacing <= maxTick; t += tickSpacing) {
    if (LUp > 0n) {
      const sA = sqrtTick(t);
      const sB = sqrtTick(t + tickSpacing);
      if (memeIs0) {
        const memeRaw = floatToBigIntRaw(Number(LUp) * (1 / sA - 1 / sB));
        const ratio = Math.pow(1.0001, t + tickSpacing / 2 - tickCurrent);
        if (memeRaw > 0n) wall.push({ id: t, ratio, meme: memeRaw });
      } else {
        const quoteRaw = floatToBigIntRaw(Number(LUp) * (1 / sA - 1 / sB));
        const ratio = Math.pow(1.0001, tickCurrent - (t + tickSpacing / 2));
        if (quoteRaw > 0n) {
          bidQuoteRaw += quoteRaw;
          bidBins.push({ id: t, ratio, quote: quoteRaw });
        }
      }
    }
    LUp += tickNetMap.get(t + tickSpacing) ?? 0n;
    if (LUp < 0n) LUp = 0n;
  }

  // Walk downward ticks [t - tickSpacing, t] strictly below activeBase
  let LDown = activeLiquidity - (tickNetMap.get(activeBase) ?? 0n);
  if (LDown < 0n) LDown = 0n;
  for (let t = activeBase; t - tickSpacing >= minTick; t -= tickSpacing) {
    if (LDown > 0n) {
      const sA = sqrtTick(t - tickSpacing);
      const sB = sqrtTick(t);
      if (memeIs0) {
        const quoteRaw = floatToBigIntRaw(Number(LDown) * (sB - sA));
        const ratio = Math.pow(1.0001, t - tickSpacing / 2 - tickCurrent);
        if (quoteRaw > 0n) {
          bidQuoteRaw += quoteRaw;
          bidBins.push({ id: t - tickSpacing, ratio, quote: quoteRaw });
        }
      } else {
        const memeRaw = floatToBigIntRaw(Number(LDown) * (sB - sA));
        const ratio = Math.pow(1.0001, tickCurrent - (t - tickSpacing / 2));
        if (memeRaw > 0n) wall.push({ id: t - tickSpacing, ratio, meme: memeRaw });
      }
    }
    LDown -= tickNetMap.get(t - tickSpacing) ?? 0n;
    if (LDown < 0n) LDown = 0n;
  }

  const coveredTicks = memeIs0 ? Math.max(0, maxTick - activeBase) : Math.max(0, activeBase - minTick);
  const coveredPct = (Math.pow(1.0001, coveredTicks) - 1) * 100;
  const scanIncomplete = coveredPct < runtimeCfg.minGapPct;

  const w = buildWallStatsFromRaw({
    wall,
    bidBins,
    bidQuoteRaw,
    activeId: tickCurrent,
    supplyRaw: mintMeta.raw,
    memeDec: mintMeta.decimals,
    quoteDec: quote?.dec ?? null,
    activePriceQuote: activePrice,
    frontCumPct: ENV_CFG.frontCumPct,
    binStepUnit: tickSpacing,
  });

  return {
    pool: poolAddr,
    dexType: 'raydium-clmm',
    memeIsX: memeIs0,
    quoteSymbol: quote?.sym || null,
    binStep: tickSpacing,
    activeId: tickCurrent,
    activePrice: sig(activePrice),
    frontPrice: w.frontRatio ? sig(activePrice * w.frontRatio) : null,
    oneSided: w.bidRatio == null ? null : w.bidRatio < runtimeCfg.oneSidedRatio,
    scanIncomplete,
    coveredPct: sig(coveredPct, 4),
    authorities: {
      mintRevoked: !mintMeta.mintAuthority,
      freezeRevoked: !mintMeta.freezeAuthority,
      mintUnknown: mintMeta.mintAuthority === 'unknown',
      freezeUnknown: mintMeta.freezeAuthority === 'unknown',
    },
    ...w,
  };
}

async function analyzeAnyWall(
  poolAddr: string,
  mint: string,
  opts: { keepPool?: boolean; dexType?: 'meteora-dlmm' | 'raydium-clmm' } = {}
): Promise<(WallAnalysis & { _pool?: unknown }) | null> {
  if (opts.dexType === 'raydium-clmm') {
    return analyzeRaydiumClmmWall(poolAddr, mint);
  }
  if (opts.dexType === 'meteora-dlmm') {
    return analyzeWall(poolAddr, mint, { keepPool: opts.keepPool });
  }
  const { clmmPools } = await filterWallPools([poolAddr]);
  if (clmmPools.length) return analyzeRaydiumClmmWall(poolAddr, mint);
  return analyzeWall(poolAddr, mint, { keepPool: opts.keepPool });
}

export function decide(
  market: MarketMetrics,
  wall: Partial<WallAnalysis> | null,
  cfg: RuntimeFilterConfig = runtimeCfg
): { status: SignalStatus; score: number; fails: string[]; reasons: string[]; plan: TradePlan | null } {
  const fails: string[] = [];
  const reasons: string[] = [];
  const need = (ok: boolean, msg: string) => {
    if (!ok) fails.push(msg);
    return ok;
  };

  need(market.liqUsd >= cfg.minLiqUsd, `LP thấp (${fmtUsd(market.liqUsd)})`);
  need(market.mc >= cfg.minMcUsd && market.mc <= cfg.maxMcUsd, `MC ngoài khoảng (${fmtUsd(market.mc)})`);
  if (market.ageMin != null) {
    need(
      market.ageMin >= cfg.minAgeMin && market.ageMin <= cfg.maxAgeMin,
      `tuổi ${Math.round(market.ageMin)}p ngoài khoảng`
    );
  }
  need(market.vol1h >= cfg.minVolH1, `volume 1h thấp (${fmtUsd(market.vol1h)})`);
  // Pool chỉ có dữ liệu từ Meteora datapi thì buys/sells = 0 → không phải "bên bán áp đảo", chỉ là thiếu dữ liệu.
  const noTx1h = (market.buys1h ?? 0) + (market.sells1h ?? 0) === 0;
  if (!noTx1h) need(market.bs >= cfg.minBs, `B/S 1h ${market.bs.toFixed(2)} yếu`);
  need(market.chg5m >= cfg.minChg5m, `giá 5p ${market.chg5m.toFixed(1)}%`);

  if (!wall) {
    fails.push('không đọc được pool');
    return { status: 'SKIP', score: 0, fails, reasons, plan: null };
  }
  if (wall.authorities) {
    if (cfg.requireNoFreeze) {
      need(
        wall.authorities.freezeRevoked,
        wall.authorities.freezeUnknown
          ? 'không đọc được quyền freezeAuthority'
          : 'còn quyền freezeAuthority'
      );
    }
    if (cfg.requireNoMint) {
      need(
        wall.authorities.mintRevoked,
        wall.authorities.mintUnknown
          ? 'không đọc được quyền mintAuthority'
          : 'còn quyền mintAuthority'
      );
    }
  }
  if (wall.scanIncomplete) {
    fails.push(`binStep ${wall.binStep} quá nhỏ, vùng quét chỉ tới +${wall.coveredPct?.toFixed(1)}%`);
  }
  if (wall.gapPct == null || wall.frontRatio == null || wall.activePrice == null) {
    fails.push('không có tường đáng kể');
    return { status: 'SKIP', score: 0, fails, reasons, plan: null };
  }

  need((wall.wallPct ?? 0) >= cfg.minWallPct, `tường nhỏ (${(wall.wallPct ?? 0).toFixed(1)}% supply)`);
  const effectiveOneSided =
    wall.bidRatio != null ? wall.bidRatio < cfg.oneSidedRatio : wall.oneSided;
  const bidRatioMsg =
    wall.bidRatio != null
      ? `bên mua ${(wall.bidRatio * 100).toFixed(0)}% tường (vượt ${(cfg.oneSidedRatio * 100).toFixed(0)}%)`
      : 'pool có thanh khoản bên mua, không phải tường thuần';
  if (cfg.requireKnownQuote) {
    need(
      effectiveOneSided === true,
      effectiveOneSided == null ? 'quote không thuộc SOL/USDC/USDT' : bidRatioMsg
    );
  } else {
    need(effectiveOneSided !== false, bidRatioMsg);
  }
  if (wall.isContinuousWall) {
    fails.push(
      `không phải gap rỗng (tường rải đều từ +${(wall.firstAnyGapPct ?? 0).toFixed(1)}%, phủ ${Math.round((wall.gapFillRatio ?? 0) * 100)}% bin)`
    );
  }
  need(wall.gapPct >= cfg.minGapPct, `mép tường quá gần (+${wall.gapPct.toFixed(0)}%)`);
  need(wall.gapPct <= cfg.maxGapPct, `mép tường quá xa (+${wall.gapPct.toFixed(0)}%)`);

  const tpRatio = wall.frontRatio * (1 - cfg.tpBufferPct / 100);
  const tpPct = (tpRatio - 1) * 100;
  const rr = sig(tpPct / cfg.slPct, 4);
  const plan: TradePlan = {
    entryRef: wall.activePrice,
    tpPrice: sig(wall.activePrice * tpRatio),
    slPrice: sig(wall.activePrice * (1 - cfg.slPct / 100)),
    tpPct: sig(tpPct, 4),
    slPct: cfg.slPct,
    rr,
  };
  need((plan.rr ?? 0) >= cfg.minRr, `RR ${plan.rr} thấp`);

  let score = 40;
  const add = (pts: number, why?: string) => {
    score += pts;
    if (why) reasons.push(why);
  };
  add(Math.min(20, wall.gapPct / 4), `khoảng trống +${wall.gapPct.toFixed(0)}%`);
  add(Math.min(15, Math.max(0, ((plan.rr ?? 0) - 1) * 10)), `RR ${plan.rr}`);
  if (!noTx1h) add(Math.min(15, Math.max(0, (market.bs - 1) * 15)), `B/S ${market.bs.toFixed(2)}`);
  if (market.buyers1h >= 50) add(5, `${market.buyers1h} người mua 1h`);
  if ((wall.wallPct ?? 0) >= 2 && (wall.wallPct ?? 0) <= 30) add(5, `tường ${(wall.wallPct ?? 0).toFixed(1)}% supply`);
  else if ((wall.wallPct ?? 0) > 30) add(-5, `tường rất lớn ${(wall.wallPct ?? 0).toFixed(0)}%`);
  if (effectiveOneSided === true) {
    add(5, wall.bidRatio != null && wall.bidRatio <= 0.05 ? 'pool 1 phía thuần' : 'tường bán áp đảo');
  }
  if (market.ageMin != null && market.ageMin >= 15 && market.ageMin <= 360) add(5, 'tuổi 15p–6h');
  else if (market.ageMin == null) add(-4, 'không rõ tuổi pool');
  const buys5m = market.buys5m ?? 0;
  const sells5m = market.sells5m ?? 0;
  const vol5m = market.vol5m ?? 0;
  const tx5m = buys5m + sells5m;
  if (tx5m > 0) {
    const avgTradeUsd5m = vol5m > 0 ? vol5m / tx5m : 0;
    const balanceRatio5m = Math.min(buys5m, sells5m) / Math.max(buys5m, sells5m, 1);
    if (
      (tx5m >= 6 && balanceRatio5m >= 0.78 && vol5m >= 500 && avgTradeUsd5m >= 120) ||
      (tx5m >= 12 && Math.abs(market.chg5m) <= 2.5 && vol5m >= 1500)
    ) {
      add(-8, 'nghi vol bot / đảo nhanh');
    } else if (tx5m >= 8 && balanceRatio5m >= 0.65 && Math.abs(market.chg5m) <= 4) {
      add(-2, 'vol 5p 2 chiều giằng co');
    }
  }
  if (wall.authorities?.mintRevoked && wall.authorities?.freezeRevoked) add(3, 'đã revoke mint & freeze');
  else if (wall.authorities && !wall.authorities.mintRevoked) {
    add(-10, wall.authorities.mintUnknown ? 'không đọc được quyền mintAuthority' : 'còn quyền mintAuthority');
  }
  if (market.dexPaid) add(2, 'Dex Paid (Update Social)');
  if ((market.boostAmount ?? 0) > 0) add(2, `Dex Boost (${market.boostAmount})`);
  if (market.dexAd || market.dexBar) add(2, market.dexBar ? 'Dex Bar Paid' : 'Dex AD Paid');
  if (market.pumpGraduated) reasons.push('Pump đã tốt nghiệp (Key MC)');
  if (wall.dexType === 'raydium-clmm') reasons.push('Pool Raydium CLMM');
  if (wall.owners?.length === 1) reasons.push('1 ví chủ (tập trung)');
  score = Math.max(0, Math.min(100, Math.round(score)));

  const status: SignalStatus = fails.length === 0 ? (score >= cfg.minScore ? 'SIGNAL' : 'WATCH') : 'SKIP';
  return { status, score, fails, reasons, plan };
}

// ─────────────────────────────── SUPABASE & TELEGRAM ─────────────────────────
async function sb(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  if (!ENV_CFG.sbUrl || !ENV_CFG.sbKey) return null;
  const authHeaders: Record<string, string> = {
    apikey: ENV_CFG.sbKey,
    'content-type': 'application/json',
  };
  if (!ENV_CFG.sbKey.startsWith('sb_secret_')) {
    authHeaders.authorization = `Bearer ${ENV_CFG.sbKey}`;
  }
  const res = await fetch(`${ENV_CFG.sbUrl}/rest/v1/${path}`, {
    method,
    headers: {
      ...authHeaders,
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 200)}`);
  if (res.status === 204 || headers.Prefer?.includes('return=minimal')) return null;
  const txt = await res.text();
  return txt ? JSON.parse(txt) : null;
}

async function saveSignal(r: WallSignalRecord) {
  const w = r.wall || ({} as Partial<WallAnalysis>);
  const row = {
    mint: r.mint,
    symbol: r.symbol,
    pool: w.pool ?? null,
    status: r.status,
    score: r.score,
    gap_pct: w.gapPct != null ? sig(w.gapPct, 5) : null,
    wall_pct: w.wallPct != null ? sig(w.wallPct, 5) : null,
    wall_value_quote: w.wallValueQuote ?? null,
    quote_symbol: w.quoteSymbol ?? null,
    one_sided: w.oneSided ?? null,
    active_price: w.activePrice ?? null,
    front_price: w.frontPrice ?? null,
    tp_price: r.plan?.tpPrice ?? null,
    sl_price: r.plan?.slPrice ?? null,
    rr: r.plan?.rr ?? null,
    owners: w.owners ?? null,
    market: r.market ?? null,
    reasons: r.reasons ?? [],
    fails: r.fails ?? [],
    updated_at: new Date().toISOString(),
  };
  await sb('POST', 'wall_signals?on_conflict=mint', row, {
    Prefer: 'resolution=merge-duplicates,return=minimal',
  });
}

async function saveRevival(r: RevivalCandidate) {
  if (!ENV_CFG.sbUrl || !ENV_CFG.sbKey) return;
  const row = {
    mint: `revival:${r.mint}`,
    symbol: r.symbol,
    pool: r.poolAddress ?? null,
    status: 'REVIVAL',
    score: r.score,
    market: r,
    reasons: r.reasons ?? [],
    fails: r.warnings ?? [],
    updated_at: r.updatedAt || new Date().toISOString(),
  };
  await sb('POST', 'wall_signals?on_conflict=mint', row, {
    Prefer: 'resolution=merge-duplicates,return=minimal',
  });
}

async function saveCaptureStat(entry: CaptureStatInternal) {
  if (!ENV_CFG.sbUrl || !ENV_CFG.sbKey) return;
  const compactHits = entry.hits
    .filter((ts) => Date.now() - ts <= CAPTURE_STATS_TTL_MS)
    .slice(-CAPTURE_STATS_MAX_HITS);
  if (!compactHits.length) return;
  const payload: CaptureStatInternal = {
    ...entry,
    hits: compactHits,
  };
  const row = {
    mint: `capstat:${entry.mint}`,
    symbol: entry.symbol,
    pool: null,
    status: 'CAPSTAT',
    score: compactHits.length,
    market: payload,
    reasons: [],
    fails: [],
    updated_at: new Date(entry.lastAt).toISOString(),
  };
  await sb('POST', 'wall_signals?on_conflict=mint', row, {
    Prefer: 'resolution=merge-duplicates,return=minimal',
  });
}

function flushCaptureStatsToSupabase(now = Date.now()) {
  if (!ENV_CFG.sbUrl || !ENV_CFG.sbKey || state.captureSbDirty.size === 0) return;
  let written = 0;
  for (const mint of [...state.captureSbDirty]) {
    if (written >= CAPTURE_STATS_SB_MAX_PER_CYCLE) break;
    const entry = state.captureStats.get(mint);
    if (!entry || !entry.hits.length) {
      state.captureSbDirty.delete(mint);
      continue;
    }
    const prevSync = state.captureSbSyncedAt.get(mint);
    const sinceSync = prevSync ? now - prevSync.at : Infinity;
    const hitJump = prevSync ? entry.hits.length - prevSync.hitCount : entry.hits.length;
    const shouldSync =
      !prevSync ||
      sinceSync >= CAPTURE_STATS_SB_MIN_SYNC_MS ||
      (hitJump >= 3 && sinceSync >= CAPTURE_STATS_SB_BURST_SYNC_MS);
    if (!shouldSync) continue;

    state.captureSbDirty.delete(mint);
    state.captureSbSyncedAt.set(mint, { at: now, hitCount: entry.hits.length });
    written++;
    void saveCaptureStat(entry).catch((e: unknown) => {
      state.captureSbDirty.add(mint);
      if (!prevSync) state.captureSbSyncedAt.delete(mint);
      else state.captureSbSyncedAt.set(mint, prevSync);
      log('saveCaptureStat lỗi:', (e as Error).message);
    });
  }
}

async function deleteRollingSliceOnSupabase(
  status: 'REVIVAL' | 'CAPSTAT' | 'SM_POS',
  cutoffMs: number,
  now = Date.now()
) {
  if (!ENV_CFG.sbUrl || !ENV_CFG.sbKey) return;
  // Avoid hammering DELETE repeatedly for the same trim event
  if (now - state.lastRollingTrimAt[status] < 5 * 60000) return;
  state.lastRollingTrimAt[status] = now;
  const cutoffIso = new Date(cutoffMs).toISOString();
  try {
    await sb(
      'DELETE',
      `wall_signals?status=eq.${status}&updated_at=lte.${encodeURIComponent(cutoffIso)}`,
      undefined,
      { Prefer: 'return=minimal' }
    );
    log(`dọn 3 ngày cũ nhất Supabase (${status}) <= ${cutoffIso}`);
  } catch (e: unknown) {
    log(`dọn ${status} 3 ngày cũ nhất Supabase lỗi:`, (e as Error).message);
  }
}

async function maybeTrimSupabaseRolling7d(
  status: 'REVIVAL' | 'CAPSTAT' | 'SM_POS',
  now = Date.now()
) {
  if (!ENV_CFG.sbUrl || !ENV_CFG.sbKey) return;
  try {
    const oldestRows = (await sb(
      'GET',
      `wall_signals?status=eq.${status}&select=updated_at&order=updated_at.asc&limit=1`
    )) as Array<{ updated_at?: string }> | null;
    const oldestIso = oldestRows?.[0]?.updated_at;
    if (!oldestIso) return;
    const oldestTs = Date.parse(oldestIso) || 0;
    if (!oldestTs || now - oldestTs < SEVEN_DAY_RETENTION_MS) return;
    const trimCutoff = Math.max(
      now - (SEVEN_DAY_RETENTION_MS - TRIM_OLDEST_SLICE_MS),
      oldestTs + TRIM_OLDEST_SLICE_MS
    );
    if (status === 'REVIVAL') {
      for (const [k, v] of state.revivalSaved) {
        if ((Date.parse(v.updatedAt) || 0) <= trimCutoff) {
          state.revivalSaved.delete(k);
          state.revivalSbSyncedAt.delete(k);
        }
      }
    } else if (status === 'CAPSTAT') {
      for (const [k, v] of state.captureStats) {
        if (v.lastAt <= trimCutoff) {
          state.captureStats.delete(k);
          state.captureSbSyncedAt.delete(k);
          state.captureSbDirty.delete(k);
        }
      }
    } else {
      for (const [k, v] of state.smartPositions) {
        if (v.updatedAtMs <= trimCutoff) {
          state.smartPositions.delete(k);
          state.smartPosSbSyncedAt.delete(k);
          state.smartPosSbDirty.delete(k);
        }
      }
    }
    await deleteRollingSliceOnSupabase(status, trimCutoff, now);
  } catch (e: unknown) {
    log(`kiểm tra 7 ngày Supabase (${status}) lỗi:`, (e as Error).message);
  }
}

async function updateSignalStatus(mint: string, status: SignalStatus) {
  const existing = state.latest.get(mint);
  if (existing) {
    existing.status = status;
    existing.updatedAt = new Date().toISOString();
  }
  if (!ENV_CFG.sbUrl || !ENV_CFG.sbKey) return;
  try {
    await sb(
      'PATCH',
      `wall_signals?mint=eq.${encodeURIComponent(mint)}`,
      { status, updated_at: new Date().toISOString() },
      { Prefer: 'return=minimal' }
    );
  } catch (e: unknown) {
    log('updateSignalStatus lỗi:', (e as Error).message);
  }
}

async function saveEvent(mint: string, symbol: string, type: string, detail: Record<string, unknown>) {
  const evt: WallEventRecord = {
    mint,
    symbol,
    type,
    detail,
    createdAt: new Date().toISOString(),
  };
  state.events.unshift(evt);
  if (state.events.length > 150) state.events.length = 150;
  await sb('POST', 'wall_events', { mint, symbol, type, detail }, { Prefer: 'return=minimal' });
}

function mapSupabaseSignalRow(row: Record<string, unknown>): WallSignalRecord {
  const activePrice = row.active_price != null ? Number(row.active_price) : null;
  const frontPrice = row.front_price != null ? Number(row.front_price) : null;
  const tpPrice = row.tp_price != null ? Number(row.tp_price) : null;
  const slPrice = row.sl_price != null ? Number(row.sl_price) : null;
  const tpPct =
    activePrice && tpPrice && activePrice > 0 ? sig(((tpPrice / activePrice) - 1) * 100, 4) : null;
  const slPct =
    activePrice && slPrice && activePrice > 0 ? Math.round(((1 - slPrice / activePrice) * 100) * 10) / 10 : runtimeCfg.slPct;
  const reasons = Array.isArray(row.reasons) ? (row.reasons as string[]) : [];
  const fails = Array.isArray(row.fails) ? (row.fails as string[]) : [];
  const market = (row.market as MarketMetrics) || undefined;
  const dexType: 'meteora-dlmm' | 'raydium-clmm' =
    reasons.includes('Pool Raydium CLMM') || /clmm/i.test(market?.mainDex || '')
      ? 'raydium-clmm'
      : 'meteora-dlmm';
  const updatedStr = row.updated_at ? String(row.updated_at) : undefined;
  const updatedMs = updatedStr ? Date.parse(updatedStr) : NaN;
  const expiresAt = Number.isFinite(updatedMs) ? new Date(updatedMs + GAP_SAVE_TTL_MS).toISOString() : undefined;

  return {
    mint: String(row.mint || ''),
    symbol: String(row.symbol || ''),
    status: (row.status as SignalStatus) || 'WATCH',
    score: Number(row.score || 0),
    reasons,
    fails,
    reason: fails.length ? fails.join('; ') : undefined,
    market,
    wall: row.pool
      ? {
          pool: String(row.pool),
          dexType,
          memeIsX: true,
          quoteSymbol: row.quote_symbol ? String(row.quote_symbol) : null,
          binStep: 0,
          activeId: 0,
          activePrice,
          frontPrice,
          oneSided: row.one_sided as boolean | null,
          scanIncomplete: false,
          coveredPct: null,
          wallPct: row.wall_pct != null ? Number(row.wall_pct) : 0,
          binCount: 0,
          frontRatio:
            activePrice && frontPrice && activePrice > 0 ? sig(frontPrice / activePrice, 6) : null,
          gapPct: row.gap_pct != null ? Number(row.gap_pct) : null,
          firstAnyRatio: null,
          spanPct: null,
          wallIdLo: null,
          wallIdHi: null,
          wallValueQuote: row.wall_value_quote != null ? Number(row.wall_value_quote) : null,
          bidQuote: null,
          bidRatio: null,
          owners: Array.isArray(row.owners) ? (row.owners as WallOwner[]) : null,
        }
      : undefined,
    plan:
      activePrice != null
        ? {
            entryRef: activePrice,
            tpPrice,
            slPrice,
            tpPct,
            slPct,
            rr: row.rr != null ? Number(row.rr) : null,
          }
        : null,
    firstSeen: row.first_seen ? String(row.first_seen) : undefined,
    updatedAt: updatedStr,
    at: updatedStr,
    expiresAt,
  };
}

export async function hydrateFromSupabase() {
  if (!ENV_CFG.sbUrl || !ENV_CFG.sbKey) return;
  try {
    const cutoff = new Date(Date.now() - ENV_CFG.watchTtlMin * 60000).toISOString();
    const watchRows = (await sb(
      'GET',
      `wall_signals?status=eq.SIGNAL&updated_at=gte.${encodeURIComponent(cutoff)}&order=updated_at.desc&limit=${ENV_CFG.watchMax}`
    )) as Array<Record<string, unknown>> | null;
    if (Array.isArray(watchRows)) {
      for (const row of watchRows) {
        if (!row.mint || !row.pool || !row.active_price || !row.sl_price) continue;
        const mint = String(row.mint);
        const since = Date.parse(String(row.updated_at || row.first_seen || Date.now()));
        state.alerted.set(mint, since);
        const activePrice = Number(row.active_price);
        const tpPrice = Number(row.tp_price || 0);
        const tpPct = tpPrice && activePrice > 0 ? ((tpPrice / activePrice) - 1) * 100 : 15;
        state.watch.set(mint, {
          mint,
          symbol: String(row.symbol || mint.slice(0, 6)),
          pool: String(row.pool),
          since,
          entryPrice: activePrice,
          slPrice: Number(row.sl_price),
          tpPct,
          wallPct0: Number(row.wall_pct || 0),
          flags: new Set(),
        });
      }
    }

    const capStatCutoff = new Date(Date.now() - CAPTURE_STATS_TTL_MS).toISOString();
    const capStatRows = (await sb(
      'GET',
      `wall_signals?status=eq.CAPSTAT&updated_at=gte.${encodeURIComponent(capStatCutoff)}&order=updated_at.desc&limit=${CAPTURE_STATS_MAX_ITEMS}`
    )) as Array<Record<string, unknown>> | null;
    if (Array.isArray(capStatRows)) {
      let loadedCapStats = 0;
      const cutoff7d = Date.now() - CAPTURE_STATS_TTL_MS;
      for (const row of capStatRows) {
        const entry = row.market as CaptureStatInternal | undefined;
        if (!entry || typeof entry !== 'object' || !entry.mint || !Array.isArray(entry.hits)) continue;
        const cleanHits = entry.hits
          .map((t) => Number(t))
          .filter((t) => Number.isFinite(t) && t >= cutoff7d)
          .sort((a, b) => a - b)
          .slice(-CAPTURE_STATS_MAX_HITS);
        if (!cleanHits.length) continue;
        if (!state.captureStats.has(entry.mint)) {
          const lastAt = Number(entry.lastAt) || cleanHits[cleanHits.length - 1];
          state.captureStats.set(entry.mint, {
            mint: entry.mint,
            symbol: String(entry.symbol || entry.mint.slice(0, 6)),
            mc: Number(entry.mc) || 0,
            liqUsd: Number(entry.liqUsd) || 0,
            vol1h: Number(entry.vol1h) || 0,
            dex: String(entry.dex || ''),
            ageMin: entry.ageMin != null ? Number(entry.ageMin) : null,
            boostAmount: Number(entry.boostAmount) || 0,
            dexPaid: Boolean(entry.dexPaid),
            dexAd: Boolean(entry.dexAd),
            lastCountedMc: Number(entry.lastCountedMc) || Number(entry.mc) || 0,
            lastCountedVol1h: Number(entry.lastCountedVol1h) || Number(entry.vol1h) || 0,
            hits: cleanHits,
            lastAt,
            lastSeenAt: Number(entry.lastSeenAt) || lastAt,
          });
          const syncAt = Date.parse(String(row.updated_at || '')) || lastAt;
          state.captureSbSyncedAt.set(entry.mint, {
            at: syncAt,
            hitCount: cleanHits.length,
          });
          loadedCapStats++;
        }
      }
      if (loadedCapStats > 0) {
        log(`hydrate: khôi phục ${loadedCapStats} CA Thống kê (7 ngày) từ Supabase`);
      }
    }

    const gapCutoff = new Date(Date.now() - GAP_SAVE_TTL_MS).toISOString();
    const recentRows = (await sb(
      'GET',
      `wall_signals?status=not.in.(REVIVAL,CAPSTAT,SM_CONFIG,SM_POS)&updated_at=gte.${encodeURIComponent(gapCutoff)}&order=updated_at.desc&limit=200`
    )) as Array<Record<string, unknown>> | null;
    if (Array.isArray(recentRows)) {
      for (const row of recentRows) {
        const mapped = mapSupabaseSignalRow(row);
        if (!mapped.mint) continue;
        if (mapped.status !== 'SKIP' && !state.latest.has(mapped.mint)) {
          state.latest.set(mapped.mint, mapped);
        }
        if (mapped.wall?.gapPct != null && mapped.wall.gapPct > 0 && !state.gapSaved.has(mapped.mint)) {
          state.gapSaved.set(mapped.mint, mapped);
        }
        const ts = Date.parse(mapped.updatedAt || mapped.at || '') || 0;
        if (ts > Date.now() - CAPTURE_STATS_TTL_MS && mapped.market) {
          recordCaptureHit(
            {
              mint: mapped.mint,
              symbol: mapped.symbol,
              mc: mapped.market.mc,
              liqUsd: mapped.market.liqUsd,
              vol1h: mapped.market.vol1h,
              dex: mapped.market.mainDex,
              ageMin: mapped.market.ageMin,
              boostAmount: mapped.market.boostAmount,
              dexPaid: mapped.market.dexPaid,
              dexAd: mapped.market.dexAd || mapped.market.dexBar,
            },
            { hitAt: ts, reason: 'hydrate' }
          );
        }
      }
    }

    const revivalCutoff = new Date(Date.now() - REVIVAL_SAVE_TTL_MS).toISOString();
    const revivalRows = (await sb(
      'GET',
      `wall_signals?status=eq.REVIVAL&updated_at=gte.${encodeURIComponent(revivalCutoff)}&order=updated_at.desc&limit=200`
    )) as Array<Record<string, unknown>> | null;
    if (Array.isArray(revivalRows)) {
      let loadedRevivals = 0;
      for (const row of revivalRows) {
        const cand = row.market as RevivalCandidate | undefined;
        if (!cand || typeof cand !== 'object' || !cand.mint || !cand.stage) continue;
        if (!state.revivalSaved.has(cand.mint)) {
          state.revivalSaved.set(cand.mint, cand);
          const syncAt = Date.parse(String(row.updated_at || cand.updatedAt || '')) || Date.now();
          state.revivalSbSyncedAt.set(cand.mint, {
            at: syncAt,
            stage: cand.stage,
            score: cand.score ?? 0,
          });
          loadedRevivals++;
        }
      }
      if (loadedRevivals > 0) {
        log(`hydrate: khôi phục ${loadedRevivals} ca Hồi sinh (7 ngày) từ Supabase`);
      }
    }

    await hydrateSmartWalletsFromSupabase();

    applyRollingTrim(Date.now());
    void maybeTrimSupabaseRolling7d('REVIVAL', Date.now());
    void maybeTrimSupabaseRolling7d('CAPSTAT', Date.now());
    void maybeTrimSupabaseRolling7d('SM_POS', Date.now());

    const evtRows = (await sb(
      'GET',
      'wall_events?order=created_at.desc&limit=60'
    )) as Array<Record<string, unknown>> | null;
    if (Array.isArray(evtRows)) {
      state.events = evtRows.map((e) => ({
        id: Number(e.id),
        mint: String(e.mint || ''),
        symbol: String(e.symbol || ''),
        type: String(e.type || ''),
        detail: (e.detail as Record<string, unknown>) || {},
        createdAt: String(e.created_at || new Date().toISOString()),
      }));
    }

    if (state.watch.size || state.latest.size) {
      log(`Khôi phục ${state.latest.size} tín hiệu & ${state.watch.size} kèo theo dõi từ Supabase`);
    }
  } catch (e: unknown) {
    log('hydrateFromSupabase lỗi:', (e as Error).message);
  }
}

async function tg(text: string) {
  if (!ENV_CFG.tgToken || !ENV_CFG.tgChat) return;
  try {
    await fetchJson(`https://api.telegram.org/bot${ENV_CFG.tgToken}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: ENV_CFG.tgChat,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
    });
  } catch (e: unknown) {
    log('Telegram lỗi:', (e as Error).message);
  }
}

const linksOf = (mint: string, pool: string) =>
  `<a href="https://debot.ai/token/solana/${mint}">DeBot</a> · <a href="https://www.geckoterminal.com/solana/pools/${pool}">Chart</a> · <a href="https://dexscreener.com/solana/${mint}">DexS</a> · <a href="https://app.bubblemaps.io/sol/token/${mint}">Bubblemaps</a> · <a href="https://rugcheck.xyz/tokens/${mint}">RugCheck</a>\n<code>${mint}</code>`;

function signalMsg(r: WallSignalRecord) {
  const w = r.wall!;
  const p = r.plan!;
  const m = r.market!;
  const q = w.quoteSymbol || 'quote';
  const owners = w.owners == null ? '? ví chủ' : `${w.owners.length} ví chủ`;
  return [
    `🧱 <b>WALL SIGNAL</b> $${esc(r.symbol)} · điểm <b>${r.score}</b>`,
    `Tới mép tường: <b>+${(w.gapPct ?? 0).toFixed(0)}%</b> · chốt gợi ý +${p.tpPct}% · SL −${p.slPct}% · RR ${p.rr}`,
    `Tường: ${w.wallPct.toFixed(1)}% supply${w.wallValueQuote != null ? ` (~${w.wallValueQuote.toFixed(1)} ${q})` : ''} · ${w.oneSided ? 'pool 1 phía' : 'chưa rõ 1 phía'} · ${owners}`,
    `MC ${fmtUsd(m.mc)} · LP ${fmtUsd(m.liqUsd)} · tuổi ${m.ageMin != null ? Math.round(m.ageMin) + 'p' : '?'} · B/S 1h ${m.bs.toFixed(2)}`,
    r.reasons?.length ? `Lý do: ${esc(r.reasons.join(' · '))}` : '',
    linksOf(r.mint, w.pool),
  ]
    .filter(Boolean)
    .join('\n');
}

// ─────────────────────────────── DEXSCREENER FREE API ────────────────────────
interface DsPairRaw {
  chainId?: string;
  dexId?: string;
  labels?: string[];
  pairAddress?: string;
  baseToken?: { address?: string; symbol?: string };
  quoteToken?: { address?: string; symbol?: string };
  priceUsd?: string;
  txns?: {
    m5?: { buys?: number; sells?: number };
    h1?: { buys?: number; sells?: number };
  };
  volume?: { m5?: number; h1?: number; h24?: number };
  priceChange?: { m5?: number; h1?: number; h24?: number };
  liquidity?: { usd?: number };
  fdv?: number;
  marketCap?: number;
  pairCreatedAt?: number;
  boosts?: { active?: number };
}

function dsPairToPool(p: DsPairRaw): ParsedGtPool {
  const labels = Array.isArray(p.labels) ? p.labels : [];
  const labelStr = labels.join('-').toLowerCase();
  const baseDex = String(p.dexId || '').toLowerCase();
  let dex = baseDex || 'unknown';
  if (baseDex === 'raydium') {
    if (labelStr.includes('clmm')) dex = 'raydium-clmm';
    else if (labelStr.includes('launchlab')) dex = 'raydium-launchlab';
    else if (labelStr.includes('cpmm')) dex = 'raydium-cpmm';
  } else if (baseDex === 'meteora') {
    if (labelStr.includes('dlmm') && labelStr.includes('pro')) dex = 'meteora-dlmm-pro';
    else if (labelStr.includes('dlmm')) dex = 'meteora-dlmm';
    else if (labelStr.includes('dbc')) dex = 'meteora-dbc';
    else if (labelStr.includes('damm') || labelStr.includes('dynamic') || labelStr.includes('dyn')) {
      dex = 'meteora-damm-v2';
    }
  }
  const buys5m = n(p.txns?.m5?.buys);
  const sells5m = n(p.txns?.m5?.sells);
  const buys = n(p.txns?.h1?.buys);
  const sells = n(p.txns?.h1?.sells);
  return {
    address: String(p.pairAddress || ''),
    name: `${p.baseToken?.symbol || ''} / ${p.quoteToken?.symbol || ''}`,
    dex,
    baseMint: String(p.baseToken?.address || ''),
    quoteMint: String(p.quoteToken?.address || ''),
    createdAt: typeof p.pairCreatedAt === 'number' ? p.pairCreatedAt : null,
    liqUsd: n(p.liquidity?.usd),
    mc: n(p.marketCap) || n(p.fdv),
    priceUsd: n(p.priceUsd),
    vol: { m5: n(p.volume?.m5), h1: n(p.volume?.h1), h24: n(p.volume?.h24) },
    chg: { m5: n(p.priceChange?.m5), h1: n(p.priceChange?.h1), h24: n(p.priceChange?.h24) },
    tx: {
      m5: { buys: buys5m, sells: sells5m, buyers: 0, sellers: 0 },
      h1: { buys, sells, buyers: 0, sellers: 0 },
    },
  };
}

function mergeTags(a?: DexPaidTags, b?: DexPaidTags): DexPaidTags {
  return {
    dexPaid: Boolean(a?.dexPaid || b?.dexPaid),
    dexAd: Boolean(a?.dexAd || b?.dexAd),
    dexBar: Boolean(a?.dexBar || b?.dexBar),
    dexCto: Boolean(a?.dexCto || b?.dexCto),
    boostAmount: Math.max(a?.boostAmount || 0, b?.boostAmount || 0) || undefined,
    pumpGraduated: Boolean(a?.pumpGraduated || b?.pumpGraduated),
  };
}

async function fetchDexScreenerDiscovery(extraMints: string[] = []): Promise<{
  tags: Map<string, DexPaidTags>;
  pairsByMint: Map<string, DsPairRaw[]>;
}> {
  const tags = new Map<string, DexPaidTags>();
  const taggedMints: string[] = [];
  const pushTag = (mint: unknown, patch: DexPaidTags) => {
    const m = String(mint || '').trim();
    if (!m) return;
    tags.set(m, mergeTags(tags.get(m), patch));
    taggedMints.push(m);
  };

  const [
    boostsRes,
    topBoostsRes,
    profilesRes,
    adsRes,
    ctoRes,
    searchSolRes,
    searchPumpRes,
    searchMetRes,
    searchPumpSwapRes,
    searchRayRes,
  ] = await Promise.allSettled([
    fetchJson('https://api.dexscreener.com/token-boosts/latest/v1', {}, 10000),
    fetchJson('https://api.dexscreener.com/token-boosts/top/v1', {}, 10000),
    fetchJson('https://api.dexscreener.com/token-profiles/latest/v1', {}, 10000),
    fetchJson('https://api.dexscreener.com/ads/latest/v1', {}, 10000),
    fetchJson('https://api.dexscreener.com/community-takeovers/latest/v1', {}, 10000),
    fetchJson('https://api.dexscreener.com/latest/dex/search?q=SOL', {}, 10000),
    fetchJson('https://api.dexscreener.com/latest/dex/search?q=pump', {}, 10000),
    fetchJson('https://api.dexscreener.com/latest/dex/search?q=meteora', {}, 10000),
    fetchJson('https://api.dexscreener.com/latest/dex/search?q=pumpswap', {}, 10000),
    fetchJson('https://api.dexscreener.com/latest/dex/search?q=raydium', {}, 10000),
  ]);

  for (const res of [boostsRes, topBoostsRes]) {
    if (res.status === 'fulfilled' && Array.isArray(res.value)) {
      for (const x of res.value as Array<Record<string, unknown>>) {
        if (x.chainId !== 'solana') continue;
        const amt = Math.max(1, n(x.totalAmount) || n(x.amount));
        pushTag(x.tokenAddress, { boostAmount: amt });
      }
    }
  }
  if (profilesRes.status === 'fulfilled' && Array.isArray(profilesRes.value)) {
    for (const x of profilesRes.value as Array<Record<string, unknown>>) {
      if (x.chainId !== 'solana') continue;
      pushTag(x.tokenAddress, { dexPaid: true, dexCto: Boolean(x.cto) });
    }
  }
  if (adsRes.status === 'fulfilled' && Array.isArray(adsRes.value)) {
    for (const x of adsRes.value as Array<Record<string, unknown>>) {
      if (x.chainId !== 'solana') continue;
      const adType = String(x.type || '').toLowerCase();
      pushTag(x.tokenAddress, {
        dexAd: true,
        dexBar: adType.includes('bar'),
      });
    }
  }
  if (ctoRes.status === 'fulfilled' && Array.isArray(ctoRes.value)) {
    for (const x of ctoRes.value as Array<Record<string, unknown>>) {
      if (x.chainId !== 'solana') continue;
      pushTag(x.tokenAddress, { dexCto: true, dexPaid: true });
    }
  }

  state.dexTagCache = { at: Date.now(), tags };

  const pairsByMint = new Map<string, DsPairRaw[]>();
  const addPair = (pair: DsPairRaw) => {
    if (pair.chainId !== 'solana' || !pair.baseToken?.address || !pair.pairAddress) return;
    const m = pair.baseToken.address;
    const arr = pairsByMint.get(m) || [];
    if (!arr.some((p) => p.pairAddress === pair.pairAddress)) {
      arr.push(pair);
      pairsByMint.set(m, arr);
    }
    if ((pair.boosts?.active ?? 0) > 0) {
      tags.set(m, mergeTags(tags.get(m), { boostAmount: pair.boosts!.active }));
    }
  };

  for (const sRes of [searchSolRes, searchPumpRes, searchMetRes, searchPumpSwapRes, searchRayRes]) {
    if (sRes.status === 'fulfilled' && sRes.value && typeof sRes.value === 'object') {
      const pairs = (sRes.value as { pairs?: DsPairRaw[] }).pairs ?? [];
      for (const pair of pairs) addPair(pair);
    }
  }

  // Dành tối đa 80 slot cho Boost/Paid/Ad/CTO để ~500 pool Meteora/Raydium không đẩy rớt nhóm này.
  const MAX_ENRICH_MINTS = 240;
  const RESERVED_TAG_SLOTS = 80;
  const uniqueTagged = [...new Set(taggedMints)];
  const uniqueExtra = [...new Set(extraMints)];
  const reservedTags = uniqueTagged.slice(0, RESERVED_TAG_SLOTS);
  const picked = new Set<string>(reservedTags);
  for (const m of uniqueExtra) {
    if (picked.size >= MAX_ENRICH_MINTS) break;
    picked.add(m);
  }
  for (const m of uniqueTagged.slice(RESERVED_TAG_SLOTS)) {
    if (picked.size >= MAX_ENRICH_MINTS) break;
    picked.add(m);
  }
  const uniqueMints = [...picked];
  const batches: string[][] = [];
  for (let i = 0; i < uniqueMints.length; i += 30) {
    batches.push(uniqueMints.slice(i, i + 30));
  }
  await Promise.all(
    batches.map(async (batch) => {
      try {
        const res = await fetchJson(`https://api.dexscreener.com/tokens/v1/solana/${batch.join(',')}`, {}, 10000);
        if (Array.isArray(res)) {
          for (const pair of res as DsPairRaw[]) addPair(pair);
        }
      } catch (e: unknown) {
        log('dexscreener batch lỗi:', (e as Error).message);
      }
    })
  );

  return { tags, pairsByMint };
}

async function fetchDexTokenSnapshot(mint: string): Promise<DexTokenSnapshot> {
  const cached = state.dexTokenCache.get(mint);
  if (cached && Date.now() - cached.at < 3 * 60000) return cached;

  let tags: DexPaidTags = { ...(state.dexTagCache.tags.get(mint) || {}) };
  const pools: ParsedGtPool[] = [];

  const [pairsRes, ordersRes] = await Promise.allSettled([
    fetchJson(`https://api.dexscreener.com/token-pairs/v1/solana/${mint}`, {}, 10000),
    fetchJson(`https://api.dexscreener.com/orders/v1/solana/${mint}`, {}, 10000),
  ]);

  if (pairsRes.status === 'fulfilled' && Array.isArray(pairsRes.value)) {
    for (const raw of pairsRes.value as DsPairRaw[]) {
      if (raw.chainId !== 'solana' || !raw.pairAddress) continue;
      if ((raw.boosts?.active ?? 0) > 0) {
        tags = mergeTags(tags, { boostAmount: raw.boosts!.active });
      }
      pools.push(dsPairToPool(raw));
    }
  }

  if (ordersRes.status === 'fulfilled' && ordersRes.value && typeof ordersRes.value === 'object') {
    const body = ordersRes.value as {
      orders?: Array<{ type?: string; status?: string }>;
      boosts?: Array<{ amount?: number }>;
    };
    for (const ord of body.orders ?? []) {
      if (ord.status && ord.status !== 'approved') continue;
      const t = String(ord.type || '').toLowerCase();
      if (t.includes('profile')) tags.dexPaid = true;
      if (t.includes('ad')) tags.dexAd = true;
      if (t.includes('bar')) tags.dexBar = true;
      if (t.includes('takeover') || t.includes('cto')) {
        tags.dexCto = true;
        tags.dexPaid = true;
      }
    }
    for (const b of body.boosts ?? []) {
      if ((b.amount ?? 0) > 0) {
        tags.boostAmount = Math.max(tags.boostAmount || 0, b.amount || 0);
      }
    }
  }

  const snap: DexTokenSnapshot = { tags, pools, at: Date.now() };
  state.dexTokenCache.set(mint, snap);
  return snap;
}

// ─────────────────────────────── ĐÁNH GIÁ 1 MINT ─────────────────────────────
function parseMeteoraDlmmPool(raw: unknown): ParsedGtPool | null {
  const obj = (raw || {}) as Record<string, unknown>;
  if (obj.is_blacklisted === true) return null;
  const address = String(obj.address || '').trim();
  if (!address) return null;
  const txObj = (obj.token_x || {}) as Record<string, unknown>;
  const tyObj = (obj.token_y || {}) as Record<string, unknown>;
  const xAddr = String(txObj.address || '').trim();
  const yAddr = String(tyObj.address || '').trim();
  if (!xAddr || !yAddr) return null;

  const xIsMeme = !STABLES.has(xAddr);
  const yIsMeme = !STABLES.has(yAddr);
  if (!xIsMeme && !yIsMeme) return null;

  const memeToken = xIsMeme ? txObj : tyObj;
  const quoteToken = xIsMeme ? tyObj : txObj;
  const rawNameParts = String(obj.name || '').split(/[-/]/).map((s) => s.trim());
  const memeSym = String(memeToken.symbol || '').trim() || rawNameParts[xIsMeme ? 0 : 1] || '';
  const quoteSym =
    String(quoteToken.symbol || '').trim() ||
    QUOTES[String(quoteToken.address || '')]?.sym ||
    rawNameParts[xIsMeme ? 1 : 0] ||
    '';

  const rawCreated = n(obj.created_at);
  const createdAt = rawCreated > 0 ? (rawCreated < 1e12 ? rawCreated * 1000 : rawCreated) : null;
  const vol = (obj.volume || {}) as Record<string, unknown>;

  return {
    address,
    name: `${memeSym} / ${quoteSym}`,
    dex: 'meteora-dlmm',
    baseMint: xAddr,
    quoteMint: yAddr,
    createdAt,
    liqUsd: n(obj.tvl),
    mc: n(memeToken.market_cap),
    priceUsd: n(memeToken.price) || n(obj.current_price),
    vol: { m5: 0, h1: n(vol['1h']), h24: n(vol['24h']) },
    chg: { m5: 0, h1: 0, h24: 0 },
    tx: { m5: { buys: 0, sells: 0, buyers: 0, sellers: 0 }, h1: { buys: 0, sells: 0, buyers: 0, sellers: 0 } },
  };
}

async function fetchMeteoraMintPools(mint: string): Promise<ParsedGtPool[]> {
  try {
    const res = (await fetchJson(
      `https://dlmm.datapi.meteora.ag/pools?query=${encodeURIComponent(mint)}`,
      {},
      8000
    )) as { data?: unknown[] };
    const list = Array.isArray(res?.data) ? res.data : [];
    return list
      .map(parseMeteoraDlmmPool)
      .filter((p): p is ParsedGtPool => Boolean(p && (p.baseMint === mint || p.quoteMint === mint)));
  } catch (e: unknown) {
    log(`meteora query ${mint.slice(0, 6)}… lỗi:`, (e as Error).message);
    return [];
  }
}

export async function evaluateMint(mint: string, { force = false } = {}): Promise<WallSignalRecord> {
  const isWallCandidateDex = (dex: string) =>
    isDlmmDex(dex) || (runtimeCfg.enableRaydiumClmm && /^raydium(-clmm)?$/i.test(dex));

  const dsSnap = await fetchDexTokenSnapshot(mint).catch(() => ({ tags: {}, pools: [], at: Date.now() }));
  const dsHasWallCand = dsSnap.pools.some((p) => isWallCandidateDex(p.dex));
  const metPools =
    force || !dsHasWallCand
      ? await fetchMeteoraMintPools(mint)
      : [];
  const needGtFallback =
    force ||
    (!dsHasWallCand && metPools.length === 0) ||
    (!dsHasWallCand && runtimeCfg.enableRaydiumClmm && dsSnap.pools.length < 2);
  const gtRes = needGtFallback
    ? await gt(`/networks/solana/tokens/${mint}/pools?page=1`).catch(() => ({ data: [] }))
    : { data: [] };

  const gtPools = (gtRes?.data ?? []).map(parseGtPool).filter((p) => p.address);
  const byAddr = new Map<string, ParsedGtPool>();
  for (const p of [...gtPools, ...metPools, ...dsSnap.pools]) {
    if (!p.address) continue;
    const prev = byAddr.get(p.address);
    if (!prev) {
      byAddr.set(p.address, p);
    } else {
      // Keep vol/tx/chg atomically from the richer snapshot so buys/sells never mix across APIs
      const curScore = prev.vol.h1 * 10 + prev.vol.m5 + prev.tx.m5.buys + prev.tx.m5.sells;
      const nextScore = p.vol.h1 * 10 + p.vol.m5 + p.tx.m5.buys + p.tx.m5.sells;
      const primary = nextScore > curScore ? p : prev;
      const secondary = primary === p ? prev : p;
      byAddr.set(p.address, {
        ...primary,
        dex: /clmm|dlmm/i.test(p.dex) ? p.dex : prev.dex,
        liqUsd: primary.liqUsd > 0 ? primary.liqUsd : secondary.liqUsd,
        mc: primary.mc > 0 ? primary.mc : secondary.mc,
        priceUsd: primary.priceUsd > 0 ? primary.priceUsd : secondary.priceUsd,
        createdAt: prev.createdAt && p.createdAt ? Math.min(prev.createdAt, p.createdAt) : prev.createdAt || p.createdAt,
      });
    }
  }

  const pools = [...byAddr.values()];
  const mine = pools.filter((p) => p.baseMint === mint || p.quoteMint === mint);
  const main = [...mine].sort(
    (a, b) => Number(b.baseMint === mint) - Number(a.baseMint === mint) || b.vol.h24 - a.vol.h24 || b.liqUsd - a.liqUsd
  )[0];
  if (!main) return { mint, symbol: mint.slice(0, 6), score: 0, status: 'SKIP', reason: 'không có pool phù hợp' };

  const created = pools.map((p) => p.createdAt).filter((x): x is number => Boolean(x));
  const ageMin = created.length ? Math.max(0, (Date.now() - Math.min(...created)) / 60000) : null;
  const m5 = main.tx.m5;
  const h1 = main.tx.h1;
  const totalLiqUsd = mine.reduce((s, p) => s + Math.max(0, p.liqUsd), 0);
  const volAccel = main.vol.h1 > 0 && main.vol.m5 >= 0 ? sig(main.vol.m5 / (main.vol.h1 / 12), 3) : null;
  const volToLiq1h = main.liqUsd > 0 ? sig(main.vol.h1 / main.liqUsd, 3) : null;
  const mainLiqSharePct = totalLiqUsd > 0 ? sig((main.liqUsd / totalLiqUsd) * 100, 3) : null;
  const pumpGraduated =
    mint.endsWith('pump') && !/^pumpfun$/i.test(main.dex) && main.mc >= Math.min(runtimeCfg.minMcUsd, 40000);
  const tags = mergeTags(dsSnap.tags, { pumpGraduated });

  const market: MarketMetrics = {
    liqUsd: main.liqUsd,
    mc: main.mc,
    priceUsd: main.priceUsd,
    ageMin,
    vol1h: main.vol.h1,
    vol5m: main.vol.m5,
    vol24h: main.vol.h24,
    buys5m: m5.buys,
    sells5m: m5.sells,
    buys1h: h1.buys,
    sells1h: h1.sells,
    volAccel,
    volToLiq1h,
    mainLiqSharePct,
    bs: h1.sells > 0 ? Math.min(5, h1.buys / h1.sells) : h1.buys > 0 ? 3 : 0,
    buyers1h: h1.buyers,
    chg5m: main.chg.m5,
    chg1h: main.chg.h1,
    mainDex: main.dex,
    ...tags,
  };
  const symbol = (main.name.split(' / ')[0] || mint.slice(0, 6)).replace(/^\$/, '');

  if (!force) {
    const quick = decide(
      market,
      { gapPct: 0, frontRatio: 1, wallPct: 99, oneSided: true, activePrice: 1, scanIncomplete: false },
      { ...runtimeCfg, minGapPct: -1e9, maxGapPct: 1e9, minRr: -1e9 }
    );
    // Chỉ chặn trước RPC khi LP / MC / tuổi / Vol 1h không đạt; không chặn sớm theo B/S hay giá 5p vì nhịp xả hồi chính là lúc tạo Gap!
    const marketFails = quick.fails.filter((f) => /LP|MC|tuổi|volume/.test(f));
    if (marketFails.length) {
      return { mint, symbol, score: 0, status: 'SKIP', reason: marketFails.join('; '), fails: marketFails, market };
    }
  }

  const cand = pools
    .filter((p) => isWallCandidateDex(p.dex))
    .sort((a, b) => {
      const aKnown = Number(Boolean(QUOTES[a.quoteMint] || QUOTES[a.baseMint]));
      const bKnown = Number(Boolean(QUOTES[b.quoteMint] || QUOTES[b.baseMint]));
      return bKnown - aKnown || b.liqUsd - a.liqUsd;
    })
    .map((p) => p.address);
  cand.forEach((a) => state.seenPools.add(a));
  if (!cand.length) {
    return {
      mint,
      symbol,
      score: 0,
      status: 'SKIP',
      reason: runtimeCfg.enableRaydiumClmm
        ? 'chưa có pool Meteora DLMM hoặc Raydium CLMM'
        : 'chưa có pool Meteora DLMM',
      fails: [
        runtimeCfg.enableRaydiumClmm
          ? 'chưa có pool Meteora DLMM hoặc Raydium CLMM'
          : 'chưa có pool Meteora DLMM',
      ],
      market,
    };
  }

  if (!conn) {
    return {
      mint,
      symbol,
      score: 0,
      status: 'SKIP',
      reason: 'Chưa cấu hình HELIUS_RPC_URL để đọc bin DLMM/CLMM',
      fails: ['Thiếu HELIUS_RPC_URL trên server'],
      market,
    };
  }

  const { dlmmPools: allDlmm, clmmPools: allClmm } = await filterWallPools(cand);
  const dlmmPools = allDlmm.slice(0, 4);
  const clmmPools = runtimeCfg.enableRaydiumClmm ? allClmm.slice(0, 3) : [];
  if (!dlmmPools.length && !clmmPools.length) {
    const missMsg = runtimeCfg.enableRaydiumClmm
      ? 'chưa có pool Meteora DLMM hoặc Raydium CLMM'
      : 'chưa có pool Meteora DLMM';
    return { mint, symbol, score: 0, status: 'SKIP', reason: missMsg, fails: [missMsg], market };
  }

  const rankPool = (w: WallAnalysis) =>
    (w.oneSided === true ? 1e6 : 0) + (w.gapPct != null ? 1e3 : 0) + (w.wallPct || 0);
  let best: (WallAnalysis & { _pool?: unknown }) | null = null;
  let lastAnalyzeErr = '';
  for (const addr of dlmmPools) {
    try {
      const w = await analyzeWall(addr, mint, { keepPool: true });
      if (w && (!best || rankPool(w) > rankPool(best))) best = w;
    } catch (e: unknown) {
      lastAnalyzeErr = (e as Error).message;
      log(`analyzeWall ${addr.slice(0, 6)}… lỗi: ${lastAnalyzeErr}`);
    }
  }
  for (const addr of clmmPools) {
    try {
      const w = await analyzeRaydiumClmmWall(addr, mint);
      if (w && (!best || rankPool(w) > rankPool(best))) best = w;
    } catch (e: unknown) {
      lastAnalyzeErr = (e as Error).message;
      log(`analyzeClmmWall ${addr.slice(0, 6)}… lỗi: ${lastAnalyzeErr}`);
    }
  }
  if (!best) {
    const errMsg = lastAnalyzeErr ? `không đọc được bin (${lastAnalyzeErr.slice(0, 90)})` : 'không đọc được bin';
    return { mint, symbol, score: 0, status: 'SKIP', reason: errMsg, fails: [errMsg], market };
  }

  const wallPoolMeta = byAddr.get(best.pool);
  const totalLiqAll = mine.reduce((s, p) => s + Math.max(0, p.liqUsd), 0);
  market.mainIsSameAsWall = best.pool === main.address;
  market.wallPoolLiqUsd = wallPoolMeta ? sig(wallPoolMeta.liqUsd, 5) : null;
  market.wallPoolVol1h = wallPoolMeta ? sig(wallPoolMeta.vol.h1, 5) : null;
  market.wallPoolLiqSharePct =
    wallPoolMeta && totalLiqAll > 0 ? sig((wallPoolMeta.liqUsd / totalLiqAll) * 100, 3) : null;

  let d = decide(market, best);
  // getProgramAccounts tốn 10 credit/lần → chỉ trace khi kèo đáng theo dõi (tiết kiệm mạnh quota Helius free).
  const shouldTraceOwners =
    d.status === 'SIGNAL' ||
    d.status === 'WATCH' ||
    force ||
    (best.gapPct != null && best.gapPct >= runtimeCfg.minGapPct * 0.5 && (best.wallPct ?? 0) >= runtimeCfg.minWallPct * 0.5);
  if (
    best.dexType === 'meteora-dlmm' &&
    shouldTraceOwners &&
    runtimeCfg.traceOwner &&
    !isThrottled() &&
    best._pool &&
    best.wallPct > 0
  ) {
    best.owners = await traceOwners(best._pool, best.wallIdLo, best.wallIdHi, { force });
    if (best.owners == null) {
      const prevSaved = state.gapSaved.get(mint) || state.latest.get(mint);
      if (prevSaved?.wall?.pool === best.pool && prevSaved.wall.owners?.length) {
        best.owners = prevSaved.wall.owners;
      }
    }
    d = decide(market, best);
  }
  delete best._pool;

  const nowIso = new Date().toISOString();
  const result: WallSignalRecord = {
    mint,
    symbol,
    ...d,
    market,
    wall: best,
    at: nowIso,
    updatedAt: nowIso,
    expiresAt: new Date(Date.now() + GAP_SAVE_TTL_MS).toISOString(),
  };

  if (result.wall?.gapPct != null && result.wall.gapPct > 0) {
    state.gapSaved.set(mint, result);
    if (force && result.status === 'SKIP') {
      void saveSignal(result).catch((e: unknown) => log('saveGapCandidate lỗi:', (e as Error).message));
    }
  }
  if (force && d.status !== 'SKIP') {
    state.latest.set(mint, result);
    void saveSignal(result).catch((e: unknown) => log('saveSignal manual lỗi:', (e as Error).message));
  }
  return result;
}

// ─────────────────────────────── PHÁT HIỆN CA ────────────────────────────────
const isDlmmDex = (dex: string) =>
  dex === 'meteora' || /^meteora-dlmm$/i.test(dex) || (/dlmm/i.test(dex) && !/pro/i.test(dex));
const isClmmDex = (dex: string) => /raydium-clmm|clmm/i.test(dex);

function passDiscoveryBounds(mc: number, liqUsd: number, ageMin: number | null, forScan: boolean): boolean {
  if (!mc || mc < runtimeCfg.minMcUsd || mc > runtimeCfg.maxMcUsd) return false;
  if (forScan) {
    if (liqUsd < runtimeCfg.minLiqUsd) return false;
    if (ageMin != null && (ageMin < runtimeCfg.minAgeMin || ageMin > runtimeCfg.maxAgeMin)) return false;
  } else {
    if (liqUsd < Math.min(5000, runtimeCfg.minLiqUsd)) return false;
    if (ageMin != null && ageMin > Math.max(runtimeCfg.maxAgeMin, 10080)) return false;
  }
  return true;
}

let meteoraWarnAt = 0;

// Chỉ fallback page_size về 60 khi Meteora từ chối tham số (HTTP 400/422), tránh nhân đôi request khi timeout/429.
async function fetchMeteoraFeed(sortBy: string, page: number, tvlMin: number, pageSize: number): Promise<unknown[]> {
  let lastErr: unknown;
  const sizes = [...new Set([pageSize, 60])];
  for (let i = 0; i < sizes.length; i++) {
    const size = sizes[i];
    try {
      const res = (await fetchJson(
        `https://dlmm.datapi.meteora.ag/pools?page=${page}&page_size=${size}&sort_by=${sortBy}&filter_by=tvl>=${tvlMin}`,
        {},
        10000
      )) as { data?: unknown[] };
      return Array.isArray(res?.data) ? res.data : [];
    } catch (e: unknown) {
      lastErr = e;
      const status = (e as { status?: number })?.status;
      if (i === 0 && (status === 400 || status === 422) && sizes.length > 1) {
        continue;
      }
      break;
    }
  }
  throw lastErr;
}

async function fetchMeteoraDlmmDiscovery(forceRefresh = false): Promise<ParsedGtPool[]> {
  if (!forceRefresh && state.meteoraRawCache.pools.length > 0 && Date.now() - state.meteoraRawCache.at < 45000) {
    return state.meteoraRawCache.pools;
  }
  const clampInt = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v) || lo));
  const pageSize = clampInt(ENV_CFG.meteoraPageSize, 20, 100);
  const newPages = clampInt(ENV_CFG.meteoraNewPages, 1, 4);
  const volPages = clampInt(ENV_CFG.meteoraVolPages, 1, 6);
  // Trang sâu chỉ lấy pool đủ TVL để còn khả năng qua bộ lọc LP (tránh rác), trang 1 "pool mới" giữ ngưỡng thấp để bắt sớm.
  const tvlDeep = Math.max(200, Math.floor(runtimeCfg.minLiqUsd * 0.3));

  // Xen kẽ pool mới ↔ volume cao để khi bị cắt (DexScreener enrich / cap RPC) vẫn giữ cả hai nhóm.
  const jobs: Array<{ label: string; run: Promise<unknown[]> }> = [];
  for (let pg = 1; pg <= Math.max(newPages, volPages); pg++) {
    if (pg <= newPages) {
      jobs.push({
        label: `new#${pg}`,
        run: fetchMeteoraFeed('pool_created_at:desc', pg, pg === 1 ? 200 : tvlDeep, pageSize),
      });
    }
    if (pg <= volPages) {
      jobs.push({ label: `vol#${pg}`, run: fetchMeteoraFeed('volume_1h:desc', pg, tvlDeep, pageSize) });
    }
  }
  const settled = await Promise.allSettled(jobs.map((j) => j.run));

  const byAddr = new Map<string, ParsedGtPool>();
  const failed: string[] = [];
  settled.forEach((r, i) => {
    if (r.status !== 'fulfilled') {
      failed.push(jobs[i].label);
      return;
    }
    for (const raw of r.value) {
      const p = parseMeteoraDlmmPool(raw);
      if (p && !byAddr.has(p.address)) byAddr.set(p.address, p);
    }
  });
  if (failed.length && Date.now() - meteoraWarnAt > 5 * 60000) {
    meteoraWarnAt = Date.now();
    log(`meteora discovery: feed lỗi [${failed.join(', ')}] · còn ${byAddr.size} pool`);
  }

  const pools = [...byAddr.values()];
  if (pools.length > 0) {
    state.meteoraRawCache = { at: Date.now(), pools };
    return pools;
  }
  // Toàn bộ feed lỗi → dùng tạm cache cũ (tối đa 10 phút) thay vì trả về rỗng và làm mất phủ sóng Meteora.
  return Date.now() - state.meteoraRawCache.at < 10 * 60000 ? state.meteoraRawCache.pools : [];
}

async function fetchRaydiumClmmDiscovery(forceRefresh = false): Promise<ParsedGtPool[]> {
  if (!runtimeCfg.enableRaydiumClmm) return [];
  if (!forceRefresh && state.raydiumRawCache.pools.length > 0 && Date.now() - state.raydiumRawCache.at < 45000) {
    return state.raydiumRawCache.pools;
  }
  try {
    const res = (await fetchJson(
      'https://api-v3.raydium.io/pools/info/list?poolType=concentrated&poolSortField=volume24h&sortType=desc&pageSize=50&page=1',
      {},
      10000
    )) as { data?: { data?: Array<Record<string, unknown>> } };
    const rows = res?.data?.data ?? [];
    const pools: ParsedGtPool[] = [];
    for (const item of rows) {
      const address = String(item.id || '').trim();
      if (!address) continue;
      const mintA = (item.mintA || {}) as Record<string, unknown>;
      const mintB = (item.mintB || {}) as Record<string, unknown>;
      const aAddr = String(mintA.address || '').trim();
      const bAddr = String(mintB.address || '').trim();
      if (!aAddr || !bAddr) continue;
      const aIsMeme = !STABLES.has(aAddr);
      const bIsMeme = !STABLES.has(bAddr);
      if (!aIsMeme && !bIsMeme) continue;
      const memeMint = aIsMeme ? mintA : mintB;
      const quoteMint = aIsMeme ? mintB : mintA;
      const memeSym = String(memeMint.symbol || '').trim();
      const quoteSym = String(quoteMint.symbol || '').trim() || QUOTES[String(quoteMint.address || '')]?.sym || '';
      const day = (item.day || {}) as Record<string, unknown>;
      pools.push({
        address,
        name: `${memeSym} / ${quoteSym}`,
        dex: 'raydium-clmm',
        baseMint: aAddr,
        quoteMint: bAddr,
        createdAt: null,
        liqUsd: n(item.tvl),
        mc: 0,
        priceUsd: n(item.price),
        vol: { m5: 0, h1: 0, h24: n(day.volume) },
        chg: { m5: 0, h1: 0, h24: 0 },
        tx: { m5: { buys: 0, sells: 0, buyers: 0, sellers: 0 }, h1: { buys: 0, sells: 0, buyers: 0, sellers: 0 } },
      });
    }
    if (pools.length > 0) {
      state.raydiumRawCache = { at: Date.now(), pools };
    }
    return pools;
  } catch (e: unknown) {
    log('raydium v3 lỗi:', (e as Error).message);
    return state.raydiumRawCache.pools;
  }
}

async function fetchGtDiscoveryPools(forceRefresh = false): Promise<ParsedGtPool[]> {
  const throttled = isThrottled();
  if (
    !forceRefresh &&
    state.gtRawCache.pools.length > 0 &&
    Date.now() - state.gtRawCache.at < 45000 &&
    state.gtRawCache.throttled === throttled
  ) {
    return state.gtRawCache.pools;
  }

  // Meteora DLMM & Raydium CLMM đã cào trực tiếp qua API chính chủ (không bị 429),
  // nên giữ GT ở mức tối đa 4 call/chu kỳ để không chạm giới hạn 429 của GeckoTerminal.
  const coreFeeds = [
    '/networks/solana/dexes/pumpswap/pools?page=1',
    '/networks/solana/trending_pools?page=1',
  ];

  const secondaryPool = [
    '/networks/solana/dexes/meteora-dbc/pools?page=1',
    '/networks/solana/dexes/meteora-damm-v2/pools?page=1',
    '/networks/solana/dexes/raydium-launchlab/pools?page=1',
    '/networks/solana/new_pools?page=1',
    '/networks/solana/dexes/pumpswap/pools?page=2',
    '/networks/solana/dexes/meteora/pools?page=1',
    '/networks/solana/dexes/raydium-clmm/pools?page=1',
    '/networks/solana/trending_pools?page=2',
    '/networks/solana/dexes/raydium/pools?page=1',
  ];

  const rotateCount = throttled ? 0 : 2;
  const freshSecondary: string[] = [];
  for (let i = 0; i < rotateCount; i++) {
    const idx = (state.gtRotateIdx + i) % secondaryPool.length;
    freshSecondary.push(secondaryPool[idx]);
  }
  if (!throttled) {
    state.gtRotateIdx = (state.gtRotateIdx + rotateCount) % secondaryPool.length;
  }

  const feedsToFetch = [...coreFeeds, ...freshSecondary];
  const parsed: ParsedGtPool[] = [];
  const fetchedSet = new Set<string>();

  for (const f of feedsToFetch) {
    try {
      const data = (await gt(f))?.data ?? [];
      const feedParsed = data.map(parseGtPool);
      state.gtFeedCache.set(f, { at: Date.now(), pools: feedParsed });
      parsed.push(...feedParsed);
      fetchedSet.add(f);
    } catch (e: unknown) {
      log(`feed ${f} lỗi: ${(e as Error).message}`);
    }
  }

  const secCutoff = Date.now() - 15 * 60000;
  for (const f of secondaryPool) {
    if (fetchedSet.has(f)) continue;
    const cached = state.gtFeedCache.get(f);
    if (cached && cached.at >= secCutoff) {
      parsed.push(...cached.pools);
    }
  }

  if (parsed.length > 0) {
    state.gtRawCache = { at: Date.now(), throttled, pools: parsed };
  }
  return parsed;
}

function collectDirectWallMintsForEnrichment(pools: ParsedGtPool[]): string[] {
  const out: string[] = [];
  for (const p of pools) {
    const m = memeMintOf(p);
    if (!m) continue;
    if (p.mc === 0 || (p.mc >= runtimeCfg.minMcUsd * 0.5 && p.mc <= runtimeCfg.maxMcUsd * 1.5)) {
      out.push(m);
    }
  }
  return out;
}

export async function discoverLiveFeed(forceRefresh = false): Promise<DiscoverCandidate[]> {
  if (!forceRefresh && Date.now() - state.discoverCache.at < 45000 && state.discoverCache.items.length > 0) {
    return state.discoverCache.items;
  }

  const [meteoraPools, raydiumPools] = await Promise.all([
    fetchMeteoraDlmmDiscovery(forceRefresh).catch(() => []),
    fetchRaydiumClmmDiscovery(forceRefresh).catch(() => []),
  ]);
  const enrichMints = collectDirectWallMintsForEnrichment([...meteoraPools, ...raydiumPools]);

  const dsPromise = fetchDexScreenerDiscovery(enrichMints).catch(() => ({
    tags: new Map<string, DexPaidTags>(),
    pairsByMint: new Map<string, DsPairRaw[]>(),
  }));
  const gtPoolsParsed = await fetchGtDiscoveryPools(forceRefresh);
  const ds = await dsPromise;

  const byMint = new Map<string, DiscoverCandidate>();
  const upsertCandidate = (
    p: ParsedGtPool,
    src: 'geckoterminal' | 'dexscreener',
    dsTags: DexPaidTags | undefined
  ) => {
    const mint = memeMintOf(p);
    if (!mint || !p.address) return;
    const ageMin = p.createdAt ? Math.max(0, (Date.now() - p.createdAt) / 60000) : null;
    const directMeteora = isDlmmDex(p.dex);
    const hasRaydiumClmm = isClmmDex(p.dex);
    const prev = byMint.get(mint);

    if (directMeteora || hasRaydiumClmm) {
      if (p.mc > 0) {
        if (p.mc < runtimeCfg.minMcUsd || p.mc > runtimeCfg.maxMcUsd) return;
      } else if (!prev) {
        return;
      }
      if (p.liqUsd < 200) return;
      if (ageMin != null && ageMin > Math.max(runtimeCfg.maxAgeMin, 10080)) return;
    } else {
      if (!passDiscoveryBounds(p.mc, p.liqUsd, ageMin, false)) return;
    }

    const isNewPool = (directMeteora || hasRaydiumClmm) && !state.seenPools.has(p.address);
    const h1 = p.tx.h1;
    const bs = h1.sells > 0 ? Math.min(5, h1.buys / h1.sells) : h1.buys > 0 ? 3 : 0;
    const symbol = (p.name.split(' / ')[0] || mint.slice(0, 6)).replace(/^\$/, '');
    const pumpGraduated = mint.endsWith('pump') && !/^pumpfun$/i.test(p.dex);
    const mergedTags = mergeTags(dsTags, { pumpGraduated });

    const betterWallDex =
      (directMeteora && !prev?.directMeteora) ||
      (hasRaydiumClmm && !prev?.hasRaydiumClmm && !prev?.directMeteora);
    const nextSource: 'geckoterminal' | 'dexscreener' | 'both' =
      prev?.source && prev.source !== src ? 'both' : prev?.source || src;

    if (!prev || betterWallDex || p.vol.h1 > prev.vol1h) {
      byMint.set(mint, {
        mint,
        symbol: symbol || prev?.symbol || mint.slice(0, 6),
        poolAddress: p.address,
        dex: p.dex || 'unknown',
        source: nextSource,
        directMeteora: Boolean(prev?.directMeteora || directMeteora),
        hasRaydiumClmm: Boolean(prev?.hasRaydiumClmm || hasRaydiumClmm),
        isNewPool: Boolean(prev?.isNewPool || isNewPool),
        liqUsd: Math.max(prev?.liqUsd || 0, p.liqUsd),
        mc: Math.max(prev?.mc || 0, p.mc),
        vol1h: Math.max(prev?.vol1h || 0, p.vol.h1),
        chg5m: p.chg.m5 || prev?.chg5m || 0,
        ageMin: ageMin ?? prev?.ageMin ?? null,
        bs: bs || prev?.bs || 0,
        ...mergeTags(prev, mergedTags),
      });
    } else {
      byMint.set(mint, {
        ...prev,
        source: nextSource,
        directMeteora: Boolean(prev.directMeteora || directMeteora),
        hasRaydiumClmm: Boolean(prev.hasRaydiumClmm || hasRaydiumClmm),
        isNewPool: Boolean(prev.isNewPool || isNewPool),
        liqUsd: Math.max(prev.liqUsd, p.liqUsd),
        mc: Math.max(prev.mc, p.mc),
        vol1h: Math.max(prev.vol1h, p.vol.h1),
        ...mergeTags(prev, mergedTags),
      });
    }
  };

  for (const p of gtPoolsParsed) {
    const mint = memeMintOf(p);
    upsertCandidate(p, 'geckoterminal', mint ? ds.tags.get(mint) : undefined);
  }
  for (const [mint, pairs] of ds.pairsByMint) {
    for (const raw of pairs) {
      upsertCandidate(dsPairToPool(raw), 'dexscreener', ds.tags.get(mint));
    }
  }
  for (const p of [...meteoraPools, ...raydiumPools]) {
    const mint = memeMintOf(p);
    upsertCandidate(p, 'geckoterminal', mint ? ds.tags.get(mint) : undefined);
  }

  const now = Date.now();
  const minFeedLiq = Math.min(5000, runtimeCfg.minLiqUsd);
  // Quét nhánh phụ "Hồi sinh / Breakout" (0 credit Helius, 0 ghi Supabase) trên dữ liệu DexScreener/GT sẵn có
  recordRevivalsFromPools([...gtPoolsParsed, ...meteoraPools, ...raydiumPools], ds, now);

  // Filter out dead tokens (Vol 1h < $300 or micro-LP < $5K without liquid main pool) and record capture hits
  const freshActive: DiscoverCandidate[] = [];
  for (const item of byMint.values()) {
    if (item.vol1h < MIN_DISCOVER_VOL_H1) continue;
    if (item.liqUsd < minFeedLiq) continue;
    freshActive.push(item);
    state.discoverRolling.set(item.mint, { item, seenAt: now });
    recordCaptureHit(
      {
        mint: item.mint,
        symbol: item.symbol,
        mc: item.mc,
        liqUsd: item.liqUsd,
        vol1h: item.vol1h,
        dex: item.dex,
        ageMin: item.ageMin,
        boostAmount: item.boostAmount,
        dexPaid: item.dexPaid,
        dexAd: item.dexAd || item.dexBar,
      },
      { hitAt: now, reason: 'discovery' }
    );
  }
  flushCaptureStatsToSupabase(now);

  // Merge recently discovered quality CAs (last 4h) that still match MC/LP/Vol bounds so narrow MC windows keep 20-40+ CAs
  const mergedMap = new Map<string, DiscoverCandidate>();
  for (const item of freshActive) mergedMap.set(item.mint, item);
  for (const [mint, entry] of state.discoverRolling) {
    if (now - entry.seenAt > 4 * 3600000) {
      state.discoverRolling.delete(mint);
      continue;
    }
    if (mergedMap.has(mint)) continue;
    const it = entry.item;
    if (it.vol1h < MIN_DISCOVER_VOL_H1) continue;
    const ageNow = it.ageMin != null ? it.ageMin + (now - entry.seenAt) / 60000 : null;
    if (!passDiscoveryBounds(it.mc, it.liqUsd, ageNow, false)) continue;
    mergedMap.set(mint, { ...it, ageMin: ageNow });
  }

  const items = [...mergedMap.values()].sort((a, b) => {
    const wallScore = (x: DiscoverCandidate) => (x.directMeteora ? 2 : x.hasRaydiumClmm ? 1 : 0);
    const paidScore = (x: DiscoverCandidate) =>
      Number(Boolean(x.dexPaid || x.dexAd || (x.boostAmount ?? 0) > 0));
    return (
      wallScore(b) - wallScore(a) ||
      paidScore(b) - paidScore(a) ||
      b.vol1h - a.vol1h
    );
  });
  state.discoverCache = { at: now, items };
  return items;
}

const REVIVAL_MIN_AGE_MIN = 1440; // 1 ngày
const REVIVAL_MAX_AGE_MIN = 43200; // 30 ngày
const REVIVAL_MIN_LIQ_USD = 10000;
const REVIVAL_MIN_MC_USD = 20000;
const REVIVAL_MIN_VOL_24H = 3000;
const REVIVAL_MIN_VOL_1H = 500;
const REVIVAL_MIN_TX_5M = 3;

function recordRevivalHistory(mint: string, priceUsd: number, vol5m: number, now: number) {
  if (!(priceUsd > 0) && !(vol5m > 0)) return [];
  const cutoff = now - 6 * 3600000;
  const list = (state.revivalHistory.get(mint) || []).filter((s) => s.at >= cutoff);
  const last = list[list.length - 1];
  if (!last || now - last.at >= 90_000) {
    list.push({ at: now, priceUsd, vol5m });
    while (list.length > 12) list.shift();
    state.revivalHistory.set(mint, list);
  }
  return list;
}

function medianOf(nums: number[]): number | null {
  const valid = nums.filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  if (!valid.length) return null;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 === 0 ? (valid[mid - 1] + valid[mid]) / 2 : valid[mid];
}

function recordRevivalsFromPools(
  extraPools: ParsedGtPool[],
  ds: { tags: Map<string, DexPaidTags>; pairsByMint: Map<string, DsPairRaw[]> },
  now = Date.now()
) {
  const bestPoolByMint = new Map<string, ParsedGtPool>();
  const wallDexMints = new Set<string>();
  const track = (p: ParsedGtPool) => {
    const mint = memeMintOf(p);
    if (!mint || !p.address) return;
    if (isDlmmDex(p.dex) || isClmmDex(p.dex)) wallDexMints.add(mint);
    const cur = bestPoolByMint.get(mint);
    const isBase = p.baseMint === mint;
    const curBase = cur ? cur.baseMint === mint : false;
    if (!cur || (isBase && !curBase) || (isBase === curBase && p.liqUsd > cur.liqUsd)) {
      bestPoolByMint.set(mint, p);
    }
  };
  for (const p of extraPools) track(p);
  for (const pairs of ds.pairsByMint.values()) {
    for (const raw of pairs) track(dsPairToPool(raw));
  }
  let pendingSbWrites = 0;
  for (const [mint, mainPool] of bestPoolByMint) {
    if (mainPool.priceUsd > 0) {
      updatePaperTradesForMint(mint, mainPool.priceUsd, now);
    }
    const history = recordRevivalHistory(mint, mainPool.priceUsd, mainPool.vol.m5, now);
    const evalRevival = evaluateRevivalFromPool(
      mint,
      mainPool,
      ds.tags.get(mint),
      wallDexMints.has(mint),
      state.revivalSaved.get(mint),
      now,
      history
    );
    if (evalRevival) {
      state.revivalSaved.set(mint, evalRevival);
      if (ENV_CFG.sbUrl && ENV_CFG.sbKey) {
        const prevSync = state.revivalSbSyncedAt.get(mint);
        const sinceSync = prevSync ? now - prevSync.at : Infinity;
        const upgradedToEarly = prevSync && prevSync.stage !== 'EARLY' && evalRevival.stage === 'EARLY';
        const scoreJumped = prevSync && evalRevival.score - prevSync.score >= 10;
        const shouldSync =
          !prevSync ||
          sinceSync >= REVIVAL_SB_MIN_SYNC_MS ||
          ((upgradedToEarly || scoreJumped) && sinceSync >= REVIVAL_SB_UPGRADE_SYNC_MS);
        if (shouldSync && pendingSbWrites < REVIVAL_SB_MAX_PER_CYCLE) {
          pendingSbWrites++;
          state.revivalSbSyncedAt.set(mint, {
            at: now,
            stage: evalRevival.stage,
            score: evalRevival.score,
          });
          void saveRevival(evalRevival).catch((e: unknown) => {
            state.revivalSbSyncedAt.delete(mint);
            log('saveRevival lỗi:', (e as Error).message);
          });
        }
      }
      if (
        evalRevival.stage === 'EARLY' &&
        evalRevival.score >= 60 &&
        evalRevival.botVolumeLevel !== 'BOT_LIKELY' &&
        evalRevival.priceUsd > 0
      ) {
        openPaperTradeIfMissing({
          mint: evalRevival.mint,
          symbol: evalRevival.symbol,
          source: 'REVIVAL_EARLY',
          entryPriceUsd: evalRevival.priceUsd,
          tpPct: 35,
          slPct: 12,
          now,
        });
      }
    }
  }
  const revTrim = trimRolling7dMap(
    state.revivalSaved,
    200,
    (r) => Date.parse(r.updatedAt) || 0,
    now,
    (k) => state.revivalSbSyncedAt.delete(k)
  );
  if (revTrim.trimmed && revTrim.trimCutoff != null) {
    void deleteRollingSliceOnSupabase('REVIVAL', revTrim.trimCutoff, now);
  }
  pruneMap(state.revivalHistory, 160, 6 * 3600000, (arr) => arr[arr.length - 1]?.at || 0);
  pruneMap(state.revivalSbSyncedAt, 250, REVIVAL_SAVE_TTL_MS, (v) => v.at);
  pruneMap(state.paperTrades, 200, 7 * 24 * 3600000, (r) => Date.parse(r.updatedAt) || 0);
}

export function evaluateRevivalFromPool(
  mint: string,
  p: ParsedGtPool,
  tags: DexPaidTags | undefined,
  hasMeteoraWallDex: boolean,
  prev: RevivalCandidate | undefined,
  now = Date.now(),
  history: Array<{ at: number; priceUsd: number; vol5m: number }> = []
): RevivalCandidate | null {
  const ageMin = p.createdAt ? Math.max(0, (now - p.createdAt) / 60000) : null;
  if (ageMin == null || ageMin < REVIVAL_MIN_AGE_MIN || ageMin > REVIVAL_MAX_AGE_MIN) return null;

  const maxMc = Math.max(runtimeCfg.maxMcUsd, 5_000_000);
  if (p.liqUsd < REVIVAL_MIN_LIQ_USD) return null;
  if (p.mc < REVIVAL_MIN_MC_USD || p.mc > maxMc) return null;
  if (p.vol.h24 < REVIVAL_MIN_VOL_24H || p.vol.h1 < REVIVAL_MIN_VOL_1H) return null;

  const buys5m = p.tx.m5.buys;
  const sells5m = p.tx.m5.sells;
  const buys1h = p.tx.h1.buys;
  const sells1h = p.tx.h1.sells;
  const tx5m = buys5m + sells5m;
  if (tx5m < REVIVAL_MIN_TX_5M) return null;

  // GeckoTerminal trả số ví mua/bán độc lập (DexScreener thường để 0)
  const buyers5m = p.tx.m5.buyers > 0 ? p.tx.m5.buyers : null;
  const sellers5m = p.tx.m5.sellers > 0 ? p.tx.m5.sellers : null;

  const avgHourlyVol = p.vol.h24 > 0 ? p.vol.h24 / 24 : 0;
  const hourlyExpansion = avgHourlyVol > 0 ? p.vol.h1 / avgHourlyVol : null;
  const m5Share1h = p.vol.h1 > 0 ? p.vol.m5 / p.vol.h1 : null;
  const m5Vs1h = p.vol.h1 > 0 ? (p.vol.m5 * 12) / p.vol.h1 : null;
  const m5VsBaseline = avgHourlyVol > 0 ? (p.vol.m5 * 12) / avgHourlyVol : null;
  const turnover1h = p.liqUsd > 0 ? p.vol.h1 / p.liqUsd : null;
  const bs5m = sells5m > 0 ? Math.min(5, buys5m / sells5m) : buys5m > 0 ? 3 : 0;
  const bs1h = sells1h > 0 ? Math.min(5, buys1h / sells1h) : buys1h > 0 ? 3 : 0;
  const buyShare5m = tx5m > 0 ? buys5m / tx5m : 0;

  // Lịch sử nền trong RAM (0 credit, 0 Supabase): đo độ nén biên độ giá & VSM (Volume Spike Multiplier)
  const validPrices = history.map((h) => h.priceUsd).filter((x) => x > 0);
  let rangeWidthPct: number | null = null;
  if (validPrices.length >= 3) {
    const minP = Math.min(...validPrices);
    const maxP = Math.max(...validPrices);
    if (minP > 0) rangeWidthPct = ((maxP - minP) / minP) * 100;
  }
  const isCompressed = rangeWidthPct != null && rangeWidthPct <= 10;

  const priorVols = history.length >= 4 ? history.slice(0, -1).map((h) => h.vol5m) : [];
  const medVol5m = medianOf(priorVols);
  const vsm = medVol5m != null && medVol5m > 0 ? p.vol.m5 / medVol5m : null;

  const dexPaid = Boolean(tags?.dexPaid);
  const dexAd = Boolean(tags?.dexAd);
  const dexBar = Boolean(tags?.dexBar);
  const dexCto = Boolean(tags?.dexCto);
  const boostAmount = tags?.boostAmount ?? 0;
  const hasCatalyst = dexPaid || dexAd || dexBar || dexCto || boostAmount > 0;
  const hasStrongSurge =
    (m5Vs1h != null && m5Vs1h >= 1.8) ||
    (vsm != null && vsm >= 2.2) ||
    (hourlyExpansion != null && m5VsBaseline != null && hourlyExpansion >= 1.5 && m5VsBaseline >= 2.5);

  if (!hasCatalyst && !hasStrongSurge) return null;

  const reasons: string[] = [];
  const warnings: string[] = [];

  // 1) Gia tốc Volume thực (tối đa 36đ) — ưu tiên m5 vs 1h gần nhất & VSM so với trung vị RAM
  let velocityPts = 0;
  if (m5Vs1h != null) {
    if (m5Vs1h >= 3.0) {
      velocityPts += 16;
      reasons.push(`Vol 5p nổ x${m5Vs1h.toFixed(1)} nhịp 1h`);
    } else if (m5Vs1h >= 2.2) {
      velocityPts += 13;
      reasons.push(`Vol 5p x${m5Vs1h.toFixed(1)} nhịp 1h`);
    } else if (m5Vs1h >= 1.8) {
      velocityPts += 10;
      reasons.push(`Vol 5p x${m5Vs1h.toFixed(1)} nhịp 1h`);
    } else if (m5Vs1h >= 1.3) {
      velocityPts += 5;
    }
  }
  if (vsm != null) {
    if (vsm >= 4.0) {
      velocityPts += 12;
      reasons.push(`VSM x${vsm.toFixed(1)} trung vị nền`);
    } else if (vsm >= 2.5) {
      velocityPts += 9;
      reasons.push(`VSM x${vsm.toFixed(1)} trung vị nền`);
    } else if (vsm >= 1.8) {
      velocityPts += 6;
      reasons.push(`VSM x${vsm.toFixed(1)} trung vị nền`);
    }
  } else if (m5VsBaseline != null) {
    if (m5VsBaseline >= 4.0) {
      velocityPts += 10;
      reasons.push(`Vol 5p x${m5VsBaseline.toFixed(1)} TB 24h`);
    } else if (m5VsBaseline >= 2.5) {
      velocityPts += 7;
      reasons.push(`Vol 5p x${m5VsBaseline.toFixed(1)} TB 24h`);
    } else if (m5VsBaseline >= 1.8) {
      velocityPts += 4;
    }
  }
  if (hourlyExpansion != null) {
    if (hourlyExpansion >= 2.5) {
      velocityPts += 8;
      reasons.push(`Vol 1h x${hourlyExpansion.toFixed(1)} TB 24h`);
    } else if (hourlyExpansion >= 1.8) {
      velocityPts += 5;
      reasons.push(`Vol 1h x${hourlyExpansion.toFixed(1)} TB 24h`);
    } else if (hourlyExpansion >= 1.3) {
      velocityPts += 3;
    }
  }
  velocityPts = Math.min(36, velocityPts);

  // 2) Áp lực mua thực & độ rộng ví (tối đa 28đ)
  let buyPts = 0;
  if (buyShare5m >= 0.72 && buys5m >= 6) {
    buyPts += 18;
    reasons.push(`Áp lực mua 5p mạnh (${Math.round(buyShare5m * 100)}%)`);
  } else if (buyShare5m >= 0.65 && buys5m >= 5) {
    buyPts += 14;
    reasons.push(`Mua 5p áp đảo (${Math.round(buyShare5m * 100)}%)`);
  } else if (buyShare5m >= 0.60 && buys5m >= 4) {
    buyPts += 10;
    reasons.push(`Mua 5p chiếm ưu thế (${Math.round(buyShare5m * 100)}%)`);
  } else if (buyShare5m >= 0.52) {
    buyPts += 4;
  } else if (sells5m >= 4 && buyShare5m < 0.42) {
    warnings.push(`Bán 5p chiếm ưu thế (${buys5m}/${sells5m})`);
  }

  if (buyers5m != null) {
    const sCnt = sellers5m ?? 0;
    if (buys5m >= 6 && buyers5m <= Math.max(2, buys5m * 0.35)) {
      buyPts -= 10;
      warnings.push(`Nghi 1–2 ví chia lệnh (${buyers5m} ví / ${buys5m} lệnh mua)`);
    } else if (buyers5m >= 6 && buyers5m > sCnt * 1.3) {
      buyPts += 10;
      reasons.push(`${buyers5m} ví mua độc lập`);
    } else if (buyers5m >= 4 && buyers5m >= sCnt) {
      buyPts += 5;
      reasons.push(`${buyers5m} ví mua / ${sCnt} bán`);
    }
  } else if (bs1h >= 1.25) {
    buyPts += 4;
  } else if (bs1h >= 1.0) {
    buyPts += 2;
  }
  buyPts = Math.max(-10, Math.min(28, buyPts));

  // 3) Cấu trúc giá & phân giai đoạn chuẩn thực chiến (tối đa 22đ)
  let stage: RevivalStage = 'BASE';
  let timingPts = 0;
  const chg5m = p.chg.m5;
  const chg1h = p.chg.h1;
  const chg24h = p.chg.h24;
  const hasRealVolSpike = (m5Vs1h ?? 0) >= 1.8 || (vsm ?? 0) >= 2.2 || (m5VsBaseline ?? 0) >= 2.8;

  if (chg5m <= -8 || chg1h <= -18 || (tx5m >= 6 && buyShare5m < 0.35)) {
    stage = 'DUMPING';
    timingPts = -18;
    warnings.push('Đang xả / lực bán áp đảo — tránh bắt dao rơi');
  } else if (chg1h > 75 || chg24h >= 150 || chg5m > 25) {
    stage = 'EXTENDED';
    timingPts = 0;
    warnings.push('Giá dựng đứng quá nóng — rủi ro xả ngược cao');
  } else if (
    chg5m >= 2 &&
    chg5m <= 18 &&
    chg1h >= 1 &&
    chg1h <= 28 &&
    buyShare5m >= 0.60 &&
    buys5m >= 5 &&
    hasRealVolSpike
  ) {
    stage = 'EARLY';
    timingPts = 22;
    reasons.push(
      isCompressed && rangeWidthPct != null
        ? `Chớm bật từ nền nén hẹp (${rangeWidthPct.toFixed(1)}%)`
        : 'Chớm bật đủ giá + vol + lực mua thật'
    );
  } else if ((chg1h > 28 && chg1h <= 75) || (chg5m > 18 && chg5m <= 25)) {
    stage = 'MOMENTUM';
    if (chg5m <= -4) {
      timingPts = 3;
      warnings.push('Nhịp tăng đang chỉnh/hụt hơi 5p — không mua đuổi');
    } else {
      timingPts = 10;
      warnings.push('Đã vào sóng tăng — cân nhắc chờ nhịp chỉnh');
    }
  } else {
    stage = 'BASE';
    const tightBase = isCompressed || (Math.abs(chg1h) <= 12 && Math.abs(chg5m) <= 5);
    if (tightBase && buyShare5m >= 0.48) {
      timingPts = 14;
      reasons.push(
        rangeWidthPct != null
          ? `Nền giá nén hẹp (${rangeWidthPct.toFixed(1)}%)`
          : 'Đang giữ nền đi ngang ổn định'
      );
    } else {
      timingPts = 6;
      if (chg5m <= -4 && chg1h > 0) {
        warnings.push('Đang chỉnh 5p sau nhịp tăng 1h');
      }
    }
  }

  // 4) Chất xúc tác / chú ý thị trường (tối đa CHỈ 12đ — không lấn át dòng tiền thật!)
  let catalystPts = 0;
  if (dexCto) {
    catalystPts += 6;
    reasons.push('CTO tiếp quản');
  }
  if (dexPaid) {
    catalystPts += 4;
    reasons.push('Dex Paid');
  } else if (dexAd || dexBar) {
    catalystPts += 3;
    reasons.push(dexBar ? 'Dex Bar' : 'Dex AD');
  }
  if (boostAmount > 0) {
    catalystPts += 4;
    reasons.push(`Dex Boost x${boostAmount}`);
  }
  if (hasMeteoraWallDex) {
    catalystPts += 2;
    reasons.push('Có pool phụ Meteora/CLMM');
  }
  catalystPts = Math.min(12, catalystPts);

  // 5) Lọc chống Wash Bot & bất thường Vol/LP
  const avgTradeUsd5m = tx5m > 0 && p.vol.m5 > 0 ? p.vol.m5 / tx5m : null;
  const balanceRatio5m = tx5m > 0 ? Math.min(buys5m, sells5m) / Math.max(buys5m, sells5m, 1) : 0;
  let botVolumeLevel: BotVolumeLevel = 'ORGANIC';
  let penaltyPts = 0;
  if (
    (tx5m >= 6 && balanceRatio5m >= 0.78 && p.vol.m5 >= 500 && avgTradeUsd5m != null && avgTradeUsd5m >= 120) ||
    (tx5m >= 12 && Math.abs(chg5m) <= 2.5 && p.vol.m5 >= 1500)
  ) {
    botVolumeLevel = 'BOT_LIKELY';
    penaltyPts -= 12;
    warnings.push('Nghi vol bot / đảo nhanh (mua/bán 5p gần cân bằng)');
  } else if (tx5m >= 8 && balanceRatio5m >= 0.65 && Math.abs(chg5m) <= 4) {
    botVolumeLevel = 'MIXED';
    penaltyPts -= 3;
  }

  if (turnover1h != null && turnover1h > 8 && Math.abs(chg1h) <= 6) {
    penaltyPts -= 10;
    warnings.push(`Vol/LP 1h quá cao (${turnover1h.toFixed(1)}x) nhưng giá đứng yên — nghi wash`);
  }
  if (boostAmount >= 10 && !dexCto) {
    warnings.push('Có Boost trả phí — soi ví top kẻo bị xả ngược');
  }
  if (p.liqUsd > 0 && p.mc / p.liqUsd > 12) {
    warnings.push(`MC/LP cao (${(p.mc / p.liqUsd).toFixed(1)}x) — trượt giá lớn`);
  }

  const score = Math.max(
    0,
    Math.min(100, Math.round(velocityPts + buyPts + timingPts + catalystPts + penaltyPts))
  );
  if (score < 45) return null;

  const nowIso = new Date(now).toISOString();
  const priceUsd = p.priceUsd > 0 ? p.priceUsd : prev?.priceUsd ?? 0;
  const firstPriceUsd = prev && prev.firstPriceUsd > 0 ? prev.firstPriceUsd : priceUsd;
  const peakPriceUsd = Math.max(prev?.peakPriceUsd ?? 0, priceUsd);
  const gainSinceSeenPct =
    firstPriceUsd > 0 && priceUsd > 0 ? sig(((priceUsd - firstPriceUsd) / firstPriceUsd) * 100, 3) : 0;
  const symbol = (p.name.split(' / ')[0] || mint.slice(0, 6)).replace(/^\$/, '');

  return {
    mint,
    symbol,
    poolAddress: p.address,
    mainDex: p.dex || 'unknown',
    stage,
    score,
    mc: p.mc,
    liqUsd: p.liqUsd,
    priceUsd,
    ageMin,
    vol5m: p.vol.m5,
    vol1h: p.vol.h1,
    vol24h: p.vol.h24,
    buys5m,
    sells5m,
    buys1h,
    sells1h,
    bs5m: sig(bs5m, 3) ?? 0,
    bs1h: sig(bs1h, 3) ?? 0,
    buyShare5m: sig(buyShare5m, 3),
    buyers5m,
    sellers5m,
    chg5m,
    chg1h,
    chg24h,
    hourlyExpansion: hourlyExpansion != null ? sig(hourlyExpansion, 3) : null,
    m5Share1h: m5Share1h != null ? sig(m5Share1h, 3) : null,
    m5Vs1h: m5Vs1h != null ? sig(m5Vs1h, 3) : null,
    m5VsBaseline: m5VsBaseline != null ? sig(m5VsBaseline, 3) : null,
    vsm: vsm != null ? sig(vsm, 3) : null,
    rangeWidthPct: rangeWidthPct != null ? sig(rangeWidthPct, 3) : null,
    turnover1h: turnover1h != null ? sig(turnover1h, 3) : null,
    botVolumeLevel,
    avgTradeUsd5m: avgTradeUsd5m != null ? Math.round(avgTradeUsd5m) : null,
    hasMeteoraWallDex,
    dexPaid,
    dexAd,
    dexBar,
    dexCto,
    boostAmount: boostAmount || undefined,
    reasons,
    warnings,
    firstSeenAt: prev?.firstSeenAt || nowIso,
    firstPriceUsd,
    peakPriceUsd,
    gainSinceSeenPct: gainSinceSeenPct ?? 0,
    updatedAt: nowIso,
  };
}

async function discoverForScan() {
  const [meteoraPools, raydiumPools] = await Promise.all([
    fetchMeteoraDlmmDiscovery(false).catch(() => []),
    fetchRaydiumClmmDiscovery(false).catch(() => []),
  ]);
  const enrichMints = collectDirectWallMintsForEnrichment([...meteoraPools, ...raydiumPools]);

  const dsPromise = fetchDexScreenerDiscovery(enrichMints).catch(() => ({
    tags: new Map<string, DexPaidTags>(),
    pairsByMint: new Map<string, DsPairRaw[]>(),
  }));
  const gtPoolsParsed = await fetchGtDiscoveryPools(false);
  const ds = await dsPromise;

  const cands = new Map<
    string,
    {
      mint: string;
      symbol: string;
      mc: number;
      liqUsd: number;
      dex: string;
      ageMin: number | null;
      direct: boolean;
      clmm: boolean;
      isNewPool: boolean;
      vol1h: number;
      tags: DexPaidTags;
    }
  >();

  const considerPool = (p: ParsedGtPool, dsTags?: DexPaidTags) => {
    const mint = memeMintOf(p);
    if (!mint || !p.address) return;
    const age = p.createdAt ? Math.max(0, (Date.now() - p.createdAt) / 60000) : null;
    const direct = isDlmmDex(p.dex);
    const clmm = isClmmDex(p.dex);
    const existing = cands.get(mint);
    if (direct || clmm) {
      if (p.mc > 0) {
        if (p.mc < runtimeCfg.minMcUsd || p.mc > runtimeCfg.maxMcUsd) return;
      } else if (!existing) {
        return;
      }
      if (p.liqUsd < 200) return;
      if (age != null && (age < runtimeCfg.minAgeMin || age > runtimeCfg.maxAgeMin)) return;
    } else {
      if (!passDiscoveryBounds(p.mc, p.liqUsd, age, true)) return;
      if (p.vol.h1 < Math.max(MIN_DISCOVER_VOL_H1, runtimeCfg.minVolH1)) return;
    }

    const pumpGraduated = mint.endsWith('pump') && !/^pumpfun$/i.test(p.dex);
    const mergedTags = mergeTags(dsTags, { pumpGraduated });
    const symbol = (p.name.split(' / ')[0] || mint.slice(0, 6)).replace(/^\$/, '');

    const isNewPool = (direct || clmm) && !state.seenPools.has(p.address);
    if (direct || clmm) state.seenPools.add(p.address);

    const prev = existing || {
      mint,
      symbol,
      mc: p.mc,
      liqUsd: p.liqUsd,
      dex: p.dex || 'unknown',
      ageMin: age,
      direct: false,
      clmm: false,
      isNewPool: false,
      vol1h: 0,
      tags: {},
    };
    prev.direct = prev.direct || direct;
    prev.clmm = prev.clmm || clmm;
    prev.isNewPool = prev.isNewPool || isNewPool;
    prev.mc = Math.max(prev.mc, p.mc);
    prev.liqUsd = Math.max(prev.liqUsd, p.liqUsd);
    prev.vol1h = Math.max(prev.vol1h, p.vol.h1);
    if (direct) prev.dex = p.dex;
    else if (clmm && !prev.direct) prev.dex = p.dex;
    prev.tags = mergeTags(prev.tags, mergedTags);
    cands.set(mint, prev);
  };

  for (const p of gtPoolsParsed) {
    const mint = memeMintOf(p);
    considerPool(p, mint ? ds.tags.get(mint) : undefined);
  }
  for (const [mint, pairs] of ds.pairsByMint) {
    for (const raw of pairs) {
      considerPool(dsPairToPool(raw), ds.tags.get(mint));
    }
  }
  recordRevivalsFromPools([...gtPoolsParsed, ...meteoraPools, ...raydiumPools], ds, Date.now());
  for (const p of [...meteoraPools, ...raydiumPools]) {
    const mint = memeMintOf(p);
    considerPool(p, mint ? ds.tags.get(mint) : undefined);
  }

  const now = Date.now();
  for (const c of cands.values()) {
    recordCaptureHit(
      {
        mint: c.mint,
        symbol: c.symbol,
        mc: c.mc,
        liqUsd: c.liqUsd,
        vol1h: c.vol1h,
        dex: c.dex,
        ageMin: c.ageMin,
        boostAmount: c.tags.boostAmount,
        dexPaid: c.tags.dexPaid,
        dexAd: c.tags.dexAd || c.tags.dexBar,
      },
      { hitAt: now, reason: 'discovery' }
    );
  }
  flushCaptureStatsToSupabase(now);

  return [...cands.values()]
    .filter((c) => {
      if (runtimeCfg.onlyDexPaid) {
        const hasDex = Boolean(c.tags.dexPaid || c.tags.dexAd || c.tags.dexBar || (c.tags.boostAmount ?? 0) > 0);
        if (!hasDex) return false;
      }
      if (runtimeCfg.onlyPumpGraduated && !c.tags.pumpGraduated) return false;
      if (c.isNewPool) return true;
      const seenRpcAt = state.seen.get(c.mint) || 0;
      const seenNoWallAt = state.seenNoWall.get(c.mint) || 0;
      const isTrackedGap = state.gapSaved.has(c.mint) || state.latest.has(c.mint);
      const rpcCooldownMin = isTrackedGap ? ENV_CFG.gapRecheckMin : ENV_CFG.recheckMin;
      if (seenRpcAt > 0 && now - seenRpcAt <= rpcCooldownMin * 60000) return false;
      if (seenNoWallAt > 0 && now - seenNoWallAt <= 10 * 60000) return false;
      return true;
    })
    .sort((a, b) => {
      const wallA = a.direct ? 2 : a.clmm ? 1 : 0;
      const wallB = b.direct ? 2 : b.clmm ? 1 : 0;
      return wallB - wallA || Number(b.isNewPool) - Number(a.isNewPool) || b.vol1h - a.vol1h;
    });
}

async function publish(r: WallSignalRecord) {
  const hasGap = r.wall?.gapPct != null && r.wall.gapPct > 0;
  if (hasGap && r.market) {
    recordCaptureHit(
      {
        mint: r.mint,
        symbol: r.symbol,
        mc: r.market.mc,
        liqUsd: r.market.liqUsd,
        vol1h: r.market.vol1h,
        dex: r.wall?.dexType || r.market.mainDex,
        ageMin: r.market.ageMin,
        boostAmount: r.market.boostAmount,
        dexPaid: r.market.dexPaid,
        dexAd: r.market.dexAd || r.market.dexBar,
      },
      { reason: 'wall_eval' }
    );
  }
  if (hasGap) {
    const stored: WallSignalRecord = {
      ...r,
      expiresAt: r.expiresAt || new Date(Date.now() + GAP_SAVE_TTL_MS).toISOString(),
    };
    state.gapSaved.set(r.mint, stored);
  }
  if (r.status === 'SKIP') {
    if (hasGap) {
      try {
        await saveSignal(r);
      } catch (e: unknown) {
        log('saveGapCandidate lỗi:', (e as Error).message);
      }
    }
    return;
  }
  state.latest.set(r.mint, r);
  try {
    await saveSignal(r);
  } catch (e: unknown) {
    log('saveSignal lỗi:', (e as Error).message);
  }
  if (r.status !== 'SIGNAL' || !r.wall || !r.plan) return;

  if (r.market?.priceUsd && r.market.priceUsd > 0) {
    openPaperTradeIfMissing({
      mint: r.mint,
      symbol: r.symbol,
      source: 'WALL_SIGNAL',
      entryPriceUsd: r.market.priceUsd,
      tpPct: r.plan.tpPct ?? 30,
      slPct: r.plan.slPct || runtimeCfg.slPct || 12,
      now: Date.now(),
    });
  }

  const last = state.alerted.get(r.mint) || 0;
  if (Date.now() - last < ENV_CFG.alertCooldownMin * 60000) return;
  state.alerted.set(r.mint, Date.now());
  state.stats.signals++;
  log(`SIGNAL ${r.symbol} điểm ${r.score} gap +${(r.wall.gapPct ?? 0).toFixed(0)}% tường ${r.wall.wallPct.toFixed(1)}%`);

  if (state.watch.size >= ENV_CFG.watchMax) {
    const first = state.watch.keys().next().value;
    if (first !== undefined) state.watch.delete(first);
  }
  state.watch.set(r.mint, {
    mint: r.mint,
    symbol: r.symbol,
    pool: r.wall.pool,
    dexType: r.wall.dexType,
    since: Date.now(),
    entryPrice: r.wall.activePrice ?? 0,
    entryPriceUsd: r.market?.priceUsd && r.market.priceUsd > 0 ? r.market.priceUsd : undefined,
    slPrice: r.plan.slPrice ?? 0,
    tpPct: r.plan.tpPct ?? 15,
    wallPct0: r.wall.wallPct,
    flags: new Set(),
  });
  await Promise.allSettled([
    saveEvent(r.mint, r.symbol, 'SIGNAL', {
      score: r.score,
      plan: r.plan,
      gapPct: r.wall.gapPct,
      wallPct: r.wall.wallPct,
      dexType: r.wall.dexType,
    }),
    tg(signalMsg(r)),
  ]);
}

export async function scanCycle(): Promise<{ scanned: number; candidates: number }> {
  if (!conn) throw new Error('Chưa cấu hình HELIUS_RPC_URL');
  if (state.scanInFlight) return { scanned: 0, candidates: 0 };
  state.scanInFlight = true;
  try {
    pruneState();
    if (isBudgetExhausted()) {
      log(`scan tạm dừng: đã dùng ${state.credits.today}/${runtimeCfg.dailyCreditBudget} credits hôm nay`);
      return { scanned: 0, candidates: 0 };
    }
    state.stats.scans++;
    const cands = await discoverForScan();
    state.lastScan = new Date().toISOString();
    state.lastError = null;
    const cap = isThrottled() ? Math.max(2, Math.floor(runtimeCfg.maxLookups / 2)) : runtimeCfg.maxLookups;
    const maxInspect = isThrottled() ? cap : cap + 15;
    log(`scan: ${cands.length} ứng viên (tối đa ${cap} RPC / ${maxInspect} kiểm tra · credits ${state.credits.today}/${runtimeCfg.dailyCreditBudget})`);

    let rpcDone = 0;
    let inspected = 0;
    for (const c of cands) {
      if (rpcDone >= cap || inspected >= maxInspect || isBudgetExhausted()) break;
      inspected++;
      const rpcBefore = state.credits.rpcCallsToday;
      try {
        const r = await evaluateMint(c.mint);
        const usedRpc = state.credits.rpcCallsToday > rpcBefore;
        if (usedRpc) {
          rpcDone++;
          state.stats.lookups++;
          state.seen.set(c.mint, Date.now());
          state.seenNoWall.delete(c.mint);
        } else {
          state.seenNoWall.set(c.mint, Date.now());
        }
        state.recentEvaluations = [
          {
            mint: r.mint,
            symbol: r.symbol,
            status: r.status,
            score: r.score,
            reason: r.reason,
            fails: r.fails,
            mc: r.market?.mc,
            liqUsd: r.market?.liqUsd,
            gapPct: r.wall?.gapPct ?? null,
            wallPct: r.wall?.wallPct ?? null,
            dexType: r.wall?.dexType,
            dexPaid: r.market?.dexPaid,
            dexAd: r.market?.dexAd,
            dexBar: r.market?.dexBar,
            boostAmount: r.market?.boostAmount,
            dexCto: r.market?.dexCto,
            pumpGraduated: r.market?.pumpGraduated,
            at: new Date().toISOString(),
          },
          ...state.recentEvaluations.filter((x) => x.mint !== r.mint),
        ].slice(0, 30);
        await publish(r);
      } catch (e: unknown) {
        if (state.credits.rpcCallsToday > rpcBefore) rpcDone++;
        state.stats.errors++;
        state.lastError = (e as Error).message;
        log(`evaluate ${c.mint.slice(0, 6)}… lỗi: ${(e as Error).message}`);
      }
    }
    return { scanned: rpcDone || inspected, candidates: cands.length };
  } finally {
    state.scanInFlight = false;
  }
}

async function watchEvent(
  it: InternalWatchItem,
  type: string,
  detail: Record<string, unknown>,
  notify: boolean,
  text: string | null,
  finalStatus: SignalStatus | null = null
) {
  log(`EVENT ${type} ${it.symbol}`);
  await Promise.allSettled([
    saveEvent(it.mint, it.symbol, type, detail),
    finalStatus ? updateSignalStatus(it.mint, finalStatus) : Promise.resolve(),
    notify && text ? tg(`${text}\n${linksOf(it.mint, it.pool)}`) : Promise.resolve(),
  ]);
}

async function checkWatchedItem([mint, it]: [string, InternalWatchItem]) {
  const now = Date.now();
  if (now - it.since > ENV_CFG.watchTtlMin * 60000) {
    state.watch.delete(mint);
    await watchEvent(it, 'EXPIRED', {}, false, null, 'EXPIRED');
    return;
  }
  let cur: WallAnalysis | null = null;
  try {
    cur = await analyzeAnyWall(it.pool, mint, { dexType: it.dexType });
  } catch (e: unknown) {
    log(`watch ${it.symbol} lỗi: ${(e as Error).message}`);
    return;
  }
  // Cập nhật giá USD theo tỉ lệ giá on-chain để paper-trade WALL_SIGNAL không bị kẹt khi token rời khỏi top feed
  if (cur?.activePrice != null && cur.activePrice > 0 && it.entryPrice > 0 && it.entryPriceUsd && it.entryPriceUsd > 0) {
    const livePriceUsd = it.entryPriceUsd * (cur.activePrice / it.entryPrice);
    updatePaperTradesForMint(mint, livePriceUsd, now);
  }
  if (!cur || cur.wallPct < it.wallPct0 * 0.5) {
    const rose =
      cur && cur.activePrice != null && cur.activePrice > it.entryPrice * (1 + (it.tpPct / 100) * 0.5);
    state.watch.delete(mint);
    if (rose && cur) {
      await watchEvent(
        it,
        'WALL_EATEN',
        { wallPct: cur.wallPct },
        true,
        `✅ <b>$${esc(it.symbol)}</b>: giá đã ăn vào tường (tường còn ${cur.wallPct.toFixed(1)}% supply) → vùng chốt lời.`,
        'WALL_EATEN'
      );
    } else {
      await watchEvent(
        it,
        'WALL_PULLED',
        { wallPct: cur?.wallPct ?? 0 },
        true,
        `⚠️ <b>$${esc(it.symbol)}</b>: tường đã bị rút/giảm mạnh (còn ${(cur?.wallPct ?? 0).toFixed(1)}% supply) → mất cơ sở chốt, cân nhắc thoát.`,
        'WALL_PULLED'
      );
    }
    return;
  }
  if (cur.activePrice != null && cur.activePrice <= it.slPrice && !it.flags.has('SL')) {
    it.flags.add('SL');
    state.watch.delete(mint);
    await watchEvent(
      it,
      'STOP_ZONE',
      { price: cur.activePrice },
      true,
      `🛑 <b>$${esc(it.symbol)}</b>: giá chạm vùng SL (${it.slPrice}).`,
      'STOP_ZONE'
    );
    return;
  }
  if (cur.gapPct != null && cur.gapPct <= ENV_CFG.nearFrontPct && !it.flags.has('NEAR')) {
    it.flags.add('NEAR');
    await watchEvent(
      it,
      'NEAR_FRONT',
      { gapPct: cur.gapPct },
      true,
      `🎯 <b>$${esc(it.symbol)}</b>: giá cách mép tường chỉ ${cur.gapPct.toFixed(1)}% → vùng chốt lời, đừng ôm vào tường.`
    );
  }
  // Cảnh báo mất đà / Time-stop (#3) khi kèo đi ngang hoặc âm nhẹ quá 45 phút
  const heldMin = (Date.now() - it.since) / 60000;
  if (
    heldMin >= 45 &&
    cur.activePrice != null &&
    it.entryPrice > 0 &&
    cur.activePrice <= it.entryPrice * 1.02 &&
    cur.activePrice > it.slPrice &&
    !it.flags.has('TIME_STOP')
  ) {
    it.flags.add('TIME_STOP');
    await watchEvent(
      it,
      'TIME_STOP',
      { reason: 'momentum_fail', heldMin: Math.round(heldMin), price: cur.activePrice },
      true,
      `⏳ <b>$${esc(it.symbol)}</b>: đã giữ ${Math.round(heldMin)}p nhưng chưa bật quá +2% → mất đà, cân nhắc thoát sớm trước SL.`
    );
  }
}

export async function watchCycle() {
  if (!conn || !state.watch.size || isBudgetExhausted() || state.scannerPaused) return;
  await mapLimit([...state.watch], ENV_CFG.watchConcurrency, checkWatchedItem);
}

// ───────────────────────────── QUẢN LÝ CONFIG & TRẠNG THÁI ───────────────────
const clampNum = (v: unknown, min: number, max: number, fallback: number): number => {
  const x = Number(v);
  return Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : fallback;
};

export function updateRuntimeConfig(patch: Record<string, unknown>): RuntimeFilterConfig {
  const nextMinMc = 'minMcUsd' in patch ? clampNum(patch.minMcUsd, 0, 100000000, runtimeCfg.minMcUsd) : runtimeCfg.minMcUsd;
  const nextMaxMc = 'maxMcUsd' in patch ? clampNum(patch.maxMcUsd, 1000, 500000000, runtimeCfg.maxMcUsd) : runtimeCfg.maxMcUsd;
  if (nextMinMc > nextMaxMc) {
    throw new Error('MC tối thiểu không được lớn hơn MC tối đa.');
  }
  if ('dailyCreditBudget' in patch) runtimeCfg.dailyCreditBudget = clampNum(patch.dailyCreditBudget, 1000, 100000, runtimeCfg.dailyCreditBudget);
  if ('scanEverySec' in patch) runtimeCfg.scanEverySec = clampNum(patch.scanEverySec, 30, 3600, runtimeCfg.scanEverySec);
  if ('watchEverySec' in patch) runtimeCfg.watchEverySec = clampNum(patch.watchEverySec, 30, 3600, runtimeCfg.watchEverySec);
  if ('maxLookups' in patch) runtimeCfg.maxLookups = clampNum(patch.maxLookups, 1, 30, runtimeCfg.maxLookups);
  if ('minLiqUsd' in patch) runtimeCfg.minLiqUsd = clampNum(patch.minLiqUsd, 0, 10000000, runtimeCfg.minLiqUsd);
  runtimeCfg.minMcUsd = nextMinMc;
  runtimeCfg.maxMcUsd = nextMaxMc;
  if ('minAgeMin' in patch) runtimeCfg.minAgeMin = clampNum(patch.minAgeMin, 0, 10000, runtimeCfg.minAgeMin);
  if ('maxAgeMin' in patch) runtimeCfg.maxAgeMin = clampNum(patch.maxAgeMin, 5, 100000, runtimeCfg.maxAgeMin);
  if ('minVolH1' in patch) runtimeCfg.minVolH1 = clampNum(patch.minVolH1, 0, 10000000, runtimeCfg.minVolH1);
  if ('minBs' in patch) runtimeCfg.minBs = clampNum(patch.minBs, 0, 20, runtimeCfg.minBs);
  if ('minChg5m' in patch) runtimeCfg.minChg5m = clampNum(patch.minChg5m, -99, 500, runtimeCfg.minChg5m);
  if ('minWallPct' in patch) runtimeCfg.minWallPct = clampNum(patch.minWallPct, 0.1, 95, runtimeCfg.minWallPct);
  if ('minGapPct' in patch) runtimeCfg.minGapPct = clampNum(patch.minGapPct, 1, 400, runtimeCfg.minGapPct);
  if ('maxGapPct' in patch) runtimeCfg.maxGapPct = clampNum(patch.maxGapPct, 5, 1000, runtimeCfg.maxGapPct);
  if ('tpBufferPct' in patch) runtimeCfg.tpBufferPct = clampNum(patch.tpBufferPct, 0, 50, runtimeCfg.tpBufferPct);
  if ('slPct' in patch) runtimeCfg.slPct = clampNum(patch.slPct, 1, 80, runtimeCfg.slPct);
  if ('minRr' in patch) runtimeCfg.minRr = clampNum(patch.minRr, 0.2, 20, runtimeCfg.minRr);
  if ('minScore' in patch) runtimeCfg.minScore = clampNum(patch.minScore, 0, 100, runtimeCfg.minScore);
  if ('oneSidedRatio' in patch) runtimeCfg.oneSidedRatio = clampNum(patch.oneSidedRatio, 0.01, 2.0, runtimeCfg.oneSidedRatio);
  if (typeof patch.requireKnownQuote === 'boolean') runtimeCfg.requireKnownQuote = patch.requireKnownQuote;
  if (typeof patch.requireNoFreeze === 'boolean') runtimeCfg.requireNoFreeze = patch.requireNoFreeze;
  if (typeof patch.requireNoMint === 'boolean') runtimeCfg.requireNoMint = patch.requireNoMint;
  if (typeof patch.traceOwner === 'boolean') runtimeCfg.traceOwner = patch.traceOwner;
  if (typeof patch.enableRaydiumClmm === 'boolean') runtimeCfg.enableRaydiumClmm = patch.enableRaydiumClmm;
  if (typeof patch.onlyDexPaid === 'boolean') runtimeCfg.onlyDexPaid = patch.onlyDexPaid;
  if (typeof patch.onlyPumpGraduated === 'boolean') runtimeCfg.onlyPumpGraduated = patch.onlyPumpGraduated;
  state.discoverCache.at = 0;
  return { ...runtimeCfg };
}

export function setScannerPaused(paused: boolean) {
  state.scannerPaused = paused;
  return state.scannerPaused;
}

export function getHealthPayload() {
  rolloverCredits();
  return {
    ok: true,
    uptimeSec: Math.round(process.uptime()),
    lastScan: state.lastScan,
    watching: state.watch.size,
    stats: { ...state.stats },
    credits: {
      ...state.credits,
      dailyBudget: runtimeCfg.dailyCreditBudget,
      throttled: isThrottled(),
      exhausted: isBudgetExhausted(),
    },
    integrations: {
      heliusRpc: Boolean(conn),
      supabase: Boolean(ENV_CFG.sbUrl && ENV_CFG.sbKey),
      telegram: Boolean(ENV_CFG.tgToken && ENV_CFG.tgChat),
      authProtected: Boolean(ENV_CFG.checkKey),
    },
    ...(connInitWarning ? { configWarning: connInitWarning } : {}),
  };
}

export function getSignalsPayload() {
  return {
    signals: [...state.latest.values()].sort((a, b) => b.score - a.score),
    watching: [...state.watch.values()].map((w) => ({ ...w, flags: [...w.flags] })),
  };
}

export function getOverviewPayload(authenticated: boolean): OverviewResponse {
  rolloverCredits();
  const canReadData = !ENV_CFG.checkKey || authenticated;
  const hitsByMint = groupSmartHitsByMint();
  return {
    ok: true,
    uptimeSec: Math.round(process.uptime()),
    scannerRunning: state.scannerStarted && !state.scannerPaused && Boolean(conn),
    scannerPaused: state.scannerPaused,
    lastScan: state.lastScan,
    lastError: canReadData ? state.lastError : null,
    integrations: {
      heliusRpc: Boolean(conn),
      supabase: Boolean(ENV_CFG.sbUrl && ENV_CFG.sbKey),
      telegram: Boolean(ENV_CFG.tgToken && ENV_CFG.tgChat),
      authProtected: Boolean(ENV_CFG.checkKey),
      authenticated,
    },
    stats: { ...state.stats },
    credits: {
      ...state.credits,
      dailyBudget: runtimeCfg.dailyCreditBudget,
      throttled: isThrottled(),
      exhausted: isBudgetExhausted(),
    },
    config: { ...runtimeCfg },
    signals: canReadData
      ? [...state.latest.values()]
          .sort(
            (a, b) =>
              (Date.parse(b.updatedAt || b.at || '') || 0) - (Date.parse(a.updatedAt || a.at || '') || 0) ||
              b.score - a.score
          )
          .map((item) => {
            const hits = hitsByMint.get(item.mint);
            return hits?.length ? { ...item, smartWalletHits: hits } : item;
          })
      : [],
    gapSaved: canReadData
      ? [...state.gapSaved.values()]
          .filter((item) => {
            const ts = Date.parse(item.updatedAt || item.at || '') || 0;
            return ts > 0 && Date.now() - ts <= GAP_SAVE_TTL_MS;
          })
          .sort(
            (a, b) =>
              (Date.parse(b.updatedAt || b.at || '') || 0) - (Date.parse(a.updatedAt || a.at || '') || 0) ||
              (b.wall?.gapPct ?? 0) - (a.wall?.gapPct ?? 0)
          )
          .slice(0, 200)
          .map((item) => {
            const hits = hitsByMint.get(item.mint);
            return hits?.length ? { ...item, smartWalletHits: hits } : item;
          })
      : [],
    revivals: canReadData
      ? [...state.revivalSaved.values()]
          .sort((a, b) => {
            const stageRank = (s: RevivalStage) =>
              s === 'EARLY' ? 3 : s === 'BASE' ? 2 : s === 'MOMENTUM' ? 1 : s === 'EXTENDED' ? 0 : -1;
            const aConf = hitsByMint.has(a.mint) ? 1 : 0;
            const bConf = hitsByMint.has(b.mint) ? 1 : 0;
            return (
              bConf - aConf ||
              stageRank(b.stage) - stageRank(a.stage) ||
              b.score - a.score ||
              (b.m5VsBaseline ?? 0) - (a.m5VsBaseline ?? 0)
            );
          })
          .slice(0, 80)
          .map((item) => {
            const hits = hitsByMint.get(item.mint);
            return hits?.length ? { ...item, smartWalletHits: hits } : item;
          })
      : [],
    paperSummary: canReadData ? buildPaperSummary() : undefined,
    smartWallets: canReadData ? getSmartWalletsPayload().wallets : [],
    smartWalletHits: canReadData ? state.smartWalletHits.slice(0, 40) : [],
    smartWalletsLastScan: canReadData ? state.smartWalletsLastScan : null,
    sidewaySignals: canReadData ? getSmartWalletsPayload().sidewaySignals : [],
    smartWebhookStatus: canReadData ? getSmartWalletsPayload().webhookStatus : undefined,
    watching: canReadData
      ? [...state.watch.values()].map((w) => ({ ...w, flags: [...w.flags] }))
      : [],
    events: canReadData ? state.events.slice(0, 60) : [],
    recentEvaluations: canReadData ? state.recentEvaluations : [],
    captureStats: canReadData ? buildCaptureStatsPayload() : undefined,
  };
}

// ───────────────────── #3 PAPER-TRADE TRACKER (RAM ONLY) ─────────────────────
const PAPER_WALL_TIME_STOP_MIN = 60;
const PAPER_REVIVAL_TIME_STOP_MIN = 30;
const PAPER_TRAIL_ARM_PCT = 15;
const PAPER_TRAIL_PULLBACK_PCT = 8;

function openPaperTradeIfMissing(params: {
  mint: string;
  symbol: string;
  source: PaperTradeSource;
  entryPriceUsd: number;
  tpPct: number;
  slPct: number;
  now?: number;
}) {
  const { mint, symbol, source, entryPriceUsd, tpPct, slPct, now = Date.now() } = params;
  if (!(entryPriceUsd > 0)) return;
  const key = `${source}:${mint}`;
  const existing = state.paperTrades.get(key);
  if (existing && (existing.status === 'OPEN' || now - (Date.parse(existing.openedAt) || 0) < 6 * 3600000)) {
    return;
  }
  const nowIso = new Date(now).toISOString();
  state.paperTrades.set(key, {
    id: `${key}:${now}`,
    mint,
    symbol,
    source,
    status: 'OPEN',
    entryPriceUsd,
    currentPriceUsd: entryPriceUsd,
    peakPriceUsd: entryPriceUsd,
    tpPct: Math.max(8, Math.min(200, tpPct)),
    slPct: Math.max(3, Math.min(40, slPct)),
    pnlPct: 0,
    peakPnlPct: 0,
    openedAt: nowIso,
    updatedAt: nowIso,
    closedAt: null,
  });
}

function updatePaperTradesForMint(mint: string, priceUsd: number, now = Date.now()) {
  if (!(priceUsd > 0)) return;
  const nowIso = new Date(now).toISOString();
  for (const source of ['WALL_SIGNAL', 'REVIVAL_EARLY'] as PaperTradeSource[]) {
    const t = state.paperTrades.get(`${source}:${mint}`);
    if (!t || t.status !== 'OPEN' || !(t.entryPriceUsd > 0)) continue;
    t.currentPriceUsd = priceUsd;
    t.peakPriceUsd = Math.max(t.peakPriceUsd, priceUsd);
    const pnl = ((priceUsd - t.entryPriceUsd) / t.entryPriceUsd) * 100;
    const peakPnl = ((t.peakPriceUsd - t.entryPriceUsd) / t.entryPriceUsd) * 100;
    t.pnlPct = sig(pnl, 3) ?? 0;
    t.peakPnlPct = sig(peakPnl, 3) ?? 0;
    t.updatedAt = nowIso;

    const heldMin = (now - (Date.parse(t.openedAt) || now)) / 60000;
    const timeLimit = source === 'REVIVAL_EARLY' ? PAPER_REVIVAL_TIME_STOP_MIN : PAPER_WALL_TIME_STOP_MIN;
    const pullbackFromPeak =
      t.peakPriceUsd > 0 ? ((t.peakPriceUsd - priceUsd) / t.peakPriceUsd) * 100 : 0;

    if (pnl >= t.tpPct) {
      t.status = 'WIN_TP';
      t.closedAt = nowIso;
    } else if (pnl <= -t.slPct) {
      t.status = 'LOSS_SL';
      t.closedAt = nowIso;
    } else if (peakPnl >= PAPER_TRAIL_ARM_PCT && pullbackFromPeak >= PAPER_TRAIL_PULLBACK_PCT) {
      t.status = 'WIN_TRAIL';
      t.closedAt = nowIso;
    } else if (heldMin >= timeLimit && pnl <= 2) {
      t.status = 'TIME_STOP';
      t.closedAt = nowIso;
    }
  }
}

function summarizePaperBucket(items: PaperTradeRecord[]): PaperBucketStats {
  const open = items.filter((i) => i.status === 'OPEN');
  const closed = items.filter((i) => i.status !== 'OPEN');
  const wins = closed.filter((i) => i.pnlPct > 0);
  const losses = closed.filter((i) => i.pnlPct <= 0);
  const timeStops = closed.filter((i) => i.status === 'TIME_STOP');
  const winSum = wins.reduce((s, i) => s + i.pnlPct, 0);
  const lossAbsSum = losses.reduce((s, i) => s + Math.abs(i.pnlPct), 0);
  const totalPnl = closed.reduce((s, i) => s + i.pnlPct, 0);
  return {
    total: items.length,
    open: open.length,
    closed: closed.length,
    wins: wins.length,
    losses: losses.length,
    timeStops: timeStops.length,
    winRatePct: closed.length > 0 ? sig((wins.length / closed.length) * 100, 3) : null,
    avgWinPct: wins.length > 0 ? sig(winSum / wins.length, 3) : null,
    avgLossPct: losses.length > 0 ? sig(-(lossAbsSum / losses.length), 3) : null,
    avgPnlPct: closed.length > 0 ? sig(totalPnl / closed.length, 3) : null,
    profitFactor: lossAbsSum > 0 ? sig(winSum / lossAbsSum, 3) : winSum > 0 ? 99 : null,
  };
}

function buildPaperSummary(): PaperSummary {
  const all = [...state.paperTrades.values()].sort(
    (a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0)
  );
  return {
    overall: summarizePaperBucket(all),
    wall: summarizePaperBucket(all.filter((t) => t.source === 'WALL_SIGNAL')),
    revival: summarizePaperBucket(all.filter((t) => t.source === 'REVIVAL_EARLY')),
    recent: all.slice(0, 25),
  };
}

// ──────────────── #4 SMART WALLET WATCH (30 VÍ · RAW WEBHOOK + SIDEWAY) ────────────────
const MAX_SMART_WALLETS = 30;
const SMART_WALLET_COOLDOWN_MS = 45 * 60 * 1000; // Round-robin fallback 45 phút/ví
const SMART_WALLET_MAX_POLL_PER_CYCLE = 2; // Tối đa 2 ví/lượt khi fallback polling
const SMART_POS_MAX_ITEMS = 400;
const SIDEWAY_MIN_HOLD_RATIO = 0.5; // Giữ >= 50%
const SIDEWAY_MIN_HOLD_MIN = 30; // Giữ tối thiểu 30 phút
const SIDEWAY_MIN_WALLETS = 2; // >= 2 ví SM độc lập
const SIDEWAY_EXIT_ALERT_COOLDOWN_MS = 2 * 3600000;
const SIDEWAY_ALERT_COOLDOWN_MS = 4 * 3600000;
const SMART_VERIFY_INTERVAL_MS = 10 * 60 * 1000; // Batch getMultipleAccounts 10p/lần (1 credit/50 pos)

const WSOL_MINT = 'So11111111111111111111111111111111111111112';
const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const USDT_MINT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';
const STABLE_MINTS = new Set([WSOL_MINT, USDC_MINT, USDT_MINT]);
const SPL_TOKEN_PROGRAM_ADDR = address('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const TOKEN_2022_PROGRAM_ADDR = address('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb');
const ATA_PROGRAM_ADDR = address('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');
const addrEncoder = getAddressEncoder();

interface SmartWalletInternal extends SmartWalletEntry {
  seenSigs: Set<string>;
  lastCheckedMs: number;
  sellCount: number;
  transferOutCount: number;
  webhookEventsToday: number;
  webhookDayKey: string;
  holdSamplesMin: number[];
  avgHoldMin: number | null;
}

interface SmartWalletPositionInternal {
  wallet: string;
  mint: string;
  symbol: string;
  totalBought: number;
  totalSold: number;
  totalTransferredOut: number;
  netHolding: number;
  spentSol: number;
  spentUsd: number;
  firstBuyAt: number;
  lastBuyAt: number;
  lastSellAt: number | null;
  lastTransferOutAt: number | null;
  lastVerifiedAt: number | null;
  lastVerifiedBalance: number | null;
  verifiedOnChain: boolean;
  holdRatio: number;
  status: SmartPositionStatus;
  sidewayAlertedAt: number | null;
  exitAlertedAt: number | null;
  updatedAtMs: number;
}

function posKeyOf(wallet: string, mint: string): string {
  return `${wallet}:${mint}`;
}

function linkKeyOf(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function rolloverWebhookDay() {
  const today = utcDay();
  if (state.smartWebhook.dayKey !== today) {
    state.smartWebhook.dayKey = today;
    state.smartWebhook.eventsToday = 0;
  }
  for (const w of state.smartWallets.values()) {
    if (w.webhookDayKey !== today) {
      w.webhookDayKey = today;
      w.webhookEventsToday = 0;
    }
  }
}

function getHeliusApiKey(): string {
  if (ENV_CFG.heliusApiKey) return ENV_CFG.heliusApiKey;
  if (!ENV_CFG.rpc) return '';
  try {
    return new URL(ENV_CFG.rpc).searchParams.get('api-key') || '';
  } catch {
    return '';
  }
}

function buildWebhookCallbackUrl(fallbackOrigin?: string): string | null {
  if (ENV_CFG.publicAppUrl) return `${ENV_CFG.publicAppUrl}/api/webhooks/helius`;
  if (!fallbackOrigin) return null;
  try {
    const u = new URL(fallbackOrigin);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return `${u.origin}/api/webhooks/helius`;
  } catch {
    return null;
  }
}

function knownSymbolForMint(mint: string): string {
  return (
    state.revivalSaved.get(mint)?.symbol ||
    state.gapSaved.get(mint)?.symbol ||
    state.latest.get(mint)?.symbol ||
    state.discoverRolling.get(mint)?.item.symbol ||
    state.captureStats.get(mint)?.symbol ||
    mint.slice(0, 6)
  );
}

function computePositionStatus(p: SmartWalletPositionInternal): SmartPositionStatus {
  const ratio = p.totalBought > 0 ? Math.max(0, Math.min(1, p.netHolding / p.totalBought)) : 0;
  p.holdRatio = ratio;
  if (p.netHolding <= 0 || ratio < 0.15) return 'EXITED';
  if (ratio < SIDEWAY_MIN_HOLD_RATIO) return 'DISTRIBUTING';
  if (p.totalSold > 0 || p.totalTransferredOut > 0) return 'PARTIAL_HOLD';
  return 'ACCUMULATING';
}

function spendLabelOf(p: SmartWalletPositionInternal): string | null {
  if (p.spentSol >= 0.02) return `${Math.round(p.spentSol * 100) / 100} SOL`;
  if (p.spentUsd >= 5) return `$${Math.round(p.spentUsd)}`;
  return null;
}

// Union-Find to collapse linked sybil wallet pairs into 1 independent entity
function countIndependentWallets(wallets: string[]): { independent: number; linkedFiltered: number } {
  const uniq = [...new Set(wallets)];
  if (uniq.length <= 1) return { independent: uniq.length, linkedFiltered: 0 };
  const parent = new Map<string, string>();
  for (const w of uniq) parent.set(w, w);
  const find = (x: string): string => {
    let cur = x;
    while (parent.get(cur) !== cur) cur = parent.get(cur)!;
    return cur;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  for (let i = 0; i < uniq.length; i++) {
    for (let j = i + 1; j < uniq.length; j++) {
      if (state.smartLinkedPairs.has(linkKeyOf(uniq[i], uniq[j]))) {
        union(uniq[i], uniq[j]);
      }
    }
  }
  const roots = new Set(uniq.map((w) => find(w)));
  return {
    independent: roots.size,
    linkedFiltered: Math.max(0, uniq.length - roots.size),
  };
}

// Pure local ATA derivation (0 Helius credits, supports SPL Token & Token-2022 via @solana/kit)
async function deriveAta(
  owner: string,
  mint: string,
  tokenProgram: ReturnType<typeof address>
): Promise<string | null> {
  try {
    const [ata] = await getProgramDerivedAddress({
      programAddress: ATA_PROGRAM_ADDR,
      seeds: [
        addrEncoder.encode(address(owner)),
        addrEncoder.encode(tokenProgram),
        addrEncoder.encode(address(mint)),
      ],
    });
    return String(ata);
  } catch {
    return null;
  }
}

async function saveSmartConfigToSupabase() {
  if (!ENV_CFG.sbUrl || !ENV_CFG.sbKey) return;
  const wallets = [...state.smartWallets.values()].map(
    ({ seenSigs: _s, lastCheckedMs: _l, holdSamplesMin: _h, webhookDayKey: _d, ...rest }) => rest
  );
  const row = {
    mint: 'smconfig:wallets',
    symbol: 'SM_CONFIG',
    pool: state.smartWebhook.webhookId ?? null,
    status: 'SM_CONFIG',
    score: wallets.length,
    market: {
      wallets,
      linkedPairs: [...state.smartLinkedPairs].slice(0, 100),
      webhookId: state.smartWebhook.webhookId,
      webhookAddressCount: state.smartWebhook.webhookAddressCount,
      lastSyncedAt: state.smartWebhook.lastSyncedAt,
    },
    reasons: [],
    fails: [],
    updated_at: new Date().toISOString(),
  };
  await sb('POST', 'wall_signals?on_conflict=mint', row, {
    Prefer: 'resolution=merge-duplicates,return=minimal',
  });
}

async function saveSmartPositionToSupabase(pos: SmartWalletPositionInternal) {
  if (!ENV_CFG.sbUrl || !ENV_CFG.sbKey) return;
  const row = {
    mint: `smpos:${pos.wallet}:${pos.mint}`,
    symbol: pos.symbol,
    pool: pos.wallet,
    status: 'SM_POS',
    score: Math.round(pos.holdRatio * 100),
    market: pos,
    reasons: [],
    fails: [],
    updated_at: new Date(pos.updatedAtMs).toISOString(),
  };
  await sb('POST', 'wall_signals?on_conflict=mint', row, {
    Prefer: 'resolution=merge-duplicates,return=minimal',
  });
}

function flushSmartPositionsToSupabase(now = Date.now()) {
  if (!ENV_CFG.sbUrl || !ENV_CFG.sbKey || state.smartPosSbDirty.size === 0) return;
  let written = 0;
  for (const key of [...state.smartPosSbDirty]) {
    if (written >= 10) break;
    const pos = state.smartPositions.get(key);
    if (!pos) {
      state.smartPosSbDirty.delete(key);
      continue;
    }
    const prevAt = state.smartPosSbSyncedAt.get(key) || 0;
    const urgent = pos.status === 'DISTRIBUTING' || pos.status === 'EXITED' || pos.sidewayAlertedAt != null;
    if (!urgent && prevAt > 0 && now - prevAt < 20 * 60000) continue;

    state.smartPosSbDirty.delete(key);
    state.smartPosSbSyncedAt.set(key, now);
    written++;
    void saveSmartPositionToSupabase(pos).catch((e: unknown) => {
      state.smartPosSbDirty.add(key);
      log('saveSmartPosition lỗi:', (e as Error).message);
    });
  }
}

async function hydrateSmartWalletsFromSupabase() {
  if (!ENV_CFG.sbUrl || !ENV_CFG.sbKey) return;
  try {
    const cfgRows = (await sb(
      'GET',
      'wall_signals?mint=eq.smconfig:wallets&limit=1'
    )) as Array<Record<string, unknown>> | null;
    const cfgMarket = cfgRows?.[0]?.market as
      | {
          wallets?: SmartWalletEntry[];
          linkedPairs?: string[];
          webhookId?: string | null;
          webhookAddressCount?: number;
          lastSyncedAt?: string | null;
        }
      | undefined;
    if (cfgMarket && Array.isArray(cfgMarket.wallets)) {
      const today = utcDay();
      for (const w of cfgMarket.wallets.slice(0, MAX_SMART_WALLETS)) {
        if (!w?.address || state.smartWallets.has(w.address)) continue;
        try {
          new PublicKey(w.address);
        } catch {
          continue;
        }
        state.smartWallets.set(w.address, {
          address: w.address,
          label: String(w.label || '').slice(0, 24) || `Ví ${state.smartWallets.size + 1}`,
          addedAt: w.addedAt || new Date().toISOString(),
          lastCheckedAt: w.lastCheckedAt ?? null,
          lastError: null,
          buyCount: Number(w.buyCount) || 0,
          sellCount: Number(w.sellCount) || 0,
          transferOutCount: Number(w.transferOutCount) || 0,
          webhookEventsToday: 0,
          webhookDayKey: today,
          holdSamplesMin: [],
          avgHoldMin: w.avgHoldMin != null ? Number(w.avgHoldMin) : null,
          seenSigs: new Set<string>(),
          lastCheckedMs: 0,
        });
      }
      if (Array.isArray(cfgMarket.linkedPairs)) {
        for (const p of cfgMarket.linkedPairs.slice(0, 100)) {
          if (typeof p === 'string' && p.includes('|')) state.smartLinkedPairs.add(p);
        }
      }
      if (cfgMarket.webhookId) state.smartWebhook.webhookId = String(cfgMarket.webhookId);
      if (cfgMarket.webhookAddressCount) {
        state.smartWebhook.webhookAddressCount = Number(cfgMarket.webhookAddressCount) || 0;
      }
      if (cfgMarket.lastSyncedAt) state.smartWebhook.lastSyncedAt = String(cfgMarket.lastSyncedAt);
      if (state.smartWallets.size > 0) {
        log(`hydrate: khôi phục ${state.smartWallets.size} ví SM từ Supabase`);
      }
    }

    const posCutoff = new Date(Date.now() - SEVEN_DAY_RETENTION_MS).toISOString();
    const posRows = (await sb(
      'GET',
      `wall_signals?status=eq.SM_POS&updated_at=gte.${encodeURIComponent(posCutoff)}&order=updated_at.desc&limit=${SMART_POS_MAX_ITEMS}`
    )) as Array<Record<string, unknown>> | null;
    if (Array.isArray(posRows)) {
      let loadedPos = 0;
      for (const row of posRows) {
        const p = row.market as SmartWalletPositionInternal | undefined;
        if (!p || !p.wallet || !p.mint || !state.smartWallets.has(p.wallet)) continue;
        const key = posKeyOf(p.wallet, p.mint);
        if (state.smartPositions.has(key)) continue;
        const restored: SmartWalletPositionInternal = {
          wallet: p.wallet,
          mint: p.mint,
          symbol: String(p.symbol || knownSymbolForMint(p.mint)),
          totalBought: Number(p.totalBought) || 0,
          totalSold: Number(p.totalSold) || 0,
          totalTransferredOut: Number(p.totalTransferredOut) || 0,
          netHolding: Number(p.netHolding) || 0,
          spentSol: Number(p.spentSol) || 0,
          spentUsd: Number(p.spentUsd) || 0,
          firstBuyAt: Number(p.firstBuyAt) || Date.now(),
          lastBuyAt: Number(p.lastBuyAt) || Date.now(),
          lastSellAt: p.lastSellAt != null ? Number(p.lastSellAt) : null,
          lastTransferOutAt: p.lastTransferOutAt != null ? Number(p.lastTransferOutAt) : null,
          lastVerifiedAt: p.lastVerifiedAt != null ? Number(p.lastVerifiedAt) : null,
          lastVerifiedBalance: p.lastVerifiedBalance != null ? Number(p.lastVerifiedBalance) : null,
          verifiedOnChain: Boolean(p.verifiedOnChain),
          holdRatio: Number(p.holdRatio) || 0,
          status: p.status || 'ACCUMULATING',
          sidewayAlertedAt: p.sidewayAlertedAt != null ? Number(p.sidewayAlertedAt) : null,
          exitAlertedAt: p.exitAlertedAt != null ? Number(p.exitAlertedAt) : null,
          updatedAtMs: Number(p.updatedAtMs) || Date.parse(String(row.updated_at || '')) || Date.now(),
        };
        restored.status = computePositionStatus(restored);
        state.smartPositions.set(key, restored);
        state.smartPosSbSyncedAt.set(key, restored.updatedAtMs);
        loadedPos++;
      }
      if (loadedPos > 0) {
        log(`hydrate: khôi phục ${loadedPos} vị thế SM (7 ngày) từ Supabase`);
      }
    }
  } catch (e: unknown) {
    log('hydrateSmartWallets lỗi:', (e as Error).message);
  }
}

function groupSmartHitsByMint(): Map<string, SmartWalletHit[]> {
  const map = new Map<string, SmartWalletHit[]>();
  const cutoff = Date.now() - 6 * 3600000;
  for (const h of state.smartWalletHits) {
    if ((h.action ?? 'BUY') !== 'BUY') continue;
    if ((Date.parse(h.at) || 0) < cutoff) continue;
    const arr = map.get(h.mint) || [];
    if (!arr.some((x) => x.wallet === h.wallet && x.signature === h.signature)) {
      arr.push(h);
      map.set(h.mint, arr);
    }
  }
  return map;
}

export function getSmartWalletsPayload(): {
  wallets: SmartWalletEntry[];
  hits: SmartWalletHit[];
  lastScan: string | null;
  sidewaySignals: SmartSidewaySignal[];
  webhookStatus: SmartWebhookStatus;
} {
  rolloverWebhookDay();
  const sidewayList = [...state.smartSidewaySignals.values()].sort((a, b) => {
    const rank = (s: SmartSidewaySignal['status']) =>
      s === 'CONFIRMED' ? 3 : s === 'WAITING_HOLD' ? 2 : s === 'EXIT_WARNING' ? 1 : 0;
    return (
      rank(b.status) - rank(a.status) ||
      b.independentHolders - a.independentHolders ||
      Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
    );
  });
  return {
    wallets: [...state.smartWallets.values()].map(
      ({ seenSigs: _s, lastCheckedMs: _l, holdSamplesMin: _h, webhookDayKey: _d, ...rest }) => rest
    ),
    hits: state.smartWalletHits.slice(0, 40),
    lastScan: state.smartWalletsLastScan,
    sidewaySignals: sidewayList.slice(0, 40),
    webhookStatus: {
      secretSet: Boolean(ENV_CFG.heliusWebhookSecret),
      apiKeySet: Boolean(getHeliusApiKey()),
      callbackUrl: buildWebhookCallbackUrl(),
      webhookId: state.smartWebhook.webhookId,
      webhookAddressCount: state.smartWebhook.webhookAddressCount,
      lastEventAt: state.smartWebhook.lastEventAt,
      lastSyncedAt: state.smartWebhook.lastSyncedAt,
      lastVerifyAt: state.smartWebhook.lastVerifyAt,
      eventsToday: state.smartWebhook.eventsToday,
      lastError: state.smartWebhook.lastError,
      linkedPairsCount: state.smartLinkedPairs.size,
    },
  };
}

export function addSmartWallet(address: string, label?: string): SmartWalletEntry {
  const cleanAddr = String(address || '').trim();
  new PublicKey(cleanAddr); // throws on invalid base58 Solana address
  const existing = state.smartWallets.get(cleanAddr);
  if (existing) {
    if (label && label.trim()) {
      existing.label = label.trim().slice(0, 24);
      void saveSmartConfigToSupabase().catch((e: unknown) =>
        log('saveSmartConfig lỗi:', (e as Error).message)
      );
    }
    const { seenSigs: _s, lastCheckedMs: _l, holdSamplesMin: _h, webhookDayKey: _d, ...rest } = existing;
    return rest;
  }
  if (state.smartWallets.size >= MAX_SMART_WALLETS) {
    throw new Error(`Tối đa ${MAX_SMART_WALLETS} ví theo dõi để giữ nhẹ quota Helius.`);
  }
  const entry: SmartWalletInternal = {
    address: cleanAddr,
    label: (label || '').trim().slice(0, 24) || `Ví ${state.smartWallets.size + 1}`,
    addedAt: new Date().toISOString(),
    lastCheckedAt: null,
    lastError: null,
    buyCount: 0,
    sellCount: 0,
    transferOutCount: 0,
    webhookEventsToday: 0,
    webhookDayKey: utcDay(),
    holdSamplesMin: [],
    avgHoldMin: null,
    seenSigs: new Set<string>(),
    lastCheckedMs: 0,
  };
  state.smartWallets.set(cleanAddr, entry);
  void saveSmartConfigToSupabase().catch((e: unknown) =>
    log('saveSmartConfig lỗi:', (e as Error).message)
  );
  const { seenSigs: _s, lastCheckedMs: _l, holdSamplesMin: _h, webhookDayKey: _d, ...rest } = entry;
  return rest;
}

export function removeSmartWallet(address: string): boolean {
  const clean = String(address || '').trim();
  const ok = state.smartWallets.delete(clean);
  if (ok) {
    for (const [k, p] of state.smartPositions) {
      if (p.wallet === clean) {
        state.smartPositions.delete(k);
        state.smartPosSbDirty.delete(k);
        state.smartPosSbSyncedAt.delete(k);
      }
    }
    for (const pair of [...state.smartLinkedPairs]) {
      if (pair.startsWith(`${clean}|`) || pair.endsWith(`|${clean}`)) {
        state.smartLinkedPairs.delete(pair);
      }
    }
    void saveSmartConfigToSupabase().catch((e: unknown) =>
      log('saveSmartConfig lỗi:', (e as Error).message)
    );
  }
  return ok;
}

async function rpcJsonRaw(method: string, params: unknown[]) {
  if (!ENV_CFG.rpc) throw new Error('Chưa cấu hình HELIUS_RPC_URL');
  const res = await meteredHeliusFetch(ENV_CFG.rpc, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  const data = (await res.json()) as { result?: unknown; error?: { message?: string } };
  if (data.error) throw new Error(data.error.message || 'RPC error');
  return data.result;
}

// Raw Solana tx shape shared by Helius raw webhook and RPC getTransaction
interface RawSolanaTx {
  blockTime?: number | null;
  meta?: {
    err?: unknown;
    preBalances?: number[];
    postBalances?: number[];
    preTokenBalances?: Array<{ owner?: string; mint?: string; uiTokenAmount?: { uiAmount?: number | null } }>;
    postTokenBalances?: Array<{ owner?: string; mint?: string; uiTokenAmount?: { uiAmount?: number | null } }>;
    loadedAddresses?: { writable?: string[]; readonly?: string[] };
  } | null;
  transaction?: {
    signatures?: string[];
    message?: { accountKeys?: Array<string | { pubkey?: string }> };
  };
}

function resolveAccountKeys(tx: RawSolanaTx): string[] {
  const base = (tx.transaction?.message?.accountKeys || []).map((k) =>
    typeof k === 'string' ? k : k.pubkey || ''
  );
  // Resolve Address Lookup Tables (ALT) for v0/v1 versioned transactions
  const writable = tx.meta?.loadedAddresses?.writable || [];
  const readonly = tx.meta?.loadedAddresses?.readonly || [];
  return [...base, ...writable, ...readonly];
}

function pushSmartHit(hit: SmartWalletHit) {
  if (
    state.smartWalletHits.some(
      (h) =>
        h.signature === hit.signature &&
        h.mint === hit.mint &&
        h.wallet === hit.wallet &&
        (h.action ?? 'BUY') === (hit.action ?? 'BUY')
    )
  ) {
    return;
  }
  state.smartWalletHits.unshift(hit);
  if (state.smartWalletHits.length > 60) state.smartWalletHits.length = 60;
}

export function processRawTxForSmartWallets(
  tx: RawSolanaTx,
  signature: string,
  source: 'webhook' | 'poll',
  now = Date.now()
): { buys: number; sells: number; transfersOut: number; touchedWallets: string[] } {
  const out = { buys: 0, sells: 0, transfersOut: 0, touchedWallets: [] as string[] };
  if (!tx?.meta || tx.meta.err || !signature) return out;

  const keys = resolveAccountKeys(tx);
  const trackedInTx = [...state.smartWallets.keys()].filter((addr) => keys.includes(addr));
  const preB = tx.meta.preTokenBalances || [];
  const postB = tx.meta.postTokenBalances || [];
  const tokenOwners = new Set<string>();
  for (const b of preB) if (b.owner && state.smartWallets.has(b.owner)) tokenOwners.add(b.owner);
  for (const b of postB) if (b.owner && state.smartWallets.has(b.owner)) tokenOwners.add(b.owner);

  const involved = [...new Set([...trackedInTx, ...tokenOwners])];
  if (!involved.length) return out;
  out.touchedWallets = involved;

  const txMs = (tx.blockTime || Math.floor(now / 1000)) * 1000;
  const atIso = new Date(txMs).toISOString();

  // Detect direct peer-to-peer transfers between two tracked wallets (sybil filter)
  if (involved.length >= 2) {
    const netSolByWallet = new Map<string, number>();
    const tokenDeltaByWallet = new Map<string, Map<string, number>>();
    for (const addr of involved) {
      const idx = keys.indexOf(addr);
      if (idx >= 0 && tx.meta.preBalances && tx.meta.postBalances) {
        netSolByWallet.set(addr, tx.meta.postBalances[idx] - tx.meta.preBalances[idx]);
      }
      const m = new Map<string, number>();
      for (const b of preB) if (b.owner === addr && b.mint) m.set(b.mint, (m.get(b.mint) || 0) - Number(b.uiTokenAmount?.uiAmount || 0));
      for (const b of postB) if (b.owner === addr && b.mint) m.set(b.mint, (m.get(b.mint) || 0) + Number(b.uiTokenAmount?.uiAmount || 0));
      tokenDeltaByWallet.set(addr, m);
    }
    for (let i = 0; i < involved.length; i++) {
      for (let j = i + 1; j < involved.length; j++) {
        const a = involved[i];
        const b = involved[j];
        const solA = netSolByWallet.get(a) || 0;
        const solB = netSolByWallet.get(b) || 0;
        const solOpposite = (solA < -5_000_000 && solB > 5_000_000) || (solB < -5_000_000 && solA > 5_000_000);
        let tokOpposite = false;
        const mA = tokenDeltaByWallet.get(a);
        const mB = tokenDeltaByWallet.get(b);
        if (mA && mB) {
          for (const [mint, dA] of mA) {
            const dB = mB.get(mint) || 0;
            if ((dA < 0 && dB > 0) || (dA > 0 && dB < 0)) {
              tokOpposite = true;
              break;
            }
          }
        }
        if (solOpposite || tokOpposite) {
          const pk = linkKeyOf(a, b);
          if (!state.smartLinkedPairs.has(pk)) {
            state.smartLinkedPairs.add(pk);
            log(`phát hiện 2 ví SM chuyển trực tiếp qua lại: ${a.slice(0, 6)} ↔ ${b.slice(0, 6)}`);
            void saveSmartConfigToSupabase().catch(() => {});
          }
        }
      }
    }
  }

  for (const addr of involved) {
    const w = state.smartWallets.get(addr);
    if (!w) continue;
    if (source === 'webhook') {
      rolloverWebhookDay();
      w.webhookEventsToday += 1;
      state.smartWebhook.eventsToday += 1;
      state.smartWebhook.lastEventAt = new Date(now).toISOString();
    }
    w.lastCheckedAt = new Date(now).toISOString();
    w.seenSigs.add(signature);
    while (w.seenSigs.size > 60) {
      const first = w.seenSigs.values().next().value;
      if (!first) break;
      w.seenSigs.delete(first);
    }

    const preT = new Map<string, number>();
    const postT = new Map<string, number>();
    for (const b of preB) {
      if (b.owner === addr && b.mint) {
        preT.set(b.mint, (preT.get(b.mint) || 0) + Number(b.uiTokenAmount?.uiAmount || 0));
      }
    }
    for (const b of postB) {
      if (b.owner === addr && b.mint) {
        postT.set(b.mint, (postT.get(b.mint) || 0) + Number(b.uiTokenAmount?.uiAmount || 0));
      }
    }

    const idx = keys.indexOf(addr);
    const solDelta =
      idx >= 0 && tx.meta.preBalances && tx.meta.postBalances
        ? (tx.meta.postBalances[idx] - tx.meta.preBalances[idx]) / 1e9
        : 0;
    const wsolDelta = (postT.get(WSOL_MINT) || 0) - (preT.get(WSOL_MINT) || 0);
    const totalSolDelta = solDelta + wsolDelta;
    const usdcDelta = (postT.get(USDC_MINT) || 0) - (preT.get(USDC_MINT) || 0);
    const usdtDelta = (postT.get(USDT_MINT) || 0) - (preT.get(USDT_MINT) || 0);

    const solSpentAmt = totalSolDelta < -0.02 ? Math.round(Math.abs(totalSolDelta) * 1000) / 1000 : null;
    const usdcSpentAmt = usdcDelta <= -5 ? Math.round(Math.abs(usdcDelta) * 100) / 100 : null;
    const usdtSpentAmt = usdtDelta <= -5 ? Math.round(Math.abs(usdtDelta) * 100) / 100 : null;
    const isRealBuy = solSpentAmt != null || usdcSpentAmt != null || usdtSpentAmt != null;

    const solGotAmt = totalSolDelta > 0.01 ? Math.round(totalSolDelta * 1000) / 1000 : null;
    const stableGotAmt = usdcDelta >= 2 ? usdcDelta : usdtDelta >= 2 ? usdtDelta : 0;
    const isRealSell = solGotAmt != null || stableGotAmt >= 2;

    const spendLabel =
      solSpentAmt != null
        ? `${solSpentAmt} SOL`
        : usdcSpentAmt != null
          ? `${usdcSpentAmt} USDC`
          : usdtSpentAmt != null
            ? `${usdtSpentAmt} USDT`
            : null;
    const recvLabel =
      solGotAmt != null
        ? `+${solGotAmt} SOL`
        : usdcDelta >= 2
          ? `+$${Math.round(usdcDelta)} USDC`
          : usdtDelta >= 2
            ? `+$${Math.round(usdtDelta)} USDT`
            : null;

    for (const mint of new Set([...preT.keys(), ...postT.keys()])) {
      if (STABLE_MINTS.has(mint)) continue;
      const preAmt = preT.get(mint) || 0;
      const postAmt = postT.get(mint) || 0;
      const delta = postAmt - preAmt;
      if (Math.abs(delta) < 1e-6) continue;

      const pKey = posKeyOf(addr, mint);
      const symbol = knownSymbolForMint(mint);

      if (delta > 0 && isRealBuy) {
        let pos = state.smartPositions.get(pKey);
        if (!pos) {
          pos = {
            wallet: addr,
            mint,
            symbol,
            totalBought: delta,
            totalSold: 0,
            totalTransferredOut: 0,
            netHolding: Math.max(postAmt, delta),
            spentSol: solSpentAmt ?? 0,
            spentUsd: (usdcSpentAmt ?? 0) + (usdtSpentAmt ?? 0),
            firstBuyAt: txMs,
            lastBuyAt: txMs,
            lastSellAt: null,
            lastTransferOutAt: null,
            lastVerifiedAt: now,
            lastVerifiedBalance: postAmt,
            verifiedOnChain: true,
            holdRatio: 1,
            status: 'ACCUMULATING',
            sidewayAlertedAt: null,
            exitAlertedAt: null,
            updatedAtMs: now,
          };
          state.smartPositions.set(pKey, pos);
        } else {
          if (pos.status === 'EXITED') {
            // Fresh re-entry cycle
            pos.totalBought = delta;
            pos.totalSold = 0;
            pos.totalTransferredOut = 0;
            pos.spentSol = solSpentAmt ?? 0;
            pos.spentUsd = (usdcSpentAmt ?? 0) + (usdtSpentAmt ?? 0);
            pos.firstBuyAt = txMs;
            pos.sidewayAlertedAt = null;
            pos.exitAlertedAt = null;
          } else {
            pos.totalBought += delta;
            pos.spentSol += solSpentAmt ?? 0;
            pos.spentUsd += (usdcSpentAmt ?? 0) + (usdtSpentAmt ?? 0);
          }
          pos.symbol = symbol;
          pos.netHolding = postAmt;
          pos.lastBuyAt = Math.max(pos.lastBuyAt, txMs);
          pos.lastVerifiedAt = now;
          pos.lastVerifiedBalance = postAmt;
          pos.verifiedOnChain = true;
          pos.updatedAtMs = now;
        }
        pos.status = computePositionStatus(pos);
        state.smartPosSbDirty.add(pKey);

        pushSmartHit({
          wallet: addr,
          label: w.label,
          mint,
          symbol,
          action: 'BUY',
          tokenDelta: Math.round(delta * 100) / 100,
          solSpent: solSpentAmt,
          spendLabel,
          signature,
          at: atIso,
        });
        w.buyCount += 1;
        out.buys += 1;
      } else if (delta < 0) {
        const outAmt = Math.abs(delta);
        const action: SmartWalletAction = isRealSell ? 'SELL' : 'TRANSFER_OUT';
        const pos = state.smartPositions.get(pKey);
        if (pos) {
          pos.symbol = symbol;
          if (action === 'SELL') {
            pos.totalSold += outAmt;
            pos.lastSellAt = txMs;
            const holdMin = Math.max(0, Math.round((txMs - pos.firstBuyAt) / 60000));
            w.holdSamplesMin.push(holdMin);
            if (w.holdSamplesMin.length > 20) w.holdSamplesMin.shift();
            w.avgHoldMin = Math.round(
              w.holdSamplesMin.reduce((a, b) => a + b, 0) / w.holdSamplesMin.length
            );
          } else {
            pos.totalTransferredOut += outAmt;
            pos.lastTransferOutAt = txMs;
          }
          pos.netHolding = postAmt;
          pos.lastVerifiedAt = now;
          pos.lastVerifiedBalance = postAmt;
          pos.verifiedOnChain = true;
          pos.updatedAtMs = now;
          pos.status = computePositionStatus(pos);
          state.smartPosSbDirty.add(pKey);

          // Alert immediately if a previously alerted sideway SM wallet starts dumping
          if (
            pos.sidewayAlertedAt &&
            !pos.exitAlertedAt &&
            (pos.status === 'DISTRIBUTING' || pos.status === 'EXITED')
          ) {
            pos.exitAlertedAt = now;
            void notifySmartExit(pos, w.label, action);
          }
        }
        if (pos || action === 'SELL') {
          pushSmartHit({
            wallet: addr,
            label: w.label,
            mint,
            symbol,
            action,
            tokenDelta: Math.round(delta * 100) / 100,
            solSpent: null,
            spendLabel: recvLabel,
            signature,
            at: atIso,
          });
          if (action === 'SELL') {
            w.sellCount += 1;
            out.sells += 1;
          } else {
            w.transferOutCount += 1;
            out.transfersOut += 1;
          }
        }
      }
    }
  }
  return out;
}

export function ingestHeliusRawWebhook(payload: unknown): {
  received: number;
  processed: number;
  buys: number;
  sells: number;
  transfersOut: number;
} {
  const list = Array.isArray(payload) ? payload : payload ? [payload] : [];
  const res = { received: list.length, processed: 0, buys: 0, sells: 0, transfersOut: 0 };
  const now = Date.now();
  for (const item of list) {
    const tx = item as RawSolanaTx;
    const sig = String(tx?.transaction?.signatures?.[0] || '').trim();
    if (!sig || state.smartWebhook.processedSigs.has(sig)) continue;
    state.smartWebhook.processedSigs.add(sig);
    while (state.smartWebhook.processedSigs.size > 1500) {
      const first = state.smartWebhook.processedSigs.values().next().value;
      if (!first) break;
      state.smartWebhook.processedSigs.delete(first);
    }
    const r = processRawTxForSmartWallets(tx, sig, 'webhook', now);
    res.processed++;
    res.buys += r.buys;
    res.sells += r.sells;
    res.transfersOut += r.transfersOut;
  }
  if (res.buys > 0 || res.sells > 0 || res.transfersOut > 0) {
    flushSmartPositionsToSupabase(now);
    void evaluateSidewaySignals({ verifyOnChain: false });
  }
  return res;
}

export async function syncHeliusRawWebhook(fallbackOrigin?: string): Promise<{
  webhookId: string;
  callbackUrl: string;
  addressCount: number;
}> {
  const apiKey = getHeliusApiKey();
  if (!apiKey) throw new Error('Chưa cấu hình HELIUS_API_KEY hoặc api-key trong HELIUS_RPC_URL.');
  if (!ENV_CFG.heliusWebhookSecret) {
    throw new Error('Chưa cấu hình HELIUS_WEBHOOK_SECRET trên server (bắt buộc để bảo mật webhook).');
  }
  const callbackUrl = buildWebhookCallbackUrl(fallbackOrigin);
  if (!callbackUrl || !callbackUrl.startsWith('https://')) {
    throw new Error('Cần PUBLIC_APP_URL (https://...) hoặc truy cập qua domain HTTPS để đăng ký webhook Helius.');
  }
  const addresses = [...state.smartWallets.keys()].slice(0, MAX_SMART_WALLETS);
  if (addresses.length === 0) {
    throw new Error('Hãy thêm ít nhất 1 ví SM trước khi đồng bộ webhook.');
  }

  const body = {
    webhookURL: callbackUrl,
    transactionTypes: ['Any'],
    accountAddresses: addresses,
    webhookType: 'raw',
    authHeader: ENV_CFG.heliusWebhookSecret,
  };

  let targetId = state.smartWebhook.webhookId;
  let resp: Response;
  if (targetId) {
    resp = await fetch(
      `https://api.helius.xyz/v0/webhooks/${encodeURIComponent(targetId)}?api-key=${encodeURIComponent(apiKey)}`,
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      }
    );
    if (resp.status === 404) {
      targetId = null;
    }
  }
  if (!targetId) {
    resp = await fetch(
      `https://api.helius.xyz/v0/webhooks?api-key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      }
    );
  }
  // Account for Helius webhook management API flat cost (100 credits)
  rolloverCredits();
  state.credits.today += 100;
  state.credits.month += 100;

  if (!resp!.ok) {
    const txt = await resp!.text().catch(() => '');
    const msg = `Helius webhook HTTP ${resp!.status}: ${txt.slice(0, 140)}`;
    state.smartWebhook.lastError = msg;
    throw new Error(msg);
  }
  const data = (await resp!.json()) as { webhookID?: string; id?: string };
  const id = String(data.webhookID || data.id || targetId || '');
  state.smartWebhook.webhookId = id || null;
  state.smartWebhook.webhookAddressCount = addresses.length;
  state.smartWebhook.lastSyncedAt = new Date().toISOString();
  state.smartWebhook.lastError = null;
  await saveSmartConfigToSupabase().catch((e: unknown) =>
    log('saveSmartConfig lỗi:', (e as Error).message)
  );
  return { webhookId: id, callbackUrl, addressCount: addresses.length };
}

// Batched ATA balance verification via getMultipleAccounts (1 credit per 100 ATAs = 50 positions!)
export async function batchVerifySmartPositions(
  positions: SmartWalletPositionInternal[]
): Promise<{ checked: number; droppedBelow50: number }> {
  const result = { checked: 0, droppedBelow50: 0 };
  if (!conn || positions.length === 0 || isBudgetExhausted()) return result;

  const now = Date.now();
  const chunkSize = 50; // 50 positions * 2 token programs (SPL + Token-2022) = 100 accounts = 1 credit
  for (let i = 0; i < positions.length; i += chunkSize) {
    const chunk = positions.slice(i, i + chunkSize);
    const ataList: string[] = [];
    const mapping: Array<{ posIdx: number; splIdx: number; t22Idx: number }> = [];
    for (let j = 0; j < chunk.length; j++) {
      const p = chunk[j];
      const [spl, t22] = await Promise.all([
        deriveAta(p.wallet, p.mint, SPL_TOKEN_PROGRAM_ADDR),
        deriveAta(p.wallet, p.mint, TOKEN_2022_PROGRAM_ADDR),
      ]);
      const splIdx = spl ? ataList.push(spl) - 1 : -1;
      const t22Idx = t22 ? ataList.push(t22) - 1 : -1;
      mapping.push({ posIdx: j, splIdx, t22Idx });
    }
    if (ataList.length === 0) continue;

    try {
      const resp = (await rpcJsonRaw('getMultipleAccounts', [
        ataList,
        { encoding: 'jsonParsed', commitment: 'confirmed' },
      ])) as {
        value?: Array<{
          data?: { parsed?: { info?: { tokenAmount?: { uiAmount?: number | null } } } };
        } | null>;
      };
      const values = resp?.value || [];
      for (const m of mapping) {
        const p = chunk[m.posIdx];
        const splBal =
          m.splIdx >= 0
            ? Number(values[m.splIdx]?.data?.parsed?.info?.tokenAmount?.uiAmount || 0)
            : 0;
        const t22Bal =
          m.t22Idx >= 0
            ? Number(values[m.t22Idx]?.data?.parsed?.info?.tokenAmount?.uiAmount || 0)
            : 0;
        const liveBal = splBal + t22Bal;
        const prevStatus = p.status;
        p.netHolding = liveBal;
        p.lastVerifiedBalance = liveBal;
        p.lastVerifiedAt = now;
        p.verifiedOnChain = true;
        p.updatedAtMs = now;
        p.status = computePositionStatus(p);
        state.smartPosSbDirty.add(posKeyOf(p.wallet, p.mint));
        result.checked++;

        if (
          prevStatus !== 'DISTRIBUTING' &&
          prevStatus !== 'EXITED' &&
          (p.status === 'DISTRIBUTING' || p.status === 'EXITED')
        ) {
          result.droppedBelow50++;
          if (p.sidewayAlertedAt && !p.exitAlertedAt) {
            p.exitAlertedAt = now;
            const label = state.smartWallets.get(p.wallet)?.label || p.wallet.slice(0, 6);
            void notifySmartExit(p, label, 'SELL');
          }
        }
      }
    } catch (e: unknown) {
      log('batchVerifySmartPositions lỗi:', (e as Error).message);
    }
  }
  state.smartWebhook.lastVerifyAt = new Date(now).toISOString();
  flushSmartPositionsToSupabase(now);
  return result;
}

function getMarketSnapshotForMint(mint: string): {
  priceUsd: number;
  mc: number;
  liqUsd: number;
  chg5m: number;
  chg1h: number;
  rangeWidthPct: number | null;
  symbol: string | null;
} | null {
  const rev = state.revivalSaved.get(mint);
  if (rev && rev.liqUsd > 0) {
    return {
      priceUsd: rev.priceUsd,
      mc: rev.mc,
      liqUsd: rev.liqUsd,
      chg5m: rev.chg5m,
      chg1h: rev.chg1h,
      rangeWidthPct: rev.rangeWidthPct ?? null,
      symbol: rev.symbol,
    };
  }
  const disc = state.discoverRolling.get(mint)?.item;
  if (disc && disc.liqUsd > 0) {
    return {
      priceUsd: 0,
      mc: disc.mc,
      liqUsd: disc.liqUsd,
      chg5m: disc.chg5m,
      chg1h: 0,
      rangeWidthPct: null,
      symbol: disc.symbol,
    };
  }
  const sig = state.latest.get(mint) || state.gapSaved.get(mint);
  if (sig?.market && sig.market.liqUsd > 0) {
    return {
      priceUsd: sig.market.priceUsd,
      mc: sig.market.mc,
      liqUsd: sig.market.liqUsd,
      chg5m: sig.market.chg5m,
      chg1h: sig.market.chg1h,
      rangeWidthPct: null,
      symbol: sig.symbol,
    };
  }
  const cached = state.dexTokenCache.get(mint)?.pools?.[0];
  if (cached && cached.liqUsd > 0) {
    return {
      priceUsd: cached.priceUsd,
      mc: cached.mc,
      liqUsd: cached.liqUsd,
      chg5m: cached.chg.m5,
      chg1h: cached.chg.h1,
      rangeWidthPct: null,
      symbol: cached.name ? cached.name.split('/')[0]?.trim() || null : null,
    };
  }
  return null;
}

async function notifySmartExit(
  pos: SmartWalletPositionInternal,
  walletLabel: string,
  action: SmartWalletAction
) {
  const now = Date.now();
  const last = state.smartSidewayExitAlertedAt.get(posKeyOf(pos.wallet, pos.mint)) || 0;
  if (now - last < SIDEWAY_EXIT_ALERT_COOLDOWN_MS) return;
  state.smartSidewayExitAlertedAt.set(posKeyOf(pos.wallet, pos.mint), now);
  const pctLeft = Math.round(pos.holdRatio * 100);
  const verb = action === 'TRANSFER_OUT' ? 'chuyển token ra ngoài' : 'bán xả';
  await tg(
    `⚠️ <b>SM ĐANG THOÁT HÀNG: $${pos.symbol}</b>\nVí: <b>${walletLabel}</b> vừa ${verb}\nTỷ lệ còn giữ: <b>${pctLeft}%</b> (dưới mốc 50%)\nCA: <code>${pos.mint}</code>`
  );
}

export function evaluateSidewayPure(
  mint: string,
  positions: SmartWalletPositionInternal[],
  market: {
    priceUsd: number;
    mc: number;
    liqUsd: number;
    chg5m: number;
    chg1h: number;
    rangeWidthPct: number | null;
    symbol: string | null;
  } | null,
  now = Date.now()
): SmartSidewaySignal | null {
  if (!positions.length) return null;
  const activePositions = positions.filter((p) => now - p.lastBuyAt <= SEVEN_DAY_RETENTION_MS);
  if (!activePositions.length) return null;

  const exitedCount = activePositions.filter(
    (p) => p.status === 'DISTRIBUTING' || p.status === 'EXITED'
  ).length;
  const holdingPositions = activePositions.filter(
    (p) => p.holdRatio >= SIDEWAY_MIN_HOLD_RATIO && p.status !== 'DISTRIBUTING' && p.status !== 'EXITED'
  );
  if (holdingPositions.length === 0) {
    if (activePositions.some((p) => p.sidewayAlertedAt)) {
      const holders = activePositions.map((p) => toHolderView(p, now));
      return {
        mint,
        symbol: market?.symbol || activePositions[0].symbol,
        status: 'EXIT_WARNING',
        independentHolders: 0,
        totalHolders: activePositions.length,
        linkedFilteredCount: 0,
        exitedHolders: exitedCount,
        minHoldRatioPct: 0,
        minHoldMinutes: 0,
        priceUsd: market?.priceUsd ?? 0,
        mc: market?.mc ?? 0,
        liqUsd: market?.liqUsd ?? 0,
        chg5m: market?.chg5m ?? 0,
        chg1h: market?.chg1h ?? 0,
        rangeWidthPct: market?.rangeWidthPct ?? null,
        isPriceSideway: false,
        reason: 'Các ví SM đã xả/chuyển dưới ngưỡng giữ 50%.',
        holders,
        alertedAt: activePositions.find((p) => p.sidewayAlertedAt)?.sidewayAlertedAt
          ? new Date(activePositions.find((p) => p.sidewayAlertedAt)!.sidewayAlertedAt!).toISOString()
          : null,
        updatedAt: new Date(now).toISOString(),
      };
    }
    return null;
  }

  const maturePositions = holdingPositions.filter(
    (p) => now - p.firstBuyAt >= SIDEWAY_MIN_HOLD_MIN * 60000
  );
  const { independent: indHolding, linkedFiltered } = countIndependentWallets(
    holdingPositions.map((p) => p.wallet)
  );
  if (indHolding < SIDEWAY_MIN_WALLETS && !activePositions.some((p) => p.sidewayAlertedAt)) {
    return null;
  }

  const { independent: indMature } = countIndependentWallets(maturePositions.map((p) => p.wallet));

  const liqOk = !market || market.liqUsd >= 5000;
  const notDumping = !market || (market.chg5m > -8 && market.chg1h > -20);
  const notVerticalPump = !market || (market.chg5m < 25 && market.chg1h < 60);
  const tightRange =
    !market ||
    (market.rangeWidthPct != null ? market.rangeWidthPct <= 22 : Math.abs(market.chg1h) <= 30);
  const isPriceSideway = Boolean(liqOk && notDumping && notVerticalPump && tightRange);

  const holders = activePositions
    .map((p) => toHolderView(p, now))
    .sort((a, b) => b.holdRatioPct - a.holdRatioPct || b.holdMinutes - a.holdMinutes);
  const qualifyingForStats = maturePositions.length > 0 ? maturePositions : holdingPositions;
  const minHoldRatioPct = Math.round(
    Math.min(...qualifyingForStats.map((p) => p.holdRatio)) * 100
  );
  const minHoldMinutes = Math.round(
    Math.min(...qualifyingForStats.map((p) => Math.max(0, (now - p.firstBuyAt) / 60000)))
  );

  let status: SmartSidewaySignal['status'] = 'WAITING_HOLD';
  let reason = '';
  const hadAlert = activePositions.some((p) => p.sidewayAlertedAt);
  if (hadAlert && indHolding < SIDEWAY_MIN_WALLETS) {
    status = 'EXIT_WARNING';
    reason = `Chỉ còn ${indHolding} ví giữ ≥50% (${exitedCount} ví đã xả/chuyển).`;
  } else if (indMature >= SIDEWAY_MIN_WALLETS && isPriceSideway) {
    status = 'CONFIRMED';
    reason = `${indMature} ví SM độc lập giữ ≥${minHoldRatioPct}% trên ${minHoldMinutes}p · nền giá sideway`;
  } else if (indMature >= SIDEWAY_MIN_WALLETS && !isPriceSideway) {
    status = 'INVALIDATED';
    reason = `${indMature} ví đang giữ nhưng giá ngoài biên độ sideway (5p ${market ? market.chg5m.toFixed(1) : '?'}% · 1h ${market ? market.chg1h.toFixed(1) : '?'}%).`;
  } else {
    status = 'WAITING_HOLD';
    reason = `Đang chờ đủ 30p giữ hàng (${indMature}/${SIDEWAY_MIN_WALLETS} ví đủ tuổi · ${indHolding} ví giữ ≥50%).`;
  }

  return {
    mint,
    symbol: market?.symbol || activePositions[0].symbol,
    status,
    independentHolders: indHolding,
    totalHolders: activePositions.length,
    linkedFilteredCount: linkedFiltered,
    exitedHolders: exitedCount,
    minHoldRatioPct,
    minHoldMinutes,
    priceUsd: market?.priceUsd ?? 0,
    mc: market?.mc ?? 0,
    liqUsd: market?.liqUsd ?? 0,
    chg5m: market?.chg5m ?? 0,
    chg1h: market?.chg1h ?? 0,
    rangeWidthPct: market?.rangeWidthPct ?? null,
    isPriceSideway,
    reason,
    holders,
    alertedAt: hadAlert
      ? new Date(activePositions.find((p) => p.sidewayAlertedAt)!.sidewayAlertedAt!).toISOString()
      : null,
    updatedAt: new Date(now).toISOString(),
  };
}

function toHolderView(p: SmartWalletPositionInternal, now: number): SmartSidewayHolder {
  return {
    wallet: p.wallet,
    label: state.smartWallets.get(p.wallet)?.label || p.wallet.slice(0, 6),
    holdRatioPct: Math.round(p.holdRatio * 100),
    holdMinutes: Math.max(0, Math.round((now - p.firstBuyAt) / 60000)),
    totalBought: Math.round(p.totalBought * 100) / 100,
    netHolding: Math.round(p.netHolding * 100) / 100,
    spentLabel: spendLabelOf(p),
    status: p.status,
    verifiedOnChain: p.verifiedOnChain,
    lastVerifiedAt: p.lastVerifiedAt ? new Date(p.lastVerifiedAt).toISOString() : null,
  };
}

export async function evaluateSidewaySignals(opts: { verifyOnChain?: boolean } = {}) {
  const now = Date.now();
  const byMint = new Map<string, SmartWalletPositionInternal[]>();
  for (const p of state.smartPositions.values()) {
    if (now - p.lastBuyAt > SEVEN_DAY_RETENTION_MS) continue;
    const arr = byMint.get(p.mint) || [];
    arr.push(p);
    byMint.set(p.mint, arr);
  }

  // Optional batch ATA verification (1 credit per 50 positions!)
  const verifiedThisPass = new Set<string>();
  if (opts.verifyOnChain) {
    const candidatesToVerify: SmartWalletPositionInternal[] = [];
    for (const positions of byMint.values()) {
      if (positions.length >= SIDEWAY_MIN_WALLETS || positions.some((p) => p.sidewayAlertedAt)) {
        candidatesToVerify.push(...positions);
      }
    }
    if (candidatesToVerify.length > 0) {
      await batchVerifySmartPositions(candidatesToVerify);
      for (const p of candidatesToVerify) verifiedThisPass.add(posKeyOf(p.wallet, p.mint));
    }
  }

  const nextSignals = new Map<string, SmartSidewaySignal>();
  for (const [mint, positions] of byMint) {
    const market = getMarketSnapshotForMint(mint);
    const sig = evaluateSidewayPure(mint, positions, market, now);
    if (!sig) continue;

    // Last-mile on-chain verification RIGHT BEFORE firing a new Telegram alert
    if (sig.status === 'CONFIRMED') {
      const lastAlert = state.smartSidewayAlertedAt.get(mint) || 0;
      const needsAlert = now - lastAlert >= SIDEWAY_ALERT_COOLDOWN_MS;
      if (needsAlert && conn && !isBudgetExhausted()) {
        const allVerifiedJustNow = positions.every((p) =>
          verifiedThisPass.has(posKeyOf(p.wallet, p.mint))
        );
        if (!allVerifiedJustNow) {
          await batchVerifySmartPositions(positions);
        }
        const rechecked = evaluateSidewayPure(mint, positions, market, Date.now());
        if (!rechecked || rechecked.status !== 'CONFIRMED') {
          if (rechecked) nextSignals.set(mint, rechecked);
          continue;
        }
        state.smartSidewayAlertedAt.set(mint, Date.now());
        for (const p of positions) {
          if (p.holdRatio >= SIDEWAY_MIN_HOLD_RATIO) {
            p.sidewayAlertedAt = Date.now();
            state.smartPosSbDirty.add(posKeyOf(p.wallet, p.mint));
          }
        }
        rechecked.alertedAt = new Date().toISOString();
        nextSignals.set(mint, rechecked);
        const holderLines = rechecked.holders
          .filter((h) => h.holdRatioPct >= 50)
          .slice(0, 5)
          .map((h) => `• ${h.label}: giữ <b>${h.holdRatioPct}%</b> (${h.holdMinutes}p)`)
          .join('\n');
        await tg(
          `🎯 <b>SIDEWAY TÍCH LUỸ SM: $${rechecked.symbol}</b>\n${rechecked.independentHolders} ví SM độc lập giữ ≥ 50% (≥ 30p)\n${holderLines}\nMC: $${Math.round(rechecked.mc).toLocaleString()} · LP: $${Math.round(rechecked.liqUsd).toLocaleString()}\n5p: ${rechecked.chg5m.toFixed(1)}% · 1h: ${rechecked.chg1h.toFixed(1)}%\nCA: <code>${mint}</code>`
        );
        continue;
      }
    }
    nextSignals.set(mint, sig);
  }
  state.smartSidewaySignals = nextSignals;
  flushSmartPositionsToSupabase(now);
}

export async function verifyAllSmartPositionsNow(): Promise<{
  checked: number;
  droppedBelow50: number;
  confirmedSideway: number;
}> {
  const openPos = [...state.smartPositions.values()].filter(
    (p) => Date.now() - p.lastBuyAt <= SEVEN_DAY_RETENTION_MS
  );
  const v = await batchVerifySmartPositions(openPos);
  await evaluateSidewaySignals({ verifyOnChain: false });
  const confirmed = [...state.smartSidewaySignals.values()].filter(
    (s) => s.status === 'CONFIRMED'
  ).length;
  return { ...v, confirmedSideway: confirmed };
}

export async function checkSmartWallets(
  force = false
): Promise<{ checked: number; newBuys: number; newSells: number; skippedReason?: string }> {
  if (!conn || state.smartWallets.size === 0) {
    return { checked: 0, newBuys: 0, newSells: 0, skippedReason: 'Chưa có ví hoặc thiếu Helius RPC' };
  }
  if (isBudgetExhausted()) {
    return { checked: 0, newBuys: 0, newSells: 0, skippedReason: 'Đã chạm hạn mức credit Helius ngày' };
  }
  if (!force && isThrottled()) {
    return { checked: 0, newBuys: 0, newSells: 0, skippedReason: 'Quota ngày >70%, tạm nhường quét chính' };
  }

  const now = Date.now();
  // Round-robin: pick oldest-checked wallets (max 2 per background cycle to stay ultra-light on credits)
  const ordered = [...state.smartWallets.values()]
    .filter((w) => force || now - w.lastCheckedMs >= SMART_WALLET_COOLDOWN_MS)
    .sort((a, b) => a.lastCheckedMs - b.lastCheckedMs);
  const targets = force ? ordered.slice(0, 6) : ordered.slice(0, SMART_WALLET_MAX_POLL_PER_CYCLE);

  let checked = 0;
  let newBuys = 0;
  let newSells = 0;

  for (const w of targets) {
    w.lastCheckedMs = now;
    checked++;
    try {
      const sigs = (await rpcJsonRaw('getSignaturesForAddress', [w.address, { limit: 5 }])) as Array<{
        signature: string;
        err: unknown;
        blockTime?: number;
      }>;
      const isFirstSeed = w.seenSigs.size === 0 && !w.lastCheckedAt;
      w.lastCheckedAt = new Date(now).toISOString();
      w.lastError = null;
      if (!Array.isArray(sigs) || !sigs.length) continue;

      const freshSigs = sigs.filter((s) => !s.err && s.signature && !w.seenSigs.has(s.signature));
      for (const s of sigs) {
        if (s.err && s.signature) w.seenSigs.add(s.signature);
      }
      // Keep polling ultra-light: parse at most 1 newest tx per wallet per cycle
      const toParse = freshSigs.slice(0, 1);
      if (isFirstSeed) {
        for (const s of freshSigs.slice(1)) {
          if (s.signature) w.seenSigs.add(s.signature);
        }
      }

      for (const s of toParse) {
        try {
          const tx = (await rpcJsonRaw('getTransaction', [
            s.signature,
            { encoding: 'jsonParsed', maxSupportedTransactionVersion: 1 },
          ])) as RawSolanaTx | null;
          if (!tx?.meta) {
            w.seenSigs.add(s.signature);
            continue;
          }
          const r = processRawTxForSmartWallets(tx, s.signature, 'poll', now);
          newBuys += r.buys;
          newSells += r.sells + r.transfersOut;
        } catch (txErr: unknown) {
          w.lastError = (txErr as Error).message;
        }
      }
    } catch (e: unknown) {
      w.lastError = (e as Error).message;
    }
  }
  if (checked > 0) state.smartWalletsLastScan = new Date(now).toISOString();
  await evaluateSidewaySignals({ verifyOnChain: false });
  return { checked, newBuys, newSells };
}

async function loop(fn: () => Promise<unknown>, getEverySec: () => number, name: string) {
  for (;;) {
    const t = Date.now();
    if (!state.scannerPaused) {
      try {
        await fn();
      } catch (e: unknown) {
        state.stats.errors++;
        state.lastError = (e as Error).message;
        log(`${name} lỗi: ${(e as Error).message}`);
      }
    }
    const everySec = getEverySec();
    await sleep(Math.max(5000, everySec * 1000 - (Date.now() - t)));
  }
}

export async function startBackgroundBotwall() {
  try {
    log(
      `Meteora Wall Radar khởi động · Helius ${conn ? 'bật' : 'chưa cấu hình'} · Supabase ${ENV_CFG.sbUrl && ENV_CFG.sbKey ? 'bật' : 'chưa cấu hình'} · Telegram ${ENV_CFG.tgToken ? 'bật' : 'tắt'} · Webhook SM ${ENV_CFG.heliusWebhookSecret ? 'sẵn sàng' : 'chưa đặt secret'}`
    );
    await hydrateFromSupabase();
    if (!conn) {
      log('HELIUS_RPC_URL chưa đặt hoặc chưa hợp lệ → chạy ở chế độ Dashboard + Discovery GeckoTerminal.');
      return;
    }
    state.scannerStarted = true;
    loop(scanCycle, () => (isThrottled() ? runtimeCfg.scanEverySec * 2 : runtimeCfg.scanEverySec), 'scan');
    setTimeout(
      () =>
        loop(
          watchCycle,
          () => {
            const base = state.watch.size > 8 ? Math.round(runtimeCfg.watchEverySec * 1.5) : runtimeCfg.watchEverySec;
            return isThrottled() ? base * 2 : base;
          },
          'watch'
        ),
      15000
    );
    // Sideway ATA batch verification every 10 min (1 credit per 50 open positions)
    setTimeout(
      () =>
        loop(
          () => evaluateSidewaySignals({ verifyOnChain: true }),
          () => Math.round(SMART_VERIFY_INTERVAL_MS / 1000),
          'sideway-verify'
        ),
      35000
    );
    // Light round-robin fallback polling (skip if webhook received traffic in last 30m)
    setTimeout(
      () =>
        loop(
          () => {
            const lastEvt = state.smartWebhook.lastEventAt
              ? Date.parse(state.smartWebhook.lastEventAt)
              : 0;
            if (lastEvt > 0 && Date.now() - lastEvt < 30 * 60000) {
              return evaluateSidewaySignals({ verifyOnChain: false });
            }
            return checkSmartWallets(false);
          },
          () => (isThrottled() ? 900 : 300),
          'smart-wallets'
        ),
      60000
    );
  } catch (e: unknown) {
    state.lastError = (e as Error).message;
    log('startBackgroundBotwall lỗi:', (e as Error).message);
  }
}
