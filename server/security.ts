import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import type { NextFunction, Request, Response } from 'express';

// Ephemeral in-memory fallback signing secret if ONVI_SESSION_SECRET is not provided in env
const SESSION_SECRET: Buffer = process.env.ONVI_SESSION_SECRET
  ? crypto.createHash('sha256').update(process.env.ONVI_SESSION_SECRET).digest()
  : crypto.randomBytes(32);

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const revokedTokens = new Set<string>();
const streamTickets = new Map<string, { sub: string; expiresAt: number }>();

export interface AuthSession {
  sub: string;
  role: 'operator';
  iat: number;
  exp: number;
  jti: string;
}

export interface AuthenticatedRequest extends Request {
  session?: AuthSession;
}

/**
 * Constant-time scrypt password hashing (zero external dependencies)
 */
export function hashPassphrase(passphrase: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passphrase, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassphrase(passphrase: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hashHex] = parts;
  const derived = crypto.scryptSync(passphrase, salt, 64);
  const expected = Buffer.from(hashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function verifyConstantTimeString(a: string, b: string): boolean {
  const bufA = crypto.createHash('sha256').update(a).digest();
  const bufB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * HMAC-SHA256 Bearer Session Tokens (held strictly in browser JS memory, never localStorage)
 */
export function issueSessionToken(subject = 'sovereign-operator'): { token: string; expiresAt: number } {
  const now = Date.now();
  const payload: AuthSession = {
    sub: subject,
    role: 'operator',
    iat: now,
    exp: now + SESSION_TTL_MS,
    jti: crypto.randomBytes(16).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return { token: `${encoded}.${sig}`, expiresAt: payload.exp };
}

export function verifySessionToken(token: string): AuthSession | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AuthSession;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    if (revokedTokens.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string): void {
  const session = verifySessionToken(token);
  if (session) {
    revokedTokens.add(session.jti);
  }
}

/**
 * Short-lived single-use SSE stream ticket (avoids exposing long-lived Bearer token in URLs)
 */
export function issueStreamTicket(sub: string): string {
  const ticket = crypto.randomBytes(24).toString('base64url');
  const now = Date.now();
  streamTickets.set(ticket, { sub, expiresAt: now + 60_000 });
  // Prune expired tickets
  for (const [k, v] of streamTickets.entries()) {
    if (v.expiresAt < now) streamTickets.delete(k);
  }
  return ticket;
}

export function consumeStreamTicket(ticket: string): { sub: string } | null {
  const entry = streamTickets.get(ticket);
  if (!entry) return null;
  streamTickets.delete(ticket);
  if (entry.expiresAt < Date.now()) return null;
  return { sub: entry.sub };
}

/**
 * Auth middleware for protected /api/* routes
 */
export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Unlock the Sovereign Vault first.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Session expired or invalid. Please re-authenticate.' });
    return;
  }
  req.session = session;
  next();
}

/**
 * Strict Zero-Telemetry & Hardened Security Headers Middleware
 */
export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ')
  );
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()'
  );
  res.removeHeader('X-Powered-By');
  next();
}

/**
 * Sliding-window per-IP rate limiter
 */
export function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const cutoff = now - windowMs;
    const timestamps = (buckets.get(ip) || []).filter((t) => t > cutoff);
    if (timestamps.length >= maxRequests) {
      res.status(429).json({ error: 'Rate limit exceeded. Wait before retrying.' });
      return;
    }
    timestamps.push(now);
    buckets.set(ip, timestamps);
    // Occasional memory cleanup
    if (buckets.size > 2000) {
      for (const [k, v] of buckets.entries()) {
        if (v.length === 0 || v[v.length - 1] <= cutoff) buckets.delete(k);
      }
    }
    next();
  };
}

/**
 * IPv4 / IPv6 Private, Loopback, Link-Local, Metadata & Reserved Range Classification
 */
function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b, c] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 192 && b === 0 && c === 0) return true; // IETF protocol
  if (a === 192 && b === 0 && c === 2) return true; // TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmark
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA fc00::/7
  if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) return true; // fe80::/10 link-local
  if (normalized.startsWith('ff')) return true; // Multicast
  // IPv4-mapped IPv6 ::ffff:a.b.c.d
  const v4Match = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (v4Match) return isPrivateOrReservedIpv4(v4Match[1]);
  return false;
}

