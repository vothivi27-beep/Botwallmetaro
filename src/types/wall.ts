export type SignalStatus =
  | 'SIGNAL'
  | 'WATCH'
  | 'SKIP'
  | 'WALL_EATEN'
  | 'WALL_PULLED'
  | 'STOP_ZONE'
  | 'TIME_STOP'
  | 'EXPIRED';

export interface DexPaidTags {
  dexPaid?: boolean;
  dexAd?: boolean;
  dexBar?: boolean;
  boostAmount?: number;
  dexCto?: boolean;
  pumpGraduated?: boolean;
}

export interface MarketMetrics extends DexPaidTags {
  liqUsd: number;
  mc: number;
  priceUsd: number;
  ageMin: number | null;
  vol1h: number;
  vol5m?: number;
  vol24h?: number;
  buys5m?: number;
  sells5m?: number;
  buys1h?: number;
  sells1h?: number;
  volAccel?: number | null;
  volToLiq1h?: number | null;
  mainLiqSharePct?: number | null;
  mainIsSameAsWall?: boolean;
  wallPoolLiqUsd?: number | null;
  wallPoolVol1h?: number | null;
  wallPoolLiqSharePct?: number | null;
  bs: number;
  buyers1h: number;
  chg5m: number;
  chg1h: number;
  mainDex: string;
}

export interface BinBucket {
  binId: number;
  ratioPct: number;
  price: number | null;
  memePctSupply: number;
  quoteAmount: number;
  side: 'bid' | 'active' | 'wall';
}

export interface WallOwner {
  owner: string;
  positions: number;
}

export interface WallAnalysis {
  pool: string;
  dexType?: 'meteora-dlmm' | 'raydium-clmm';
  memeIsX: boolean;
  quoteSymbol: string | null;
  binStep: number;
  activeId: number;
  activePrice: number | null;
  frontPrice: number | null;
  oneSided: boolean | null;
  scanIncomplete: boolean;
  coveredPct: number | null;
  authorities?: {
    mintRevoked: boolean;
    freezeRevoked: boolean;
    mintUnknown?: boolean;
    freezeUnknown?: boolean;
  };
  wallPct: number;
  binCount: number;
  frontRatio: number | null;
  gapPct: number | null;
  firstAnyRatio: number | null;
  firstAnyGapPct?: number | null;
  gapFillRatio?: number | null;
  isContinuousWall?: boolean;
  spanPct: number | null;
  wallIdLo: number | null;
  wallIdHi: number | null;
  wallValueQuote: number | null;
  bidQuote: number | null;
  bidRatio: number | null;
  owners?: WallOwner[] | null;
  binProfile?: BinBucket[];
}

export interface TradePlan {
  entryRef: number | null;
  tpPrice: number | null;
  slPrice: number | null;
  tpPct: number | null;
  slPct: number;
  rr: number | null;
}

export interface WallSignalRecord {
  mint: string;
  symbol: string;
  status: SignalStatus;
  score: number;
  reason?: string;
  fails?: string[];
  reasons?: string[];
  market?: MarketMetrics;
  wall?: WallAnalysis;
  plan?: TradePlan | null;
  smartWalletHits?: SmartWalletHit[];
  at?: string;
  firstSeen?: string;
  updatedAt?: string;
  expiresAt?: string;
}

export interface WatchItem {
  mint: string;
  symbol: string;
  pool: string;
  since: number;
  entryPrice: number;
  slPrice: number;
  tpPct: number;
  wallPct0: number;
  flags: string[];
}

export interface WallEventRecord {
  id?: number;
  mint: string;
  symbol: string;
  type: string;
  detail: Record<string, unknown>;
  createdAt: string;
}

export interface CreditQuota {
  dayKey: string;
  monthKey: string;
  today: number;
  month: number;
  rpcCallsToday: number;
  gpaToday: number;
  dailyBudget: number;
  throttled: boolean;
  exhausted: boolean;
}

