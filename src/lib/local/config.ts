const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
export function localMode() {
  return process.env.BAKERY_RUNTIME === 'local';
}
export function assertLocalRuntime() {
  if (!localMode() || process.env.NODE_ENV === 'production')
    throw new Error('Local development services are disabled outside development.');
  const app = new URL(process.env.APP_URL || 'http://127.0.0.1:3000');
  if (!loopbackHosts.has(app.hostname))
    throw new Error('Local development requires a loopback application URL.');
}
export function localDatabaseUrl() {
  assertLocalRuntime();
  const raw = process.env.LOCAL_DATABASE_URL;
  if (!raw) throw new Error('Run npm run local:setup before using local development.');
  const url = new URL(raw);
  if (!loopbackHosts.has(url.hostname) || !/^\/bakery_local(?:_[a-z0-9_]+)?$/.test(url.pathname))
    throw new Error(
      'Local development must use a dedicated bakery_local database on this computer.'
    );
  return raw;
}
export function assertLocalRequest(request: Request) {
  assertLocalRuntime();
  const host = request.headers.get('host') || '';
  let hostname: string;
  try {
    hostname = new URL(`http://${host}`).hostname;
  } catch {
    throw new Error('Invalid local request host.');
  }
  if (!loopbackHosts.has(hostname))
    throw new Error('Local development endpoints require a loopback host.');
}
