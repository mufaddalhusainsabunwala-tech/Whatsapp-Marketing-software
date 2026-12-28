import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { z } from 'zod';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProd = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT || 3000);
const GRAPH_API_VERSION = 'v21.0';
const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_API_VERSION}`;

// Initialize Firebase Admin for ID token verification only (zero IAM required)
if (firebaseConfig.projectId && firebaseConfig.projectId !== 'remixed-project-id') {
  const adminApp = getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseConfig.projectId });
  getAuth(adminApp);
}

// Ephemeral AES-256-GCM encryption key for session-scoped WhatsApp tokens
const RAW_SECRET = process.env.WHATSAPP_TOKEN_SECRET || '';
const ENCRYPTION_KEY = RAW_SECRET
  ? crypto.createHash('sha256').update(RAW_SECRET).digest()
  : crypto.randomBytes(32);

function encryptSecret(plain: string): { iv: string; tag: string; data: string } {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64'),
  };
}

function decryptSecret(payload: { iv: string; tag: string; data: string }): string {
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    ENCRYPTION_KEY,
    Buffer.from(payload.iv, 'base64')
  );
  decipher.setAuthTag(Buffer.from(payload.tag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.data, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

interface StoredWaConfig {
  wabaId: string;
  phoneNumberId: string;
  encryptedToken: { iv: string; tag: string; data: string };
  tokenLastFour: string;
  webhookVerifyTokenEncrypted?: { iv: string; tag: string; data: string };
  verifiedName: string;
  displayPhoneNumber: string;
  qualityRating: string;
  lastTestedAt: string;
}

interface ResolvedWaConfig {
  source: 'env' | 'session';
  wabaId: string;
  phoneNumberId: string;
  accessToken: string;
  tokenLastFour: string;
  webhookVerifyToken: string;
  verifiedName: string;
  displayPhoneNumber: string;
  qualityRating: string;
  lastTestedAt: string;
}

interface WebhookEventItem {
  wamid: string;
  phone: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  errorCode: string;
  errorMessage: string;
  timestamp: string;
}

interface CampaignJob {
  jobId: string;
  ownerId: string;
  campaignId: string;
  mode: 'live' | 'demo';
  status: 'queued' | 'sending' | 'completed' | 'failed' | 'demo_completed';
  total: number;
  processed: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  skipped: number;
  startedAt: string;
  completedAt: string;
  results: Array<{
    recipientId: string;
    phone: string;
    contactName: string;
    status: 'queued' | 'sent' | 'delivered' | 'read' | 'failed' | 'skipped_opt_out' | 'invalid' | 'demo_simulated';
    wamid: string;
    errorCode: string;
    errorMessage: string;
    attempts: number;
  }>;
  logs: Array<{
    phone: string;
    event: 'queued' | 'sent' | 'delivered' | 'read' | 'failed' | 'webhook_received' | 'retry' | 'demo_simulated';
    detail: string;
    wamid: string;
    timestamp: string;
  }>;
}

const sessionConfigs = new Map<string, StoredWaConfig>();
const wabaOwnerIndex = new Map<string, string>(); // phoneNumberId -> ownerId for webhook routing
const campaignJobs = new Map<string, CampaignJob>();
const pendingWebhookEvents = new Map<string, WebhookEventItem[]>(); // ownerId -> events

// Ensure uploads directory exists safely
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function getEffectiveConfig(uid: string): ResolvedWaConfig | null {
  const session = sessionConfigs.get(uid);
  if (session) {
    return {
      source: 'session',
      wabaId: session.wabaId,
      phoneNumberId: session.phoneNumberId,
      accessToken: decryptSecret(session.encryptedToken),
      tokenLastFour: session.tokenLastFour,
      webhookVerifyToken: session.webhookVerifyTokenEncrypted
        ? decryptSecret(session.webhookVerifyTokenEncrypted)
        : process.env.META_WEBHOOK_VERIFY_TOKEN || '',
      verifiedName: session.verifiedName,
      displayPhoneNumber: session.displayPhoneNumber,
      qualityRating: session.qualityRating,
      lastTestedAt: session.lastTestedAt,
    };
  }

  const envToken = process.env.META_WHATSAPP_ACCESS_TOKEN?.trim() || '';
  const envWaba = process.env.META_WABA_ID?.trim() || '';
  const envPhoneId = process.env.META_PHONE_NUMBER_ID?.trim() || '';
  if (envToken && envWaba && envPhoneId) {
    return {
      source: 'env',
      wabaId: envWaba,
      phoneNumberId: envPhoneId,
      accessToken: envToken,
      tokenLastFour: envToken.slice(-4),
      webhookVerifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN?.trim() || '',
      verifiedName: '',
      displayPhoneNumber: '',
      qualityRating: '',
      lastTestedAt: '',
    };
  }

  return null;
}

function getPublicWebhookUrl(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured.startsWith('http')) {
    return `${configured.replace(/\/$/, '')}/api/webhooks/whatsapp`;
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}/api/webhooks/whatsapp`;
}