export function isRestrictedIp(ip: string): boolean {
  const kind = net.isIP(ip);
  if (kind === 4) return isPrivateOrReservedIpv4(ip);
  if (kind === 6) return isPrivateOrReservedIpv6(ip);
  return true;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
  'instance-data',
]);

export interface UrlValidationResult {
  safe: boolean;
  normalizedUrl?: string;
  hostname?: string;
  resolvedIps?: string[];
  reason?: string;
}

/**
 * Fortress SSRF Validator for ScoutAgent external HTTP inspection.
 * Blocks non-HTTP(S) schemes, credentials, local hostnames, IP literals in private ranges,
 * and DNS resolutions pointing to loopback/private/link-local/metadata networks.
 */
export async function validateSafeExternalUrl(rawUrl: string): Promise<UrlValidationResult> {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.length > 2048) {
    return { safe: false, reason: 'Invalid URL length or empty target.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { safe: false, reason: 'Malformed URL syntax.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { safe: false, reason: `Blocked scheme "${parsed.protocol}". Only http: and https: are permitted.` };
  }

  if (parsed.username || parsed.password) {
    return { safe: false, reason: 'Embedded credentials in URL are prohibited.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) {
    return { safe: false, reason: 'URL missing hostname.' };
  }

  if (
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa')
  ) {
    return { safe: false, hostname: host, reason: `Blocked internal/local hostname "${host}".` };
  }

  if (net.isIP(host)) {
    if (isRestrictedIp(host)) {
      return { safe: false, hostname: host, resolvedIps: [host], reason: `Blocked restricted IP literal "${host}".` };
    }
    return { safe: true, normalizedUrl: parsed.toString(), hostname: host, resolvedIps: [host] };
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records.length) {
      return { safe: false, hostname: host, reason: 'DNS resolution returned zero addresses.' };
    }
    const ips = records.map((r) => r.address);
    for (const ip of ips) {
      if (isRestrictedIp(ip)) {
        return {
          safe: false,
          hostname: host,
          resolvedIps: ips,
          reason: `DNS resolved "${host}" to restricted/private IP ${ip}. Blocked by SSRF guard.`,
        };
      }
    }
    return { safe: true, normalizedUrl: parsed.toString(), hostname: host, resolvedIps: ips };
  } catch {
    return { safe: false, hostname: host, reason: `Could not resolve hostname "${host}" safely.` };
  }
}

/**
 * Local LLM Endpoint Isolation Guard:
 * Ensures AI inference requests stay strictly local / private LAN (Ollama, vLLM, llama.cpp, LM Studio)
 * and never silently leak prompts to public third-party cloud LLM providers.
 */
const BLOCKED_CLOUD_AI_DOMAINS = [
  'api.openai.com',
  'api.anthropic.com',
  'generativelanguage.googleapis.com',
  'api.x.ai',
  'api.mistral.ai',
  'api.cohere.ai',
  'api.deepseek.com',
  'openrouter.ai',
  'api.groq.com',
  'api.together.xyz',
];

export function validateLocalLlmEndpoint(rawUrl: string): { valid: boolean; normalizedUrl?: string; reason?: string } {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { valid: false, reason: 'Endpoint URL is required.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: 'Invalid endpoint URL format.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Only http:// or https:// endpoints are allowed.' };
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (BLOCKED_CLOUD_AI_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))) {
    return {
      valid: false,
      reason: `Blocked third-party cloud model provider "${host}". Zero-telemetry policy enforces private/local models only.`,
    };
  }
  const isLocalHost =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === 'host.docker.internal' ||
    host === 'ollama' ||
    host === 'vllm' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    (net.isIP(host) !== 0 && isRestrictedIp(host) && !host.startsWith('169.254.'));

  if (!isLocalHost) {
    return {
      valid: false,
      reason: `Host "${host}" is not a local loopback or private LAN address. Restricting to private self-hosted endpoints to prevent data leakage.`,
    };
  }
  return { valid: true, normalizedUrl: parsed.toString().replace(/\/+$/, '') };
}

export function sanitizeText(value: unknown, maxLen = 2000): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\0/g, '').trim().slice(0, maxLen);
}