export interface RuntimeFilterConfig {
  dailyCreditBudget: number;
  scanEverySec: number;
  watchEverySec: number;
  maxLookups: number;
  minLiqUsd: number;
  minMcUsd: number;
  maxMcUsd: number;
  minAgeMin: number;
  maxAgeMin: number;
  minVolH1: number;
  minBs: number;
  minChg5m: number;
  minWallPct: number;
  minGapPct: number;
  maxGapPct: number;
  tpBufferPct: number;
  slPct: number;
  minRr: number;
  minScore: number;
  oneSidedRatio: number;
  requireKnownQuote: boolean;
  requireNoFreeze: boolean;
  requireNoMint: boolean;
  traceOwner: boolean;
  enableRaydiumClmm: boolean;
  onlyDexPaid: boolean;
  onlyPumpGraduated: boolean;
}

export interface DiscoverCandidate extends DexPaidTags {
  mint: string;
  symbol: string;
  poolAddress: string;
  dex: string;
  source?: 'geckoterminal' | 'dexscreener' | 'both';
  directMeteora: boolean;
  hasRaydiumClmm?: boolean;
  isNewPool: boolean;
  liqUsd: number;
  mc: number;
  vol1h: number;
  chg5m: number;
  ageMin: number | null;
  bs: number;
}

export interface RecentEvaluation extends DexPaidTags {
  mint: string;
  symbol: string;
  status: SignalStatus;
  score: number;
  reason?: string;
  fails?: string[];
  mc?: number;
  liqUsd?: number;
  gapPct?: number | null;
  wallPct?: number | null;
  dexType?: 'meteora-dlmm' | 'raydium-clmm';
  at: string;
}

export interface CaptureStatRecord {
  mint: string;
  symbol: string;
  mc: number;
  liqUsd: number;
  vol1h: number;
  dex: string;
  ageMin: number | null;
  lastAt: string;
  count5m: number;
  count1h: number;
  count6h: number;
  count24h: number;
  count7d: number;
}

export interface CaptureWindowSummary {
  cas: number;
  pushes: number;
}

export interface CaptureStatsPayload {
  windows: {
    m5: CaptureWindowSummary;
    h1: CaptureWindowSummary;
    h6: CaptureWindowSummary;
    h24: CaptureWindowSummary;
    d7: CaptureWindowSummary;
  };
  totalTracked: number;
  items: CaptureStatRecord[];
}

export type RevivalStage = 'BASE' | 'EARLY' | 'MOMENTUM' | 'EXTENDED' | 'DUMPING';
export type BotVolumeLevel = 'ORGANIC' | 'MIXED' | 'BOT_LIKELY';

export type SmartWalletAction = 'BUY' | 'SELL' | 'TRANSFER_OUT';
export type SmartPositionStatus = 'ACCUMULATING' | 'PARTIAL_HOLD' | 'DISTRIBUTING' | 'EXITED';
export type SidewaySignalStatus = 'CONFIRMED' | 'WAITING_HOLD' | 'EXIT_WARNING' | 'INVALIDATED';

export interface SmartWalletEntry {
  address: string;
  label: string;
  addedAt: string;
  lastCheckedAt: string | null;
  lastError?: string | null;
  buyCount: number;
  sellCount?: number;
  transferOutCount?: number;
  webhookEventsToday?: number;
  avgHoldMin?: number | null;
}

export interface SmartWalletHit {
  wallet: string;
  label: string;
  mint: string;
  symbol: string;
  action?: SmartWalletAction;
  tokenDelta: number;
  solSpent: number | null;
  spendLabel?: string | null;
  signature: string;
  at: string;
}

export interface SmartSidewayHolder {
  wallet: string;
  label: string;
  holdRatioPct: number;
  holdMinutes: number;
  totalBought: number;
  netHolding: number;
  spentLabel?: string | null;
  status: SmartPositionStatus;
  verifiedOnChain: boolean;
  lastVerifiedAt: string | null;
}

export interface SmartSidewaySignal {
  mint: string;
  symbol: string;
  status: SidewaySignalStatus;
  independentHolders: number;
  totalHolders: number;
  linkedFilteredCount: number;
  exitedHolders: number;
  minHoldRatioPct: number;
  minHoldMinutes: number;
  priceUsd: number;
  mc: number;
  liqUsd: number;
  chg5m: number;
  chg1h: number;
  rangeWidthPct: number | null;
  isPriceSideway: boolean;
  reason: string;
  holders: SmartSidewayHolder[];
  alertedAt: string | null;
  updatedAt: string;
}

