import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { once } from 'node:events';
import { puskesmasRouter } from '../../server/puskesmas.ts';
import { adminRouter } from '../../server/admin/router.ts';
import { buildRobotsTxt, buildSitemapXml, injectRouteSEO } from '../../server/seo.ts';

test('E2E: PWA manifest, service worker, SEO routes, curated Puskesmas directory, and admin release guard work end-to-end', async () => {
  const root = process.cwd();
  const manifestPath = path.join(root, 'public', 'manifest.webmanifest');
  const swPath = path.join(root, 'public', 'sw.js');

  assert.equal(fs.existsSync(manifestPath), true, 'manifest.webmanifest must exist');
  assert.equal(fs.existsSync(swPath), true, 'sw.js service worker must exist');

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.short_name, 'KINDO');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.theme_color, '#0F766E');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);
  assert.equal(manifest.id, '/');
  assert.ok(manifest.icons.some((icon: { purpose: string }) => icon.purpose === 'maskable'));
  for (const icon of manifest.icons) {
    assert.match(icon.src, /^\/icons\//);
    const png = fs.readFileSync(path.join(root, 'public', icon.src));
    assert.equal(icon.sizes, `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`);
  }

  const swSource = fs.readFileSync(swPath, 'utf8');
  assert.ok(swSource.includes("url.pathname.startsWith('/api/')"), 'SW must bypass /api/*');
  assert.ok(fs.existsSync(path.join(root, 'public', 'offline.html')));

  // Spin up an isolated Express instance combining public SEO + curated Puskesmas + Admin release guard
  const app = express();
  app.use(express.json());
  app.get('/sitemap.xml', (_req, res) => res.type('application/xml').send(buildSitemapXml('https://kindo.fun')));
  app.get('/robots.txt', (_req, res) => res.type('text/plain').send(buildRobotsTxt('https://kindo.fun')));
  app.get('/panduan', (_req, res) => {
    const html = injectRouteSEO('<!doctype html><html><head><title>KINDO</title></head><body></body></html>', '/panduan', 'https://kindo.fun');
    res.type('text/html').send(html);
  });
  app.use('/api', puskesmasRouter());
  app.use(
    '/api/admin',
    adminRouter((_req, res, next) => {
      res.locals.uid = 'admin_e2e';
      next();
    }),
  );

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const base = `http://127.0.0.1:${(server.address() as any).port}`;

    // 1. Public SEO / Guide route
    const guideRes = await fetch(`${base}/panduan`);
    assert.equal(guideRes.status, 200);
    const guideHtml = await guideRes.text();
    assert.ok(guideHtml.includes('https://kindo.fun/panduan'));

    // 2. Curated Kemenkes Puskesmas backup directory by coordinates (Surakarta/UMS area)
    const dirRes = await fetch(`${base}/api/puskesmas/directory?lat=-7.556&lng=110.771&radiusMeters=25000`);
    assert.equal(dirRes.status, 200);
    const dirBody = await dirRes.json();
    assert.equal(dirBody.status, 'ok');
    assert.equal(dirBody.dataSource, 'kemenkes_directory');
    assert.ok(dirBody.result.puskesmas.length > 0);
    assert.ok(dirBody.result.puskesmas[0].name.includes('Puskesmas'));

    // 3. Curated directory text search by city
    const soloRes = await fetch(`${base}/api/puskesmas/directory?query=Surabaya`);
    assert.equal(soloRes.status, 200);
    const soloBody = await soloRes.json();
    assert.equal(soloBody.result.puskesmas[0].regency, 'Kota Surabaya');

    // 4. Admin knowledge release activation rejects empty releaseId cleanly
    const badActivate = await fetch(`${base}/api/admin/rusdi/releases/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ releaseId: '' }),
    });
    assert.equal(badActivate.status, 400);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
