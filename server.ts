import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import {
  ENV_CFG,
  addSmartWallet,
  checkSmartWallets,
  evaluateMint,
  discoverLiveFeed,
  getHealthPayload,
  getOverviewPayload,
  getSignalsPayload,
  getSmartWalletsPayload,
  ingestHeliusRawWebhook,
  removeSmartWallet,
  scanCycle,
  setScannerPaused,
  startBackgroundBotwall,
  syncHeliusRawWebhook,
  updateRuntimeConfig,
  verifyAllSmartPositionsNow,
} from './server/botwall.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function sha256(val: string): Buffer {
  return crypto.createHash('sha256').update(val).digest();
}

function isAuthorized(req: express.Request): boolean {
  if (!ENV_CFG.checkKey) return true;
  const headerKey =
    (typeof req.headers['x-key'] === 'string' && req.headers['x-key']) ||
    (typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : '');
  if (!headerKey) return false;
  return crypto.timingSafeEqual(sha256(headerKey), sha256(ENV_CFG.checkKey));
}

function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!isAuthorized(req)) {
    res.status(401).json({ error: 'Cần khóa truy cập (x-key) hợp lệ.' });
    return;
  }
  next();
}

const authAttempts = new Map<string, number[]>();
const discoverRefreshAt = new Map<string, number>();

