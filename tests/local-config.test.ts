import { describe, it, expect, vi, afterEach } from 'vitest';
import { assertLocalRuntime, assertLocalRequest, localDatabaseUrl } from '@/lib/local/config';
afterEach(() => vi.unstubAllEnvs());
describe('Local simulator boundaries', () => {
  it('refuses production even with the local flag set', () => {
    vi.stubEnv('BAKERY_RUNTIME', 'local');
    vi.stubEnv('NODE_ENV', 'production');
    expect(assertLocalRuntime).toThrow('disabled outside development');
  });
  it('rejects non-loopback databases and the old application database', () => {
    vi.stubEnv('BAKERY_RUNTIME', 'local');
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('APP_URL', 'http://127.0.0.1:3000');
    vi.stubEnv('LOCAL_DATABASE_URL', 'postgresql://example.invalid/bakery_local');
    expect(localDatabaseUrl).toThrow('dedicated bakery_local');
    vi.stubEnv('LOCAL_DATABASE_URL', 'postgresql://localhost/old_database');
    expect(localDatabaseUrl).toThrow('dedicated bakery_local');
  });
  it('rejects DNS rebinding hosts on development-only endpoints', () => {
    vi.stubEnv('BAKERY_RUNTIME', 'local');
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('APP_URL', 'http://127.0.0.1:3000');
    expect(() =>
      assertLocalRequest(
        new Request('http://127.0.0.1:3000/api/local/inbox', {
          headers: { host: 'attacker.example' },
        })
      )
    ).toThrow('loopback host');
  });
});
