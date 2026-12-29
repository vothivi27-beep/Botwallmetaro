/**
 * botwall.mjs — Quét "tường xả" (one-sided LP) trên Meteora DLMM cho memecoin Solana,
 * tìm ca còn khoảng trống giá để mua dưới tường, kèm kế hoạch chốt/cắt và theo dõi tường sau khi báo.
 * Đã tối ưu để chạy ổn định trong quota FREE của Helius (1.000.000 credits/tháng, 10 req/s).
 *
 * KHÔNG gửi giao dịch, KHÔNG cần private key. Chỉ đọc dữ liệu công khai:
 *   - GeckoTerminal (free): tìm token mới/trending + danh sách pool theo mint + volume/MC/LP
 *   - Helius RPC: đọc bin của pool Meteora DLMM, supply & quyền mint/freeze, chủ position
 *
 * ──────────────────────────────── ENV (đặt trên Render) ───────────────────────────────
 *  BẮT BUỘC
 *   HELIUS_RPC_URL              https://mainnet.helius-rpc.com/?api-key=XXXX
 *  KHUYẾN NGHỊ
 *   SUPABASE_URL                https://xxxx.supabase.co
 *   SUPABASE_SERVICE_KEY        service_role key (chỉ để ở server, KHÔNG đưa lên GitHub/Worker công khai)
 *   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID   nhận cảnh báo
 *   CHECK_KEY                   khóa để gọi /check và /signals qua header x-key (bỏ trống = tắt 2 endpoint này)
 *  QUOTA HELIUS FREE (1M credits/tháng)
 *   HELIUS_DAILY_CREDIT_BUDGET  mặc định 26000 (~780k credits/tháng, chừa ~22% dự phòng dưới 1M)
 *   RPC_MIN_GAP_MS              mặc định 140 (~7 req/s, dưới ngưỡng 10 req/s của Helius Free)
 *  TÙY CHỌN KHÁC (có mặc định an toàn cho free tier, xem object CFG bên dưới)
 *   GT_BASE_URL, GT_API_KEY, GT_MIN_GAP_MS, SCAN_EVERY_SEC, WATCH_EVERY_SEC, MAX_LOOKUPS_PER_CYCLE,
 *   MIN_LIQ_USD, MIN_MC_USD, MAX_MC_USD, MIN_AGE_MIN, MAX_AGE_MIN, MIN_VOL_H1_USD, MIN_BUY_SELL_H1,
 *   MIN_WALL_PCT, MIN_GAP_PCT, MAX_GAP_PCT, TP_BUFFER_PCT, SL_PCT, MIN_RR, MIN_SCORE, TRACE_OWNER,
 *   REQUIRE_NO_FREEZE, REQUIRE_NO_MINT, REQUIRE_KNOWN_QUOTE ...
 *
 * ──────────────────────────────── SUPABASE: chạy SQL này 1 lần ────────────────────────
 *  create table if not exists wall_signals (
 *    mint text primary key,
 *    symbol text, pool text, status text, score int,
 *    gap_pct numeric, wall_pct numeric, wall_value_quote numeric, quote_symbol text, one_sided boolean,
 *    active_price numeric, front_price numeric, tp_price numeric, sl_price numeric, rr numeric,
 *    owners jsonb, market jsonb, reasons jsonb, fails jsonb,
 *    first_seen timestamptz default now(), updated_at timestamptz default now()
 *  );
 *  create table if not exists wall_events (
 *    id bigserial primary key,
 *    mint text, symbol text, type text, detail jsonb,
 *    created_at timestamptz default now()
 *  );
 *  alter table wall_signals enable row level security;   -- service_role bỏ qua RLS, anon thì không đọc được
 *  alter table wall_events  enable row level security;
 *
 * ──────────────────────────────── RENDER ──────────────────────────────────────────────
 *  Web Service · Runtime Node 20+ · Build: npm install · Start: node botwall.mjs
 *  Health check path: /health
 *  Gói free của Render sẽ "ngủ" khi không có request → dùng Cloudflare Worker cron ping /health.
 *
 * ──────────────────────────────── CLOUDFLARE WORKER (cron mỗi 10 phút) ────────────────
 *  // wrangler.toml:  [triggers] crons = ["*\/10 * * * *"]      (bỏ dấu \ trước /)
 *  export default {
 *    async scheduled(event, env, ctx) {
 *      ctx.waitUntil(fetch(env.RENDER_URL + "/health"));          // RENDER_URL = https://botwall.onrender.com
 *    },
 *    async fetch(req, env) {                                      // (tuỳ chọn) proxy kiểm tra nhanh 1 CA
 *      const mint = new URL(req.url).searchParams.get("mint");
 *      if (!mint) return new Response("thiếu ?mint=", { status: 400 });
 *      return fetch(`${env.RENDER_URL}/check?mint=${mint}`, { headers: { "x-key": env.CHECK_KEY } });
 *    },
 *  };
 *
 * LƯU Ý: điểm số/ngưỡng bên dưới là heuristic để paper-trade và hiệu chỉnh, không phải lời khuyên đầu tư.
 */

import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { Connection, PublicKey } from '@solana/web3.js';

// Bản ESM của SDK Meteora lỗi khi import trực tiếp trên Node (directory import) → nạp bản CommonJS.
const require = createRequire(import.meta.url);
const DlmmPkg = require('@meteora-ag/dlmm');
const DLMM = [DlmmPkg, DlmmPkg?.default, DlmmPkg?.default?.default].find((x) => typeof x?.create === 'function');
if (!DLMM) throw new Error('Không nạp được @meteora-ag/dlmm');

// ───────────────────────────────────── CẤU HÌNH ─────────────────────────────────────
const E = process.env;
const num = (k, d) => (E[k] !== undefined && E[k] !== '' && Number.isFinite(Number(E[k])) ? Number(E[k]) : d);
const bool = (k, d) => (E[k] === undefined || E[k] === '' ? d : ['1', 'true', 'yes', 'on'].includes(String(E[k]).toLowerCase()));