function clientIpOf(req: express.Request): string {
  return String(req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
}

function allowAuthAttempt(ip: string, now = Date.now()): boolean {
  const windowMs = 5 * 60 * 1000;
  const maxAttempts = 10;
  if (authAttempts.size > 500) authAttempts.clear();
  const list = (authAttempts.get(ip) || []).filter((ts) => now - ts < windowMs);
  if (list.length >= maxAttempts) {
    authAttempts.set(ip, list);
    return false;
  }
  list.push(now);
  authAttempts.set(ip, list);
  return true;
}

function allowForcedDiscoverRefresh(ip: string, now = Date.now()): boolean {
  if (discoverRefreshAt.size > 500) discoverRefreshAt.clear();
  const last = discoverRefreshAt.get(ip) || 0;
  if (now - last < 15000) return false;
  discoverRefreshAt.set(ip, now);
  return true;
}

async function createApp() {
  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', true);
  // Helius raw webhook endpoint (mounted BEFORE 64kb global parser; protected by shared secret)
  app.post('/api/webhooks/helius', express.json({ limit: '1mb' }), (req, res) => {
    if (!ENV_CFG.heliusWebhookSecret) {
      res.status(503).json({ ok: false, error: 'Chưa cấu hình HELIUS_WEBHOOK_SECRET.' });
      return;
    }
    const authHeader =
      typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
    const candidate = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader;
    if (
      !candidate ||
      !crypto.timingSafeEqual(sha256(candidate), sha256(ENV_CFG.heliusWebhookSecret))
    ) {
      res.status(401).json({ ok: false, error: 'Invalid webhook secret.' });
      return;
    }
    try {
      const result = ingestHeliusRawWebhook(req.body);
      res.json({ ok: true, ...result });
    } catch (e: unknown) {
      res.status(400).json({ ok: false, error: (e as Error).message });
    }
  });

  app.use(express.json({ limit: '64kb' }));

  // Keep /health compatible with Render Health Check & Cloudflare Worker cron
  app.get('/health', (_req, res) => {
    res.json(getHealthPayload());
  });

  // Legacy botwall endpoints (/check and /signals) preserved for Cloudflare Worker / scripts
  app.get('/check', requireAuth, async (req, res) => {
    const mint = String(req.query.mint || '').trim();
    if (!MINT_RE.test(mint)) {
      res.status(400).json({ error: 'Địa chỉ mint Solana không hợp lệ' });
      return;
    }
    try {
      const result = await evaluateMint(mint, { force: true });
      res.json(result);
    } catch (e: unknown) {
      res.status(500).json({ error: (e as Error).message });
    }
  });

  app.get('/signals', requireAuth, (_req, res) => {
    res.json(getSignalsPayload());
  });

  // Webapp API routes
  app.get('/api/overview', (req, res) => {
    const authed = isAuthorized(req);
    res.json(getOverviewPayload(authed));
  });

  app.post('/api/auth/verify', (req, res) => {
    const ip = clientIpOf(req);
    if (!allowAuthAttempt(ip)) {
      res.status(429).json({ ok: false, error: 'Thử quá nhiều lần, vui lòng đợi vài phút.' });
      return;
    }
    const key = typeof req.body?.key === 'string' ? req.body.key.trim() : '';
    if (!ENV_CFG.checkKey) {
      res.json({ ok: true, authProtected: false });
      return;
    }
    const valid = key.length > 0 && crypto.timingSafeEqual(sha256(key), sha256(ENV_CFG.checkKey));
    if (!valid) {
      res.status(401).json({ ok: false, error: 'Khóa CHECK_KEY không đúng.' });
      return;
    }
    authAttempts.delete(ip);
    res.json({ ok: true, authProtected: true });
  });

  app.get('/api/discover', async (req, res) => {
    const wantRefresh = req.query.refresh === '1';
    const refresh = wantRefresh && allowForcedDiscoverRefresh(clientIpOf(req));
    try {
      const items = await discoverLiveFeed(refresh);
      res.json({ items });
    } catch (e: unknown) {
      res.status(502).json({ error: (e as Error).message, items: [] });
    }
  });

  app.get('/api/check', requireAuth, async (req, res) => {
    const mint = String(req.query.mint || '').trim();
    if (!MINT_RE.test(mint)) {
      res.status(400).json({ error: 'Địa chỉ mint Solana không hợp lệ (cần 32-44 ký tự Base58).' });
      return;
    }
    try {
      const result = await evaluateMint(mint, { force: true });
      res.json(result);
    } catch (e: unknown) {
      res.status(500).json({ error: (e as Error).message });
    }
  });

  app.post('/api/scan', requireAuth, async (_req, res) => {
    try {
      const summary = await scanCycle();
      res.json({ ok: true, ...summary, overview: getOverviewPayload(true) });
    } catch (e: unknown) {
      res.status(400).json({ error: (e as Error).message });
    }
  });

  app.post('/api/scanner/toggle', requireAuth, (req, res) => {
    const paused = Boolean(req.body?.paused);
    setScannerPaused(paused);
    res.json({ ok: true, paused });
  });

  app.patch('/api/config', requireAuth, (req, res) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      res.status(400).json({ error: 'Payload cấu hình không hợp lệ.' });
      return;
    }
    try {
      const updated = updateRuntimeConfig(req.body as Record<string, unknown>);
      res.json({ ok: true, config: updated });
    } catch (e: unknown) {
      res.status(400).json({ error: (e as Error).message });
    }
  });

  app.get('/api/smart-wallets', (req, res) => {
    if (ENV_CFG.checkKey && !isAuthorized(req)) {
      res.json({ wallets: [], hits: [], lastScan: null });
      return;
    }
    res.json(getSmartWalletsPayload());
  });

  app.post('/api/smart-wallets', requireAuth, (req, res) => {
    const addr = String(req.body?.address || '').trim();
    const label = typeof req.body?.label === 'string' ? req.body.label : undefined;
    try {
      const wallet = addSmartWallet(addr, label);
      res.json({ ok: true, wallet, ...getSmartWalletsPayload() });
    } catch (e: unknown) {
      res.status(400).json({ error: (e as Error).message });
    }
  });

  app.delete('/api/smart-wallets/:address', requireAuth, (req, res) => {
    const ok = removeSmartWallet(req.params.address);
    res.json({ ok, ...getSmartWalletsPayload() });
  });

  app.post('/api/smart-wallets/check', requireAuth, async (_req, res) => {
    try {
      const result = await checkSmartWallets(true);
      res.json({ ok: true, ...result, ...getSmartWalletsPayload() });
    } catch (e: unknown) {
      res.status(400).json({ error: (e as Error).message });
    }
  });

  app.post('/api/smart-wallets/verify', requireAuth, async (_req, res) => {
    try {
      const result = await verifyAllSmartPositionsNow();
      res.json({ ok: true, ...result, ...getSmartWalletsPayload() });
    } catch (e: unknown) {
      res.status(400).json({ error: (e as Error).message });
    }
  });

  app.post('/api/smart-wallets/webhook/sync', requireAuth, async (req, res) => {
    try {
      const host = req.get('host');
      const fallbackOrigin = host ? `${req.protocol}://${host}` : undefined;
      const result = await syncHeliusRawWebhook(fallbackOrigin);
      res.json({ ok: true, ...result, ...getSmartWalletsPayload() });
    } catch (e: unknown) {
      res.status(400).json({ error: (e as Error).message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return httpServer;
}

const port = Number(process.env.PORT) || 3000;
createApp()
  .then((server) => {
    server.listen(port, '0.0.0.0', () => {
      console.log(`${new Date().toISOString()} Server listening on http://0.0.0.0:${port}`);
    });
    process.on('unhandledRejection', (e: unknown) => {
      console.log(new Date().toISOString(), 'unhandledRejection:', (e as Error)?.message || e);
    });
    process.on('SIGTERM', () => {
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 3000).unref();
    });
    void startBackgroundBotwall();
  })
  .catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
