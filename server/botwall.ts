import { createRequire } from 'node:module';
import { Connection, PublicKey } from '@solana/web3.js';
import { address, createDefaultRpcTransport, createSolanaRpcFromTransport } from '@solana/kit';
import type {
  BinBucket,
  DiscoverCandidate,
  MarketMetrics,
  OverviewResponse,
  RecentEvaluation,
  RuntimeFilterConfig,
  SignalStatus,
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
  poolCacheMin: num('POOL_CACHE_MIN', 30),
  mintCacheMin: num('MINT_CACHE_MIN', 15),
  frontCumPct: num('FRONT_CUM_PCT', 0.2),
  scanRangePct: num('SCAN_RANGE_PCT', 400),
  maxBins: num('MAX_BINS', 1000),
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
};

const WSOL = 'So11111111111111111111111111111111111111112';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const USDT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';
const DLMM_PROGRAM = 'LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo';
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
  for (let i = 0; i < 4; i++) {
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
        gtNext = Date.now() + 6000 * (i + 1);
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
}

const state = {
  seen: new Map<string, number>(),
  seenPools: new Set<string>(),
  alerted: new Map<string, number>(),
  watch: new Map<string, InternalWatchItem>(),
  latest: new Map<string, WallSignalRecord>(),
  events: [] as WallEventRecord[],
  recentEvaluations: [] as RecentEvaluation[],
  mintCache: new Map<
    string,
    { raw: bigint; decimals: number; mintAuthority: string | null; freezeAuthority: string | null; at: number }
  >(),
  poolCache: new Map<string, { pool: unknown; at: number }>(),
  discoverCache: { at: 0, items: [] as DiscoverCandidate[] },
  lastScan: null as string | null,
  lastError: null as string | null,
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
      if ((req as { method?: string })?.method === 'getProgramAccounts') {
        cost += 10;
        gpaCount++;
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

function pruneState() {
  pruneMap(state.seen, 2000, 6 * 3600000, (ts) => ts);
  pruneMap(state.alerted, 1000, 24 * 3600000, (ts) => ts);
  pruneMap(state.latest, 300, 12 * 3600000, (r) => Date.parse(r.at || '') || 0);
  pruneMap(state.mintCache, 500, ENV_CFG.mintCacheMin * 60000, (v) => v.at);
  pruneMap(state.poolCache, 80, ENV_CFG.poolCacheMin * 60000, (v) => v.at);
  while (state.seenPools.size > 3000) {
    const first = state.seenPools.values().next().value;
    if (first === undefined) break;
    state.seenPools.delete(first);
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
      mintAuthority: null,
      freezeAuthority: null,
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

async function filterDlmmPools(addresses: string[]): Promise<string[]> {
  if (!addresses.length || !conn) return [];
  const infos = await withRetry(
    () => conn.getMultipleAccountsInfo(addresses.map((a) => new PublicKey(a))),
    'getMultipleAccountsInfo'
  );
  return addresses.filter((_, i) => infos[i]?.owner?.toBase58() === DLMM_PROGRAM);
}

// ────────────────────────── LÕI PHÂN TÍCH TƯỜNG DLMM ─────────────────────────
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
  wall.sort((a, b) => a.ratio - b.ratio);

  const wallRaw = wall.reduce((s, b) => s + b.meme, 0n);
  const wallPct = supplyRaw > 0n ? Number((wallRaw * 1000000n) / supplyRaw) / 10000 : 0;

  const thr = (supplyRaw * BigInt(Math.max(1, Math.round(frontCumPct * 10000)))) / 1000000n;
  let cum = 0n;
  let front: { id: number; ratio: number; meme: bigint } | null = null;
  for (const b of wall) {
    cum += b.meme;
    if (cum >= thr) {
      front = b;
      break;
    }
  }

  const memeUi = (raw: bigint) => Number(raw) / 10 ** memeDec;
  const wallValueQuote = Number.isFinite(activePriceQuote)
    ? wall.reduce((s, b) => s + memeUi(b.meme) * activePriceQuote * b.ratio, 0)
    : null;
  const bidQuote = quoteDec != null ? Number(bidQuoteRaw) / 10 ** quoteDec : null;
  const oneSided = bidQuote != null && wallValueQuote != null && wallValueQuote > 0 ? bidQuote / wallValueQuote : null;

  // Build compact visual bin profile for the interactive DLMM chart
  const binProfile: BinBucket[] = [];
  const maxWallRatio = wall.length ? Math.min(wall[wall.length - 1].ratio, 3.5) : 2.5;
  const bucketSpanPct = Math.max(4, Math.ceil(((maxWallRatio - 1) * 100) / 24));

  for (const b of bidBins.slice(-6)) {
    binProfile.push({
      binId: b.id,
      ratioPct: Number(((b.ratio - 1) * 100).toFixed(2)),
      price: Number.isFinite(activePriceQuote) ? sig(activePriceQuote * b.ratio) : null,
      memePctSupply: 0,
      quoteAmount: quoteDec != null ? Number(b.quote) / 10 ** quoteDec : 0,
      side: 'bid',
    });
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
    gapPct: front ? (front.ratio - 1) * 100 : null,
    firstAnyRatio: wall.length ? wall[0].ratio : null,
    spanPct: front && wall.length ? (wall[wall.length - 1].ratio / front.ratio - 1) * 100 : null,
    wallIdLo: wall.length ? Math.min(...wall.map((b) => b.id)) : null,
    wallIdHi: wall.length ? Math.max(...wall.map((b) => b.id)) : null,
    wallValueQuote: wallValueQuote != null ? sig(wallValueQuote, 6) : null,
    bidQuote: bidQuote != null ? sig(bidQuote, 6) : null,
    bidRatio: oneSided != null ? sig(oneSided, 4) : null,
    binProfile,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function traceOwners(pool: any, idLo: number | null, idHi: number | null): Promise<WallOwner[] | null> {
  try {
    const by = new Map<string, WallOwner>();
    if (
      dlmmRpc &&
      typeof DlmmPkg?.positionV2Filter === 'function' &&
      typeof DlmmPkg?.positionLbPairFilter === 'function' &&
      typeof DlmmPkg?.getPositionV2Decoder === 'function'
    ) {
      const programAddr = String(pool.programAddress || DlmmPkg.LB_CLMM_PROGRAM_ADDRESS || DLMM_PROGRAM);
      const poolKey = String(pool.pubkey);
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
      return [...by.values()].slice(0, 5);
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
      return [...by.values()].slice(0, 5);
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

  const lo = memeIsX ? activeId - 70 : activeId - nUp;
  const hi = memeIsX ? activeId + nUp : activeId + 70;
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
    },
    ...w,
    _pool: keepPool ? pool : undefined,
  };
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
  need(market.bs >= cfg.minBs, `B/S 1h ${market.bs.toFixed(2)} yếu`);
  need(market.chg5m >= cfg.minChg5m, `giá 5p ${market.chg5m.toFixed(1)}%`);

  if (!wall) {
    fails.push('không đọc được pool');
    return { status: 'SKIP', score: 0, fails, reasons, plan: null };
  }
  if (wall.authorities) {
    if (cfg.requireNoFreeze) need(wall.authorities.freezeRevoked, 'còn quyền freezeAuthority');
    if (cfg.requireNoMint) need(wall.authorities.mintRevoked, 'còn quyền mintAuthority');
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
  add(Math.min(15, Math.max(0, (market.bs - 1) * 15)), `B/S ${market.bs.toFixed(2)}`);
  if (market.buyers1h >= 50) add(5, `${market.buyers1h} người mua 1h`);
  if ((wall.wallPct ?? 0) >= 2 && (wall.wallPct ?? 0) <= 30) add(5, `tường ${(wall.wallPct ?? 0).toFixed(1)}% supply`);
  else if ((wall.wallPct ?? 0) > 30) add(-5, `tường rất lớn ${(wall.wallPct ?? 0).toFixed(0)}%`);
  if (effectiveOneSided === true) {
    add(5, wall.bidRatio != null && wall.bidRatio <= 0.05 ? 'pool 1 phía thuần' : 'tường bán áp đảo');
  }
  if (market.ageMin != null && market.ageMin >= 15 && market.ageMin <= 360) add(5, 'tuổi 15p–6h');
  if (wall.authorities?.mintRevoked && wall.authorities?.freezeRevoked) add(3, 'đã revoke mint & freeze');
  else if (wall.authorities && !wall.authorities.mintRevoked) add(-10, 'còn quyền mintAuthority');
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
  const tpPrice = row.tp_price != null ? Number(row.tp_price) : null;
  const slPrice = row.sl_price != null ? Number(row.sl_price) : null;
  const tpPct =
    activePrice && tpPrice && activePrice > 0 ? sig(((tpPrice / activePrice) - 1) * 100, 4) : null;
  const slPct =
    activePrice && slPrice && activePrice > 0 ? Math.round(((1 - slPrice / activePrice) * 100) * 10) / 10 : runtimeCfg.slPct;

  return {
    mint: String(row.mint || ''),
    symbol: String(row.symbol || ''),
    status: (row.status as SignalStatus) || 'WATCH',
    score: Number(row.score || 0),
    reasons: Array.isArray(row.reasons) ? (row.reasons as string[]) : [],
    fails: Array.isArray(row.fails) ? (row.fails as string[]) : [],
    market: (row.market as MarketMetrics) || undefined,
    wall: row.pool
      ? {
          pool: String(row.pool),
          memeIsX: true,
          quoteSymbol: row.quote_symbol ? String(row.quote_symbol) : null,
          binStep: 0,
          activeId: 0,
          activePrice,
          frontPrice: row.front_price != null ? Number(row.front_price) : null,
          oneSided: row.one_sided as boolean | null,
          scanIncomplete: false,
          coveredPct: null,
          wallPct: row.wall_pct != null ? Number(row.wall_pct) : 0,
          binCount: 0,
          frontRatio: null,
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
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
    at: row.updated_at ? String(row.updated_at) : undefined,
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

    const recentRows = (await sb(
      'GET',
      'wall_signals?order=updated_at.desc&limit=50'
    )) as Array<Record<string, unknown>> | null;
    if (Array.isArray(recentRows)) {
      for (const row of recentRows) {
        const mapped = mapSupabaseSignalRow(row);
        if (mapped.mint && !state.latest.has(mapped.mint)) {
          state.latest.set(mapped.mint, mapped);
        }
      }
    }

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

// ─────────────────────────────── ĐÁNH GIÁ 1 MINT ─────────────────────────────
export async function evaluateMint(mint: string, { force = false } = {}): Promise<WallSignalRecord> {
  const res = await gt(`/networks/solana/tokens/${mint}/pools?page=1`);
  const pools = (res?.data ?? []).map(parseGtPool).filter((p) => p.address);
  const mine = pools.filter((p) => p.baseMint === mint);
  const main = [...mine].sort((a, b) => b.vol.h24 - a.vol.h24)[0];
  if (!main) return { mint, symbol: mint.slice(0, 6), score: 0, status: 'SKIP', reason: 'không có pool phù hợp' };

  const created = pools.map((p) => p.createdAt).filter((x): x is number => Boolean(x));
  const ageMin = created.length ? (Date.now() - Math.min(...created)) / 60000 : null;
  const h1 = main.tx.h1;
  const market: MarketMetrics = {
    liqUsd: main.liqUsd,
    mc: main.mc,
    priceUsd: main.priceUsd,
    ageMin,
    vol1h: main.vol.h1,
    bs: h1.sells > 0 ? Math.min(5, h1.buys / h1.sells) : h1.buys > 0 ? 3 : 0,
    buyers1h: h1.buyers,
    chg5m: main.chg.m5,
    chg1h: main.chg.h1,
    mainDex: main.dex,
  };
  const symbol = (main.name.split(' / ')[0] || mint.slice(0, 6)).replace(/^\$/, '');

  if (!force) {
    const quick = decide(
      market,
      { gapPct: 0, frontRatio: 1, wallPct: 99, oneSided: true, activePrice: 1, scanIncomplete: false },
      { ...runtimeCfg, minGapPct: -1e9, maxGapPct: 1e9, minRr: -1e9 }
    );
    const marketFails = quick.fails.filter((f) => /LP|MC|tuổi|volume|B\/S|giá 5p/.test(f));
    if (marketFails.length) {
      return { mint, symbol, score: 0, status: 'SKIP', reason: marketFails.join('; '), fails: marketFails, market };
    }
  }

  const cand = pools.filter((p) => /meteora/i.test(p.dex)).map((p) => p.address);
  cand.forEach((a) => state.seenPools.add(a));
  if (!cand.length) {
    return { mint, symbol, score: 0, status: 'SKIP', reason: 'chưa có pool Meteora', fails: ['chưa có pool Meteora'], market };
  }

  if (!conn) {
    return {
      mint,
      symbol,
      score: 0,
      status: 'SKIP',
      reason: 'Chưa cấu hình HELIUS_RPC_URL để đọc bin Meteora DLMM',
      fails: ['Thiếu HELIUS_RPC_URL trên server'],
      market,
    };
  }

  const dlmmPools = (await filterDlmmPools(cand)).slice(0, 2);
  if (!dlmmPools.length) {
    return { mint, symbol, score: 0, status: 'SKIP', reason: 'chưa có pool Meteora DLMM', fails: ['chưa có pool Meteora DLMM'], market };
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
  if (!best) {
    const errMsg = lastAnalyzeErr ? `không đọc được bin (${lastAnalyzeErr.slice(0, 90)})` : 'không đọc được bin';
    return { mint, symbol, score: 0, status: 'SKIP', reason: errMsg, fails: [errMsg], market };
  }

  let d = decide(market, best);
  if ((d.status === 'SIGNAL' || force) && runtimeCfg.traceOwner && !isThrottled() && best._pool && best.wallPct > 0) {
    best.owners = await traceOwners(best._pool, best.wallIdLo, best.wallIdHi);
    d = decide(market, best);
  }
  delete best._pool;

  const result: WallSignalRecord = {
    mint,
    symbol,
    ...d,
    market,
    wall: best,
    at: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  if (force && d.status !== 'SKIP') {
    state.latest.set(mint, result);
  }
  return result;
}

// ─────────────────────────────── PHÁT HIỆN CA ────────────────────────────────
const isDlmmDex = (dex: string) => dex === 'meteora' || /dlmm/i.test(dex);

export async function discoverLiveFeed(forceRefresh = false): Promise<DiscoverCandidate[]> {
  if (!forceRefresh && Date.now() - state.discoverCache.at < 45000 && state.discoverCache.items.length > 0) {
    return state.discoverCache.items;
  }
  const feeds = isThrottled()
    ? ['/networks/solana/dexes/meteora/pools?page=1', '/networks/solana/trending_pools?page=1']
    : [
        '/networks/solana/dexes/meteora/pools?page=1',
        '/networks/solana/new_pools?page=1',
        '/networks/solana/trending_pools?page=1',
      ];

  const byMint = new Map<string, DiscoverCandidate>();
  for (const f of feeds) {
    let data: unknown[] = [];
    try {
      data = (await gt(f))?.data ?? [];
    } catch (e: unknown) {
      log(`feed ${f} lỗi: ${(e as Error).message}`);
      continue;
    }
    for (const raw of data) {
      const p = parseGtPool(raw);
      const mint = memeMintOf(p);
      if (!mint || !p.address) continue;
      const ageMin = p.createdAt ? (Date.now() - p.createdAt) / 60000 : null;
      if (!p.mc || p.mc < runtimeCfg.minMcUsd || p.mc > runtimeCfg.maxMcUsd) continue;
      if (p.liqUsd < Math.min(5000, runtimeCfg.minLiqUsd)) continue;
      if (ageMin != null && ageMin > Math.max(runtimeCfg.maxAgeMin, 10080)) continue;

      const directMeteora = isDlmmDex(p.dex);
      const isNewPool = directMeteora && !state.seenPools.has(p.address);
      const h1 = p.tx.h1;
      const bs = h1.sells > 0 ? Math.min(5, h1.buys / h1.sells) : h1.buys > 0 ? 3 : 0;
      const symbol = (p.name.split(' / ')[0] || mint.slice(0, 6)).replace(/^\$/, '');
      const prev = byMint.get(mint);
      if (!prev || (directMeteora && !prev.directMeteora) || p.vol.h1 > prev.vol1h) {
        byMint.set(mint, {
          mint,
          symbol,
          poolAddress: p.address,
          dex: p.dex || 'unknown',
          directMeteora: Boolean(prev?.directMeteora || directMeteora),
          isNewPool: Boolean(prev?.isNewPool || isNewPool),
          liqUsd: Math.max(prev?.liqUsd || 0, p.liqUsd),
          mc: Math.max(prev?.mc || 0, p.mc),
          vol1h: Math.max(prev?.vol1h || 0, p.vol.h1),
          chg5m: p.chg.m5,
          ageMin,
          bs,
        });
      }
    }
  }

  const items = [...byMint.values()].sort(
    (a, b) => Number(b.directMeteora) - Number(a.directMeteora) || b.vol1h - a.vol1h
  );
  state.discoverCache = { at: Date.now(), items };
  return items;
}

async function discoverForScan() {
  const feeds = isThrottled()
    ? ['/networks/solana/dexes/meteora/pools?page=1', '/networks/solana/trending_pools?page=1']
    : [
        '/networks/solana/dexes/meteora/pools?page=1',
        '/networks/solana/new_pools?page=1',
        '/networks/solana/trending_pools?page=1',
      ];
  const cands = new Map<string, { mint: string; direct: boolean; isNewPool: boolean; vol1h: number }>();
  for (const f of feeds) {
    let data: unknown[] = [];
    try {
      data = (await gt(f))?.data ?? [];
    } catch (e: unknown) {
      log(`feed ${f} lỗi: ${(e as Error).message}`);
      continue;
    }
    for (const raw of data) {
      const p = parseGtPool(raw);
      const mint = memeMintOf(p);
      if (!mint || !p.address) continue;
      const age = p.createdAt ? (Date.now() - p.createdAt) / 60000 : null;
      if (p.liqUsd < runtimeCfg.minLiqUsd) continue;
      if (!p.mc || p.mc < runtimeCfg.minMcUsd || p.mc > runtimeCfg.maxMcUsd) continue;
      if (age != null && (age < runtimeCfg.minAgeMin || age > runtimeCfg.maxAgeMin)) continue;
      if (p.vol.h1 < runtimeCfg.minVolH1) continue;

      const direct = isDlmmDex(p.dex);
      const isNewPool = direct && !state.seenPools.has(p.address);
      if (direct) state.seenPools.add(p.address);

      const prev = cands.get(mint) || { mint, direct: false, isNewPool: false, vol1h: 0 };
      prev.direct = prev.direct || direct;
      prev.isNewPool = prev.isNewPool || isNewPool;
      prev.vol1h = Math.max(prev.vol1h, p.vol.h1);
      cands.set(mint, prev);
    }
  }
  const now = Date.now();
  return [...cands.values()]
    .filter((c) => c.isNewPool || now - (state.seen.get(c.mint) || 0) > ENV_CFG.recheckMin * 60000)
    .sort((a, b) => Number(b.direct) - Number(a.direct) || Number(b.isNewPool) - Number(a.isNewPool) || b.vol1h - a.vol1h);
}

async function publish(r: WallSignalRecord) {
  if (r.status === 'SKIP') return;
  state.latest.set(r.mint, r);
  try {
    await saveSignal(r);
  } catch (e: unknown) {
    log('saveSignal lỗi:', (e as Error).message);
  }
  if (r.status !== 'SIGNAL' || !r.wall || !r.plan) return;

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
    since: Date.now(),
    entryPrice: r.wall.activePrice ?? 0,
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
    log(`scan: ${cands.length} ứng viên (tối đa ${cap} · credits ${state.credits.today}/${runtimeCfg.dailyCreditBudget})`);

    let done = 0;
    for (const c of cands) {
      if (done >= cap || isBudgetExhausted()) break;
      done++;
      state.stats.lookups++;
      try {
        const r = await evaluateMint(c.mint);
        state.seen.set(c.mint, Date.now());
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
            at: new Date().toISOString(),
          },
          ...state.recentEvaluations.filter((x) => x.mint !== r.mint),
        ].slice(0, 30);
        await publish(r);
      } catch (e: unknown) {
        state.stats.errors++;
        state.lastError = (e as Error).message;
        log(`evaluate ${c.mint.slice(0, 6)}… lỗi: ${(e as Error).message}`);
      }
    }
    return { scanned: done, candidates: cands.length };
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
    cur = await analyzeWall(it.pool, mint);
  } catch (e: unknown) {
    log(`watch ${it.symbol} lỗi: ${(e as Error).message}`);
    return;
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
      ? [...state.latest.values()].sort(
          (a, b) =>
            (Date.parse(b.updatedAt || b.at || '') || 0) - (Date.parse(a.updatedAt || a.at || '') || 0) ||
            b.score - a.score
        )
      : [],
    watching: canReadData
      ? [...state.watch.values()].map((w) => ({ ...w, flags: [...w.flags] }))
      : [],
    events: canReadData ? state.events.slice(0, 60) : [],
    recentEvaluations: canReadData ? state.recentEvaluations : [],
  };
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
      `Meteora Wall Radar khởi động · Helius ${conn ? 'bật' : 'chưa cấu hình'} · Supabase ${ENV_CFG.sbUrl && ENV_CFG.sbKey ? 'bật' : 'chưa cấu hình'} · Telegram ${ENV_CFG.tgToken ? 'bật' : 'tắt'}`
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
  } catch (e: unknown) {
    state.lastError = (e as Error).message;
    log('startBackgroundBotwall lỗi:', (e as Error).message);
  }
}