export const CFG = {
  rpc: E.HELIUS_RPC_URL || '',
  port: num('PORT', 8080),

  // Ngân sách Helius Free (1,000,000 credits/tháng, 10 req/s)
  dailyCreditBudget: num('HELIUS_DAILY_CREDIT_BUDGET', 26000), // ~780k/tháng
  rpcMinGapMs: num('RPC_MIN_GAP_MS', 140), // tối đa ~7 req/s để tránh 429

  // GeckoTerminal. Bản public ~30 call/phút → giãn cách 2.3s.
  gtBase: (E.GT_BASE_URL || 'https://api.geckoterminal.com/api/v2').replace(/\/$/, ''),
  gtKey: E.GT_API_KEY || '',
  gtGapMs: num('GT_MIN_GAP_MS', 2300),

  scanEverySec: num('SCAN_EVERY_SEC', 150),
  watchEverySec: num('WATCH_EVERY_SEC', 120),
  watchConcurrency: num('WATCH_CONCURRENCY', 3),
  maxLookups: num('MAX_LOOKUPS_PER_CYCLE', 6), // số mint tối đa tra pool mỗi vòng
  recheckMin: num('RECHECK_MIN', 25),
  poolCacheMin: num('POOL_CACHE_MIN', 30),
  mintCacheMin: num('MINT_CACHE_MIN', 15),

  // Cổng thị trường (lọc rẻ, chạy trước khi tốn RPC)
  minLiqUsd: num('MIN_LIQ_USD', 15000),
  minMcUsd: num('MIN_MC_USD', 60000),
  maxMcUsd: num('MAX_MC_USD', 3000000),
  minAgeMin: num('MIN_AGE_MIN', 10),
  maxAgeMin: num('MAX_AGE_MIN', 1440),
  minVolH1: num('MIN_VOL_H1_USD', 5000),
  minBs: num('MIN_BUY_SELL_H1', 1.0),
  minChg5m: num('MIN_CHG_5M', -8),

  // An toàn token & cổng tường
  requireKnownQuote: bool('REQUIRE_KNOWN_QUOTE', true),
  requireNoFreeze: bool('REQUIRE_NO_FREEZE', true),
  requireNoMint: bool('REQUIRE_NO_MINT', false),
  minWallPct: num('MIN_WALL_PCT', 3), // % supply nằm trong tường
  minGapPct: num('MIN_GAP_PCT', 20), // khoảng trống từ giá hiện tại tới mép tường
  maxGapPct: num('MAX_GAP_PCT', 150),
  frontCumPct: num('FRONT_CUM_PCT', 0.2), // "mép tường" = bin đầu mà lượng token cộng dồn đạt % supply này
  scanRangePct: num('SCAN_RANGE_PCT', 400), // quét bin tới +400% so với giá hiện tại
  maxBins: num('MAX_BINS', 1000),
  oneSidedRatio: num('ONE_SIDED_RATIO', 0.05), // bên mua (quote) < 5% giá trị tường ⇒ pool 1 phía

  // Kế hoạch lệnh (dùng để paper-trade, chỉnh theo dữ liệu)
  tpBufferPct: num('TP_BUFFER_PCT', 3), // chốt thấp hơn mép tường 3%
  slPct: num('SL_PCT', 12),
  minRr: num('MIN_RR', 1.5),
  minScore: num('MIN_SCORE', 65),

  // Theo dõi sau khi báo
  nearFrontPct: num('NEAR_FRONT_PCT', 4),
  watchTtlMin: num('WATCH_TTL_MIN', 180),
  watchMax: num('WATCH_MAX', 15),
  alertCooldownMin: num('ALERT_COOLDOWN_MIN', 60),
  traceOwner: bool('TRACE_OWNER', true),

  // Nơi ghi/báo
  sbUrl: (E.SUPABASE_URL || '').replace(/\/$/, ''),
  sbKey: E.SUPABASE_SERVICE_KEY || '',
  tgToken: E.TELEGRAM_BOT_TOKEN || '',
  tgChat: E.TELEGRAM_CHAT_ID || '',
  checkKey: E.CHECK_KEY || '',
};

const WSOL = 'So11111111111111111111111111111111111111112';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const USDT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';
const DLMM_PROGRAM = 'LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo';
const QUOTES = { [WSOL]: { sym: 'SOL', dec: 9 }, [USDC]: { sym: 'USDC', dec: 6 }, [USDT]: { sym: 'USDT', dec: 6 } };