export interface SmartWebhookStatus {
  secretSet: boolean;
  apiKeySet: boolean;
  callbackUrl: string | null;
  webhookId: string | null;
  webhookAddressCount: number;
  lastEventAt: string | null;
  lastSyncedAt: string | null;
  lastVerifyAt: string | null;
  eventsToday: number;
  lastError: string | null;
  linkedPairsCount: number;
}

export type PaperTradeSource = 'WALL_SIGNAL' | 'REVIVAL_EARLY';
export type PaperTradeStatus = 'OPEN' | 'WIN_TP' | 'WIN_TRAIL' | 'LOSS_SL' | 'TIME_STOP';

export interface PaperTradeRecord {
  id: string;
  mint: string;
  symbol: string;
  source: PaperTradeSource;
  status: PaperTradeStatus;
  entryPriceUsd: number;
  currentPriceUsd: number;
  peakPriceUsd: number;
  tpPct: number;
  slPct: number;
  pnlPct: number;
  peakPnlPct: number;
  openedAt: string;
  updatedAt: string;
  closedAt: string | null;
}

export interface PaperBucketStats {
  total: number;
  open: number;
  closed: number;
  wins: number;
  losses: number;
  timeStops: number;
  winRatePct: number | null;
  avgWinPct: number | null;
  avgLossPct: number | null;
  avgPnlPct: number | null;
  profitFactor: number | null;
}

export interface PaperSummary {
  overall: PaperBucketStats;
  wall: PaperBucketStats;
  revival: PaperBucketStats;
  recent: PaperTradeRecord[];
}

export interface RevivalCandidate extends DexPaidTags {
  mint: string;
  symbol: string;
  poolAddress: string;
  mainDex: string;
  stage: RevivalStage;
  score: number;
  mc: number;
  liqUsd: number;
  priceUsd: number;
  ageMin: number | null;
  vol5m: number;
  vol1h: number;
  vol24h: number;
  buys5m: number;
  sells5m: number;
  buys1h: number;
  sells1h: number;
  bs5m: number;
  bs1h: number;
  buyShare5m?: number | null;
  buyers5m?: number | null;
  sellers5m?: number | null;
  chg5m: number;
  chg1h: number;
  chg24h: number;
  hourlyExpansion: number | null;
  m5Share1h: number | null;
  m5Vs1h?: number | null;
  m5VsBaseline: number | null;
  vsm?: number | null;
  rangeWidthPct?: number | null;
  turnover1h: number | null;
  botVolumeLevel?: BotVolumeLevel;
  avgTradeUsd5m?: number | null;
  hasMeteoraWallDex: boolean;
  smartWalletHits?: SmartWalletHit[];
  reasons: string[];
  warnings: string[];
  firstSeenAt: string;
  firstPriceUsd: number;
  peakPriceUsd: number;
  gainSinceSeenPct: number;
  updatedAt: string;
}

export interface OverviewResponse {
  ok: boolean;
  uptimeSec: number;
  scannerRunning: boolean;
  scannerPaused: boolean;
  lastScan: string | null;
  lastError: string | null;
  integrations: {
    heliusRpc: boolean;
    supabase: boolean;
    telegram: boolean;
    authProtected: boolean;
    authenticated: boolean;
  };
  stats: {
    scans: number;
    lookups: number;
    signals: number;
    errors: number;
  };
  credits: CreditQuota;
  config: RuntimeFilterConfig;
  signals: WallSignalRecord[];
  watching: WatchItem[];
  events: WallEventRecord[];
  recentEvaluations?: RecentEvaluation[];
  gapSaved?: WallSignalRecord[];
  revivals?: RevivalCandidate[];
  paperSummary?: PaperSummary;
  smartWallets?: SmartWalletEntry[];
  smartWalletHits?: SmartWalletHit[];
  smartWalletsLastScan?: string | null;
  sidewaySignals?: SmartSidewaySignal[];
  smartWebhookStatus?: SmartWebhookStatus;
  captureStats?: CaptureStatsPayload;
}
