import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveNetworkConfig, isAllowedOrigin, rateLimitIpKey, resolveClientIpKey } from '../src/config/network.js';

test('development defaults are loopback only and trust zero hops', () => {
  const config = resolveNetworkConfig();
  assert.equal(config.TRUST_PROXY_HOPS, 0);
  assert.ok(config.CORS_ORIGIN.includes('http://localhost:3001'));
  assert.ok(!config.CORS_ORIGIN.includes('http://10.200.0.78:3000'));
});
test('production requires explicit HTTPS origins and trust configuration', () => {
  const input = { NODE_ENV: 'production', CORS_ORIGIN: 'https://example.com', TRUST_PROXY_HOPS: '1' };
  assert.deepEqual(resolveNetworkConfig(input), { CORS_ORIGIN: ['https://example.com'], TRUST_PROXY_HOPS: 1 });
  assert.deepEqual(resolveNetworkConfig({
    NODE_ENV: 'production',
    CORS_ORIGIN: 'https://example.com,http://localhost:3000,http://localhost:5173',
    TRUST_PROXY_HOPS: '1'
  }), {
    CORS_ORIGIN: ['https://example.com', 'http://localhost:3000', 'http://localhost:5173'],
    TRUST_PROXY_HOPS: 1
  });
  for (const value of ['', 'http://example.com', '*', 'https://*.example.com', 'https://example.com/path', 'https://user@example.com']) {
    assert.throws(() => resolveNetworkConfig({ ...input, CORS_ORIGIN: value }));
  }
  for (const value of [undefined, '', 'true', '-1', '1.5', '17']) {
    assert.throws(() => resolveNetworkConfig({ ...input, TRUST_PROXY_HOPS: value }));
  }
});
test('CORS checks exact origin', () => {
  const origins = ['https://example.com'];
  assert.equal(isAllowedOrigin('https://example.com', origins), true);
  assert.equal(isAllowedOrigin(undefined, origins), true);
  for (const value of ['', 'https://example.com.evil.test', 'http://example.com', 'null', 'https://example.com/path', 'http://10.200.0.78:3000']) {
    assert.equal(isAllowedOrigin(value, origins), false);
  }
});
test('untrusted forwarding headers cannot select client key', () => {
  const req = { ip: '192.0.2.10', headers: { 'x-client-ip': '198.51.100.20', 'x-proxy-secret': 'wrong' } };
  assert.equal(resolveClientIpKey(req, 'expected'), '192.0.2.10');
  assert.equal(resolveClientIpKey(req, ''), '192.0.2.10');
  assert.equal(resolveClientIpKey({ ...req, headers: { 'x-forwarded-for': '198.51.100.20' } }, 'expected'), '192.0.2.10');
});
test('trusted gateway accepts only valid IP; malformed or duplicate values fall back', () => {
  const req = { ip: '192.0.2.10', headers: { 'x-proxy-secret': 'expected', 'x-client-ip': '198.51.100.20' } };
  assert.equal(resolveClientIpKey(req, 'expected'), '198.51.100.20');
  for (const value of ['invalid', '192.0.2.1, 192.0.2.2', ['192.0.2.1'], 'fe80::1%eth0']) {
    assert.equal(resolveClientIpKey({ ...req, headers: { ...req.headers, 'x-client-ip': value } }, 'expected'), '192.0.2.10');
  }
});
test('IPv4-mapped IPv6 and equivalent IPv6 addresses share canonical keys', () => {
  assert.equal(rateLimitIpKey('::ffff:192.0.2.1'), '192.0.2.1');
  assert.equal(rateLimitIpKey('::ffff:c000:201'), '192.0.2.1');
  assert.equal(rateLimitIpKey('2001:db8:1:2::1'), rateLimitIpKey('2001:0db8:0001:0002:abcd::2'));
  assert.notEqual(rateLimitIpKey('2001:db8:1:2::1'), rateLimitIpKey('2001:db8:1:3::1'));
  assert.equal(rateLimitIpKey('bad'), null);
});