// ───────────────────────────────────── TIỆN ÍCH ─────────────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString(), ...a);
const n = (v) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const fmtUsd = (v) => (v == null || !Number.isFinite(v) ? '?' : v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}K` : `$${v.toFixed(0)}`);
const sig = (x, d = 8) => (Number.isFinite(x) ? Number(x.toPrecision(d)) : null);

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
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

async function withRetry(fn, label = '', tries = 4) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      const m = String(e?.message || e);
      const transient = /429|rate limit|too many|timeout|timed out|ETIMEDOUT|ECONNRESET|fetch failed|502|503|504/i.test(m);
      if (!transient || i === tries - 1) break;
      await sleep(1000 * 2 ** i);
    }
  }
  if (label) last.message = `[${label}] ${last.message}`;
  throw last;
}

async function fetchJson(url, opts = {}, timeoutMs = 15000) {
  const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status} ${url.slice(0, 90)}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// ─────────────────────────────── GECKOTERMINAL (free) ───────────────────────────────
let gtNext = 0;
async function gt(path) {
  for (let i = 0; i < 4; i++) {
    const slot = Math.max(Date.now(), gtNext);
    gtNext = slot + CFG.gtGapMs;
    if (slot > Date.now()) await sleep(slot - Date.now());
    const headers = { accept: 'application/json;version=20230302' };
    if (CFG.gtKey) headers['x-cg-demo-api-key'] = CFG.gtKey;
    try {
      return await fetchJson(CFG.gtBase + path, { headers });
    } catch (e) {
      if (e.status === 429 || (e.status >= 500 && e.status < 600)) {
        gtNext = Date.now() + 6000 * (i + 1);
        continue;
      }
      throw e;
    }
  }
  throw new Error('GeckoTerminal quá tải: ' + path);
}

function parseGtPool(p) {
  const a = p?.attributes || {};
  const rel = p?.relationships || {};
  const id = (x) => String(x?.data?.id || '').replace(/^solana_/, '');
  const tx = (k) => ({ buys: n(a.transactions?.[k]?.buys), sells: n(a.transactions?.[k]?.sells), buyers: n(a.transactions?.[k]?.buyers), sellers: n(a.transactions?.[k]?.sellers) });
  return {
    address: a.address,
    name: a.name || '',
    dex: String(rel.dex?.data?.id || ''),
    baseMint: id(rel.base_token),
    quoteMint: id(rel.quote_token),
    createdAt: a.pool_created_at ? Date.parse(a.pool_created_at) : null,
    liqUsd: n(a.reserve_in_usd),
    mc: n(a.market_cap_usd) || n(a.fdv_usd),
    priceUsd: n(a.base_token_price_usd),
    vol: { m5: n(a.volume_usd?.m5), h1: n(a.volume_usd?.h1), h24: n(a.volume_usd?.h24) },
    chg: { m5: n(a.price_change_percentage?.m5), h1: n(a.price_change_percentage?.h1), h24: n(a.price_change_percentage?.h24) },
    tx: { m5: tx('m5'), h1: tx('h1') },
  };
}

const STABLES = new Set([WSOL, USDC, USDT]);
const memeMintOf = (p) => (p.baseMint && !STABLES.has(p.baseMint) ? p.baseMint : p.quoteMint && !STABLES.has(p.quoteMint) ? p.quoteMint : null);

// ───────────────────────────────────── TRẠNG THÁI & QUOTA ─────────────────────────────
const utcDay = () => new Date().toISOString().slice(0, 10);
const utcMonth = () => new Date().toISOString().slice(0, 7);

const state = {
  seen: new Map(), // mint -> ts đã kiểm
  seenPools: new Set(), // pool Meteora đã thấy từ feed
  alerted: new Map(), // mint -> ts đã báo
  watch: new Map(), // mint -> item theo dõi
  latest: new Map(), // mint -> kết quả mới nhất (SIGNAL/WATCH)
  mintCache: new Map(), // mint -> { raw, decimals, mintAuthority, freezeAuthority, at }
  poolCache: new Map(), // poolAddr -> { pool, at }
  lastScan: null,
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

function creditRatio() {
  rolloverCredits();
  return CFG.dailyCreditBudget > 0 ? state.credits.today / CFG.dailyCreditBudget : 0;
}
const isThrottled = () => creditRatio() >= 0.75;
const isBudgetExhausted = () => creditRatio() >= 1.0;

// Đo chính xác mọi RPC call đi qua Helius (kể cả call nội bộ của SDK Meteora/Anchor)
let rpcNext = 0;
async function meteredHeliusFetch(url, init = {}) {
  const slot = Math.max(Date.now(), rpcNext);
  rpcNext = slot + CFG.rpcMinGapMs;
  if (slot > Date.now()) await sleep(slot - Date.now());

  rolloverCredits();
  let cost = 1;
  let gpaCount = 0;
  let callCount = 1;
  try {
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : null;
    const items = Array.isArray(body) ? body : body ? [body] : [];
    if (items.length) {
      callCount = items.length;
      cost = 0;
      for (const req of items) {
        if (req?.method === 'getProgramAccounts') {
          cost += 10; // Helius tính 10 credits cho legacy getProgramAccounts
          gpaCount++;
        } else {
          cost += 1;
        }
      }
    }
  } catch {
    cost = 1;
  }

  state.credits.today += cost;
  state.credits.month += cost;
  state.credits.rpcCallsToday += callCount;
  state.credits.gpaToday += gpaCount;

  return fetch(url, { ...init, signal: init.signal || AbortSignal.timeout(15000) });
}

// ─────────────────────────────────── RPC / SOLANA ───────────────────────────────────
const conn = CFG.rpc ? new Connection(CFG.rpc, { commitment: 'confirmed', fetch: meteredHeliusFetch }) : null;

function pruneMap(map, maxSize, ttlMs, tsOf) {
  const now = Date.now();
  if (ttlMs) {
    for (const [k, v] of map) {
      if (now - tsOf(v) > ttlMs) map.delete(k);
    }
  }
  while (map.size > maxSize) {
    map.delete(map.keys().next().value);
  }
}

function pruneState() {
  pruneMap(state.seen, 2000, 6 * 3600000, (ts) => ts);
  pruneMap(state.alerted, 1000, 24 * 3600000, (ts) => ts);
  pruneMap(state.latest, 300, 12 * 3600000, (r) => Date.parse(r.at || 0) || 0);
  pruneMap(state.mintCache, 500, CFG.mintCacheMin * 60000, (v) => v.at);
  pruneMap(state.poolCache, 80, CFG.poolCacheMin * 60000, (v) => v.at);
  while (state.seenPools.size > 3000) state.seenPools.delete(state.seenPools.values().next().value);
}

// 1 credit duy nhất: lấy supply, decimals, mintAuthority, freezeAuthority
async function getMintMeta(mint) {
  const cached = state.mintCache.get(mint);
  if (cached && Date.now() - cached.at < CFG.mintCacheMin * 60000) return cached;

  const r = await withRetry(() => conn.getParsedAccountInfo(new PublicKey(mint)), 'getMintMeta');
  const info = r?.value?.data?.parsed?.info;
  let meta;
  if (info && info.supply != null && info.decimals != null) {
    meta = {
      raw: BigInt(info.supply),
      decimals: Number(info.decimals),
      mintAuthority: info.mintAuthority || null,
      freezeAuthority: info.freezeAuthority || null,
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

async function getPoolInstance(poolAddr) {
  const cached = state.poolCache.get(poolAddr);
  if (cached && Date.now() - cached.at < CFG.poolCacheMin * 60000) {
    if (typeof cached.pool.refetchStates === 'function') {
      try {
        await withRetry(() => cached.pool.refetchStates(), 'refetchStates');
        return cached.pool;
      } catch (e) {
        log(`refetchStates ${poolAddr.slice(0, 6)}… fallback create: ${e.message}`);
      }
    }
  }
  const pool = await withRetry(() => DLMM.create(conn, new PublicKey(poolAddr)), 'DLMM.create');
  state.poolCache.set(poolAddr, { pool, at: Date.now() });
  return pool;
}

async function filterDlmmPools(addresses) {
  if (!addresses.length) return [];
  const infos = await withRetry(() => conn.getMultipleAccountsInfo(addresses.map((a) => new PublicKey(a))), 'getMultipleAccountsInfo');
  return addresses.filter((_, i) => infos[i]?.owner?.toBase58() === DLMM_PROGRAM);
}

// ──────────────────────────── LÕI PHÂN TÍCH TƯỜNG (thuần) ────────────────────────────
/**
 * bins: [{binId, xAmount(BN), yAmount(BN)}] — memeIsX cho biết memecoin là token X hay Y của pool.
 * Quy ước DLMM: bin trên giá active chỉ có X, bin dưới giá active chỉ có Y.
 *  - memecoin = X → tường nằm ở binId > activeId (giá memecoin tăng khi binId tăng)
 *  - memecoin = Y → tường nằm ở binId < activeId (giá memecoin theo quote tăng khi binId giảm)
 */
export function computeWall({ bins, activeId, binStep, memeIsX, supplyRaw, memeDec, quoteDec, activePriceQuote, frontCumPct }) {
  const stepF = 1 + binStep / 10000;
  const wall = [];
  let bidQuoteRaw = 0n;
  for (const b of bins) {
    const id = b.binId;
    const meme = BigInt((memeIsX ? b.xAmount : b.yAmount).toString());
    const quote = BigInt((memeIsX ? b.yAmount : b.xAmount).toString());
    const onWallSide = memeIsX ? id > activeId : id < activeId;
    const onBidSide = memeIsX ? id < activeId : id > activeId;
    if (onWallSide && meme > 0n) wall.push({ id, ratio: Math.pow(stepF, memeIsX ? id - activeId : activeId - id), meme });
    else if (onBidSide && quote > 0n) bidQuoteRaw += quote;
  }
  wall.sort((a, b) => a.ratio - b.ratio);

  const wallRaw = wall.reduce((s, b) => s + b.meme, 0n);
  const wallPct = supplyRaw > 0n ? Number((wallRaw * 1000000n) / supplyRaw) / 10000 : 0;

  // Mép tường: bin thấp nhất mà lượng cộng dồn đạt ngưỡng (bỏ qua "bụi" token đặt gần giá để đánh lừa)
  const thr = (supplyRaw * BigInt(Math.max(1, Math.round(frontCumPct * 10000)))) / 1000000n;
  let cum = 0n;
  let front = null;
  for (const b of wall) {
    cum += b.meme;
    if (cum >= thr) {
      front = b;
      break;
    }
  }

  const memeUi = (raw) => Number(raw) / 10 ** memeDec;
  const wallValueQuote = Number.isFinite(activePriceQuote) ? wall.reduce((s, b) => s + memeUi(b.meme) * activePriceQuote * b.ratio, 0) : null;
  const bidQuote = quoteDec != null ? Number(bidQuoteRaw) / 10 ** quoteDec : null;
  const oneSided = bidQuote != null && wallValueQuote > 0 ? bidQuote / wallValueQuote : null;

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
  };
}

async function traceOwners(pool, idLo, idHi) {
  try {
    const accs = await Promise.race([
      pool.program.account.positionV2.all([{ memcmp: { offset: 8, bytes: pool.pubkey.toBase58() } }]),
      new Promise((_, rej) => setTimeout(() => rej(new Error('traceOwners timeout')), 8000)),
    ]);
    const by = new Map();
    for (const { account: a } of accs) {
      if (idLo == null || a.upperBinId < idLo || a.lowerBinId > idHi) continue;
      const o = a.owner.toBase58();
      const cur = by.get(o) || { owner: o, positions: 0 };
      cur.positions++;
      by.set(o, cur);
    }
    return [...by.values()].slice(0, 5);
  } catch (e) {
    log('traceOwners lỗi:', e.message);
    return null;
  }
}

async function analyzeWall(poolAddr, mint, { keepPool = false } = {}) {
  const pool = await getPoolInstance(poolAddr);
  const lb = pool.lbPair;
  const xMint = lb.tokenXMint.toBase58();
  const yMint = lb.tokenYMint.toBase58();
  const memeIsX = xMint === mint;
  if (!memeIsX && yMint !== mint) return null;
  const quoteMint = memeIsX ? yMint : xMint;
  const quote = QUOTES[quoteMint] || null;
  const binStep = Number(lb.binStep);
  const stepF = 1 + binStep / 10000;

  const active = await withRetry(() => pool.getActiveBin(), 'getActiveBin');
  const activeId = active.binId;
  const px = Number(active.pricePerToken);
  const activePrice = memeIsX ? px : px > 0 ? 1 / px : NaN;

  const mintMeta = await getMintMeta(mint);
  const nUp = Math.min(CFG.maxBins, Math.ceil(Math.log(1 + CFG.scanRangePct / 100) / Math.log(stepF)));
  const coveredPct = (Math.pow(stepF, nUp) - 1) * 100;
  const scanIncomplete = coveredPct < CFG.minGapPct;

  const lo = memeIsX ? activeId - 70 : activeId - nUp;
  const hi = memeIsX ? activeId + nUp : activeId + 70;
  const r = await withRetry(() => pool.getBinsBetweenLowerAndUpperBound(lo, hi), 'getBins');
  const bins = Array.isArray(r) ? r : r?.bins ?? [];

  const w = computeWall({
    bins,
    activeId,
    binStep,
    memeIsX,
    supplyRaw: mintMeta.raw,
    memeDec: mintMeta.decimals,
    quoteDec: quote?.dec ?? null,
    activePriceQuote: activePrice,
    frontCumPct: CFG.frontCumPct,
  });

  return {
    pool: poolAddr,
    memeIsX,
    quoteSymbol: quote?.sym || null,
    binStep,
    activeId,
    activePrice: sig(activePrice),
    frontPrice: w.frontRatio ? sig(activePrice * w.frontRatio) : null,
    oneSided: w.bidRatio == null ? null : w.bidRatio < CFG.oneSidedRatio,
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

// ───────────────────────────── CHẤM ĐIỂM & KẾ HOẠCH (thuần) ──────────────────────────
export function decide(market, wall, cfg = CFG) {
  const fails = [];
  const reasons = [];
  const need = (ok, msg) => {
    if (!ok) fails.push(msg);
    return ok;
  };

  need(market.liqUsd >= cfg.minLiqUsd, `LP thấp (${fmtUsd(market.liqUsd)})`);
  need(market.mc >= cfg.minMcUsd && market.mc <= cfg.maxMcUsd, `MC ngoài khoảng (${fmtUsd(market.mc)})`);
  if (market.ageMin != null) need(market.ageMin >= cfg.minAgeMin && market.ageMin <= cfg.maxAgeMin, `tuổi ${Math.round(market.ageMin)}p ngoài khoảng`);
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
  if (wall.scanIncomplete) fails.push(`binStep ${wall.binStep} quá nhỏ, vùng quét chỉ tới +${wall.coveredPct?.toFixed(1)}%`);
  if (wall.gapPct == null) {
    fails.push('không có tường đáng kể');
    return { status: 'SKIP', score: 0, fails, reasons, plan: null };
  }

  need(wall.wallPct >= cfg.minWallPct, `tường nhỏ (${wall.wallPct.toFixed(1)}% supply)`);
  if (cfg.requireKnownQuote) {
    need(wall.oneSided === true, wall.oneSided == null ? 'quote không thuộc SOL/USDC/USDT' : 'pool có thanh khoản bên mua, không phải tường thuần');
  } else {
    need(wall.oneSided !== false, 'pool có thanh khoản bên mua, không phải tường thuần');
  }
  need(wall.gapPct >= cfg.minGapPct, `mép tường quá gần (+${wall.gapPct.toFixed(0)}%)`);
  need(wall.gapPct <= cfg.maxGapPct, `mép tường quá xa (+${wall.gapPct.toFixed(0)}%)`);

  const tpRatio = wall.frontRatio * (1 - cfg.tpBufferPct / 100);
  const tpPct = (tpRatio - 1) * 100;
  const plan = {
    entryRef: wall.activePrice,
    tpPrice: sig(wall.activePrice * tpRatio),
    slPrice: sig(wall.activePrice * (1 - cfg.slPct / 100)),
    tpPct: sig(tpPct, 4),
    slPct: cfg.slPct,
    rr: sig(tpPct / cfg.slPct, 4),
  };
  need(plan.rr >= cfg.minRr, `RR ${plan.rr} thấp`);

  let score = 40;
  const add = (pts, why) => {
    score += pts;
    if (why) reasons.push(why);
  };
  add(Math.min(20, wall.gapPct / 4), `khoảng trống +${wall.gapPct.toFixed(0)}%`);
  add(Math.min(15, Math.max(0, (plan.rr - 1) * 10)), `RR ${plan.rr}`);
  add(Math.min(15, Math.max(0, (market.bs - 1) * 15)), `B/S ${market.bs.toFixed(2)}`);
  if (market.buyers1h >= 50) add(5, `${market.buyers1h} người mua 1h`);
  if (wall.wallPct >= 3 && wall.wallPct <= 30) add(5, `tường ${wall.wallPct.toFixed(1)}% supply`);
  else if (wall.wallPct > 30) add(-5, `tường rất lớn ${wall.wallPct.toFixed(0)}%`);
  if (wall.oneSided === true) add(5, 'pool 1 phía');
  if (market.ageMin != null && market.ageMin >= 15 && market.ageMin <= 360) add(5, 'tuổi 15p–6h');
  if (wall.authorities?.mintRevoked && wall.authorities?.freezeRevoked) add(3, 'đã revoke mint & freeze');
  else if (wall.authorities && !wall.authorities.mintRevoked) add(-10, 'còn quyền mintAuthority');
  if (wall.owners?.length === 1) reasons.push('1 ví chủ (tập trung)');
  score = Math.max(0, Math.min(100, Math.round(score)));

  const status = fails.length === 0 ? (score >= cfg.minScore ? 'SIGNAL' : 'WATCH') : 'SKIP';
  return { status, score, fails, reasons, plan };
}

// ───────────────────────────────────── SUPABASE / TELEGRAM ────────────────────────────
async function sb(method, path, body, headers = {}) {
  if (!CFG.sbUrl || !CFG.sbKey) return null;
  const res = await fetch(`${CFG.sbUrl}/rest/v1/${path}`, {
    method,
    headers: { apikey: CFG.sbKey, authorization: `Bearer ${CFG.sbKey}`, 'content-type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 200)}`);
  if (res.status === 204 || headers.Prefer?.includes('return=minimal')) return null;
  const txt = await res.text();
  return txt ? JSON.parse(txt) : null;
}

