import { isIP } from 'node:net';
import { timingSafeEqual } from 'node:crypto';

const localOrigins = ['http://localhost:3000', 'http://localhost:3001',
  'http://localhost:5173', 'http://127.0.0.1:3000',
  'http://127.0.0.1:3001', 'http://127.0.0.1:5173'];

export function normalizeOrigin(value, production = false) {
  if (typeof value !== 'string' || !/^https?:\/\/[^/?#\s\\*]+\/?$/i.test(value.trim())) {
    throw new Error('CORS_ORIGIN must contain exact HTTP(S) origins without paths or wildcards');
  }
  const url = new URL(value.trim());
  const isLoopback = url.hostname === 'localhost'
    || url.hostname === '::1'
    || /^127(?:\.\d{1,3}){3}$/.test(url.hostname);
  if (url.username || url.password) {
    throw new Error('Invalid CORS_ORIGIN: credentials are forbidden');
  }
  if (production && url.protocol !== 'https:' && !(url.protocol === 'http:' && isLoopback)) {
    throw new Error('Invalid CORS_ORIGIN: production requires HTTPS unless the origin is loopback HTTP');
  }
  return url.origin;
}

export function resolveNetworkConfig(input = {}) {
  const production = input.NODE_ENV === 'production';
  const raw = input.CORS_ORIGIN;
  const origins = raw === undefined ? (production ? [] : localOrigins) :
    raw.split(',').map(value => value.trim()).filter(Boolean);
  if (production && !origins.length) throw new Error('CORS_ORIGIN is required in production');
  const hops = input.TRUST_PROXY_HOPS ?? (production ? '' : '0');
  if (!/^\d+$/.test(hops) || !Number.isSafeInteger(Number(hops)) || Number(hops) > 16) {
    throw new Error('TRUST_PROXY_HOPS must be an integer from 0 to 16; required in production');
  }
  return { CORS_ORIGIN: [...new Set(origins.map(value => normalizeOrigin(value, production)))],
    TRUST_PROXY_HOPS: Number(hops) };
}

export function isAllowedOrigin(origin, allowedOrigins) {
  if (origin === undefined) return true; // server-to-server request, not authentication
  try { return allowedOrigins.includes(normalizeOrigin(origin)); }
  catch { return false; }
}

function validSecret(provided, expected) {
  if (!expected || typeof provided !== 'string') return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function rateLimitIpKey(ip) {
  if (typeof ip !== 'string' || !isIP(ip) || ip.includes('%')) return null;
  if (isIP(ip) === 4) return ip;
  const canonical = new URL('http://[' + ip + ']').hostname.slice(1, -1);
  const halves = canonical.split('::');
  let parts = halves[0] ? halves[0].split(':') : [];
  if (halves.length === 2) {
    const tail = halves[1] ? halves[1].split(':') : [];
    parts = [...parts, ...Array(8 - parts.length - tail.length).fill('0'), ...tail];
  }
  const words = parts.map(part => parseInt(part, 16));
  if (words.slice(0, 5).every(word => word === 0) && words[5] === 0xffff) {
    return [words[6] >> 8, words[6] & 255, words[7] >> 8, words[7] & 255].join('.');
  }
  // Group IPv6 addresses within a /64 to limit trivial address rotation.
  return words.slice(0, 4).map(word => word.toString(16)).join(':') + '::/64';
}

export function resolveClientIpKey(req, proxySecret) {
  const headers = req.headers || {};
  if (validSecret(headers['x-proxy-secret'], proxySecret)) {
    const key = rateLimitIpKey(headers['x-client-ip']);
    if (key) return key;
  }
  // req.ip is trustworthy only if the configured Express ingress policy is correct.
  return rateLimitIpKey(req.ip) || rateLimitIpKey(req.socket?.remoteAddress) || 'unknown-client';
}