// Strict Firebase ID token middleware
interface AuthenticatedRequest extends Request {
  user?: {
    uid: string;
    email?: string;
    emailVerified?: boolean;
  };
  rawBody?: Buffer;
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    res.status(401).json({ error: 'Missing bearer token.' });
    return;
  }
  try {
    const decoded = await getAuth().verifyIdToken(idToken);
    req.user = {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: decoded.email_verified,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

// Zod validation schemas
const configSchema = z.object({
  wabaId: z.string().trim().regex(/^[0-9]{5,32}$/, 'WABA ID must be numeric (5-32 digits).'),
  phoneNumberId: z.string().trim().regex(/^[0-9]{5,32}$/, 'Phone Number ID must be numeric (5-32 digits).'),
  accessToken: z.string().trim().min(20, 'Permanent access token looks too short.').max(1024),
  webhookVerifyToken: z.string().trim().max(128).optional(),
});

const uploadSchema = z.object({
  dataUrl: z.string().min(32).max(4_000_000),
  filename: z.string().trim().min(1).max(160).optional(),
});

const templateButtonSchema = z.object({
  type: z.enum(['PHONE_NUMBER', 'URL', 'QUICK_REPLY']),
  text: z.string().trim().min(1).max(25),
  phoneNumber: z.string().trim().max(24).optional(),
  url: z.string().trim().max(2000).optional(),
});

const submitTemplateSchema = z.object({
  metaName: z.string().trim().regex(/^[a-z0-9_]{1,100}$/),
  category: z.enum(['MARKETING', 'UTILITY', 'AUTHENTICATION']),
  language: z.string().trim().min(2).max(16),
  headerType: z.enum(['NONE', 'TEXT', 'IMAGE', 'VIDEO', 'DOCUMENT']),
  headerText: z.string().max(60).optional(),
  headerMediaUrl: z.string().max(1000).optional(),
  bodyText: z.string().trim().min(1).max(1024),
  footerText: z.string().max(60).optional(),
  buttons: z.array(templateButtonSchema).max(10).optional(),
  variableSamples: z.array(z.string().max(200)).max(10).optional(),
});

const campaignSendSchema = z.object({
  campaignId: z.string().trim().regex(/^[a-zA-Z0-9_-]{1,128}$/),
  templateName: z.string().trim().min(1).max(100),
  templateMetaName: z.string().trim().regex(/^[a-z0-9_]{1,100}$/),
  templateLanguage: z.string().trim().min(2).max(16),
  headerType: z.enum(['NONE', 'TEXT', 'IMAGE', 'VIDEO', 'DOCUMENT']),
  headerMediaUrl: z.string().max(1000).optional(),
  recipients: z.array(z.object({
    recipientId: z.string().trim().min(1).max(128),
    phone: z.string().trim().regex(/^\+[1-9][0-9]{6,15}$/),
    contactName: z.string().max(120).optional(),
    variables: z.array(z.string().max(500)).max(10).default([]),
    optedIn: z.boolean().default(true),
  })).min(1).max(500),
});

function isSafeHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function pushWebhookEvent(ownerId: string, item: WebhookEventItem) {
  const list = pendingWebhookEvents.get(ownerId) || [];
  list.push(item);
  if (list.length > 500) {
    list.splice(0, list.length - 500);
  }
  pendingWebhookEvents.set(ownerId, list);
}

async function callMetaWithRetry(
  url: string,
  options: RequestInit,
  maxAttempts = 3
): Promise<{ ok: boolean; status: number; data: Record<string, unknown>; attempts: number }> {
  let attempt = 0;
  while (attempt < maxAttempts) {
    attempt += 1;
    try {
      const response = await fetch(url, options);
      const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (response.ok) {
        return { ok: true, status: response.status, data, attempts: attempt };
      }
      const isRetryable = response.status === 429 || response.status >= 500;
      if (!isRetryable || attempt >= maxAttempts) {
        return { ok: false, status: response.status, data, attempts: attempt };
      }
      const backoff = 500 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 250);
      await sleep(backoff);
    } catch {
      if (attempt >= maxAttempts) {
        return {
          ok: false,
          status: 503,
          data: { error: { message: 'Network error reaching Meta Graph API.', code: 'NETWORK_ERROR' } },
          attempts: attempt,
        };
      }
      const backoff = 500 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 250);
      await sleep(backoff);
    }
  }
  return { ok: false, status: 500, data: {}, attempts: maxAttempts };
}