async function saveSignal(r) {
  const w = r.wall || {};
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
    market: r.market,
    reasons: r.reasons,
    fails: r.fails,
    updated_at: new Date().toISOString(),
  };
  await sb('POST', 'wall_signals?on_conflict=mint', row, { Prefer: 'resolution=merge-duplicates,return=minimal' });
}

async function updateSignalStatus(mint, status) {
  if (!CFG.sbUrl || !CFG.sbKey) return;
  try {
    await sb('PATCH', `wall_signals?mint=eq.${encodeURIComponent(mint)}`, { status, updated_at: new Date().toISOString() }, { Prefer: 'return=minimal' });
  } catch (e) {
    log('updateSignalStatus lỗi:', e.message);
  }
}

async function saveEvent(mint, symbol, type, detail) {
  await sb('POST', 'wall_events', { mint, symbol, type, detail }, { Prefer: 'return=minimal' });
}

async function hydrateFromSupabase() {
  if (!CFG.sbUrl || !CFG.sbKey) return;
  try {
    const cutoff = new Date(Date.now() - CFG.watchTtlMin * 60000).toISOString();
    const rows = await sb(
      'GET',
      `wall_signals?status=eq.SIGNAL&updated_at=gte.${encodeURIComponent(cutoff)}&order=updated_at.desc&limit=${CFG.watchMax}`
    );
    if (!Array.isArray(rows)) return;
    for (const row of rows) {
      if (!row.mint || !row.pool || !row.active_price || !row.sl_price) continue;
      const since = Date.parse(row.updated_at || row.first_seen || Date.now());
      state.alerted.set(row.mint, since);
      const tpPct = row.tp_price && row.active_price > 0 ? ((row.tp_price / row.active_price) - 1) * 100 : 15;
      state.watch.set(row.mint, {
        mint: row.mint,
        symbol: row.symbol || row.mint.slice(0, 6),
        pool: row.pool,
        since,
        entryPrice: Number(row.active_price),
        slPrice: Number(row.sl_price),
        tpPct,
        wallPct0: Number(row.wall_pct || 0),
        flags: new Set(),
      });
    }
    if (state.watch.size) log(`Khôi phục ${state.watch.size} kèo đang theo dõi từ Supabase`);
  } catch (e) {
    log('hydrateFromSupabase lỗi:', e.message);
  }
}

