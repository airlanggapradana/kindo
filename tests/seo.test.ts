import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { once } from 'node:events';
import { buildRobotsTxt, buildSitemapXml, injectRouteSEO } from '../server/seo.ts';

const indexHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf-8');

function extractJsonLdBlocks(html: string): Record<string, unknown>[] {
  const matches = [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
  return matches.map((m) => JSON.parse(m[1]));
}

test('injectRouteSEO renders clean homepage metadata and schema without unverified FAQ or ratings', () => {
  const html = injectRouteSEO(indexHtml, '/', 'https://kindo.fun');
  assert.match(html, /<title>Kindo - Aplikasi Pemantauan Tumbuh Kembang Anak \| UMS<\/title>/);
  assert.match(html, /Universitas Muhammadiyah Surakarta \(UMS\)/);
  assert.match(html, /<link rel="canonical" href="https:\/\/kindo\.fun\/" \/>/);
  assert.match(html, /<meta name="robots" content="index, follow/);

  const blocks = extractJsonLdBlocks(html);
  assert.equal(blocks.length, 1);

  const graph = blocks[0]['@graph'] as Record<string, unknown>[];
  const types = graph.map((node) => node['@type']);
  assert.deepEqual(types, ['Organization', 'WebSite', 'SoftwareApplication', 'WebPage']);

  const serialized = JSON.stringify(blocks[0]);
  assert.doesNotMatch(serialized, /FAQPage/);
  assert.doesNotMatch(serialized, /aggregateRating/);
  assert.doesNotMatch(serialized, /SearchAction/);
});

test('injectRouteSEO injects exact canonical and 2-level BreadcrumbList for every public subpage', () => {
  const cases = [
    { path: '/panduan', title: 'Buku Panduan KINDO - Kindo', crumb: 'Buku Panduan' },
    { path: '/panduan/', title: 'Buku Panduan KINDO - Kindo', crumb: 'Buku Panduan', canonicalPath: '/panduan' },
    { path: '/auth/login', title: 'Masuk - Kindo', crumb: 'Masuk' },
    { path: '/auth/register', title: 'Daftar Akun Gratis - Kindo', crumb: 'Daftar Akun' },
    { path: '/privacy-policy', title: 'Kebijakan Privasi - Kindo', crumb: 'Kebijakan Privasi' },
    { path: '/terms-of-service', title: 'Syarat dan Ketentuan Layanan - Kindo', crumb: 'Syarat dan Ketentuan' },
  ];

  for (const item of cases) {
    const canonicalPath = item.canonicalPath ?? item.path;
    const expectedCanonical = `https://kindo.fun${canonicalPath}`;
    const html = injectRouteSEO(indexHtml, item.path, 'https://kindo.fun');

    assert.match(html, new RegExp(`<title>${item.title}</title>`));
    assert.match(html, new RegExp(`<link rel="canonical" href="${expectedCanonical.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}" \\/>`));
    assert.match(html, /<meta name="robots" content="index, follow/);

    const blocks = extractJsonLdBlocks(html);
    assert.equal(blocks.length, 1, `Expected single JSON-LD block for ${item.path}`);

    const graph = blocks[0]['@graph'] as Record<string, unknown>[];
    const breadcrumb = graph.find((node) => node['@type'] === 'BreadcrumbList') as {
      itemListElement: Array<{ position: number; name: string; item: string }>;
    };
    assert.ok(breadcrumb, `Missing BreadcrumbList for ${item.path}`);
    assert.deepEqual(breadcrumb.itemListElement, [
      { '@type': 'ListItem', position: 1, name: 'Beranda', item: 'https://kindo.fun/' },
      { '@type': 'ListItem', position: 2, name: item.crumb, item: expectedCanonical },
    ]);
  }
});

test('injectRouteSEO sets noindex and strips canonical and JSON-LD on private routes', () => {
  for (const privatePath of ['/dashboard', '/admin', '/nakes', '/unknown-route']) {
    const html = injectRouteSEO(indexHtml, privatePath, 'https://kindo.fun');
    assert.match(html, /<meta name="robots" content="noindex, nofollow" \/>/);
    assert.doesNotMatch(html, /rel="canonical"/);
    assert.equal(extractJsonLdBlocks(html).length, 0);
  }
});

test('sitemap.xml and robots.txt stay in sync between server generator and public static files', () => {
  const publicSitemap = fs.readFileSync(path.join(process.cwd(), 'public', 'sitemap.xml'), 'utf-8').trim().replace(/\r\n/g, '\n');
  const publicRobots = fs.readFileSync(path.join(process.cwd(), 'public', 'robots.txt'), 'utf-8').trim().replace(/\r\n/g, '\n');

  assert.equal(buildSitemapXml('https://kindo.fun'), publicSitemap);
  assert.equal(buildRobotsTxt('https://kindo.fun'), publicRobots);

  assert.match(publicSitemap, /https:\/\/kindo\.fun\/panduan/);
  assert.match(publicSitemap, /https:\/\/kindo\.fun\/auth\/login/);
  assert.match(publicSitemap, /https:\/\/kindo\.fun\/auth\/register/);
  assert.doesNotMatch(publicRobots, /Disallow:\s*\/auth\//);
  assert.match(publicRobots, /Allow:\s*\/panduan/);
  assert.match(publicRobots, /Allow:\s*\/auth\/login/);
  assert.match(publicRobots, /Allow:\s*\/auth\/register/);
});

test('Express production HTML handler injects per-route SEO metadata into built dist/index.html', async () => {
  const distIndexPath = path.join(process.cwd(), 'dist', 'index.html');
  const template = fs.existsSync(distIndexPath)
    ? fs.readFileSync(distIndexPath, 'utf-8')
    : indexHtml;

  const app = express();
  app.get('/sitemap.xml', (_req, res) => {
    res.set('Content-Type', 'application/xml; charset=utf-8').send(buildSitemapXml('https://kindo.fun'));
  });
  app.get('/robots.txt', (_req, res) => {
    res.set('Content-Type', 'text/plain; charset=utf-8').send(buildRobotsTxt('https://kindo.fun'));
  });
  app.use((req, res) => {
    res.set('Content-Type', 'text/html; charset=utf-8').send(injectRouteSEO(template, req.path, 'https://kindo.fun'));
  });

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    for (const [routePath, expectedCrumb] of [
      ['/panduan', 'Buku Panduan'],
      ['/auth/login', 'Masuk'],
      ['/auth/register', 'Daftar Akun'],
      ['/privacy-policy', 'Kebijakan Privasi'],
      ['/terms-of-service', 'Syarat dan Ketentuan'],
    ] as const) {
      const response = await fetch(`${base}${routePath}`);
      assert.equal(response.status, 200);
      const html = await response.text();
      const blocks = extractJsonLdBlocks(html);
      assert.equal(blocks.length, 1);
      assert.match(html, new RegExp(`rel="canonical" href="https://kindo\\.fun${routePath}"`));
      assert.match(JSON.stringify(blocks[0]), new RegExp(expectedCrumb));
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
