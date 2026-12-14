import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { getPwaInstallGuide } from '../src/lib/pwa.ts';

const worker = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');

test('installation help follows the platform even when browser identifiers overlap', () => {
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
  const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';
  const android = 'Mozilla/5.0 (Linux; Android 15)';
  const cases = [
    [mac + ' Version/17.6 Safari/605.1.15', 'MacIntel', 0, 'safari-mac'],
    [mac + ' Version/16.6 Safari/605.1.15', 'MacIntel', 0, 'generic'],
    [mac + ' Version/18.0 Safari/605.1.15', 'MacIntel', 5, 'ios'],
    ['Mozilla/5.0 (iPhone) CriOS/140.0 Mobile Safari/604.1', 'iPhone', 5, 'ios'],
    [windows + ' Chrome/140.0 Safari/537.36 Edg/140.0', 'Win32', 0, 'edge'],
    [windows + ' Chrome/140.0 Safari/537.36 OPR/122.0', 'Win32', 0, 'chromium'],
    [windows + ' Firefox/143.0', 'Win32', 0, 'firefox-windows'],
    [windows + ' Firefox/142.0', 'Win32', 0, 'generic'],
    [mac + ' Firefox/155.0', 'MacIntel', 0, 'generic'],
    [android + ' Mobile Firefox/155.0', 'Linux', 5, 'firefox-android'],
    [android + ' Chrome/140.0 SamsungBrowser/29.0', 'Linux', 5, 'samsung'],
    [android + ' Chrome/140.0 Mobile', 'Linux', 5, 'android'],
    ['Mozilla/5.0 (Linux; Android 15; wv) Chrome/140.0', 'Linux', 5, 'in-app'],
    ['Mozilla/5.0 (iPhone) Instagram 400.0', 'iPhone', 5, 'in-app'],
    ['Unknown', 'Unknown', 0, 'generic'],
  ] as const;
  for (const [userAgent, platform, maxTouchPoints, expected] of cases) {
    assert.equal(getPwaInstallGuide({ userAgent, platform, maxTouchPoints }, true), expected, userAgent);
  }
  assert.equal(getPwaInstallGuide({ userAgent: android, platform: 'Linux', maxTouchPoints: 5 }, false), 'insecure');
});

function loadWorker(globals: Record<string, unknown>) {
  const handlers = new Map<string, (event: any) => void>();
  const self = {
    location: new URL('https://kindo.test/'),
    addEventListener: (name: string, handler: (event: any) => void) => handlers.set(name, handler),
    clients: { claim: async () => {} },
  };
  runInNewContext(worker, { self, URL, Response, ...globals });
  return handlers;
}

test('worker leaves private requests and external services to the browser', () => {
  const fetchHandler = loadWorker({}).get('fetch')!;
  for (const [path, method, headers] of [
    ['/api/results', 'GET', {}], ['/__/auth/handler', 'GET', {}],
    ['https://external.test/assets/a.js', 'GET', {}], ['/submit', 'POST', {}],
    ['/icons/kindo-192.png', 'GET', { Authorization: 'Bearer test' }],
  ] as const) {
    const request = new Request(new URL(path, 'https://kindo.test'), { method, headers });
    fetchHandler({ request, respondWith: () => assert.fail('Unexpected interception') });
  }
});

test('a failed navigation uses the public offline page without storing the requested URL', async () => {
  const offline = new Response('KINDO offline');
  const fetchHandler = loadWorker({
    fetch: async () => { throw new TypeError('Offline'); },
    caches: { match: async (path: string) => { assert.equal(path, '/offline.html'); return offline; } },
  }).get('fetch')!;
  let response: Promise<Response> | undefined;
  fetchHandler({
    request: { url: 'https://kindo.test/dashboard', method: 'GET', mode: 'navigate', headers: new Headers() },
    respondWith: (value: Promise<Response>) => { response = value; },
  });
  assert.equal(await response, offline);
});

test('activation removes obsolete KINDO caches and preserves other caches on the origin', async () => {
  const removed: string[] = [];
  const activate = loadWorker({ caches: {
    keys: async () => ['kindo-static-v1', 'kindo-media-v1', 'kindo-pwa-old', 'another-app'],
    delete: async (name: string) => { removed.push(name); },
  } }).get('activate')!;
  let work: Promise<void> | undefined;
  activate({ waitUntil: (value: Promise<void>) => { work = value; } });
  await work;
  assert.deepEqual(removed.sort(), ['kindo-media-v1', 'kindo-pwa-old', 'kindo-static-v1']);
});