async function tg(text) {
  if (!CFG.tgToken || !CFG.tgChat) return;
  try {
    await fetchJson(`https://api.telegram.org/bot${CFG.tgToken}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: CFG.tgChat, text, parse_mode: 'HTML', disable_web_page_preview: true }),
    });
  } catch (e) {
    log('Telegram lỗi:', e.message);
  }
}

const linksOf = (mint, pool) =>
  `<a href="https://www.geckoterminal.com/solana/pools/${pool}">Chart</a> · <a href="https://dexscreener.com/solana/${mint}">DexS</a> · <a href="https://app.bubblemaps.io/sol/token/${mint}">Bubblemaps</a> · <a href="https://rugcheck.xyz/tokens/${mint}">RugCheck</a>\n<code>${mint}</code>`;

function signalMsg(r) {
  const w = r.wall;
  const p = r.plan;
  const m = r.market;
  const q = w.quoteSymbol || 'quote';
  const owners = w.owners == null ? '? ví chủ' : `${w.owners.length} ví chủ`;
  return [
    `🧱 <b>WALL SIGNAL</b> $${esc(r.symbol)} · điểm <b>${r.score}</b>`,
    `Tới mép tường: <b>+${w.gapPct.toFixed(0)}%</b> · chốt gợi ý +${p.tpPct}% · SL −${p.slPct}% · RR ${p.rr}`,
    `Tường: ${w.wallPct.toFixed(1)}% supply${w.wallValueQuote != null ? ` (~${w.wallValueQuote.toFixed(1)} ${q})` : ''} · ${w.oneSided ? 'pool 1 phía' : 'chưa rõ 1 phía'} · ${owners}`,
    `MC ${fmtUsd(m.mc)} · LP ${fmtUsd(m.liqUsd)} · tuổi ${m.ageMin != null ? Math.round(m.ageMin) + 'p' : '?'} · B/S 1h ${m.bs.toFixed(2)}`,
    r.reasons.length ? `Lý do: ${esc(r.reasons.join(' · '))}` : '',
    linksOf(r.mint, w.pool),
  ]
    .filter(Boolean)
    .join('\n');
}

// ───────────────────────────────────── ĐÁNH GIÁ 1 MINT ────────────────────────────────
async function evaluateMint(mint, { force = false } = {}) {
  const res = await gt(`/networks/solana/tokens/${mint}/pools?page=1`);
  const pools = (res?.data ?? []).map(parseGtPool).filter((p) => p.address);
  const mine = pools.filter((p) => p.baseMint === mint);
  const main = [...mine].sort((a, b) => b.vol.h24 - a.vol.h24)[0];
  if (!main) return { mint, status: 'SKIP', reason: 'không có pool phù hợp' };

  const created = pools.map((p) => p.createdAt).filter(Boolean);
  const ageMin = created.length ? (Date.now() - Math.min(...created)) / 60000 : null;
  const h1 = main.tx.h1;
  const market = {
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

  // Lọc rẻ trước khi tốn RPC
  if (!force) {
    const quick = decide(
      market,
      { gapPct: 0, frontRatio: 1, wallPct: 99, oneSided: true, activePrice: 1, scanIncomplete: false },
      { ...CFG, minGapPct: -1e9, maxGapPct: 1e9, minRr: -1e9 }
    );
    const marketFails = quick.fails.filter((f) => /LP|MC|tuổi|volume|B\/S|giá 5p/.test(f));
    if (marketFails.length) return { mint, symbol, status: 'SKIP', reason: marketFails.join('; '), market };
  }

  const cand = pools.filter((p) => /meteora/i.test(p.dex)).map((p) => p.address);
  cand.forEach((a) => state.seenPools.add(a));
  if (!cand.length) return { mint, symbol, status: 'SKIP', reason: 'chưa có pool Meteora', market };

  const dlmmPools = (await filterDlmmPools(cand)).slice(0, 2);
  if (!dlmmPools.length) return { mint, symbol, status: 'SKIP', reason: 'chưa có pool Meteora DLMM', market };

  // Chọn pool tốt nhất theo cùng đơn vị (ưu tiên 1 phía + có mép tường + % supply lớn nhất)
  const rankPool = (w) => (w.oneSided === true ? 1e6 : 0) + (w.gapPct != null ? 1e3 : 0) + (w.wallPct || 0);
  let best = null;
  for (const addr of dlmmPools) {
    try {
      const w = await analyzeWall(addr, mint, { keepPool: true });
      if (w && (!best || rankPool(w) > rankPool(best))) best = w;
    } catch (e) {
      log(`analyzeWall ${addr.slice(0, 6)}… lỗi: ${e.message}`);
    }
  }
  if (!best) return { mint, symbol, status: 'SKIP', reason: 'không đọc được bin', market };

  let d = decide(market, best);
  // Chỉ truy chủ ví khi đạt SIGNAL (tiết kiệm 10 credits/lần của getProgramAccounts) và còn quota
  if (d.status === 'SIGNAL' && CFG.traceOwner && !isThrottled() && best._pool && best.wallPct > 0) {
    best.owners = await traceOwners(best._pool, best.wallIdLo, best.wallIdHi);
    d = decide(market, best);
  }
  delete best._pool;

  return { mint, symbol, ...d, market, wall: best, at: new Date().toISOString() };
}

// ───────────────────────────────────── PHÁT HIỆN CA ───────────────────────────────────
async function discover() {
  const feeds = isThrottled()
    ? ['/networks/solana/new_pools?page=1', '/networks/solana/trending_pools?page=1']
    : ['/networks/solana/new_pools?page=1', '/networks/solana/new_pools?page=2', '/networks/solana/trending_pools?page=1'];
  const cands = new Map();
  for (const f of feeds) {
    let data;
    try {
      data = (await gt(f))?.data ?? [];
    } catch (e) {
      log(`feed ${f} lỗi: ${e.message}`);
      continue;
    }
    for (const raw of data) {
      const p = parseGtPool(raw);
      const mint = memeMintOf(p);
      if (!mint || !p.address) continue;
      const direct = /meteora/i.test(p.dex);
      const isNewPool = direct && !state.seenPools.has(p.address);
      if (direct) state.seenPools.add(p.address);
      if (!direct) {
        const age = p.createdAt ? (Date.now() - p.createdAt) / 60000 : null;
        if (p.liqUsd < CFG.minLiqUsd) continue;
        if (p.mc && (p.mc < CFG.minMcUsd || p.mc > CFG.maxMcUsd)) continue;
        if (age != null && (age < CFG.minAgeMin || age > CFG.maxAgeMin)) continue;
      }
      const prev = cands.get(mint) || { mint, direct: false, isNewPool: false, vol1h: 0 };
      prev.direct ||= direct;
      prev.isNewPool ||= isNewPool;
      prev.vol1h = Math.max(prev.vol1h, p.vol.h1);
      cands.set(mint, prev);
    }
  }
  const now = Date.now();
  return [...cands.values()]
    .filter((c) => c.isNewPool || now - (state.seen.get(c.mint) || 0) > CFG.recheckMin * 60000)
    .sort((a, b) => Number(b.isNewPool) - Number(a.isNewPool) || Number(b.direct) - Number(a.direct) || b.vol1h - a.vol1h);
}

async function publish(r) {
  if (r.status === 'SKIP') return;
  state.latest.set(r.mint, r);
  try {
    await saveSignal(r);
  } catch (e) {
    log('saveSignal lỗi:', e.message);
  }
  if (r.status !== 'SIGNAL') return;

  const last = state.alerted.get(r.mint) || 0;
  if (Date.now() - last < CFG.alertCooldownMin * 60000) return;
  state.alerted.set(r.mint, Date.now());
  state.stats.signals++;
  log(`SIGNAL ${r.symbol} điểm ${r.score} gap +${r.wall.gapPct.toFixed(0)}% tường ${r.wall.wallPct.toFixed(1)}%`);

  if (state.watch.size >= CFG.watchMax) state.watch.delete(state.watch.keys().next().value);
  state.watch.set(r.mint, {
    mint: r.mint,
    symbol: r.symbol,
    pool: r.wall.pool,
    since: Date.now(),
    entryPrice: r.wall.activePrice,
    slPrice: r.plan.slPrice,
    tpPct: r.plan.tpPct,
    wallPct0: r.wall.wallPct,
    flags: new Set(),
  });
  await Promise.allSettled([
    saveEvent(r.mint, r.symbol, 'SIGNAL', { score: r.score, plan: r.plan, gapPct: r.wall.gapPct, wallPct: r.wall.wallPct }),
    tg(signalMsg(r)),
  ]);
}

async function scanCycle() {
  pruneState();
  if (isBudgetExhausted()) {
    log(`scan tạm dừng: đã dùng ${state.credits.today}/${CFG.dailyCreditBudget} credits hôm nay`);
    return;
  }
  state.stats.scans++;
  const cands = await discover();
  state.lastScan = new Date().toISOString();
  const cap = isThrottled() ? Math.max(2, Math.floor(CFG.maxLookups / 2)) : CFG.maxLookups;
  log(`scan: ${cands.length} ứng viên (tối đa ${cap} · credits ${state.credits.today}/${CFG.dailyCreditBudget})`);

  let done = 0;
  for (const c of cands) {
    if (done >= cap || isBudgetExhausted()) break;
    done++;
    state.stats.lookups++;
    try {
      const r = await evaluateMint(c.mint);
      state.seen.set(c.mint, Date.now());
      await publish(r);
    } catch (e) {
      state.stats.errors++;
      log(`evaluate ${c.mint.slice(0, 6)}… lỗi: ${e.message}`);
    }
  }
}

// ───────────────────────────────── THEO DÕI SAU KHI BÁO ───────────────────────────────
async function watchEvent(it, type, detail, notify, text, finalStatus = null) {
  log(`EVENT ${type} ${it.symbol}`);
  await Promise.allSettled([
    saveEvent(it.mint, it.symbol, type, detail),
    finalStatus ? updateSignalStatus(it.mint, finalStatus) : null,
    notify ? tg(`${text}\n${linksOf(it.mint, it.pool)}`) : null,
  ]);
}

async function checkWatchedItem([mint, it]) {
  const now = Date.now();
  if (now - it.since > CFG.watchTtlMin * 60000) {
    state.watch.delete(mint);
    await watchEvent(it, 'EXPIRED', {}, false, null, 'EXPIRED');
    return;
  }
  let cur;
  try {
    cur = await analyzeWall(it.pool, mint);
  } catch (e) {
    log(`watch ${it.symbol} lỗi: ${e.message}`);
    return;
  }
  if (!cur || cur.wallPct < it.wallPct0 * 0.5) {
    const rose = cur && cur.activePrice != null && cur.activePrice > it.entryPrice * (1 + (it.tpPct / 100) * 0.5);
    state.watch.delete(mint);
    if (rose) {
      await watchEvent(it, 'WALL_EATEN', { wallPct: cur?.wallPct }, true, `✅ <b>$${esc(it.symbol)}</b>: giá đã ăn vào tường (tường còn ${cur.wallPct.toFixed(1)}% supply) → vùng chốt lời.`, 'WALL_EATEN');
    } else {
      await watchEvent(it, 'WALL_PULLED', { wallPct: cur?.wallPct ?? 0 }, true, `⚠️ <b>$${esc(it.symbol)}</b>: tường đã bị rút/giảm mạnh (còn ${(cur?.wallPct ?? 0).toFixed(1)}% supply) → mất cơ sở chốt, cân nhắc thoát.`, 'WALL_PULLED');
    }
    return;
  }
  if (cur.activePrice != null && cur.activePrice <= it.slPrice && !it.flags.has('SL')) {
    it.flags.add('SL');
    state.watch.delete(mint);
    await watchEvent(it, 'STOP_ZONE', { price: cur.activePrice }, true, `🛑 <b>$${esc(it.symbol)}</b>: giá chạm vùng SL (${it.slPrice}).`, 'STOP_ZONE');
    return;
  }
  if (cur.gapPct != null && cur.gapPct <= CFG.nearFrontPct && !it.flags.has('NEAR')) {
    it.flags.add('NEAR');
    await watchEvent(it, 'NEAR_FRONT', { gapPct: cur.gapPct }, true, `🎯 <b>$${esc(it.symbol)}</b>: giá cách mép tường chỉ ${cur.gapPct.toFixed(1)}% → vùng chốt lời, đừng ôm vào tường.`);
  }
}

async function watchCycle() {
  if (!state.watch.size || isBudgetExhausted()) return;
  await mapLimit([...state.watch], CFG.watchConcurrency, checkWatchedItem);
}

// ───────────────────────────────────── HTTP SERVER ────────────────────────────────────
function startServer() {
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://localhost');
    const send = (code, obj) => {
      res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(obj));
    };
    const authed = Boolean(CFG.checkKey && req.headers['x-key'] === CFG.checkKey);
    try {
      if (u.pathname === '/' || u.pathname === '/health') {
        rolloverCredits();
        return send(200, {
          ok: true,
          uptimeSec: Math.round(process.uptime()),
          lastScan: state.lastScan,
          watching: state.watch.size,
          stats: state.stats,
          credits: {
            ...state.credits,
            dailyBudget: CFG.dailyCreditBudget,
            throttled: isThrottled(),
            exhausted: isBudgetExhausted(),
          },
        });
      }
      if (u.pathname === '/check') {
        if (!authed) return send(401, { error: 'cần header x-key hợp lệ' });
        const mint = u.searchParams.get('mint') || '';
        if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) return send(400, { error: 'mint không hợp lệ' });
        const r = await evaluateMint(mint, { force: true });
        return send(200, r);
      }
      if (u.pathname === '/signals') {
        if (!authed) return send(401, { error: 'cần header x-key hợp lệ' });
        return send(200, {
          signals: [...state.latest.values()].sort((a, b) => b.score - a.score),
          watching: [...state.watch.values()].map((w) => ({ ...w, flags: [...w.flags] })),
        });
      }
      return send(404, { error: 'not found' });
    } catch (e) {
      return send(500, { error: e.message });
    }
  });
  server.listen(CFG.port, '0.0.0.0', () => log(`HTTP :${CFG.port}  (/health, /check, /signals)`));
  return server;
}

async function loop(fn, getEverySec, name) {
  for (;;) {
    const t = Date.now();
    try {
      await fn();
    } catch (e) {
      state.stats.errors++;
      log(`${name} lỗi: ${e.message}`);
    }
    const everySec = typeof getEverySec === 'function' ? getEverySec() : getEverySec;
    await sleep(Math.max(5000, everySec * 1000 - (Date.now() - t)));
  }
}

async function main() {
  if (!CFG.rpc) {
    console.error('Thiếu HELIUS_RPC_URL');
    process.exit(1);
  }
  log(
    `botwall khởi động · scan ${CFG.scanEverySec}s · watch ${CFG.watchEverySec}s · budget ${CFG.dailyCreditBudget} cr/ngày · Supabase ${CFG.sbUrl ? 'bật' : 'tắt'} · Telegram ${CFG.tgToken ? 'bật' : 'tắt'}`
  );
  await hydrateFromSupabase();
  const server = startServer();
  process.on('unhandledRejection', (e) => log('unhandledRejection:', e?.message || e));
  process.on('SIGTERM', () => {
    log('SIGTERM → tắt');
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
  loop(scanCycle, () => (isThrottled() ? CFG.scanEverySec * 2 : CFG.scanEverySec), 'scan');
  setTimeout(
    () =>
      loop(
        watchCycle,
        () => {
          const base = state.watch.size > 8 ? Math.round(CFG.watchEverySec * 1.5) : CFG.watchEverySec;
          return isThrottled() ? base * 2 : base;
        },
        'watch'
      ),
    15000
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