async function runCampaignJob(job: CampaignJob, cfg: ResolvedWaConfig | null, payload: z.infer<typeof campaignSendSchema>) {
  job.status = 'sending';
  const now = () => new Date().toISOString();

  for (let i = 0; i < payload.recipients.length; i += 1) {
    const recipient = payload.recipients[i];
    const resultEntry = job.results[i];

    if (!recipient.optedIn) {
      resultEntry.status = 'skipped_opt_out';
      resultEntry.errorCode = 'NO_OPT_IN';
      resultEntry.errorMessage = 'Recipient has not granted WhatsApp marketing opt-in consent.';
      job.skipped += 1;
      job.processed += 1;
      job.logs.push({
        phone: recipient.phone,
        event: 'failed',
        detail: 'Skipped: recipient has not opted in.',
        wamid: '',
        timestamp: now(),
      });
      continue;
    }

    if (job.mode === 'demo' || !cfg) {
      await sleep(120);
      const simId = `demo_sim_${crypto.randomBytes(6).toString('hex')}`;
      resultEntry.status = 'demo_simulated';
      resultEntry.wamid = simId;
      resultEntry.attempts = 1;
      job.sent += 1;
      job.processed += 1;
      job.logs.push({
        phone: recipient.phone,
        event: 'demo_simulated',
        detail: 'Simulated in Demo Mode (no live message sent; configure Meta API credentials to send).',
        wamid: simId,
        timestamp: now(),
      });
      continue;
    }

    // Build official Meta Cloud API template message payload
    const components: Array<Record<string, unknown>> = [];
    if (
      (payload.headerType === 'IMAGE' || payload.headerType === 'VIDEO' || payload.headerType === 'DOCUMENT') &&
      payload.headerMediaUrl &&
      isSafeHttpsUrl(payload.headerMediaUrl)
    ) {
      const mediaKey = payload.headerType.toLowerCase();
      components.push({
        type: 'header',
        parameters: [
          {
            type: mediaKey,
            [mediaKey]: { link: payload.headerMediaUrl },
          },
        ],
      });
    }

    if (recipient.variables.length > 0) {
      components.push({
        type: 'body',
        parameters: recipient.variables.map((val) => ({ type: 'text', text: val || ' ' })),
      });
    }

    const toDigits = recipient.phone.replace(/^\+/, '');
    const metaBody = {
      messaging_product: 'whatsapp',
      to: toDigits,
      type: 'template',
      template: {
        name: payload.templateMetaName,
        language: { code: payload.templateLanguage },
        ...(components.length > 0 ? { components } : {}),
      },
    };

    const res = await callMetaWithRetry(
      `${GRAPH_BASE}/${encodeURIComponent(cfg.phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(metaBody),
      },
      3
    );

    resultEntry.attempts = res.attempts;
    if (res.ok) {
      const messages = Array.isArray(res.data.messages) ? res.data.messages : [];
      const first = messages[0] as { id?: string } | undefined;
      const wamid = first?.id || '';
      resultEntry.status = 'sent';
      resultEntry.wamid = wamid;
      job.sent += 1;
      job.logs.push({
        phone: recipient.phone,
        event: 'sent',
        detail: res.attempts > 1 ? `Accepted by Meta Cloud API after ${res.attempts} attempts.` : 'Accepted by Meta Cloud API.',
        wamid,
        timestamp: now(),
      });
    } else {
      const metaErr = (res.data.error || {}) as { code?: number | string; message?: string };
      resultEntry.status = 'failed';
      resultEntry.errorCode = String(metaErr.code || res.status);
      resultEntry.errorMessage = String(metaErr.message || 'Meta API rejected message.').slice(0, 280);
      job.failed += 1;
      job.logs.push({
        phone: recipient.phone,
        event: 'failed',
        detail: `${resultEntry.errorCode}: ${resultEntry.errorMessage}`,
        wamid: '',
        timestamp: now(),
      });
    }

    job.processed += 1;
    // Gentle rate-limit pacing between dispatches (~20 msg/s max)
    await sleep(55);
  }

  job.completedAt = now();
  job.status =
    job.mode === 'demo'
      ? 'demo_completed'
      : job.failed > 0 && job.sent === 0
        ? 'failed'
        : 'completed';
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Capture raw body for webhook HMAC verification
  app.use(
    express.json({
      limit: '5mb',
      verify: (req: AuthenticatedRequest, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );

  // Safe static serving for uploaded template images
  app.get('/uploads/:filename', (req, res) => {
    const rawName = String(req.params.filename || '');
    if (!/^[a-f0-9-]{36}\.(png|jpg|webp)$/.test(rawName)) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, rawName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    const ext = path.extname(rawName);
    const contentType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolved);
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Image upload endpoint (authenticated, mime & magic-byte validated)
  app.post('/api/uploads', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = uploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid image payload.' });
      return;
    }
    const match = parsed.data.dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      res.status(400).json({ error: 'Only PNG, JPEG, and WebP images are supported.' });
      return;
    }
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.byteLength > 2 * 1024 * 1024) {
      res.status(413).json({ error: 'Image must be 2 MB or smaller.' });
      return;
    }

    // Verify magic bytes match declared type
    const isPng = buffer.length > 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    const isJpg = buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isWebp =
      buffer.length > 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';

    let ext: 'png' | 'jpg' | 'webp' | null = null;
    if (isPng) ext = 'png';
    else if (isJpg) ext = 'jpg';
    else if (isWebp) ext = 'webp';

    if (!ext) {
      res.status(400).json({ error: 'Image file content does not match a valid PNG, JPEG, or WebP file.' });
      return;
    }

    const fileId = `${crypto.randomUUID()}.${ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, fileId);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload path.' });
      return;
    }
    fs.writeFileSync(targetPath, buffer);
    res.status(201).json({
      url: `/uploads/${fileId}`,
      size: buffer.byteLength,
      name: (parsed.data.filename || fileId).slice(0, 140),
    });
  });

  // Get WhatsApp Cloud API connection status (never leaks raw token)
  app.get('/api/whatsapp/status', requireAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const cfg = getEffectiveConfig(uid);
    res.json({
      configured: Boolean(cfg),
      source: cfg ? cfg.source : 'none',
      mode: cfg ? 'live' : 'demo',
      wabaId: cfg?.wabaId || '',
      phoneNumberId: cfg?.phoneNumberId || '',
      tokenConfigured: Boolean(cfg?.accessToken),
      tokenLastFour: cfg?.tokenLastFour || '',
      verifiedName: cfg?.verifiedName || '',
      displayPhoneNumber: cfg?.displayPhoneNumber || '',
      qualityRating: cfg?.qualityRating || '',
      webhookVerifyConfigured: Boolean(cfg?.webhookVerifyToken || process.env.META_WEBHOOK_VERIFY_TOKEN),
      webhookSignatureConfigured: Boolean(process.env.META_APP_SECRET),
      webhookUrl: getPublicWebhookUrl(req),
      lastTestedAt: cfg?.lastTestedAt || '',
    });
  });

  // Save WhatsApp Cloud API credentials encrypted in server memory
  app.post('/api/whatsapp/config', requireAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const parsed = configSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials payload.' });
      return;
    }
    const { wabaId, phoneNumberId, accessToken, webhookVerifyToken } = parsed.data;
    const stored: StoredWaConfig = {
      wabaId,
      phoneNumberId,
      encryptedToken: encryptSecret(accessToken),
      tokenLastFour: accessToken.slice(-4),
      webhookVerifyTokenEncrypted: webhookVerifyToken ? encryptSecret(webhookVerifyToken) : undefined,
      verifiedName: '',
      displayPhoneNumber: '',
      qualityRating: '',
      lastTestedAt: '',
    };
    sessionConfigs.set(uid, stored);
    wabaOwnerIndex.set(phoneNumberId, uid);

    res.json({
      configured: true,
      source: 'session',
      mode: 'live',
      wabaId,
      phoneNumberId,
      tokenConfigured: true,
      tokenLastFour: stored.tokenLastFour,
      webhookVerifyConfigured: Boolean(webhookVerifyToken || process.env.META_WEBHOOK_VERIFY_TOKEN),
      webhookUrl: getPublicWebhookUrl(req),
    });
  });

  // Clear session credentials
  app.post('/api/whatsapp/disconnect', requireAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const existing = sessionConfigs.get(uid);
    if (existing) {
      wabaOwnerIndex.delete(existing.phoneNumberId);
      sessionConfigs.delete(uid);
    }
    res.json({ ok: true });
  });

  // Test live Meta WhatsApp Cloud API connection
  app.post('/api/whatsapp/test', requireAuth, async (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const cfg = getEffectiveConfig(uid);
    if (!cfg) {
      res.status(400).json({
        ok: false,
        mode: 'demo',
        error: 'WhatsApp Business Cloud API credentials are not configured yet.',
      });
      return;
    }

    const url = `${GRAPH_BASE}/${encodeURIComponent(cfg.phoneNumberId)}?fields=display_phone_number,verified_name,quality_rating`;
    const result = await callMetaWithRetry(
      url,
      { headers: { Authorization: `Bearer ${cfg.accessToken}` } },
      2
    );

    if (!result.ok) {
      const metaErr = (result.data.error || {}) as { message?: string; code?: number };
      res.status(400).json({
        ok: false,
        error: metaErr.message || 'Meta Graph API rejected these credentials.',
        code: metaErr.code || result.status,
      });
      return;
    }

    const verifiedName = String(result.data.verified_name || '');
    const displayPhoneNumber = String(result.data.display_phone_number || '');
    const qualityRating = String(result.data.quality_rating || '');
    const testedAt = new Date().toISOString();

    const session = sessionConfigs.get(uid);
    if (session) {
      session.verifiedName = verifiedName;
      session.displayPhoneNumber = displayPhoneNumber;
      session.qualityRating = qualityRating;
      session.lastTestedAt = testedAt;
    }

    res.json({
      ok: true,
      verifiedName,
      displayPhoneNumber,
      qualityRating,
      lastTestedAt: testedAt,
    });
  });

  // Sync templates from Meta WABA
  app.post('/api/whatsapp/templates/sync', requireAuth, async (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const cfg = getEffectiveConfig(uid);
    if (!cfg) {
      res.status(400).json({
        ok: false,
        mode: 'demo',
        error: 'Connect your Meta WhatsApp Business Cloud API credentials first to sync live template approvals.',
      });
      return;
    }

    const url = `${GRAPH_BASE}/${encodeURIComponent(cfg.wabaId)}/message_templates?fields=id,name,status,category,language,rejected_reason,components&limit=100`;
    const result = await callMetaWithRetry(
      url,
      { headers: { Authorization: `Bearer ${cfg.accessToken}` } },
      2
    );

    if (!result.ok) {
      const metaErr = (result.data.error || {}) as { message?: string };
      res.status(400).json({ ok: false, error: metaErr.message || 'Unable to sync templates from Meta API.' });
      return;
    }

    const rawList = Array.isArray(result.data.data) ? result.data.data : [];
    const templates = rawList.map((t: Record<string, unknown>) => {
      const rawStatus = String(t.status || 'PENDING').toLowerCase();
      const status =
        rawStatus === 'approved'
          ? 'approved'
          : rawStatus === 'rejected'
            ? 'rejected'
            : rawStatus === 'pending' || rawStatus === 'in_appeal'
              ? 'pending'
              : 'draft';
      return {
        metaTemplateId: String(t.id || ''),
        metaName: String(t.name || ''),
        status,
        category: String(t.category || 'MARKETING'),
        language: String(t.language || 'en_US'),
        rejectionReason: String(t.rejected_reason || ''),
        components: Array.isArray(t.components) ? t.components : [],
      };
    });

    res.json({ ok: true, templates });
  });

  // Submit template to Meta WABA for approval
  app.post('/api/whatsapp/templates/submit', requireAuth, async (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const parsed = submitTemplateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid template data.' });
      return;
    }

    const cfg = getEffectiveConfig(uid);
    if (!cfg) {
      res.json({
        ok: true,
        mode: 'demo',
        status: 'pending',
        metaTemplateId: '',
        message: 'API credentials not configured. Saved locally in pending review preview state (no submission sent to Meta).',
      });
      return;
    }

    const data = parsed.data;
    const components: Array<Record<string, unknown>> = [];

    if (data.headerType === 'TEXT' && data.headerText?.trim()) {
      components.push({
        type: 'HEADER',
        format: 'TEXT',
        text: data.headerText.trim(),
      });
    } else if (data.headerType === 'IMAGE' || data.headerType === 'VIDEO' || data.headerType === 'DOCUMENT') {
      components.push({
        type: 'HEADER',
        format: data.headerType,
      });
    }

    const bodyComponent: Record<string, unknown> = {
      type: 'BODY',
      text: data.bodyText,
    };
    if (data.variableSamples && data.variableSamples.length > 0) {
      bodyComponent.example = { body_text: [data.variableSamples] };
    }
    components.push(bodyComponent);

    if (data.footerText?.trim()) {
      components.push({
        type: 'FOOTER',
        text: data.footerText.trim(),
      });
    }

    if (data.buttons && data.buttons.length > 0) {
      components.push({
        type: 'BUTTONS',
        buttons: data.buttons.map((b) => {
          if (b.type === 'PHONE_NUMBER') {
            return { type: 'PHONE_NUMBER', text: b.text, phone_number: b.phoneNumber || '' };
          }
          if (b.type === 'URL') {
            return { type: 'URL', text: b.text, url: b.url || '' };
          }
          return { type: 'QUICK_REPLY', text: b.text };
        }),
      });
    }

    const url = `${GRAPH_BASE}/${encodeURIComponent(cfg.wabaId)}/message_templates`;
    const result = await callMetaWithRetry(
      url,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: data.metaName,
          category: data.category,
          language: data.language,
          components,
        }),
      },
      2
    );

    if (!result.ok) {
      const metaErr = (result.data.error || {}) as { message?: string };
      res.status(400).json({
        ok: false,
        error: metaErr.message || 'Meta API rejected template submission.',
      });
      return;
    }

    const rawStatus = String(result.data.status || 'PENDING').toLowerCase();
    res.json({
      ok: true,
      mode: 'live',
      metaTemplateId: String(result.data.id || ''),
      status: rawStatus === 'approved' ? 'approved' : rawStatus === 'rejected' ? 'rejected' : 'pending',
    });
  });

  // Start background campaign dispatch job
  app.post('/api/whatsapp/campaigns/send', requireAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const parsed = campaignSendSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid campaign payload.' });
      return;
    }

    const cfg = getEffectiveConfig(uid);
    const jobId = `job_${crypto.randomUUID()}`;
    const mode: 'live' | 'demo' = cfg ? 'live' : 'demo';
    const job: CampaignJob = {
      jobId,
      ownerId: uid,
      campaignId: parsed.data.campaignId,
      mode,
      status: 'queued',
      total: parsed.data.recipients.length,
      processed: 0,
      sent: 0,
      delivered: 0,
      read: 0,
      failed: 0,
      skipped: 0,
      startedAt: new Date().toISOString(),
      completedAt: '',
      results: parsed.data.recipients.map((r) => ({
        recipientId: r.recipientId,
        phone: r.phone,
        contactName: r.contactName || '',
        status: 'queued',
        wamid: '',
        errorCode: '',
        errorMessage: '',
        attempts: 0,
      })),
      logs: [],
    };
    campaignJobs.set(jobId, job);

    // Fire-and-forget background worker
    void runCampaignJob(job, cfg, parsed.data);

    res.status(202).json({
      jobId,
      mode,
      status: job.status,
      total: job.total,
    });
  });

  // Poll campaign job status
  app.get('/api/whatsapp/campaigns/jobs/:jobId', requireAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const job = campaignJobs.get(String(req.params.jobId || ''));
    if (!job || job.ownerId !== uid) {
      res.status(404).json({ error: 'Campaign job not found.' });
      return;
    }
    res.json({
      jobId: job.jobId,
      campaignId: job.campaignId,
      mode: job.mode,
      status: job.status,
      total: job.total,
      processed: job.processed,
      sent: job.sent,
      delivered: job.delivered,
      read: job.read,
      failed: job.failed,
      skipped: job.skipped,
      startedAt: job.startedAt,
      completedAt: job.completedAt,
      results: job.results,
      logs: job.logs,
    });
  });

  // Drain pending webhook delivery/read events for the authenticated user
  app.get('/api/whatsapp/webhooks/events', requireAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const events = pendingWebhookEvents.get(uid) || [];
    pendingWebhookEvents.set(uid, []);
    res.json({ events });
  });

  // Meta Webhook Verification (GET challenge)
  app.get('/api/webhooks/whatsapp', (req, res) => {
    const mode = String(req.query['hub.mode'] || '');
    const token = String(req.query['hub.verify_token'] || '');
    const challenge = String(req.query['hub.challenge'] || '');
    const expected = process.env.META_WEBHOOK_VERIFY_TOKEN?.trim() || '';

    if (mode !== 'subscribe' || !token) {
      res.sendStatus(403);
      return;
    }

    let valid = false;
    if (expected && token.length === expected.length) {
      valid = crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
    } else {
      for (const cfg of sessionConfigs.values()) {
        if (cfg.webhookVerifyTokenEncrypted) {
          const candidate = decryptSecret(cfg.webhookVerifyTokenEncrypted);
          if (candidate && token.length === candidate.length) {
            if (crypto.timingSafeEqual(Buffer.from(token), Buffer.from(candidate))) {
              valid = true;
              break;
            }
          }
        }
      }
    }

    if (valid) {
      res.status(200).send(challenge);
      return;
    }
    res.sendStatus(403);
  });

  // Meta Webhook Event Receiver (POST status updates)
  app.post('/api/webhooks/whatsapp', (req: AuthenticatedRequest, res) => {
    const appSecret = process.env.META_APP_SECRET?.trim() || '';
    if (appSecret) {
      const signature = String(req.headers['x-hub-signature-256'] || '');
      const raw = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
      const expected = 'sha256=' + crypto.createHmac('sha256', appSecret).update(raw).digest('hex');
      if (
        !signature ||
        signature.length !== expected.length ||
        !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
      ) {
        res.sendStatus(403);
        return;
      }
    }

    const body = req.body as {
      entry?: Array<{
        changes?: Array<{
          value?: {
            metadata?: { phone_number_id?: string };
            statuses?: Array<{
              id?: string;
              recipient_id?: string;
              status?: string;
              timestamp?: string;
              errors?: Array<{ code?: number | string; title?: string }>;
            }>;
          };
        }>;
      }>;
    };

    const entries = Array.isArray(body?.entry) ? body.entry : [];
    for (const entry of entries) {
      const changes = Array.isArray(entry.changes) ? entry.changes : [];
      for (const change of changes) {
        const value = change.value;
        if (!value?.statuses) continue;
        const phoneId = String(value.metadata?.phone_number_id || '');
        const ownerId =
          wabaOwnerIndex.get(phoneId) ||
          (sessionConfigs.size === 1 ? Array.from(sessionConfigs.keys())[0] : '');
        if (!ownerId) continue;

        for (const st of value.statuses) {
          const rawStatus = String(st.status || '').toLowerCase();
          if (!['sent', 'delivered', 'read', 'failed'].includes(rawStatus)) continue;
          const err = Array.isArray(st.errors) && st.errors[0] ? st.errors[0] : undefined;
          pushWebhookEvent(ownerId, {
            wamid: String(st.id || ''),
            phone: st.recipient_id ? `+${String(st.recipient_id).replace(/^\+/, '')}` : '',
            status: rawStatus as WebhookEventItem['status'],
            errorCode: err ? String(err.code || '') : '',
            errorMessage: err ? String(err.title || '') : '',
            timestamp: new Date().toISOString(),
          });
        }
      }
    }

    res.sendStatus(200);
  });

  // Frontend middleware
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, '..', 'dist');
    const resolvedDist = fs.existsSync(distDir) ? distDir : path.resolve(__dirname, 'dist');
    app.use(express.static(resolvedDist));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(resolvedDist, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WhatsApp Marketing Studio server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
